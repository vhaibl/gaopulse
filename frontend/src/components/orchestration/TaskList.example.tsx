/**
 * TaskList Component Example Usage
 *
 * This file demonstrates how to integrate the TaskList component
 * with React Query for data fetching and state management.
 */

'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import TaskList, { TaskFilters, SortOption } from './TaskList';
import TaskListSkeleton from './TaskListSkeleton';
import { OrchestrationTask } from '@gaopulse/shared';

// Example: Fetch tasks from API
async function fetchTasks(): Promise<OrchestrationTask[]> {
  const response = await fetch('/api/orchestration/tasks');
  if (!response.ok) {
    throw new Error('Failed to fetch tasks');
  }
  const data = await response.json();
  return data.tasks || data;
}

export default function TaskListExample() {
  const [_selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Fetch tasks with React Query
  const { data: tasks = [], isLoading, error } = useQuery<OrchestrationTask[]>({
    queryKey: ['orchestration-tasks'],
    queryFn: fetchTasks,
    refetchInterval: 5000, // Refetch every 5 seconds
  });

  // Handle view details
  const handleViewDetails = (taskId: string) => {
    setSelectedTaskId(taskId);
    console.log('View details for task:', taskId);
    // Open TaskDetailModal here
  };

  // Handle assign agent
  const handleAssign = (taskId: string) => {
    console.log('Assign agent to task:', taskId);
    // Open agent assignment modal here
  };

  // Handle filter changes
  const handleFilterChange = (filters: TaskFilters) => {
    console.log('Filters changed:', filters);
    // Optional: sync with URL params or external state
  };

  // Handle sort changes
  const handleSortChange = (sortBy: SortOption) => {
    console.log('Sort changed:', sortBy);
    // Optional: persist sort preference
  };

  // Loading state
  if (isLoading) {
    return <TaskListSkeleton count={6} />;
  }

  // Error state
  if (error) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <p style={{ color: 'var(--diff-remove)' }}>
          Failed to load tasks: {error.message}
        </p>
      </div>
    );
  }

  // Main render
  return (
    <div style={{ padding: '2rem' }}>
      <h1 style={{ marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
        Task Management
      </h1>

      <TaskList
        tasks={tasks}
        onViewDetails={handleViewDetails}
        onAssign={handleAssign}
        onFilterChange={handleFilterChange}
        onSortChange={handleSortChange}
      />

      {/* Optional: Add TaskDetailModal here */}
      {/* {selectedTaskId && (
        <TaskDetailModal
          isOpen={!!selectedTaskId}
          taskId={selectedTaskId}
          onClose={() => setSelectedTaskId(null)}
        />
      )} */}
    </div>
  );
}

/**
 * Integration Example with Page Router
 */
export function TasksPageIntegration() {
  return (
    <div className="orchestration-page">
      <header className="page-header">
        <h1>Orchestration Dashboard</h1>
        <button className="btn-primary">Create Task</button>
      </header>

      <main className="page-content">
        <TaskListExample />
      </main>
    </div>
  );
}

/**
 * Mock Data for Testing
 */
export const mockTasks: OrchestrationTask[] = [
  {
    id: 'task-001',
    parent_task_id: null,
    title: 'Implement user authentication',
    description: 'Add JWT-based authentication with refresh tokens and role-based access control.',
    kind: 'task',
    status: 'in_progress',
    assigned_agent_id: 'agent-123',
    claimed_at: '2026-07-09T10:30:00Z',
    claimed_by_worker: 'worker-1',
    priority: 9,
    progress_percent: 65,
    review_cycles: 0,
    attempt_count: 1,
    started_at: '2026-07-09T10:30:00Z',
    completed_at: null,
    deadline: '2026-07-10T18:00:00Z',
    estimated_duration_minutes: 240,
    actual_duration_minutes: null,
    dependencies: [],
    blocks: ['task-002'],
    deliverable_path: null,
    workdir_path: '/workspace/auth',
    metadata: {},
    created_at: '2026-07-09T09:00:00Z',
    updated_at: '2026-07-09T12:15:00Z',
  },
  {
    id: 'task-002',
    parent_task_id: null,
    title: 'Design database schema',
    description: 'Create normalized database schema for user profiles, preferences, and session management.',
    kind: 'task',
    status: 'ready',
    assigned_agent_id: null,
    claimed_at: null,
    claimed_by_worker: null,
    priority: 7,
    progress_percent: 0,
    review_cycles: 0,
    attempt_count: 0,
    started_at: null,
    completed_at: null,
    deadline: null,
    estimated_duration_minutes: 120,
    actual_duration_minutes: null,
    dependencies: ['task-001'],
    blocks: [],
    deliverable_path: null,
    workdir_path: null,
    metadata: {},
    created_at: '2026-07-09T08:30:00Z',
    updated_at: '2026-07-09T08:30:00Z',
  },
  {
    id: 'task-003',
    parent_task_id: null,
    title: 'Setup CI/CD pipeline',
    description: 'Configure GitHub Actions for automated testing and deployment.',
    kind: 'epic',
    status: 'completed',
    assigned_agent_id: 'agent-456',
    claimed_at: '2026-07-08T14:00:00Z',
    claimed_by_worker: 'worker-2',
    priority: 5,
    progress_percent: 100,
    review_cycles: 1,
    attempt_count: 1,
    started_at: '2026-07-08T14:00:00Z',
    completed_at: '2026-07-09T11:00:00Z',
    deadline: null,
    estimated_duration_minutes: 300,
    actual_duration_minutes: 1260,
    dependencies: [],
    blocks: [],
    deliverable_path: '/.github/workflows',
    workdir_path: '/workspace/cicd',
    metadata: { reviewed_by: 'agent-789' },
    created_at: '2026-07-08T13:00:00Z',
    updated_at: '2026-07-09T11:00:00Z',
  },
];
