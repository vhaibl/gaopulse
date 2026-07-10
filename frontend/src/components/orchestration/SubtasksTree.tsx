'use client';

import { useState } from 'react';
import { useTask } from '@/hooks/useTask';
import { useTaskSubtasks } from '@/hooks/useTasks';
import type { OrchestrationTask } from '@gaopulse/shared';
import {
  getTaskStatusColor,
  getTaskStatusLabel,
} from '@/lib/task-utils';
import './SubtasksTree.css';

interface SubtasksTreeProps {
  taskId: string;
  onTaskClick: (taskId: string) => void;
  maxDepth?: number;
}

interface SubtaskNodeProps {
  task: OrchestrationTask;
  depth: number;
  maxDepth: number;
  onTaskClick: (taskId: string) => void;
}

/**
 * Recursive node component for displaying a task and its children
 */
function SubtaskNode({ task, depth, maxDepth, onTaskClick }: SubtaskNodeProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  // Lazy load children when expanded
  const shouldFetch = isExpanded && depth < maxDepth;
  const { data: children = [], isLoading } = useTaskSubtasks(
    shouldFetch ? task.id : null
  );

  const hasChildren = children.length > 0;
  const canExpand = depth < maxDepth;

  const handleToggle = () => {
    if (canExpand) {
      setIsExpanded(!isExpanded);
    }
  };

  const handleTitleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onTaskClick(task.id);
  };

  // Get agent info
  const agentName = task.assigned_agent_id || 'Unassigned';
  const agentAvatar = task.assigned_agent_id
    ? task.assigned_agent_id.substring(0, 2).toUpperCase()
    : '?';

  return (
    <div className="subtask-node" style={{ '--node-depth': depth } as React.CSSProperties}>
      <div className="subtask-node-content">
        {/* Expand/collapse icon */}
        <button
          className={`expand-button ${hasChildren ? 'has-children' : 'no-children'} ${
            isExpanded ? 'expanded' : ''
          }`}
          onClick={handleToggle}
          disabled={!canExpand || !hasChildren}
          aria-label={isExpanded ? 'Collapse' : 'Expand'}
        >
          {hasChildren && canExpand ? (isExpanded ? '▼' : '▶') : '•'}
        </button>

        {/* Task info */}
        <div className="subtask-info">
          <div className="subtask-header">
            <button className="subtask-title" onClick={handleTitleClick}>
              {task.title}
            </button>
            <span className={`status-badge ${getTaskStatusColor(task.status)}`}>
              {getTaskStatusLabel(task.status)}
            </span>
          </div>

          <div className="subtask-metadata">
            {/* Agent */}
            <div className="agent-display">
              <div className="agent-avatar" title={agentName}>
                {agentAvatar}
              </div>
              <span className="agent-name">{agentName}</span>
            </div>

            {/* Progress */}
            <div className="progress-display">
              <div className="progress-bar-container">
                <div
                  className={`progress-bar ${getTaskStatusColor(task.status)}`}
                  style={{ width: `${task.progress_percent}%` }}
                />
              </div>
              <span className="progress-text">{task.progress_percent}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Children (recursive) */}
      {isExpanded && canExpand && (
        <div className="subtask-children">
          {isLoading ? (
            <div className="loading-indicator">
              <div className="spinner small" />
              <span>Loading subtasks...</span>
            </div>
          ) : children.length === 0 ? (
            <div className="empty-children">No subtasks</div>
          ) : (
            children.map((child) => (
              <SubtaskNode
                key={child.id}
                task={child}
                depth={depth + 1}
                maxDepth={maxDepth}
                onTaskClick={onTaskClick}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

/**
 * SubtasksTree component
 * Displays hierarchical task structure with lazy loading
 */
export default function SubtasksTree({
  taskId,
  onTaskClick,
  maxDepth = 5,
}: SubtasksTreeProps) {
  const { data: task, isLoading, error } = useTask(taskId);
  const { data: parentTask } = useTask(task?.parent_task_id || null);
  const { data: children = [] } = useTaskSubtasks(taskId);

  if (isLoading) {
    return (
      <div className="subtasks-tree-loading">
        <div className="spinner" />
        <p>Loading task tree...</p>
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="subtasks-tree-error">
        <p>Failed to load task tree</p>
      </div>
    );
  }

  return (
    <div className="subtasks-tree">
      {/* Parent breadcrumb */}
      {parentTask && (
        <div className="parent-breadcrumb">
          <span className="breadcrumb-label">Parent:</span>
          <button className="breadcrumb-link" onClick={() => onTaskClick(parentTask.id)}>
            {parentTask.title}
          </button>
          <span className="breadcrumb-separator">→</span>
          <span className="current-task">{task.title}</span>
        </div>
      )}

      {/* Subtasks */}
      <div className="subtasks-list">
        {children.length === 0 ? (
          <div className="empty-state">
            <p>No subtasks</p>
          </div>
        ) : (
          children.map((child) => (
            <SubtaskNode
              key={child.id}
              task={child}
              depth={0}
              maxDepth={maxDepth}
              onTaskClick={onTaskClick}
            />
          ))
        )}
      </div>
    </div>
  );
}
