import os
import sys
import json
import hashlib
import time
import subprocess
import logging
from typing import Dict, Any, Optional, List

from backend.app.pipeline.stage2_preprocessing import Stage2Preprocessing

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("Stage1Ingestion")

# Global job repository for tracking background ingestion task status
INGESTION_JOBS: Dict[str, Dict[str, Any]] = {}

class Stage1Ingestion:
    def __init__(self, upload_dir: str = "backend/storage/uploads", mezzanine_dir: str = "backend/storage/mezzanines"):
        self.upload_dir = os.path.abspath(upload_dir)
        self.mezzanine_dir = os.path.abspath(mezzanine_dir)
        
        # Ensure directories exist
        os.makedirs(self.upload_dir, exist_ok=True)
        os.makedirs(self.mezzanine_dir, exist_ok=True)

    def calculate_hash(self, file_path: str) -> str:
        """Calculate SHA-256 hash of a local file or generate a deterministic hash from URL."""
        if file_path.startswith(("http://", "https://")):
            # Deterministic hash for URL to prevent duplicate streams
            return hashlib.sha256(file_path.encode('utf-8')).hexdigest()
        
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"Local file not found at: {file_path}")

        sha256_hash = hashlib.sha256()
        with open(file_path, "rb") as f:
            for byte_block in iter(lambda: f.read(65536), b""):
                sha256_hash.update(byte_block)
        return sha256_hash.hexdigest()

    def run_ffprobe(self, file_path: str) -> Dict[str, Any]:
        """Query file properties using ffprobe."""
        cmd = [
            "ffprobe", 
            "-v", "error", 
            "-show_format", 
            "-show_streams", 
            "-of", "json", 
            file_path
        ]
        
        try:
            result = subprocess.run(cmd, capture_output=True, text=True, check=True)
            return json.loads(result.stdout)
        except subprocess.CalledProcessError as e:
            logger.error(f"FFprobe execution failed: {e.stderr}")
            raise RuntimeError(f"FFprobe failed to scan media file: {e.stderr}")
        except Exception as e:
            logger.error(f"Failed parsing ffprobe output: {str(e)}")
            raise RuntimeError(f"Failed parsing ffprobe metadata: {str(e)}")

    def check_drm(self, file_path: str) -> bool:
        """
        Check if the file is DRM-protected.
        Scans streams for encryption properties and attempts to decode 1 second of frames.
        """
        # 1. Inspect stream encryption configuration
        try:
            probe = self.run_ffprobe(file_path)
            for stream in probe.get("streams", []):
                # Look for common encryption formats/tags
                stream_str = str(stream).lower()
                if "encryption" in stream_str or "drm" in stream_str or "crypt" in stream_str:
                    return True
        except Exception:
            pass

        # 2. Try decoding a tiny fraction (1 second) of video to verify access
        cmd = [
            "ffmpeg",
            "-y",
            "-t", "00:00:01",
            "-i", file_path,
            "-f", "null",
            "-"
        ]
        try:
            # If decodable, it is NOT DRM-protected. If it fails, DRM or corruption is flagged
            subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True, timeout=10)
            return False
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            logger.warning(f"DRM check triggered: Failed decoding frames on {file_path}")
            return True

    def extract_metadata(self, file_path: str, user_metadata: Dict[str, Any]) -> Dict[str, Any]:
        """Combine user metadata and media metadata retrieved from ffprobe."""
        probe = self.run_ffprobe(file_path)
        
        # Find primary video and audio stream
        video_stream = {}
        audio_stream = {}
        for stream in probe.get("streams", []):
            codec_type = stream.get("codec_type")
            if codec_type == "video" and not video_stream:
                video_stream = stream
            elif codec_type == "audio" and not audio_stream:
                audio_stream = stream

        format_info = probe.get("format", {})
        
        # Capture raw telemetry metrics
        width = video_stream.get("width", 0)
        height = video_stream.get("height", 0)
        resolution = f"{width}x{height}" if width and height else "Unknown"
        
        # Parse FPS
        fps_raw = video_stream.get("avg_frame_rate", "0/0")
        fps = 0.0
        try:
            if "/" in fps_raw:
                num, den = map(int, fps_raw.split("/"))
                if den > 0:
                    fps = round(num / den, 2)
            else:
                fps = float(fps_raw)
        except Exception:
            fps = 23.98 # default fallback

        duration = float(format_info.get("duration", video_stream.get("duration", 0)))
        
        system_metadata = {
            "runtime_seconds": duration,
            "resolution": resolution,
            "fps": fps,
            "codec_video": video_stream.get("codec_name", "N/A"),
            "codec_audio": audio_stream.get("codec_name", "N/A"),
            "has_video": bool(video_stream),
            "has_audio": bool(audio_stream),
            "bitrate_kbps": round(int(format_info.get("bit_rate", 0)) / 1000, 1) if format_info.get("bit_rate") else "Unknown",
            "file_size_mb": round(int(format_info.get("size", 0)) / (1024 * 1024), 2) if format_info.get("size") else "N/A"
        }

        # Dynamic blend of metadata
        final_metadata = {
            "title": user_metadata.get("title", "Untitled Production"),
            "genre": user_metadata.get("genre", "Unknown"),
            "language": user_metadata.get("language", "Unknown"),
            "cast": user_metadata.get("cast", []),
            "ott_ids": user_metadata.get("ott_ids", {}),
            "ingested_at": time.time(),
            **system_metadata
        }
        return final_metadata

    def transcode_to_mezzanine(self, input_path: str, output_path: str, has_audio: bool, job_id: str) -> None:
        """
        Normalize input video to canonical Mezzanine format:
        H.264 Video, AAC Audio, 1080p resolution, respecting original aspect ratio via letterboxing.
        """
        # Clean letterboxing filter to scale to 1080p maintaining original aspect ratio
        vf_filter = "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2"
        
        cmd = [
            "ffmpeg", "-y",
            "-i", input_path,
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "23",
            "-vf", vf_filter
        ]
        
        if has_audio:
            cmd.extend([
                "-c:a", "aac",
                "-b:a", "192k",
                "-ar", "48000"
            ])
        else:
            # Suppress audio if no audio stream exists to avoid transcode failures
            cmd.append("-an")

        cmd.append(output_path)
        
        logger.info(f"Executing FFmpeg Transcode command: {' '.join(cmd)}")
        
        # Start subprocess and capture stderr lines for progress estimation
        process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True
        )

        INGESTION_JOBS[job_id]["logs"].append("FFmpeg transcoding started...")

        # Parse duration for progress bars if present
        duration = INGESTION_JOBS[job_id]["metadata"].get("runtime_seconds", 0)
        
        # Read transcoding outputs to approximate percentage completed
        while True:
            line = process.stdout.readline() if process.stdout else None
            if not line:
                break
                
            # Parse lines like "time=00:01:23.45"
            if "time=" in line:
                try:
                    time_part = line.split("time=")[1].split()[0]
                    # Format: HH:MM:SS.xx
                    h, m, s = time_part.split(":")
                    elapsed_seconds = int(h) * 3600 + int(m) * 60 + float(s)
                    if duration > 0:
                        progress = min(round((elapsed_seconds / duration) * 100, 1), 99.0)
                        INGESTION_JOBS[job_id]["progress"] = progress
                except Exception:
                    pass

        process.wait()
        
        if process.returncode != 0:
            raise RuntimeError(f"FFmpeg transcoding crashed with exit code {process.returncode}")
        
        INGESTION_JOBS[job_id]["progress"] = 100.0
        INGESTION_JOBS[job_id]["logs"].append("FFmpeg transcoding completed successfully.")

