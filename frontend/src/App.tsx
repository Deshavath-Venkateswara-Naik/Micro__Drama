import { useState, useEffect } from 'react';
import { Play, CheckCircle2, AlertTriangle, Cpu, Upload, Folder, Image, Music, Layers, Clock } from 'lucide-react';

function App() {
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [ingestMode, setIngestMode] = useState<'path' | 'upload'>('path');
  
  // Path Mode State
  const [videoPath, setVideoPath] = useState<string>('backend/storage/uploads/sample_movie.mp4');
  
  // Upload Mode State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<any>(null);
  const [scenes, setScenes] = useState<any[]>([]);
  const [keyframes, setKeyframes] = useState<any>(null);
  const [audio, setAudio] = useState<any>(null);
  const [fileHash, setFileHash] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Background health poll to confirm API status
  const checkHealth = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/v1/health');
      if (res.ok) {
        setIsOnline(true);
      } else {
        setIsOnline(false);
      }
    } catch {
      setIsOnline(false);
    }
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setError(null);
    }
  };

  // Submit ingestion request to FastAPI
  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setError('Cannot connect to backend: FastAPI server is offline.');
      return;
    }

    setLoading(true);
    setError(null);
    setMetadata(null);
    setScenes([]);
    setKeyframes(null);
    setAudio(null);
    setFileHash('');
    setProgress(0);

    let targetPath = '';

    // Handle video file upload first if in upload mode
    if (ingestMode === 'upload') {
      if (!selectedFile) {
        setError('Please select a video file to upload.');
        setLoading(false);
        return;
      }
      
      setLogs(['Uploading file to FastAPI server...', `File: ${selectedFile.name} (${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)`]);
      setUploadProgress('Uploading...');

      const formData = new FormData();
      formData.append('file', selectedFile);

      try {
        const uploadRes = await fetch('http://localhost:8000/api/v1/upload', {
          method: 'POST',
          body: formData,
        });

        if (!uploadRes.ok) {
          const errData = await uploadRes.json();
          throw new Error(errData.detail || 'File upload failed.');
        }

        const uploadData = await uploadRes.json();
        targetPath = uploadData.file_path;
        setUploadProgress(null);
        setLogs(prev => [...prev, 'Upload complete!', `Saved server file path: ${targetPath}`]);
      } catch (err: any) {
        setError(`Upload Failed: ${err.message}`);
        setUploadProgress(null);
        setLoading(false);
        return;
      }
    } else {
      targetPath = videoPath;
      setLogs(['Initiating pipeline connection...']);
    }

    // Trigger Stage 1 Ingest on targetPath (which chains automatically to Stage 2)
    try {
      const response = await fetch('http://localhost:8000/api/v1/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ video_path: targetPath }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || 'Failed to trigger ingestion.');
      }

      const data = await response.json();
      setActiveJobId(data.job_id);
      setLogs(prev => [...prev, `Ingestion task spawned successfully! Job ID: ${data.job_id}`]);
    } catch (err: any) {
      setError(err.message || 'Failed connecting to API.');
      setLoading(false);
    }
  };

  // Poll Ingestion Job Status
  useEffect(() => {
    if (!activeJobId) return;

    let pollInterval = setInterval(async () => {
      try {
        const response = await fetch(`http://localhost:8000/api/v1/ingest/status/${activeJobId}`);
        if (!response.ok) throw new Error('Telemetry connection interrupted.');

        const data = await response.json();
        setLogs(data.logs || []);
        setProgress(data.progress || 0);

        if (data.status === 'completed') {
          clearInterval(pollInterval);
          setMetadata(data.metadata);
          setScenes(data.scenes || []);
          setKeyframes(data.keyframes || null);
          setAudio(data.audio || null);
          setFileHash(data.metadata?.hash || '');
          setLoading(false);
          setActiveJobId(null);
        } else if (data.status === 'failed') {
          clearInterval(pollInterval);
          setError(data.error || 'Ingestion task aborted.');
          setLoading(false);
          setActiveJobId(null);
        }
      } catch (err: any) {
        clearInterval(pollInterval);
        setError(err.message || 'Telemetry connection broken.');
        setLoading(false);
        setActiveJobId(null);
      }
    }, 1000);

    return () => clearInterval(pollInterval);
  }, [activeJobId]);

  return (
    <div className="app-container" style={{ maxWidth: '900px' }}>
      
      {/* Cosmic Header */}
      <header className="glass-card" style={{ marginBottom: '2rem', padding: '1.5rem 2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 className="shimmer-text" style={{ fontSize: '1.8rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
              Micro-Drama AI Pipeline
            </h1>
            <p style={{ marginTop: '0.2rem', fontSize: '0.9rem' }}>
              Multimodal Ingestion & Preprocessing (Stages 1 & 2)
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className={`pulse-indicator ${isOnline ? 'active' : 'offline'}`}></span>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: isOnline ? '#27c93f' : '#ff3b30' }}>
              {isOnline ? 'GATEWAY ONLINE' : 'GATEWAY OFFLINE'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Form Box */}
      <main style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Segmented Mode Selector */}
          <div style={{ 
            display: 'flex', 
            background: 'rgba(255,255,255,0.03)', 
            padding: '4px', 
            borderRadius: '10px', 
            border: '1px solid rgba(255,255,255,0.05)' 
          }}>
            <button 
              onClick={() => { if (!loading) setIngestMode('path'); }}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: '8px',
                border: 'none',
                background: ingestMode === 'path' ? 'linear-gradient(135deg, rgba(0, 229, 255, 0.15) 0%, rgba(138, 75, 250, 0.15) 100%)' : 'transparent',
                color: ingestMode === 'path' ? '#fff' : 'hsl(var(--text-muted))',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s ease',
                borderWidth: '1px',
                borderStyle: ingestMode === 'path' ? 'solid' : 'none',
                borderColor: ingestMode === 'path' ? 'rgba(0, 229, 255, 0.3)' : 'transparent'
              }}
              disabled={loading}
            >
              <Folder size={16} color={ingestMode === 'path' ? '#00e5ff' : 'currentColor'} />
              Local Server Path
            </button>
            <button 
              onClick={() => { if (!loading) setIngestMode('upload'); }}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: '8px',
                border: 'none',
                background: ingestMode === 'upload' ? 'linear-gradient(135deg, rgba(0, 229, 255, 0.15) 0%, rgba(138, 75, 250, 0.15) 100%)' : 'transparent',
                color: ingestMode === 'upload' ? '#fff' : 'hsl(var(--text-muted))',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s ease',
                borderWidth: '1px',
                borderStyle: ingestMode === 'upload' ? 'solid' : 'none',
                borderColor: ingestMode === 'upload' ? 'rgba(0, 229, 255, 0.3)' : 'transparent'
              }}
              disabled={loading}
            >
              <Upload size={16} color={ingestMode === 'upload' ? '#00e5ff' : 'currentColor'} />
              Upload Video File
            </button>
          </div>

          <form onSubmit={handleIngest} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            
            {ingestMode === 'path' ? (
              /* Local Server Path Mode */
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                  Server Video File Path or Stream URL (MP4, MOV, MKV, MXF, HLS)
                </label>
                <input 
                  type="text" 
                  className="form-input" 
                  value={videoPath} 
                  onChange={(e) => setVideoPath(e.target.value)} 
                  placeholder="e.g. backend/storage/uploads/sample.mp4"
                  style={{ padding: '0.85rem 1.1rem', fontSize: '1rem' }}
                  required 
                  disabled={loading}
                />
              </div>
            ) : (
              /* Browser File Upload Mode */
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                  Select Video File from Local Disk
                </label>
                <div style={{
                  border: '2px dashed rgba(255,255,255,0.08)',
                  borderRadius: '12px',
                  padding: '2rem 1.5rem',
                  textAlign: 'center',
                  background: 'rgba(255,255,255,0.01)',
                  position: 'relative',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.75rem',
                  transition: 'border-color 0.2s ease'
                }}
                onMouseOver={(e) => { if (!loading) e.currentTarget.style.borderColor = 'rgba(0, 229, 255, 0.3)'; }}
                onMouseOut={(e) => { if (!loading) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }}
                >
                  <input 
                    type="file" 
                    accept="video/*" 
                    onChange={handleFileChange} 
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      opacity: 0,
                      cursor: loading ? 'not-allowed' : 'pointer'
                    }}
                    required={ingestMode === 'upload'}
                    disabled={loading}
                  />
                  <div style={{ 
                    padding: '12px', 
                    background: 'rgba(0, 229, 255, 0.08)', 
                    borderRadius: '50px',
                    color: '#00e5ff'
                  }}>
                    <Upload size={24} />
                  </div>
                  {selectedFile ? (
                    <div>
                      <strong style={{ color: '#fff', fontSize: '0.95rem' }}>{selectedFile.name}</strong>
                      <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', marginTop: '0.2rem' }}>
                        Size: {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  ) : (
                    <div>
                      <strong style={{ color: '#a6accd', fontSize: '0.9rem' }}>Click here to browse local videos</strong>
                      <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.2)', marginTop: '0.25rem' }}>
                        Supports MP4, MOV, MKV, MXF up to 500MB
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
            
            <button 
              type="submit" 
              className="btn-primary" 
              style={{ 
                width: '100%', 
                justifyContent: 'center', 
                padding: '0.9rem',
                fontSize: '1rem',
                background: 'linear-gradient(135deg, #00e5ff 0%, #8a4bfa 100%)',
                boxShadow: '0 4px 14px 0 rgba(138, 75, 250, 0.3)'
              }}
              disabled={loading || !isOnline}
            >
              {loading 
                ? (uploadProgress ? 'Uploading Media Binary...' : 'Processing Pipeline (Ingestion + Preprocessing)...') 
                : 'Ingest & Process Video'
              }
              <Play size={16} />
            </button>
          </form>
        </div>

        {/* Telemetry Progress & Live log console */}
        {(loading || logs.length > 0 || error) && (
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Cpu size={18} color="#8a4bfa" />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Processing Telemetry</h3>
            </div>

            {/* Live Progress Bar */}
            {loading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                  <span style={{ color: 'hsl(var(--text-muted))' }}>
                    {uploadProgress 
                      ? 'Uploading media binary to server...' 
                      : (progress <= 50.0 
                          ? 'Stage 1: Normalizing video to H.264/AAC 1080p Mezzanine...' 
                          : 'Stage 2: Preprocessing Scene limits, 720p Keyframes & WAV tracks...')
                    }
                  </span>
                  <span style={{ fontWeight: 700, color: '#00e5ff' }}>
                    {uploadProgress ? 'UPLOADING' : `${progress.toFixed(1)}%`}
                  </span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ 
                    width: uploadProgress ? '100%' : `${progress}%`, 
                    height: '100%', 
                    background: uploadProgress 
                      ? 'linear-gradient(90deg, #00e5ff 0%, rgba(0, 229, 255, 0.2) 100%)'
                      : 'linear-gradient(90deg, #8a4bfa 0%, #00e5ff 100%)',
                    animation: uploadProgress ? 'pulse 1.5s infinite alternate' : 'none',
                    transition: 'width 0.2s ease'
                  }}></div>
                </div>
              </div>
            )}

            {/* Terminal Logs */}
            <div className="terminal-container" style={{ minHeight: '220px', maxHeight: '350px', overflowY: 'auto' }}>
              <div className="terminal-header" style={{ marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'hsl(var(--text-muted))', marginRight: 'auto' }}>STDERR CONSOLE</span>
                <span className="terminal-dot red"></span>
                <span className="terminal-dot yellow"></span>
                <span className="terminal-dot green"></span>
              </div>

              {error ? (
                <div style={{ color: '#ff3b30', fontSize: '0.85rem', display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)' }}>Error: {error}</pre>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  {logs.map((log, idx) => (
                    <div key={idx} style={{ color: '#a6accd', fontSize: '0.85rem', lineHeight: 1.4 }}>
                      <span style={{ color: 'rgba(255,255,255,0.12)', marginRight: '0.5rem' }}>[{idx + 1}]</span>
                      {log}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Complete output mezzanine telemetry card */}
            {metadata && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginTop: '0.5rem' }}>
                
                {/* 1. Success Banner & Metadata Grid */}
                <div className="glass-card" style={{ padding: '1.25rem', background: 'rgba(39, 201, 63, 0.03)', borderColor: 'rgba(39, 201, 63, 0.2)', borderRadius: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                    <CheckCircle2 size={18} color="#27c93f" />
                    <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#27c93f' }}>Ingestion & Preprocessing Completed</span>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
                      <span style={{ color: 'hsl(var(--text-muted))' }}>Canonical Mezzanine format</span>
                      <strong style={{ color: '#00e5ff' }}>H.264 Video / AAC Audio (1080p)</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
                      <span style={{ color: 'hsl(var(--text-muted))' }}>Integrity Hash (SHA-256)</span>
                      <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{metadata.hash}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
                      <span style={{ color: 'hsl(var(--text-muted))' }}>Duration Time</span>
                      <strong>{metadata.runtime_seconds.toFixed(2)} seconds</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
                      <span style={{ color: 'hsl(var(--text-muted))' }}>Resolution / Framerate</span>
                      <strong>{metadata.resolution} @ {metadata.fps} FPS</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'hsl(var(--text-muted))' }}>Ingested File Size</span>
                      <strong>{metadata.file_size_mb} MB</strong>
                    </div>
                  </div>
                </div>

                {/* 2. Keyframe Strip horizontal gallery */}
                {keyframes?.anchored_keyframes?.length > 0 && (
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                      <Image size={18} color="#00e5ff" />
                      <h4 style={{ fontSize: '1rem', fontWeight: 700 }}>720p Scene Keyframes</h4>
                    </div>

                    <div style={{ 
                      display: 'flex', 
                      gap: '1rem', 
                      overflowX: 'auto', 
                      paddingBottom: '0.5rem',
                      scrollbarWidth: 'thin',
                      scrollbarColor: 'rgba(255,255,255,0.1) transparent'
                    }}>
                      {keyframes.anchored_keyframes.map((kf: any, i: number) => {
                        const imgUrl = `http://localhost:8000/static/keyframes/${fileHash}/${kf.filename}`;
                        return (
                          <div key={i} style={{ 
                            flexShrink: 0, 
                            width: '160px', 
                            background: 'rgba(255,255,255,0.02)',
                            border: '1px solid rgba(255,255,255,0.06)',
                            borderRadius: '8px',
                            overflow: 'hidden',
                            display: 'flex',
                            flexDirection: 'column'
                          }}>
                            <div style={{ width: '160px', height: '90px', background: '#000', overflow: 'hidden', position: 'relative' }}>
                              <img 
                                src={imgUrl} 
                                alt={`Scene ${kf.scene_id}`} 
                                style={{ 
                                  width: '100%', 
                                  height: '100%', 
                                  objectFit: 'cover',
                                  transition: 'transform 0.2s ease'
                                }}
                                onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
                                onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
                                onError={(e) => {
                                  // Fallback in case of static asset path mismatch
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            </div>
                            <div style={{ padding: '6px 8px', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <strong style={{ color: '#fff' }}>Scene #{kf.scene_id}</strong>
                              <span style={{ color: 'hsl(var(--text-muted))' }}>At {kf.timestamp.toFixed(2)}s</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. Audio separations details */}
                {audio && (
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                      <Music size={18} color="#8a4bfa" />
                      <h4 style={{ fontSize: '1rem', fontWeight: 700 }}>Separated Parallel Audio Channels</h4>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.8rem' }}>
                      <div style={{ 
                        background: 'rgba(255,255,255,0.01)', 
                        border: '1px solid rgba(255,255,255,0.04)', 
                        borderRadius: '8px', 
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ color: '#00e5ff' }}>🎤 Speech Channel (ASR Optimized)</strong>
                          <span style={{ fontSize: '0.7rem', background: 'rgba(0, 229, 255, 0.1)', color: '#00e5ff', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>16 kHz Mono PCM</span>
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'hsl(var(--text-muted))', wordBreak: 'break-all' }}>
                          {audio.mono_16k_path || 'Not extracted'}
                        </span>
                      </div>

                      <div style={{ 
                        background: 'rgba(255,255,255,0.01)', 
                        border: '1px solid rgba(255,255,255,0.04)', 
                        borderRadius: '8px', 
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ color: '#8a4bfa' }}>🎵 Music Channel (Analytics Optimized)</strong>
                          <span style={{ fontSize: '0.7rem', background: 'rgba(138, 75, 250, 0.1)', color: '#8a4bfa', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>44.1 kHz Stereo PCM</span>
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'hsl(var(--text-muted))', wordBreak: 'break-all' }}>
                          {audio.stereo_44k_path || 'Not extracted'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. Scene Cuts Timeline list */}
                {scenes?.length > 0 && (
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                      <Layers size={18} color="#00e5ff" />
                      <h4 style={{ fontSize: '1rem', fontWeight: 700 }}>Content-Aware Scene Boundaries ({scenes.length})</h4>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
                      {scenes.map((scene: any) => (
                        <div key={scene.scene_id} style={{ 
                          background: 'rgba(255,255,255,0.02)', 
                          border: '1px solid rgba(255,255,255,0.05)', 
                          borderRadius: '8px', 
                          padding: '10px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ 
                              padding: '6px', 
                              background: 'rgba(0, 229, 255, 0.05)', 
                              borderRadius: '6px',
                              color: '#00e5ff'
                            }}>
                              <Clock size={14} />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <strong style={{ fontSize: '0.85rem', color: '#fff' }}>Scene #{scene.scene_id}</strong>
                              <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>
                                Duration: {(scene.end_time - scene.start_time).toFixed(2)}s
                              </span>
                            </div>
                          </div>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: '#00e5ff', fontWeight: 700 }}>
                            {scene.start_time.toFixed(2)}s - {scene.end_time.toFixed(2)}s
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            )}

          </div>
        )}

      </main>

      <footer style={{ marginTop: '4rem', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '1.5rem', textAlign: 'center' }}>
        <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>
          🎭 Micro-Drama Pipeline Ecosystem. Normalized downstream outputs.
        </p>
      </footer>

    </div>
  );
}

export default App;
