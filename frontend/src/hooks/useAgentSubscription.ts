'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import { supabase } from '@/lib/supabase';

export interface Agent {
  id: string;
  role: string;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'offline';
  current_task_id: string | null;
  current_task_name?: string | null;
  tokens_consumed: number;
  cost_usd: number;
  started_at: string;
  last_heartbeat: string;
  output_preview?: string | null;
}

async function fetchAgents(): Promise<Agent[]> {
  const response = await orchestrationApi.agents.list();
  return (response.agents || []).map((agent) => ({
    ...agent,
    cost_usd: parseFloat(agent.cost_usd || '0'),
  })) as Agent[];
}

export function useAgentSubscription() {
  const queryClient = useQueryClient();

  // Fetch agents with TanStack Query
  const { data: agents = [], isLoading, error } = useQuery<Agent[], Error>({
    queryKey: ['orchestration', 'agents'],
    queryFn: fetchAgents,
    refetchInterval: 5000, // Fallback polling every 5 seconds
    refetchOnWindowFocus: true,
  });

  // Subscribe to real-time updates via Supabase
  useEffect(() => {
    const channel = supabase
      .channel('orchestration-agents')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orchestration_agents'
        },
        (payload) => {
          console.log('Agent change detected:', payload);
          // Invalidate and refetch agents on any change
          queryClient.invalidateQueries({ queryKey: ['orchestration', 'agents'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return {
    agents,
    isLoading,
    error,
  };
}
