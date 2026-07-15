'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { orchestrationApi } from '@/lib/orchestration-api';
import { useTask } from '@/hooks/useTask';
import { getTaskStatusColor, getTaskStatusLabel, formatRelativeTime } from '@/lib/task-utils';
import './AgentDetailModal.css';

interface AgentDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  agentId: string | null;
  onKill?: (agentId: string) => void;
}

interface AgentMetrics {
  tasks_completed: number;
  tasks_failed: number;
  tokens_consumed: number;
  cost_usd: string;
}

export default function AgentDetailModal({
  isOpen,
  onClose,
  agentId,
  onKill,
}: AgentDetailModalProps) {
  const queryClient = useQueryClient();

  // Fetch agent details
  const { data: agent, isLoading: agentLoading } = useQuery({
    queryKey: ['orchestration-agent', agentId],
    queryFn: async () => {
      const response = await orchestrationApi.agents.get(agentId!);
      return response.agent;
    },
    enabled: isOpen && !!agentId,
  });

  // Fetch run history (last 10 runs)
  const { data: runs = [] } = useQuery({
    queryKey: ['orchestration-agent-runs', agentId],
    queryFn: async () => {
      const response = await orchestrationApi.runs.getByAgent(agentId!, 10);
      return response.runs;
    },
    enabled: isOpen && !!agentId,
  });

  // Fetch current task if agent has one assigned
  const currentTaskId = agent?.current_task_id;
  const { data: currentTask, isLoading: taskLoading } = useTask(
    currentTaskId || '',
    isOpen && !!currentTaskId
  );

  const killAgentMutation = useMutation({
    mutationFn: async (id: string) => {
      await orchestrationApi.agents.kill(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orchestration-agents'] });
      queryClient.invalidateQueries({ queryKey: ['orchestration-agent', agentId] });
      onKill?.(agentId!);
      onClose();
    },
  });

  const handleKillAgent = () => {
    if (!agentId) return;
    if (confirm(`Are you sure you want to kill agent ${agentId}?`)) {
      killAgentMutation.mutate(agentId);
    }
  };

  const formatTimestamp = (timestamp: string | null) => {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDuration = (startedAt: string | null, completedAt: string | null) => {
    if (!startedAt) return 'N/A';
    const start = new Date(startedAt).getTime();
    const end = completedAt ? new Date(completedAt).getTime() : Date.now();
    const diffSeconds = Math.floor((end - start) / 1000);

    if (diffSeconds < 60) return `${diffSeconds}s`;
    const minutes = Math.floor(diffSeconds / 60);
    if (minutes < 60) return `${minutes}m ${diffSeconds % 60}s`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'idle':
        return 'blue';
      case 'running':
        return 'yellow';
      case 'completed':
        return 'green';
      case 'failed':
        return 'red';
      default:
        return 'gray';
    }
  };

  if (!isOpen || !agentId) return null;

  const metrics: AgentMetrics = agent
    ? {
        tasks_completed: agent.tasks_completed || 0,
        tasks_failed: agent.tasks_failed || 0,
        tokens_consumed: agent.tokens_consumed || 0,
        cost_usd: agent.cost_usd || '0',
      }
    : {
        tasks_completed: 0,
        tasks_failed: 0,
        tokens_consumed: 0,
        cost_usd: '0',
      };

  return (
    <motion.div
      className="modal-backdrop"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      <motion.div
        className="modal-container modal-large"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Agent Details</h2>
            {agent && (
              <p className="agent-id-display">
                ID: <code>{agent.id}</code>
              </p>
            )}
          </div>
          <button
            className="modal-close-button"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          {agentLoading ? (
            <div className="loading-state">
              <div className="spinner large" />
              <p>Loading agent details...</p>
            </div>
          ) : agent ? (
            <>
              {/* Agent Metadata Table */}
              <section className="detail-section">
                <h3 className="section-title">Agent Information</h3>
                <table className="info-table">
                  <tbody>
                    <tr>
                      <td className="info-label">Role</td>
                      <td className="info-value">{agent.role}</td>
                    </tr>
                    <tr>
                      <td className="info-label">Status</td>
                      <td className="info-value">
                        <span className={`status-badge status-${getStatusColor(agent.status)}`}>
                          {agent.status}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="info-label">Model</td>
                      <td className="info-value">
                        <code>{agent.model || 'N/A'}</code>
                      </td>
                    </tr>
                    <tr>
                      <td className="info-label">Started At</td>
                      <td className="info-value">{formatTimestamp(agent.started_at)}</td>
                    </tr>
                    <tr>
                      <td className="info-label">Last Heartbeat</td>
                      <td className="info-value">{formatTimestamp(agent.last_heartbeat)}</td>
                    </tr>
                    <tr>
                      <td className="info-label">Tokens Consumed</td>
                      <td className="info-value">{agent.tokens_consumed.toLocaleString()}</td>
                    </tr>
                    <tr>
                      <td className="info-label">Total Cost</td>
                      <td className="info-value">${parseFloat(agent.cost_usd).toFixed(4)}</td>
                    </tr>
                  </tbody>
                </table>
              </section>

              {/* Current Task Section */}
              {agent.current_task_id && (
                <section className="detail-section">
                  <h3 className="section-title">Current Task</h3>
                  {taskLoading ? (
                    <div className="loading-indicator">
                      <span className="spinner" />
                      <span>Loading task...</span>
                    </div>
                  ) : currentTask ? (
                    <div className="current-task-card">
                      <div className="current-task-header">
                        <Link
                          href={`/orchestration/tasks/${currentTask.id}`}
                          className="current-task-title"
                        >
                          {currentTask.title}
                        </Link>
                        <span className={`status-badge status-${getTaskStatusColor(currentTask.status)}`}>
                          {getTaskStatusLabel(currentTask.status)}
                        </span>
                      </div>
                      <div className="current-task-progress">
                        <div className="progress-bar-container">
                          <div
                            className="progress-bar-fill progress-normal"
                            style={{ width: `${currentTask.progress_percent}%` }}
                          />
                        </div>
                        <span className="progress-text">{currentTask.progress_percent}%</span>
                      </div>
                      <div className="current-task-meta">
                        <span className="task-meta-item">
                          Started: {formatRelativeTime(currentTask.started_at)}
                        </span>
                        {currentTask.deadline && (
                          <span className="task-meta-item">
                            Deadline: {formatRelativeTime(currentTask.deadline)}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="empty-text">Task not found</p>
                  )}
                </section>
              )}

              {/* Metrics Cards */}
              <section className="detail-section">
                <h3 className="section-title">Performance Metrics</h3>
                <div className="metrics-grid">
                  <div className="metric-card">
                    <div className="metric-label">Tasks Completed</div>
                    <div className="metric-value">{metrics.tasks_completed}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Tasks Failed</div>
                    <div className="metric-value">{metrics.tasks_failed}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Total Tokens</div>
                    <div className="metric-value">{metrics.tokens_consumed.toLocaleString()}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Total Cost</div>
                    <div className="metric-value">${parseFloat(metrics.cost_usd).toFixed(4)}</div>
                  </div>
                </div>
              </section>

              {/* Run History */}
              <section className="detail-section">
                <h3 className="section-title">Run History (Last 10)</h3>
                {runs.length === 0 ? (
                  <p className="empty-text">No runs recorded yet</p>
                ) : (
                  <div className="runs-list">
                    {runs.map((run: any) => (
                      <div key={run.id} className="run-item">
                        <div className="run-header">
                          <span className={`status-badge status-${getStatusColor(run.status)}`}>
                            {run.status}
                          </span>
                          <span className="run-duration">
                            {formatDuration(run.started_at, run.completed_at)}
                          </span>
                        </div>
                        <div className="run-details">
                          <div className="run-detail-item">
                            <span className="run-label">Started:</span>
                            <span className="run-value">{formatTimestamp(run.started_at)}</span>
                          </div>
                          {run.completed_at && (
                            <div className="run-detail-item">
                              <span className="run-label">Completed:</span>
                              <span className="run-value">{formatTimestamp(run.completed_at)}</span>
                            </div>
                          )}
                          {run.task_id && (
                            <div className="run-detail-item">
                              <span className="run-label">Task:</span>
                              <Link
                                href={`/orchestration/tasks/${run.task_id}`}
                                className="task-link-small"
                              >
                                {run.task_id.substring(0, 8)}...
                              </Link>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Live Stdout Tail */}
              {agent.status === 'running' && agent.output_preview && (
                <section className="detail-section">
                  <h3 className="section-title">Live Output (Last 20 Lines)</h3>
                  <pre className="stdout-preview">{agent.output_preview}</pre>
                </section>
              )}

              {/* Action Buttons */}
              <section className="detail-section">
                <div className="action-buttons">
                  <button
                    onClick={handleKillAgent}
                    className="button button-danger"
                    disabled={
                      agent.status === 'offline' ||
                      agent.status === 'completed' ||
                      agent.status === 'failed' ||
                      killAgentMutation.isPending
                    }
                  >
                    {killAgentMutation.isPending ? (
                      <>
                        <span className="spinner" />
                        Killing...
                      </>
                    ) : (
                      'Kill Agent'
                    )}
                  </button>
                  <button className="button button-secondary" disabled>
                    Pause (Coming Soon)
                  </button>
                  <button className="button button-secondary" disabled>
                    Resume (Coming Soon)
                  </button>
                </div>

                {killAgentMutation.isError && (
                  <div className="error-message">
                    <span className="error-icon">⚠️</span>
                    <span>
                      {killAgentMutation.error instanceof Error
                        ? killAgentMutation.error.message
                        : 'Failed to kill agent'}
                    </span>
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="error-state">
              <p>Failed to load agent details</p>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
