'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence } from 'framer-motion';
import TaskList from '@/components/orchestration/TaskList';
import TaskListSkeleton from '@/components/orchestration/TaskListSkeleton';
import TaskTreeView from '@/components/orchestration/TaskTreeView';

// DependencyGraph uses D3 — only loaded when graph view is selected.
const DependencyGraph = dynamic(
  () => import('@/components/orchestration/DependencyGraph').then((m) => m.default),
  {
    loading: () => <div className="loading-state large"><div className="spinner" /><p>Loading graph…</p></div>,
    ssr: false,
  }
);
import { useTasks, TasksFilters } from '@/hooks/useTasks';
import { useAgentSubscription } from '@/hooks/useAgentSubscription';
import type { TaskStatus, TaskKind } from '@gaopulse/shared';
import type { TaskFilters as TaskListFilters } from '@/components/orchestration/TaskList';
import './tasks-page.css';

// Code-split heavy modals and Mermaid-dependent graph view (only loaded when opened/viewed).
const TaskDetailModal = dynamic(
  () => import('@/components/orchestration/TaskDetailModal').then((m) => m.default),
  {
    loading: () => (
      <div className="modal-backdrop">
        <div className="modal-loading"><div className="spinner" /></div>
      </div>
    ),
    ssr: false,
  }
);

const CreateTaskModal = dynamic(
  () => import('@/components/orchestration/CreateTaskModal').then((m) => m.default),
  {
    loading: () => (
      <div className="modal-backdrop">
        <div className="modal-loading"><div className="spinner" /></div>
      </div>
    ),
    ssr: false,
  }
);

type ViewMode = 'list' | 'tree' | 'graph';

const VIEW_OPTIONS: Array<{ value: ViewMode; label: string }> = [
  { value: 'list', label: 'List' },
  { value: 'tree', label: 'Tree' },
  { value: 'graph', label: 'Graph' },
];

export default function TasksPage() {
  const [filters, setFilters] = useState<TasksFilters>({
    search: '',
    page: 1,
    limit: 20,
  });
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const { data: tasksData, isLoading, error } = useTasks(filters);
  const tasks = tasksData?.data || [];
  const pagination = tasksData?.pagination;
  const { agents } = useAgentSubscription();

  const handleViewDetails = (taskId: string) => {
    setSelectedTaskId(taskId);
    setIsDetailModalOpen(true);
  };

  const handleAssign = (taskId: string) => {
    setSelectedTaskId(taskId);
    setIsDetailModalOpen(true);
  };

  const handleCreateSuccess = () => {
    console.log('Task created successfully');
  };

  const handleFilterChange = (newFilters: TaskListFilters) => {
    setFilters((prev) => ({
      ...prev,
      status:
        newFilters.status === 'all' || !newFilters.status
          ? undefined
          : (newFilters.status as TaskStatus),
      kind:
        newFilters.kind === 'all' || !newFilters.kind
          ? undefined
          : (newFilters.kind as TaskKind),
      search: newFilters.search,
      assigned_agent_id:
        !newFilters.assignedAgent ||
        newFilters.assignedAgent === 'all' ||
        newFilters.assignedAgent === 'unassigned'
          ? undefined
          : newFilters.assignedAgent,
    }));
  };

  return (
    <div className="tasks-page-container">
      <header className="tasks-page-header">
        <div className="tasks-page-header-content">
          <div>
            <h1>Task Management</h1>
            <p className="tasks-page-subtitle">
              Manage and track orchestration tasks across all agents
            </p>
          </div>
          <div className="tasks-view-toggle">
            {VIEW_OPTIONS.map((option) => (
              <button
                key={option.value}
                className={`tasks-view-button ${
                  viewMode === option.value ? 'tasks-view-button--active' : ''
                }`}
                onClick={() => setViewMode(option.value)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
          <button
            className="create-task-button"
            onClick={() => setIsCreateModalOpen(true)}
          >
            <span className="button-icon">+</span>
            Create Task
          </button>
        </div>
      </header>

      {error && (
        <div className="error-banner">
          <strong>Error loading tasks:</strong> {error.message}
        </div>
      )}

      {isLoading ? (
        <TaskListSkeleton count={6} />
      ) : (
        <>
          {viewMode === 'list' && (
            <TaskList
              tasks={tasks}
              onViewDetails={handleViewDetails}
              onAssign={handleAssign}
              onFilterChange={handleFilterChange}
            />
          )}

          {viewMode === 'tree' && (
            <TaskTreeView
              tasks={tasks}
              agents={agents}
              onViewDetails={handleViewDetails}
            />
          )}

          {viewMode === 'graph' && (
            <DependencyGraph
              tasks={tasks}
              onViewDetails={handleViewDetails}
            />
          )}

          {viewMode === 'list' && pagination && pagination.totalPages > 1 && (
            <div className="pagination-controls">
              <button
                onClick={() => setFilters({ ...filters, page: (filters.page || 1) - 1 })}
                disabled={filters.page === 1}
                className="pagination-button"
              >
                Previous
              </button>
              <span className="pagination-info">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} tasks)
              </span>
              <button
                onClick={() => setFilters({ ...filters, page: (filters.page || 1) + 1 })}
                disabled={filters.page === pagination.totalPages}
                className="pagination-button"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      <AnimatePresence>
        {isDetailModalOpen && (
          <TaskDetailModal
            isOpen={isDetailModalOpen}
            onClose={() => {
              setIsDetailModalOpen(false);
              setSelectedTaskId(null);
            }}
            taskId={selectedTaskId}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCreateModalOpen && (
          <CreateTaskModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
            onSuccess={handleCreateSuccess}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

