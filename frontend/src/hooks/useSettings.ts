'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import type { OrchestrationSetting } from '@gaopulse/shared';

async function fetchSettings(): Promise<OrchestrationSetting[]> {
  const response = await orchestrationApi.settings.list();
  return response.data || [];
}

export function useSettings() {
  const queryClient = useQueryClient();

  const { data: settings, isLoading, error } = useQuery<OrchestrationSetting[], Error>({
    queryKey: ['orchestration', 'settings'],
    queryFn: fetchSettings,
    staleTime: 30000, // 30 seconds
    refetchOnWindowFocus: true,
  });

  const updateMutation = useMutation({
    mutationFn: ({ key, value }: { key: string; value: Record<string, any> }) =>
      orchestrationApi.settings.update(key, value),
    onSuccess: () => {
      // Invalidate and refetch settings after update
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'settings'] });
    },
  });

  const updateSetting = async (key: string, value: Record<string, any>) => {
    return updateMutation.mutateAsync({ key, value });
  };

  return {
    settings: settings || [],
    isLoading,
    error,
    updateSetting,
    isUpdating: updateMutation.isPending,
  };
}

export default useSettings;
