'use client';

import { useQuery } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import type { OrchestrationTask } from '@gaopulse/shared';

/**
 * Hook to fetch a single task by ID
 * @param taskId - Task UUID
 * @param enabled - Whether to enable the query
 */
export function useTask(taskId: string | null, enabled = true) {
  return useQuery<OrchestrationTask, Error>({
    queryKey: ['orchestration-task', taskId],
    queryFn: async () => {
      if (!taskId) throw new Error('Task ID is required');
      const response = await orchestrationApi.tasks.get(taskId);
      return response.task;
    },
    enabled: enabled && !!taskId,
    refetchInterval: 3000, // Refresh every 3 seconds for live updates
  });
}
