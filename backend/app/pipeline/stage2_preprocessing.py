import os
import sys
import json
import time
import subprocess
import logging
from typing import List, Dict, Any

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("Stage2Preprocessing")

class Stage2Preprocessing:
    def __init__(self, keyframe_root: str = "backend/storage/keyframes", audio_root: str = "backend/storage/audio"):
        self.keyframe_root = os.path.abspath(keyframe_root)
        self.audio_root = os.path.abspath(audio_root)
        
        os.makedirs(self.keyframe_root, exist_ok=True)
        os.makedirs(self.audio_root, exist_ok=True)

    def detect_scenes(self, video_path: str, duration: float) -> List[Dict[str, Any]]:
        """
        Detect scenes using PySceneDetect (content-aware) with a robust ffprobe fallback.
        Returns a list of scene boundaries: [{"scene_id": 1, "start_time": X.X, "end_time": Y.Y}]
        """
        logger.info(f"Initiating scene detection on: {video_path}")
        scenes = []
        
        # 1. Attempt PySceneDetect content-aware cuts
        try:
            from scenedetect import detect, ContentDetector
            logger.info("Executing PySceneDetect ContentDetector...")
            raw_scenes = detect(video_path, ContentDetector(threshold=27.0))
            
            for idx, (start, end) in enumerate(raw_scenes):
                scenes.append({
                    "scene_id": idx + 1,
                    "start_time": round(start.get_seconds(), 2),
                    "end_time": round(end.get_seconds(), 2)
                })
            logger.info(f"PySceneDetect detected {len(scenes)} scenes.")
        except Exception as e:
            logger.warning(f"PySceneDetect failed or was not imported correctly: {str(e)}. Triggering ffprobe fallback...")
            scenes = []

        # 2. FFprobe Scene selection fallback
        if not scenes:
            logger.info("Running ffprobe scene change fallback analyzer...")
            cmd = [
                "ffprobe", "-v", "error", 
                "-show_entries", "frame=pkt_pts_time", 
                "-of", "csv=p=0", 
                "-f", "lavfi", 
                f"movie={video_path},select=gt(scene\\,0.4)"
            ]
            try:
                result = subprocess.run(cmd, capture_output=True, text=True, check=True)
                timestamps = []
                for line in result.stdout.splitlines():
                    val = line.strip()
                    if val:
                        try:
                            timestamps.append(float(val))
                        except ValueError:
                            pass
                
                # Sort and clean timestamps
                timestamps = sorted(list(set(timestamps)))
                
                # Construct scenes list covering 0.0 to final duration
                start_t = 0.0
                scene_idx = 1
                for ts in timestamps:
                    if ts > start_t + 0.5: # suppress micro-scenes under 500ms
                        scenes.append({
                            "scene_id": scene_idx,
                            "start_time": round(start_t, 2),
                            "end_time": round(ts, 2)
                        })
                        start_t = ts
                        scene_idx += 1
                
                # Append the final segment to the end of the duration
                if duration > start_t:
                    scenes.append({
                        "scene_id": scene_idx,
                        "start_time": round(start_t, 2),
                        "end_time": round(duration, 2)
                    })
                
                logger.info(f"Ffprobe fallback analyzer detected {len(scenes)} scenes.")
            except Exception as fe:
                logger.error(f"Ffprobe fallback analyzer crashed: {str(fe)}")
                
                # Ultimate fallback: single standard 5-second chunking scene list
                logger.info("Triggering ultimate fallback: uniform 5-second scene chunking...")
                start_t = 0.0
                scene_idx = 1
                while start_t < duration:
                    end_t = min(start_t + 5.0, duration)
                    scenes.append({
                        "scene_id": scene_idx,
                        "start_time": round(start_t, 2),
                        "end_time": round(end_t, 2)
                    })
                    start_t = end_t
                    scene_idx += 1

        return scenes

    def extract_keyframes(self, video_path: str, file_hash: str, scenes: List[Dict[str, Any]], duration: float) -> Dict[str, Any]:
        """
        Extract keyframes scaled to 720p:
        1. Anchored at the start of each scene.
        2. Adaptive 1 FPS sequence.
        """
        job_keyframe_dir = os.path.join(self.keyframe_root, file_hash)
        os.makedirs(job_keyframe_dir, exist_ok=True)
        
        logger.info(f"Extracting 720p keyframes inside: {job_keyframe_dir}")
        
        # A. Scene-anchored keyframes (Fast seeking seeking -ss placed BEFORE input -i)
        anchored_keyframes = []
        for scene in scenes:
            scene_id = scene["scene_id"]
            # Add 0.15s offset to skip black frame cut transitions
            timestamp = min(scene["start_time"] + 0.15, scene["end_time"])
            output_name = f"scene_{scene_id}.jpg"
            output_path = os.path.join(job_keyframe_dir, output_name)
            
            cmd = [
                "ffmpeg", "-y",
                "-ss", str(timestamp),
                "-i", video_path,
                "-vframes", "1",
                "-vf", "scale=1280:720",
                output_path
            ]
            try:
                subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True)
                anchored_keyframes.append({
                    "scene_id": scene_id,
                    "timestamp": timestamp,
                    "filename": output_name
                })
            except Exception as e:
                logger.warning(f"Failed to grab keyframe for scene {scene_id} at {timestamp}s: {str(e)}")

        # B. Adaptive 1 FPS sampling sequence (Single pass for maximum efficiency)
        fps_dir = os.path.join(job_keyframe_dir, "fps_sequence")
        os.makedirs(fps_dir, exist_ok=True)
        
        fps_cmd = [
            "ffmpeg", "-y",
            "-i", video_path,
            "-vf", "fps=1,scale=1280:720",
            os.path.join(fps_dir, "fps_%04d.jpg")
        ]
        try:
            logger.info("Executing 1 FPS adaptive sampling sequence...")
            subprocess.run(fps_cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True)
        except Exception as e:
            logger.warning(f"1 FPS adaptive sampling crashed: {str(e)}")

        # Count exported files
        total_fps_frames = len(os.listdir(fps_dir)) if os.path.exists(fps_dir) else 0

        return {
            "keyframe_directory": job_keyframe_dir,
            "anchored_keyframes": anchored_keyframes,
            "total_adaptive_frames": total_fps_frames
        }

    def extract_audio_tracks(self, video_path: str, file_hash: str, has_audio: bool) -> Dict[str, Any]:
        """
        Extract dual parallel audio tracks:
        1. 16 kHz Mono PCM WAV (ASR / Whisper optimized)
        2. 44.1 kHz Stereo PCM WAV (Music / Audio analytics optimized)
        """
        job_audio_dir = os.path.join(self.audio_root, file_hash)
        os.makedirs(job_audio_dir, exist_ok=True)
        
        mono_path = os.path.join(job_audio_dir, "audio_16k_mono.wav")
        stereo_path = os.path.join(job_audio_dir, "audio_44k_stereo.wav")
        
        if not has_audio:
            logger.info("Skipping audio extraction: Source media contains no audio track.")
            return {
                "audio_directory": job_audio_dir,
                "has_audio": False,
                "mono_16k_path": None,
                "stereo_44k_path": None
            }

        logger.info(f"Extracting parallel audio tracks inside: {job_audio_dir}")
        
        # 1. Mono WAV 16kHz
        cmd_mono = [
            "ffmpeg", "-y",
            "-i", video_path,
            "-vn",
            "-acodec", "pcm_s16le",
            "-ac", "1",
            "-ar", "16000",
            mono_path
        ]
        
        # 2. Stereo WAV 44.1kHz
        cmd_stereo = [
            "ffmpeg", "-y",
            "-i", video_path,
            "-vn",
            "-acodec", "pcm_s16le",
            "-ac", "2",
            "-ar", "44100",
            stereo_path
        ]

        try:
            logger.info("Running parallel mono audio extraction...")
            subprocess.run(cmd_mono, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True)
            logger.info("Running parallel stereo audio extraction...")
            subprocess.run(cmd_stereo, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True)
            
            return {
                "audio_directory": job_audio_dir,
                "has_audio": True,
                "mono_16k_path": mono_path,
                "stereo_44k_path": stereo_path
            }
        except Exception as e:
            logger.error(f"Failed audio stream extraction: {str(e)}")
            raise RuntimeError(f"Failed audio tracks extraction: {str(e)}")
