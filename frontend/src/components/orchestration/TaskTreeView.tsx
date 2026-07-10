'use client';

import { useState, useMemo } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';
import type { OrchestrationTask, TaskStatus } from '@gaopulse/shared';
import './TaskTreeView.css';

export interface TaskTreeViewProps {
  tasks: OrchestrationTask[];
  agents?: Array<{ id: string; role: string }>;
  onViewDetails?: (taskId: string) => void;
  onViewAgent?: (agentId: string) => void;
}

interface TaskNode {
  task: OrchestrationTask;
  children: TaskNode[];
  depth: number;
}

function buildTaskTree(tasks: OrchestrationTask[]): TaskNode[] {
  const taskMap = new Map<string, OrchestrationTask>();
  const childrenMap = new Map<string, OrchestrationTask[]>();

  for (const task of tasks) {
    taskMap.set(task.id, task);
    childrenMap.set(task.id, []);
  }

  const roots: TaskNode[] = [];

  for (const task of tasks) {
    if (task.parent_task_id && childrenMap.has(task.parent_task_id)) {
      childrenMap.get(task.parent_task_id)!.push(task);
    } else {
      roots.push({ task, children: [], depth: 0 });
    }
  }

  const buildNode = (task: OrchestrationTask, depth: number): TaskNode => ({
    task,
    children: (childrenMap.get(task.id) || []).map((child) => buildNode(child, depth + 1)),
    depth,
  });

  return roots.map((root) => buildNode(root.task, 0));
}

function getStatusClass(status: TaskStatus): string {
  const normalized = status.replace(/_/g, '-');
  return `task-tree-status-badge--${normalized}`;
}

export function TaskTreeView({ tasks, agents, onViewDetails, onViewAgent }: TaskTreeViewProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(tasks.map((t) => t.id)));
  const agentMap = useMemo(() => {
    const map = new Map<string, { id: string; role: string }>();
    agents?.forEach((a) => map.set(a.id, a));
    return map;
  }, [agents]);

  const tree = useMemo(() => buildTaskTree(tasks), [tasks]);

  const toggleNode = (taskId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  };

  const renderNode = (node: TaskNode) => {
    const { task, children, depth } = node;
    const isExpanded = expanded.has(task.id);
    const hasChildren = children.length > 0;
    const assignedAgent = task.assigned_agent_id ? agentMap.get(task.assigned_agent_id) : null;

    return (
      <div key={task.id} className="task-tree-node" data-testid="task-tree-node">
        <div className="task-tree-row" style={{ paddingLeft: `${depth * 12}px` }}>
          {hasChildren ? (
            <button
              type="button"
              className="task-tree-toggle"
              onClick={() => toggleNode(task.id)}
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
              aria-expanded={isExpanded}
            >
              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
          ) : (
            <span className="task-tree-toggle-placeholder" />
          )}

          <div className="task-tree-content">
            <button
              type="button"
              className="task-tree-title"
              onClick={() => onViewDetails?.(task.id)}
              title={task.title}
            >
              {task.title}
            </button>

            <div className="task-tree-badges">
              <span className="task-tree-kind-badge">{task.kind}</span>
              <span className={`task-tree-status-badge ${getStatusClass(task.status)}`}>
                {task.status.replace(/_/g, ' ')}
              </span>
              {task.dependencies?.length > 0 && (
                <span className="task-tree-deps-badge">
                  {task.dependencies.length} deps
                </span>
              )}
              {assignedAgent ? (
                <button
                  type="button"
                  className="task-tree-agent-badge"
                  onClick={() => onViewAgent?.(task.assigned_agent_id!)}
                >
                  {assignedAgent.role}
                </button>
              ) : task.assigned_agent_id ? (
                <span className="task-tree-agent-badge">
                  {task.assigned_agent_id.slice(0, 8)}
                </span>
              ) : null}
            </div>

            <div className="task-tree-progress">
              <div className="task-tree-progress-bar">
                <div
                  className="task-tree-progress-fill"
                  style={{ width: `${task.progress_percent}%` }}
                />
              </div>
              <div className="task-tree-progress-text">{task.progress_percent}%</div>
            </div>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="task-tree-children">
            {children.map(renderNode)}
          </div>
        )}
      </div>
    );
  };

  if (tasks.length === 0) {
    return (
      <div className="task-tree-empty">
        <div className="task-tree-empty-icon">🌳</div>
        <h3>No tasks to display</h3>
        <p>Create a task to see the tree view.</p>
      </div>
    );
  }

  return <div className="task-tree-view">{tree.map(renderNode)}</div>;
}

export default TaskTreeView;
