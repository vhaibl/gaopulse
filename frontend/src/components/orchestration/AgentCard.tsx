'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { orchestrationApi } from '@/lib/orchestration-api';
import './AgentCard.css';

export interface AgentCardProps {
  id: string;
  role: string;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'offline';
  current_task_id: string | null;
  current_task_name?: string | null;
  tokens_consumed: number;
  cost_usd: number;
  started_at: string;
  last_heartbeat: string;
  last_activity_at?: string;
  created_at?: string;
  output_preview?: string | null;
  onViewDetails?: (id: string) => void;
  onKill?: (id: string) => void;
}

export default function AgentCard({
  id,
  role,
  status,
  current_task_id,
  current_task_name,
  tokens_consumed,
  cost_usd,
  started_at,
  last_heartbeat,
  output_preview,
  onViewDetails,
  onKill,
}: AgentCardProps) {
  const [elapsedTime, setElapsedTime] = useState<string>('0s');
  const [isHeartbeatActive, setIsHeartbeatActive] = useState<boolean>(false);
  const [isKilling, setIsKilling] = useState<boolean>(false);

  // Update elapsed time every second
  useEffect(() => {
    const updateElapsed = () => {
      const now = Date.now();
      const start = new Date(started_at).getTime();
      const diffMs = now - start;

      const seconds = Math.floor(diffMs / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);

      if (days > 0) {
        setElapsedTime(`${days}d ${hours % 24}h`);
      } else if (hours > 0) {
        setElapsedTime(`${hours}h ${minutes % 60}m`);
      } else if (minutes > 0) {
        setElapsedTime(`${minutes}m ${seconds % 60}s`);
      } else {
        setElapsedTime(`${seconds}s`);
      }
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);

    return () => clearInterval(interval);
  }, [started_at]);

  // Check heartbeat status
  useEffect(() => {
    const checkHeartbeat = () => {
      const now = Date.now();
      const lastHb = new Date(last_heartbeat).getTime();
      const diffSeconds = (now - lastHb) / 1000;

      setIsHeartbeatActive(diffSeconds < 30);
    };

    checkHeartbeat();
    const interval = setInterval(checkHeartbeat, 1000);

    return () => clearInterval(interval);
  }, [last_heartbeat]);

  const handleKillAgent = async () => {
    if (!confirm(`Are you sure you want to kill agent ${id}?`)) {
      return;
    }

    setIsKilling(true);

    try {
      await orchestrationApi.agents.kill(id);
      onKill?.(id);
    } catch (error) {
      console.error('Failed to kill agent:', error);
      alert(error instanceof Error ? error.message : 'Failed to kill agent');
    } finally {
      setIsKilling(false);
    }
  };

  const getStatusColor = (status: AgentCardProps['status']): string => {
    switch (status) {
      case 'idle':
        return 'blue';
      case 'running':
        return 'yellow';
      case 'completed':
        return 'green';
      case 'failed':
        return 'red';
      case 'offline':
        return 'gray';
      default:
        return 'gray';
    }
  };

  const formatTokens = (tokens: number): string => {
    if (tokens >= 1000000) {
      return `${(tokens / 1000000).toFixed(2)}M`;
    } else if (tokens >= 1000) {
      return `${(tokens / 1000).toFixed(2)}K`;
    }
    return tokens.toString();
  };

  const formatCost = (cost: number): string => {
    return `$${cost.toFixed(4)}`;
  };

  const statusColor = getStatusColor(status);

  return (
    <div className="agent-card">
      <div className="agent-card-header">
        <div className="agent-info">
          <div className="agent-id-row">
            <span className="agent-id">{id}</span>
            <div
              className={`heartbeat-indicator ${isHeartbeatActive ? 'active' : 'inactive'}`}
              title={isHeartbeatActive ? 'Active' : 'No recent heartbeat'}
            />
          </div>
          <h3 className="agent-role">{role}</h3>
        </div>
        <div className={`status-badge status-${statusColor}`}>
          {status}
        </div>
      </div>

      <div className="agent-stats">
        <div className="stat-item">
          <span className="stat-label">Elapsed</span>
          <span className="stat-value">{elapsedTime}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Tokens</span>
          <span className="stat-value">{formatTokens(tokens_consumed)}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Cost</span>
          <span className="stat-value">{formatCost(cost_usd)}</span>
        </div>
      </div>

      {current_task_id && (
        <div className="current-task">
          <span className="task-label">Current Task:</span>
          <Link
            href={`/orchestration/tasks/${current_task_id}`}
            className="task-link"
          >
            {current_task_name || current_task_id}
          </Link>
        </div>
      )}

      {output_preview && (
        <div className="output-preview">
          <span className="output-label">Output Preview:</span>
          <pre className="output-text">{output_preview}</pre>
        </div>
      )}

      <div className="agent-actions">
        {onViewDetails ? (
          <button
            onClick={() => onViewDetails(id)}
            className="action-button action-primary"
          >
            View Details
          </button>
        ) : (
          <Link
            href={`/orchestration/agents/${id}`}
            className="action-button action-primary"
          >
            View Details
          </Link>
        )}
        <button
          onClick={handleKillAgent}
          className="action-button action-danger"
          disabled={isKilling || status === 'completed' || status === 'failed' || status === 'offline'}
        >
          {isKilling ? 'Killing...' : 'Kill Agent'}
        </button>
      </div>
    </div>
  );
}
