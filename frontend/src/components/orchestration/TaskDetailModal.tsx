'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import { useTask } from '@/hooks/useTask';
import { useTaskDependencies } from '@/hooks/useTaskDependencies';
import type { OrchestrationAgent, TaskStatus } from '@gaopulse/shared';
import './TaskDetailModal.css';

// Code-split the Mermaid-based visualizer (heavy dependency)
const WorkflowVisualizerPanel = dynamic(
  () => import('./WorkflowVisualizerPanel').then((m) => m.WorkflowVisualizerPanel),
  {
    loading: () => (
      <div className="workflow-loading">Loading workflow diagram...</div>
    ),
    ssr: false,
  }
);

export interface TaskDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  taskId: string | null;
  onUpdateStatus?: (taskId: string, newStatus: string) => void;
  onAssign?: (taskId: string, agentId: string) => void;
  onDelete?: (taskId: string) => void;
}

export default function TaskDetailModal({
  isOpen,
  onClose,
  taskId,
  onUpdateStatus,
  onAssign,
  onDelete,
}: TaskDetailModalProps) {
  const queryClient = useQueryClient();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState('');
  const [showDependencies, setShowDependencies] = useState(false);
  const [showWorkflow, setShowWorkflow] = useState(false);
  const [showMetadata, setShowMetadata] = useState(false);

  // Fetch task data
  const { data: task, isLoading: taskLoading, error: taskError } = useTask(taskId, isOpen);

  // Fetch task dependencies (also used by WorkflowVisualizerPanel)
  const depsEnabled = isOpen && !!taskId && (showDependencies || showWorkflow);
  const { data: dependencies = [], isLoading: depsLoading, error: depsError } =
    useTaskDependencies(taskId, depsEnabled);

  // Fetch assigned agent
  const { data: agentData } = useQuery<{ agent: OrchestrationAgent }, Error>({
    queryKey: ['orchestration-agent', task?.assigned_agent_id],
    queryFn: async () => {
      if (!task?.assigned_agent_id) throw new Error('No agent assigned');
      return orchestrationApi.agents.get(task.assigned_agent_id);
    },
    enabled: isOpen && !!task?.assigned_agent_id,
  });

  // Fetch available agents for assignment
  const { data: agentsListData } = useQuery({
    queryKey: ['orchestration-agents'],
    queryFn: async () => orchestrationApi.agents.list(),
    enabled: isOpen,
  });

  // Update task mutation
  const updateTaskMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      return orchestrationApi.tasks.update(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orchestration-task', taskId] });
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'tasks'] });
    },
  });

  // Delete task mutation
  const deleteTaskMutation = useMutation({
    mutationFn: async (id: string) => {
      await orchestrationApi.tasks.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'tasks'] });
      onDelete?.(taskId!);
      onClose();
    },
  });

  const handleUpdateStatus = async (newStatus: TaskStatus) => {
    if (!taskId) return;
    await updateTaskMutation.mutateAsync({ id: taskId, data: { status: newStatus } });
    onUpdateStatus?.(taskId, newStatus);
  };

  const handleAssignAgent = async (agentId: string) => {
    if (!taskId) return;
    await updateTaskMutation.mutateAsync({ id: taskId, data: { assigned_agent_id: agentId } });
    onAssign?.(taskId, agentId);
  };

  const handleSaveTitle = async () => {
    if (!taskId || !editedTitle.trim()) {
      setIsEditingTitle(false);
      return;
    }
    await updateTaskMutation.mutateAsync({ id: taskId, data: { title: editedTitle.trim() } });
    setIsEditingTitle(false);
  };

  const handleDeleteTask = () => {
    if (!taskId) return;
    if (confirm(`Are you sure you want to delete task "${task?.title}"?`)) {
      deleteTaskMutation.mutate(taskId);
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'gray';
      case 'ready':
        return 'blue';
      case 'in_progress':
        return 'yellow';
      case 'in_review':
        return 'purple';
      case 'blocked':
        return 'orange';
      case 'approved':
      case 'completed':
        return 'green';
      case 'failed':
      case 'cancelled':
        return 'red';
      default:
        return 'gray';
    }
  };

  const getKindBadge = (kind: string) => {
    switch (kind) {
      case 'epic':
        return 'Epic';
      case 'task':
        return 'Task';
      case 'subtask':
        return 'Subtask';
      default:
        return kind;
    }
  };

  const getStatusTransitionButtons = (currentStatus: TaskStatus) => {
    const buttons: Array<{ label: string; status: TaskStatus; color: string }> = [];

    switch (currentStatus) {
      case 'pending':
      case 'ready':
        buttons.push({ label: 'Start Task', status: 'in_progress', color: 'primary' });
        break;
      case 'in_progress':
        buttons.push({ label: 'Complete', status: 'completed', color: 'success' });
        buttons.push({ label: 'Block', status: 'blocked', color: 'warning' });
        buttons.push({ label: 'Fail', status: 'failed', color: 'danger' });
        break;
      case 'blocked':
        buttons.push({ label: 'Resume', status: 'in_progress', color: 'primary' });
        break;
      case 'in_review':
        buttons.push({ label: 'Approve', status: 'approved', color: 'success' });
        buttons.push({ label: 'Reject', status: 'in_progress', color: 'danger' });
        break;
    }

    return buttons;
  };

  if (!isOpen || !taskId) return null;

  const assignedAgent = agentData?.agent;
  const availableAgents = agentsListData?.agents || [];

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
          <div className="task-header-content">
            {isEditingTitle ? (
              <input
                type="text"
                className="task-title-input"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                onBlur={handleSaveTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTitle();
                  if (e.key === 'Escape') setIsEditingTitle(false);
                }}
                autoFocus
              />
            ) : (
              <h2
                className="modal-title clickable"
                onClick={() => {
                  setEditedTitle(task?.title || '');
                  setIsEditingTitle(true);
                }}
                title="Click to edit title"
              >
                {task?.title || 'Loading...'}
              </h2>
            )}
            {task && (
              <div className="task-badges">
                <span className={`status-badge status-${getStatusColor(task.status)}`}>
                  {task.status}
                </span>
                <span className="kind-badge">{getKindBadge(task.kind)}</span>
              </div>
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
          {taskLoading ? (
            <div className="loading-state">
              <div className="spinner large" />
              <p>Loading task details...</p>
            </div>
          ) : taskError || !task ? (
            <div className="error-state">
              <p>Failed to load task details</p>
              {taskError && <p className="error-message">{taskError.message}</p>}
            </div>
          ) : (
            <>
              {/* Overview Section */}
              <section className="detail-section">
                <h3 className="section-title">Overview</h3>
                <table className="info-table">
                  <tbody>
                    <tr>
                      <td className="info-label">Description</td>
                      <td className="info-value">
                        {task.description ? (
                          <div className="task-description">{task.description}</div>
                        ) : (
                          <span className="text-muted">No description</span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="info-label">Priority</td>
                      <td className="info-value">
                        <div className="priority-display">
                          <span className="priority-value">{task.priority}</span>
                          <span className="priority-scale">/10</span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="info-label">Progress</td>
                      <td className="info-value">
                        <div className="progress-container">
                          <div className="progress-bar">
                            <div
                              className="progress-fill"
                              style={{ width: `${task.progress_percent}%` }}
                            />
                          </div>
                          <span className="progress-text">{task.progress_percent}%</span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="info-label">Created</td>
                      <td className="info-value">{formatTimestamp(task.created_at)}</td>
                    </tr>
                    {task.started_at && (
                      <tr>
                        <td className="info-label">Started</td>
                        <td className="info-value">{formatTimestamp(task.started_at)}</td>
                      </tr>
                    )}
                    {task.completed_at && (
                      <tr>
                        <td className="info-label">Completed</td>
                        <td className="info-value">{formatTimestamp(task.completed_at)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </section>

              {/* Assignment Section */}
              <section className="detail-section">
                <h3 className="section-title">Assignment</h3>
                {assignedAgent ? (
                  <div className="agent-assignment">
                    <div className="agent-info">
                      <div className="agent-avatar">{assignedAgent.role.charAt(0).toUpperCase()}</div>
                      <div className="agent-details">
                        <div className="agent-name">{assignedAgent.role}</div>
                        <span className={`agent-status status-${getStatusColor(assignedAgent.status)}`}>
                          {assignedAgent.status}
                        </span>
                      </div>
                    </div>
                    <select
                      className="agent-select"
                      value={assignedAgent.id}
                      onChange={(e) => handleAssignAgent(e.target.value)}
                    >
                      <option value="">Unassign</option>
                      {availableAgents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.role} ({agent.status})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="no-agent-assigned">
                    <p className="text-muted">No agent assigned</p>
                    <select
                      className="agent-select"
                      value=""
                      onChange={(e) => handleAssignAgent(e.target.value)}
                    >
                      <option value="">Assign Agent</option>
                      {availableAgents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.role} ({agent.status})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </section>

              {/* Dependencies Section */}
              <section className="detail-section">
                <button
                  className="section-header-button"
                  onClick={() => setShowDependencies(!showDependencies)}
                >
                  <h3 className="section-title">
                    Dependencies ({task.dependencies?.length || 0})
                  </h3>
                  <span className="toggle-icon">{showDependencies ? '▼' : '▶'}</span>
                </button>
                {showDependencies && (
                  <div className="dependencies-list">
                    {dependencies.length === 0 ? (
                      <p className="empty-text">No dependencies</p>
                    ) : (
                      dependencies.map((dep) => (
                        <div key={dep.id} className="dependency-item">
                          <span className="dependency-title">{dep.title}</span>
                          <span className={`status-badge status-${getStatusColor(dep.status)}`}>
                            {dep.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>

              {/* Workflow Visualization Section */}
              <section className="detail-section">
                <button
                  className="section-header-button"
                  onClick={() => setShowWorkflow(!showWorkflow)}
                >
                  <h3 className="section-title">Workflow Diagram</h3>
                  <span className="toggle-icon">{showWorkflow ? '▼' : '▶'}</span>
                </button>
                {showWorkflow && (
                  <WorkflowVisualizerPanel
                    taskId={task.id}
                    taskTitle={task.title}
                    taskStatus={task.status}
                    dependencies={dependencies}
                    loading={depsLoading}
                    error={depsError as Error | null}
                  />
                )}
              </section>

              {/* Metadata Section */}
              {Object.keys(task.metadata || {}).length > 0 && (
                <section className="detail-section">
                  <button
                    className="section-header-button"
                    onClick={() => setShowMetadata(!showMetadata)}
                  >
                    <h3 className="section-title">Metadata</h3>
                    <span className="toggle-icon">{showMetadata ? '▼' : '▶'}</span>
                  </button>
                  {showMetadata && (
                    <pre className="metadata-json">
                      {JSON.stringify(task.metadata, null, 2)}
                    </pre>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        {task && (
          <div className="modal-footer">
            <div className="action-buttons">
              {getStatusTransitionButtons(task.status).map((btn) => (
                <button
                  key={btn.status}
                  className={`button button-${btn.color}`}
                  onClick={() => handleUpdateStatus(btn.status)}
                  disabled={updateTaskMutation.isPending}
                >
                  {btn.label}
                </button>
              ))}
              <button
                className="button button-danger"
                onClick={handleDeleteTask}
                disabled={deleteTaskMutation.isPending}
              >
                {deleteTaskMutation.isPending ? 'Deleting...' : 'Delete Task'}
              </button>
              <button className="button button-secondary" onClick={onClose}>
                Close
              </button>
            </div>
            {(updateTaskMutation.isError || deleteTaskMutation.isError) && (
              <div className="error-message">
                <span className="error-icon">⚠️</span>
                <span>
                  {updateTaskMutation.error?.message || deleteTaskMutation.error?.message || 'An error occurred'}
                </span>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
