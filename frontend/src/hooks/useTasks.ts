'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import type {
  OrchestrationTask,
  TaskStatus,
  CreateTaskRequest,
  UpdateTaskRequest,
  TaskKind,
} from '@gaopulse/shared';

// =============================================================================
// Types
// =============================================================================

interface TasksListResponse {
  data: OrchestrationTask[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface TasksFilters {
  status?: TaskStatus;
  kind?: TaskKind;
  assigned_agent_id?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// =============================================================================
// Query Functions
// =============================================================================

async function fetchTasksWithPagination(filters?: TasksFilters): Promise<TasksListResponse> {
  // Note: Current API doesn't support pagination yet, so we wrap the response
  const response = await orchestrationApi.tasks.list(filters);

  return {
    data: response.tasks || [],
    pagination: {
      page: filters?.page || 1,
      limit: filters?.limit || 50,
      total: response.tasks?.length || 0,
      totalPages: 1,
    },
  };
}

async function fetchTaskDependencies(taskId: string): Promise<OrchestrationTask[]> {
  return orchestrationApi.tasks.getDependencies(taskId);
}

async function fetchTaskSubtasks(taskId: string): Promise<OrchestrationTask[]> {
  return orchestrationApi.tasks.getSubtasks(taskId);
}

// =============================================================================
// React Query Hooks
// =============================================================================

/**
 * Hook to list tasks with filters
 * @param filters - Optional filters for status, kind, assigned agent, search, and pagination
 */
export function useTasks(filters?: TasksFilters) {
  return useQuery<TasksListResponse, Error>({
    queryKey: ['orchestration', 'tasks', filters],
    queryFn: () => fetchTasksWithPagination(filters),
    refetchOnWindowFocus: true,
    refetchInterval: 5000, // Poll every 5 seconds for live updates
  });
}

/**
 * Hook to get task dependencies
 * @param taskId - Task UUID
 */
export function useTaskDependencies(taskId: string | null | undefined) {
  return useQuery<OrchestrationTask[], Error>({
    queryKey: ['orchestration', 'task', taskId, 'dependencies'],
    queryFn: () => fetchTaskDependencies(taskId!),
    enabled: !!taskId,
    refetchOnWindowFocus: true,
  });
}

/**
 * Hook to get child tasks (subtasks)
 * @param taskId - Task UUID
 */
export function useTaskSubtasks(taskId: string | null | undefined) {
  return useQuery<OrchestrationTask[], Error>({
    queryKey: ['orchestration', 'task', taskId, 'subtasks'],
    queryFn: () => fetchTaskSubtasks(taskId!),
    enabled: !!taskId,
    refetchOnWindowFocus: true,
  });
}

/**
 * Hook to create a new task
 */
export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation<OrchestrationTask, Error, CreateTaskRequest>({
    mutationFn: (data) => orchestrationApi.tasks.create(data).then((res) => res.task),
    onSuccess: () => {
      // Invalidate all task queries
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'tasks'] });
    },
  });
}

/**
 * Hook to update an existing task
 */
export function useUpdateTask() {
  const queryClient = useQueryClient();

  return useMutation<OrchestrationTask, Error, { id: string; data: UpdateTaskRequest }>({
    mutationFn: ({ id, data }) => orchestrationApi.tasks.update(id, data).then((res) => res.task),
    onSuccess: (updatedTask) => {
      // Invalidate task list and specific task
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'tasks'] });
      queryClient.invalidateQueries({ queryKey: ['orchestration-task', updatedTask.id] });

      // If agent assignment changed, invalidate agent queries
      if (updatedTask.assigned_agent_id) {
        queryClient.invalidateQueries({ queryKey: ['orchestration', 'agents'] });
      }
    },
  });
}

/**
 * Hook to delete a task
 */
export function useDeleteTask() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) => orchestrationApi.tasks.delete(id),
    onSuccess: () => {
      // Invalidate all task queries
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'tasks'] });
    },
  });
}

/**
 * Hook to assign an agent to a task
 * Convenience wrapper around useUpdateTask
 */
export function useAssignTask() {
  const queryClient = useQueryClient();

  return useMutation<
    OrchestrationTask,
    Error,
    { taskId: string; agentId: string | null }
  >({
    mutationFn: ({ taskId, agentId }) =>
      orchestrationApi.tasks.update(taskId, { assigned_agent_id: agentId }).then((res) => res.task),
    onSuccess: (updatedTask) => {
      // Invalidate task list and specific task
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'tasks'] });
      queryClient.invalidateQueries({ queryKey: ['orchestration-task', updatedTask.id] });

      // Invalidate agent queries
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'agents'] });
    },
  });
}