def run_ingest_pipeline_task(job_id: str, input_path: str, user_metadata: Dict[str, Any]):
    """Background thread function resolving the full ingestion pipeline."""
    job = INGESTION_JOBS[job_id]
    job["status"] = "processing"
    job["logs"].append(f"Ingestion started for file: {input_path}")
    
    try:
        service = Stage1Ingestion()
        
        # 1. Validation & Integrity hash
        job["logs"].append("Calculating file integrity hash (SHA-256)...")
        file_hash = service.calculate_hash(input_path)
        job["logs"].append(f"SHA-256 hash verified: {file_hash}")
        job["hash"] = file_hash
        
        # 2. DRM status check
        job["logs"].append("Running DRM scanning procedures...")
        is_drm_locked = service.check_drm(input_path)
        if is_drm_locked:
            job["logs"].append("Validation error: Media is DRM-protected / unreadable.")
            raise ValueError("Media file is DRM protected or has corrupted stream contents.")
        job["logs"].append("DRM check passed successfully.")
        
        # 3. Dynamic metadata extraction
        job["logs"].append("Reading media telemetry via ffprobe...")
        metadata = service.extract_metadata(input_path, user_metadata)
        metadata["hash"] = file_hash
        job["metadata"] = metadata
        job["logs"].append("Extracted detailed stream telemetry.")

        if not metadata["has_video"]:
            raise ValueError("Validation error: File contains no valid video streams.")
            
        # 4. Transcode to H.264 mezzanine format
        mezzanine_filename = f"mezzanine_{file_hash}.mp4"
        mezzanine_path = os.path.join(service.mezzanine_dir, mezzanine_filename)
        job["output_path"] = mezzanine_path
        
        job["logs"].append("Initializing aspect-preserving H.264/AAC 1080p transcode...")
        service.transcode_to_mezzanine(
            input_path, 
            mezzanine_path, 
            has_audio=metadata["has_audio"], 
            job_id=job_id
        )
        
        job["logs"].append(f"Ingestion Stage 1 complete. Mezzanine stored at: {mezzanine_path}")
        job["progress"] = 50.0
        
        # 5. Trigger Stage 2 Preprocessing
        job["logs"].append("--------------------------------------------------")
        job["logs"].append("🚀 Stage 2 — Preprocessing starting...")
        preprocessor = Stage2Preprocessing()
        
        # 5.1 Scene Detection
        job["logs"].append("Stage 2: Analyzing content-aware Scene cuts...")
        scenes = preprocessor.detect_scenes(mezzanine_path, duration=metadata["runtime_seconds"])
        job["scenes"] = scenes
        job["logs"].append(f"Stage 2: Scene detection complete. Detected {len(scenes)} scenes.")
        job["progress"] = 65.0
        
        # 5.2 Keyframe Extraction
        job["logs"].append("Stage 2: Grabbing 720p scene-anchored and 1 FPS adaptive sampling keyframes...")
        keyframes = preprocessor.extract_keyframes(mezzanine_path, file_hash, scenes, duration=metadata["runtime_seconds"])
        job["keyframes"] = keyframes
        job["logs"].append(f"Stage 2: Frame export complete. Extracted {len(keyframes['anchored_keyframes'])} scene cuts & {keyframes['total_adaptive_frames']} adaptive sequence JPEGs.")
        job["progress"] = 85.0
        
        # 5.3 Audio Extraction
        job["logs"].append("Stage 2: Separating mono (16k) and stereo (44.1k) parallel audio tracks...")
        audio = preprocessor.extract_audio_tracks(mezzanine_path, file_hash, has_audio=metadata["has_audio"])
        job["audio"] = audio
        job["logs"].append("Stage 2: Audio WAV files extraction complete.")
        
        # Job fully completed
        job["status"] = "completed"
        job["progress"] = 100.0
        job["logs"].append("🎉 Ingestion & Preprocessing (Stages 1 & 2) successfully completed.")
        
    except Exception as e:
        logger.error(f"Job {job_id} failed: {str(e)}")
        job["status"] = "failed"
        job["error"] = str(e)
        job["logs"].append(f"Pipeline crashed: {str(e)}")
