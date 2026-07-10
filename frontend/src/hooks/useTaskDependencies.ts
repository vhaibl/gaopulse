'use client';

import { useQuery } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import type { OrchestrationTask } from '@gaopulse/shared';

/**
 * Hook to fetch task dependencies
 * @param taskId - Task UUID
 * @param enabled - Whether to enable the query
 */
export function useTaskDependencies(taskId: string | null, enabled = true) {
  return useQuery<OrchestrationTask[], Error>({
    queryKey: ['orchestration-task-dependencies', taskId],
    queryFn: async () => {
      if (!taskId) return [];

      // Fetch the task to get its dependencies array
      const taskResponse = await orchestrationApi.tasks.get(taskId);
      const task = taskResponse.task;

      // If no dependencies, return empty array
      if (!task.dependencies || task.dependencies.length === 0) {
        return [];
      }

      // Fetch each dependency task
      const dependencyTasks = await Promise.all(
        task.dependencies.map(async (depId) => {
          const response = await orchestrationApi.tasks.get(depId);
          return response.task;
        })
      );

      return dependencyTasks;
    },
    enabled: enabled && !!taskId,
  });
}
