import React from 'react';
import { Activity, Server, Cpu, Clock } from 'lucide-react';

interface SystemHealth {
  status: string;
  python_version: string;
  platform: string;
  memory_usage_mb: number | string;
  api_version: string;
}

interface PipelineStats {
  pipeline: {
    status: string;
    active_models: string[];
    uptime_seconds: number;
    processed_videos: number;
    total_duration_minutes: number;
    scene_detection_accuracy: number;
  };
  system_metrics: {
    average_latency_ms: number;
    queue_size: number;
    gpu_usage: string;
  };
}

interface StatusCardProps {
  health: SystemHealth | null;
  stats: PipelineStats | null;
  latency: number | null;
  loading: boolean;
}

export const StatusCard: React.FC<StatusCardProps> = ({ health, stats, latency, loading }) => {
  const isOnline = health && health.status === 'online';

  const formatUptime = (seconds: number | undefined) => {
    if (!seconds) return '0s';
    if (seconds < 60) return `${seconds.toFixed(0)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="dashboard-grid">
      {/* API Connectivity Status */}
      <div className="glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ padding: '8px', background: 'rgba(255,255,255,0.03)', borderRadius: '10px' }}>
              <Server size={20} color={isOnline ? '#00e5ff' : '#ff3b30'} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600 }}>Backend Connection</h3>
              <p style={{ fontSize: '0.8rem' }}>FastAPI Gateway Status</p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className={`pulse-indicator ${isOnline ? 'active' : 'offline'}`}></span>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: isOnline ? '#27c93f' : '#ff3b30' }}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Gateway URL</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: '#8a4bfa' }}>http://localhost:8000</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>API Version</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{health?.api_version || 'N/A'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.25rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Ping Response</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: isOnline ? '#00e5ff' : '#ff3b30' }}>
              {loading ? 'Measuring...' : latency !== null ? `${latency} ms` : '∞'}
            </span>
          </div>
        </div>
      </div>

      {/* Host / System Metrics */}
      <div className="glass-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <div style={{ padding: '8px', background: 'rgba(255,255,255,0.03)', borderRadius: '10px' }}>
            <Cpu size={20} color="#8a4bfa" />
          </div>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600 }}>System Telemetry</h3>
            <p style={{ fontSize: '0.8rem' }}>Runtime & Resources</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Python Context</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>v{health?.python_version || 'N/A'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Server Platform</span>
            <span style={{ fontSize: '0.9rem', textTransform: 'capitalize', fontWeight: 500 }}>{health?.platform || 'N/A'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.25rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Memory Footprint</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>
              {health?.memory_usage_mb && typeof health.memory_usage_mb === 'number' 
                ? `${health.memory_usage_mb} MB` 
                : health?.memory_usage_mb || 'N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* Pipeline Analytics Stats */}
      <div className="glass-card" style={{ gridColumn: 'span 1' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ padding: '8px', background: 'rgba(255,255,255,0.03)', borderRadius: '10px' }}>
              <Activity size={20} color="#ff007f" />
            </div>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600 }}>Drama Pipeline</h3>
              <p style={{ fontSize: '0.8rem' }}>Inference & Stats</p>
            </div>
          </div>
          <span style={{ 
            fontSize: '0.75rem', 
            fontWeight: 700, 
            padding: '4px 10px', 
            borderRadius: '20px', 
            background: isOnline ? 'rgba(39, 201, 63, 0.1)' : 'rgba(255, 59, 48, 0.1)',
            color: isOnline ? '#27c93f' : '#ff3b30'
          }}>
            {stats?.pipeline.status.toUpperCase() || 'INACTIVE'}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Inference Engine Accuracy</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#27c93f' }}>
              {stats?.pipeline.scene_detection_accuracy ? `${(stats.pipeline.scene_detection_accuracy * 100).toFixed(1)}%` : 'N/A'}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>Uptime Counter</span>
            <span style={{ fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <Clock size={14} style={{ color: 'hsl(var(--text-muted))' }} />
              {formatUptime(stats?.pipeline.uptime_seconds)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.25rem' }}>
            <span style={{ color: 'hsl(var(--text-muted))', fontSize: '0.9rem' }}>GPU Overhead</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#8a4bfa' }}>{stats?.system_metrics.gpu_usage || 'N/A'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
