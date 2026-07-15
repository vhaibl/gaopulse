'use client';

import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { OrchestrationTask, TaskStatus, TaskKind } from '@gaopulse/shared';
import './TaskList.css';

export interface TaskListProps {
  tasks: OrchestrationTask[];
  onViewDetails: (taskId: string) => void;
  onAssign: (taskId: string) => void;
  onFilterChange?: (filters: TaskFilters) => void;
  onSortChange?: (sortBy: SortOption) => void;
}

export interface TaskFilters {
  status?: TaskStatus | 'all';
  kind?: TaskKind | 'all';
  search?: string;
  assignedAgent?: string | 'all';
}

export type SortOption = 'created' | 'priority' | 'progress' | 'title';

const STATUS_OPTIONS: Array<TaskStatus | 'all'> = [
  'all',
  'pending',
  'ready',
  'in_progress',
  'blocked',
  'completed',
  'failed',
];

const KIND_OPTIONS: Array<TaskKind | 'all'> = ['all', 'epic', 'task', 'subtask'];

export default function TaskList({
  tasks,
  onViewDetails,
  onAssign,
  onFilterChange,
  onSortChange,
}: TaskListProps) {
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<TaskKind | 'all'>('all');
  const [agentFilter, setAgentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('created');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Extract unique agents from tasks for filter
  const uniqueAgents = useMemo(() => {
    const agents = new Set<string>();
    tasks.forEach((task) => {
      if (task.assigned_agent_id) {
        agents.add(task.assigned_agent_id);
      }
    });
    return Array.from(agents);
  }, [tasks]);

  // Filter and sort tasks
  const filteredAndSortedTasks = useMemo(() => {
    let result = [...tasks];

    // Apply status filter
    if (statusFilter !== 'all') {
      result = result.filter((task) => task.status === statusFilter);
    }

    // Apply kind filter
    if (kindFilter !== 'all') {
      result = result.filter((task) => task.kind === kindFilter);
    }

    // Apply agent filter
    if (agentFilter !== 'all') {
      result = result.filter(
        (task) => task.assigned_agent_id === agentFilter
      );
    }

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (task) =>
          task.title.toLowerCase().includes(query) ||
          task.description?.toLowerCase().includes(query)
      );
    }

    // Apply sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'created':
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        case 'priority':
          return b.priority - a.priority;
        case 'progress':
          return a.progress_percent - b.progress_percent;
        case 'title':
          return a.title.localeCompare(b.title);
        default:
          return 0;
      }
    });

    return result;
  }, [
    tasks,
    statusFilter,
    kindFilter,
    agentFilter,
    searchQuery,
    sortBy,
  ]);

  const handleStatusFilterChange = (
    e: React.ChangeEvent<HTMLSelectElement>
  ) => {
    const newStatus = e.target.value as TaskStatus | 'all';
    setStatusFilter(newStatus);
    onFilterChange?.({
      status: newStatus,
      kind: kindFilter,
      search: searchQuery,
      assignedAgent: agentFilter,
    });
  };

  const handleKindFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newKind = e.target.value as TaskKind | 'all';
    setKindFilter(newKind);
    onFilterChange?.({
      status: statusFilter,
      kind: newKind,
      search: searchQuery,
      assignedAgent: agentFilter,
    });
  };

  const handleAgentFilterChange = (
    e: React.ChangeEvent<HTMLSelectElement>
  ) => {
    const newAgent = e.target.value;
    setAgentFilter(newAgent);
    onFilterChange?.({
      status: statusFilter,
      kind: kindFilter,
      search: searchQuery,
      assignedAgent: newAgent,
    });
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newSearch = e.target.value;
    setSearchQuery(newSearch);
    // Debounce is handled by the parent component or can be added here
    onFilterChange?.({
      status: statusFilter,
      kind: kindFilter,
      search: newSearch,
      assignedAgent: agentFilter,
    });
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newSort = e.target.value as SortOption;
    setSortBy(newSort);
    onSortChange?.(newSort);
  };

  const getStatusBadgeClass = (status: TaskStatus): string => {
    const baseClass = 'task-status-badge';
    return `${baseClass} ${baseClass}--${status}`;
  };

  const getPriorityIndicator = (priority: number): React.ReactNode => {
    if (priority >= 7) {
      return <span className="priority-indicator priority-indicator--high">🚩</span>;
    }
    if (priority >= 4) {
      return <span className="priority-indicator priority-indicator--medium">⚠</span>;
    }
    return <span className="priority-indicator priority-indicator--low">•</span>;
  };

  const formatRelativeTime = (timestamp: string): string => {
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now.getTime() - then.getTime();
    const diffMinutes = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMinutes < 1) return 'just now';
    if (diffMinutes < 60) return `${diffMinutes} min ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  };

  const truncateText = (text: string | null, maxLines: number = 2): string => {
    if (!text) return '';
    const lines = text.split('\n');
    if (lines.length <= maxLines) return text;
    return lines.slice(0, maxLines).join('\n') + '...';
  };

  return (
    <div className="task-list-container">
      {/* Filters Panel */}
      <div className="task-list-controls">
        <div className="control-group">
          <label htmlFor="status-filter" className="control-label">
            Status:
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={handleStatusFilterChange}
            className="control-select"
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <label htmlFor="kind-filter" className="control-label">
            Kind:
          </label>
          <select
            id="kind-filter"
            value={kindFilter}
            onChange={handleKindFilterChange}
            className="control-select"
          >
            {KIND_OPTIONS.map((kind) => (
              <option key={kind} value={kind}>
                {kind.charAt(0).toUpperCase() + kind.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <label htmlFor="agent-filter" className="control-label">
            Agent:
          </label>
          <select
            id="agent-filter"
            value={agentFilter}
            onChange={handleAgentFilterChange}
            className="control-select"
          >
            <option value="all">All</option>
            <option value="unassigned">Unassigned</option>
            {uniqueAgents.map((agentId) => (
              <option key={agentId} value={agentId}>
                {agentId.slice(0, 8)}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group control-group--search">
          <label htmlFor="search-input" className="control-label">
            Search:
          </label>
          <input
            id="search-input"
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search tasks..."
            className="control-input"
          />
        </div>

        <div className="control-group">
          <label htmlFor="sort-by" className="control-label">
            Sort by:
          </label>
          <select
            id="sort-by"
            value={sortBy}
            onChange={handleSortChange}
            className="control-select"
          >
            <option value="created">Created (newest)</option>
            <option value="priority">Priority (highest)</option>
            <option value="progress">Progress (least)</option>
            <option value="title">Title (A-Z)</option>
          </select>
        </div>

        <div className="control-group view-toggle-group">
          <label className="control-label">View:</label>
          <div className="view-toggle">
            <button
              className={`view-toggle-button ${viewMode === 'table' ? 'view-toggle-button-active' : ''}`}
              onClick={() => setViewMode('table')}
              type="button"
            >
              Table
            </button>
            <button
              className={`view-toggle-button ${viewMode === 'grid' ? 'view-toggle-button-active' : ''}`}
              onClick={() => setViewMode('grid')}
              type="button"
            >
              Grid
            </button>
          </div>
        </div>

        <div className="task-count">
          Showing {filteredAndSortedTasks.length} of {tasks.length} tasks
        </div>
      </div>

      {/* Task List / Grid */}
      {filteredAndSortedTasks.length === 0 ? (
        <div className="task-list-empty">
          <div className="empty-icon">📋</div>
          <h3 className="empty-title">No tasks found</h3>
          <p className="empty-message">
            {tasks.length === 0
              ? 'No tasks have been created yet.'
              : 'No tasks match the selected filters. Try adjusting your filters.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="task-table-container">
          <table className="task-table">
            <thead>
              <tr>
                <th className="col-title">Title</th>
                <th className="col-kind">Kind</th>
                <th className="col-status">Status</th>
                <th className="col-priority">Priority</th>
                <th className="col-progress">Progress</th>
                <th className="col-assigned">Assigned</th>
                <th className="col-created">Created</th>
                <th className="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSortedTasks.map((task, index) => (
                <motion.tr
                  key={task.id}
                  className="task-row"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(index * 0.02, 0.4), duration: 0.2, ease: 'easeOut' }}
                >
                  <td className="col-title">
                    <button
                      className="task-title task-title--link"
                      onClick={() => onViewDetails(task.id)}
                      title={task.title}
                    >
                      {task.title}
                    </button>
                  </td>
                  <td className="col-kind">
                    <span className="task-kind-badge">{task.kind}</span>
                  </td>
                  <td className="col-status">
                    <span className={getStatusBadgeClass(task.status)}>
                      {task.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="col-priority">
                    {getPriorityIndicator(task.priority)}
                  </td>
                  <td className="col-progress">
                    <div className="task-progress task-progress--inline">
                      <div className="progress-bar-container">
                        <div
                          className="progress-bar-fill"
                          style={{ width: `${task.progress_percent}%` }}
                        />
                      </div>
                      <span className="progress-text">{task.progress_percent}%</span>
                    </div>
                  </td>
                  <td className="col-assigned">
                    {task.assigned_agent_id ? (
                      <span className="agent-name">{task.assigned_agent_id.slice(0, 8)}</span>
                    ) : (
                      <span className="unassigned-label">Unassigned</span>
                    )}
                  </td>
                  <td className="col-created">
                    <span className="task-timestamp">{formatRelativeTime(task.created_at)}</span>
                  </td>
                  <td className="col-actions">
                    <div className="task-actions">
                      <button
                        className="btn-action btn-view"
                        onClick={() => onViewDetails(task.id)}
                        title="View Details"
                      >
                        View
                      </button>
                      {!task.assigned_agent_id && (
                        <button
                          className="btn-action btn-assign"
                          onClick={() => onAssign(task.id)}
                          title="Assign Agent"
                        >
                          Assign
                        </button>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="task-grid">
          {filteredAndSortedTasks.map((task, index) => (
            <motion.div
              key={task.id}
              className="task-card"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: Math.min(index * 0.02, 0.4), duration: 0.2, ease: 'easeOut' }}
            >
              <div className="task-card-header">
                <button
                  className="task-title"
                  onClick={() => onViewDetails(task.id)}
                  title={task.title}
                >
                  {task.title}
                </button>
                {getPriorityIndicator(task.priority)}
              </div>

              <div className="task-description">
                {truncateText(task.description, 2)}
              </div>

              <div className="task-metadata">
                <span className={getStatusBadgeClass(task.status)}>
                  {task.status.replace('_', ' ')}
                </span>
                <span className="task-kind-badge">{task.kind}</span>
              </div>

              <div className="task-progress">
                <div className="progress-bar-container">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${task.progress_percent}%` }}
                  />
                </div>
                <span className="progress-text">{task.progress_percent}%</span>
              </div>

              <div className="task-assignment">
                {task.assigned_agent_id ? (
                  <div className="agent-info">
                    <div className="agent-avatar">
                      {task.assigned_agent_id.slice(0, 2).toUpperCase()}
                    </div>
                    <span className="agent-name">
                      {task.assigned_agent_id.slice(0, 8)}
                    </span>
                  </div>
                ) : (
                  <span className="unassigned-label">Unassigned</span>
                )}
              </div>

              <div className="task-footer">
                <span className="task-timestamp">
                  {formatRelativeTime(task.created_at)}
                </span>
                <div className="task-actions">
                  <button
                    className="btn-action btn-view"
                    onClick={() => onViewDetails(task.id)}
                    title="View Details"
                  >
                    View
                  </button>
                  {!task.assigned_agent_id && (
                    <button
                      className="btn-action btn-assign"
                      onClick={() => onAssign(task.id)}
                      title="Assign Agent"
                    >
                      Assign
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
