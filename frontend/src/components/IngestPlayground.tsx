import React, { useState, useEffect } from 'react';
import { UploadCloud, FileText, CheckCircle2, AlertTriangle, Play } from 'lucide-react';

interface IngestPlaygroundProps {
  isOnline: boolean;
  onIngestSuccess: () => void;
}

export const IngestPlayground: React.FC<IngestPlaygroundProps> = ({ isOnline, onIngestSuccess }) => {
  const [videoPath, setVideoPath] = useState<string>('backend/storage/uploads/sample_movie.mp4');
  const [title, setTitle] = useState<string>('The Great Drama');
  const [genre, setGenre] = useState<string>('Action/Thriller');
  const [language, setLanguage] = useState<string>('Hindi');
  const [cast, setCast] = useState<string>('Actor A, Actress B');
  const [ottId, setOttId] = useState<string>('OTT-90823');

  const [loading, setLoading] = useState<boolean>(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [jobData, setJobData] = useState<any>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  // Submit ingestion request to FastAPI
  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setError('Ecosystem offline: Cannot connect to FastAPI API.');
      return;
    }

    setLoading(true);
    setError(null);
    setJobData(null);
    setLogs(['Initiating pipeline connection...']);
    setProgress(0);

    const payload = {
      video_path: videoPath,
      title: title || undefined,
      genre: genre || undefined,
      language: language || undefined,
      cast: cast ? cast.split(',').map(c => c.trim()) : [],
      ott_ids: ottId ? { "primary": ottId } : {}
    };

    try {
      const response = await fetch('http://localhost:8000/api/v1/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || 'Failed to submit ingestion job.');
      }

      const data = await response.json();
      setActiveJobId(data.job_id);
      setLogs(prev => [...prev, `Ingestion queued! Assigned Job ID: ${data.job_id}`]);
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
        if (!response.ok) throw new Error('Failed to retrieve job status.');

        const data = await response.json();
        setJobData(data);
        setLogs(data.logs || []);
        setProgress(data.progress || 0);

        if (data.status === 'completed') {
          clearInterval(pollInterval);
          setLoading(false);
          setActiveJobId(null);
          onIngestSuccess(); // Trigger metrics reload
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
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem', marginTop: '2.5rem' }}>
      
      {/* Ingestion Input Form Card */}
      <div className="glass-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div style={{ padding: '8px', background: 'rgba(0, 229, 255, 0.1)', borderRadius: '10px' }}>
            <UploadCloud size={20} color="#00e5ff" />
          </div>
          <div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Stage 1: Content Ingestion</h3>
            <p style={{ fontSize: '0.85rem' }}>Acquire, validate & normalize media assets</p>
          </div>
        </div>

        <form onSubmit={handleIngestSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          <div className="form-group">
            <label className="form-label">Video Path / HLS URL</label>
            <input 
              type="text" 
              className="form-input" 
              value={videoPath} 
              onChange={(e) => setVideoPath(e.target.value)} 
              placeholder="e.g. backend/storage/uploads/video.mp4"
              required 
              disabled={loading}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Production Title</label>
              <input 
                type="text" 
                className="form-input" 
                value={title} 
                onChange={(e) => setTitle(e.target.value)} 
                disabled={loading}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Genre</label>
              <input 
                type="text" 
                className="form-input" 
                value={genre} 
                onChange={(e) => setGenre(e.target.value)} 
                disabled={loading}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Primary Language</label>
              <input 
                type="text" 
                className="form-input" 
                value={language} 
                onChange={(e) => setLanguage(e.target.value)} 
                disabled={loading}
              />
            </div>
            <div className="form-group">
              <label className="form-label">OTT Identifier</label>
              <input 
                type="text" 
                className="form-input" 
                value={ottId} 
                onChange={(e) => setOttId(e.target.value)} 
                placeholder="e.g. OTT-12"
                disabled={loading}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Star Cast (Comma-separated)</label>
            <input 
              type="text" 
              className="form-input" 
              value={cast} 
              onChange={(e) => setCast(e.target.value)} 
              placeholder="Actor Name, Actress Name"
              disabled={loading}
            />
          </div>

          <button 
            type="submit" 
            className="btn-primary" 
            style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem', background: 'linear-gradient(135deg, #00e5ff 0%, #00a8cc 100%)', boxShadow: '0 4px 14px 0 rgba(0, 229, 255, 0.25)' }}
            disabled={loading || !isOnline}
          >
            {loading ? 'Processing Ingestion...' : 'Ingest Media Assets'}
            <Play size={15} />
          </button>
        </form>
      </div>

      {/* Progress & Log Monitor Terminal */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ padding: '8px', background: 'rgba(138, 75, 250, 0.1)', borderRadius: '10px' }}>
              <FileText size={20} color="#8a4bfa" />
            </div>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Telemetry Monitor</h3>
              <p style={{ fontSize: '0.85rem' }}>Stage 1 background job outputs</p>
            </div>
          </div>
          
          {jobData && (
            <span style={{ 
              fontSize: '0.75rem', 
              fontWeight: 700, 
              padding: '4px 10px', 
              borderRadius: '20px', 
              background: jobData.status === 'completed' ? 'rgba(39, 201, 63, 0.1)' : 'rgba(138, 75, 250, 0.15)',
              color: jobData.status === 'completed' ? '#27c93f' : '#8a4bfa'
            }}>
              {jobData.status.toUpperCase()}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', flexGrow: 1 }}>
          
          {/* Progress bar */}
          {(loading || jobData) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                <span style={{ color: 'hsl(var(--text-muted))' }}>Transcoding Canonical Mezzanine (H.264/AAC 1080p)...</span>
                <span style={{ fontWeight: 700, color: '#00e5ff' }}>{progress.toFixed(1)}%</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ 
                  width: `${progress}%`, 
                  height: '100%', 
                  background: 'linear-gradient(90deg, #8a4bfa 0%, #00e5ff 100%)', 
                  borderRadius: '4px',
                  transition: 'width 0.3s ease'
                }}></div>
              </div>
            </div>
          )}

          {/* Logs terminal */}
          <div className="terminal-container" style={{ flexGrow: 1, minHeight: '260px', display: 'flex', flexDirection: 'column' }}>
            <div className="terminal-header" style={{ marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'hsl(var(--text-muted))', marginRight: 'auto' }}>PIPELINE LOG TRACE</span>
              <span className="terminal-dot red"></span>
              <span className="terminal-dot yellow"></span>
              <span className="terminal-dot green"></span>
            </div>

            {error ? (
              <div style={{ color: '#ff3b30', fontSize: '0.85rem', display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginTop: '0.5rem' }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)' }}>{error}</pre>
              </div>
            ) : logs.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', overflowY: 'auto', flexGrow: 1 }}>
                {logs.map((log, idx) => (
                  <div key={idx} style={{ color: '#a6accd', fontSize: '0.85rem', lineHeight: 1.4 }}>
                    <span style={{ color: 'rgba(255,255,255,0.15)', marginRight: '0.5rem' }}>[{idx + 1}]</span>
                    {log}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexGrow: 1, justifyContent: 'center', alignItems: 'center', color: 'rgba(255, 255, 255, 0.12)', fontSize: '0.85rem', textAlign: 'center', flexDirection: 'column', gap: '0.5rem' }}>
                <UploadCloud size={32} strokeWidth={1} />
                <span>Specify the media assets path and click ingest to initiate analysis logs</span>
              </div>
            )}
          </div>

          {/* Collapsible extracted telemetry if complete */}
          {jobData && jobData.status === 'completed' && jobData.metadata && (
            <div className="glass-card" style={{ padding: '1rem', background: 'rgba(39, 201, 63, 0.03)', borderColor: 'rgba(39, 201, 63, 0.2)', borderRadius: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <CheckCircle2 size={16} color="#27c93f" />
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#27c93f' }}>Asset Normalized Successfully</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem 1rem', fontSize: '0.8rem' }}>
                <div><span style={{ color: 'hsl(var(--text-muted))' }}>Resolution:</span> <strong style={{ color: '#fff' }}>{jobData.metadata.resolution}</strong></div>
                <div><span style={{ color: 'hsl(var(--text-muted))' }}>Duration:</span> <strong style={{ color: '#fff' }}>{jobData.metadata.runtime_seconds.toFixed(1)}s</strong></div>
                <div><span style={{ color: 'hsl(var(--text-muted))' }}>Codec:</span> <strong style={{ color: '#fff' }}>{jobData.metadata.codec_video} / {jobData.metadata.codec_audio}</strong></div>
                <div><span style={{ color: 'hsl(var(--text-muted))' }}>Bitrate:</span> <strong style={{ color: '#fff' }}>{jobData.metadata.bitrate_kbps} kbps</strong></div>
              </div>
            </div>
          )}

        </div>
      </div>

    </div>
  );
};
