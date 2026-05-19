import React, { useState } from 'react';
import { Send, Terminal as TerminalIcon, Sparkles } from 'lucide-react';

interface ApiPlaygroundProps {
  isOnline: boolean;
}

export const ApiPlayground: React.FC<ApiPlaygroundProps> = ({ isOnline }) => {
  const [message, setMessage] = useState<string>('Analyzing action-packed climax scene!');
  const [intensity, setIntensity] = useState<number>(0.85);
  const [clientName, setClientName] = useState<string>('Vite Dashboard');
  
  const [loading, setLoading] = useState<boolean>(false);
  const [requestLog, setRequestLog] = useState<string | null>(null);
  const [responseLog, setResponseLog] = useState<string | null>(null);
  const [errorLog, setErrorLog] = useState<string | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setErrorLog('Cannot dispatch request: Backend service is offline.');
      return;
    }

    setLoading(true);
    setErrorLog(null);
    setResponseLog(null);

    const payload = {
      message,
      client_name: clientName,
      intensity: Number(intensity),
    };

    setRequestLog(JSON.stringify(payload, null, 2));

    const startTime = performance.now();

    try {
      const response = await fetch('http://localhost:8000/api/v1/echo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const endTime = performance.now();
      const duration = (endTime - startTime).toFixed(1);

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const data = await response.json();
      setResponseLog(JSON.stringify({
        ...data,
        "_meta": {
          "roundtrip_ms": `${duration}ms`,
          "http_status": response.status
        }
      }, null, 2));
    } catch (err: any) {
      setErrorLog(err.message || 'An unknown network error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem', marginTop: '2rem' }}>
      
      {/* Input Formulation Card */}
      <div className="glass-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div style={{ padding: '8px', background: 'rgba(255,255,255,0.03)', borderRadius: '10px' }}>
            <Sparkles size={20} color="#00e5ff" />
          </div>
          <div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>API Playground</h3>
            <p style={{ fontSize: '0.85rem' }}>Construct & POST JSON payload</p>
          </div>
        </div>

        <form onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="form-group">
            <label className="form-label">Client Identifier</label>
            <input 
              type="text" 
              className="form-input" 
              value={clientName} 
              onChange={(e) => setClientName(e.target.value)} 
              placeholder="e.g. Chrome Client"
              required 
            />
          </div>

          <div className="form-group">
            <label className="form-label">Climax Message / Content</label>
            <textarea 
              className="form-input" 
              rows={3} 
              style={{ resize: 'none', fontFamily: 'var(--font-sans)' }}
              value={message} 
              onChange={(e) => setMessage(e.target.value)} 
              placeholder="Type message to post..."
              required
            />
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Pipeline Intensity Weight</label>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: '#00e5ff', fontWeight: 600 }}>
                {intensity.toFixed(2)}
              </span>
            </div>
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.05"
              style={{ accentColor: 'hsl(var(--primary))', cursor: 'pointer', height: '6px', borderRadius: '3px' }}
              value={intensity} 
              onChange={(e) => setIntensity(parseFloat(e.target.value))} 
            />
          </div>

          <button 
            type="submit" 
            className="btn-primary" 
            style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem' }}
            disabled={loading || !isOnline}
          >
            {loading ? 'Transmitting...' : 'Send Request'}
            <Send size={16} />
          </button>
        </form>
      </div>

      {/* Terminal View Output Card */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ padding: '8px', background: 'rgba(255,255,255,0.03)', borderRadius: '10px' }}>
            <TerminalIcon size={20} color="#8a4bfa" />
          </div>
          <div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>Response Terminal</h3>
            <p style={{ fontSize: '0.85rem' }}>Live standard output logs</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', flexGrow: 1, minHeight: '320px' }}>
          
          {/* Request payload view */}
          {requestLog && (
            <div className="terminal-container" style={{ flexGrow: 0 }}>
              <div className="terminal-header">
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'hsl(var(--text-muted))', marginRight: 'auto' }}>OUTGOING PAYLOAD</span>
                <span className="terminal-dot red"></span>
                <span className="terminal-dot yellow"></span>
                <span className="terminal-dot green"></span>
              </div>
              <pre className="terminal-pre">{requestLog}</pre>
            </div>
          )}

          {/* Response payload / Error logs */}
          <div className="terminal-container" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
            <div className="terminal-header" style={{ marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'hsl(var(--text-muted))', marginRight: 'auto' }}>INCOMING RESPONSE</span>
              <span className="terminal-dot red"></span>
              <span className="terminal-dot yellow"></span>
              <span className="terminal-dot green"></span>
            </div>
            
            {loading ? (
              <div style={{ display: 'flex', flexGrow: 1, justifyContent: 'center', alignItems: 'center', color: 'hsl(var(--text-muted))', fontSize: '0.9rem', gap: '0.5rem' }}>
                <div className="pulse-indicator active" style={{ backgroundColor: '#8a4bfa' }}></div>
                <span>Waiting for response from FastAPI...</span>
              </div>
            ) : errorLog ? (
              <pre className="terminal-pre" style={{ color: '#ff3b30', whiteSpace: 'pre-wrap' }}>{`Error: ${errorLog}`}</pre>
            ) : responseLog ? (
              <pre className="terminal-pre" style={{ color: '#68efad', flexGrow: 1 }}>{responseLog}</pre>
            ) : (
              <div style={{ display: 'flex', flexGrow: 1, justifyContent: 'center', alignItems: 'center', color: 'rgba(255, 255, 255, 0.15)', fontSize: '0.85rem', textAlign: 'center', flexDirection: 'column', gap: '0.5rem' }}>
                <TerminalIcon size={32} strokeWidth={1} />
                <span>Submit the form to dispatch an API call and print response metrics here</span>
              </div>
            )}
          </div>

        </div>
      </div>

    </div>
  );
};
