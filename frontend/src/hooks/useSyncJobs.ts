'use client';

import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';

export interface SyncJob {
  id: string;
  repository_id: string;
  sync_type: 'issues' | 'pull_requests' | 'full';
  status: 'pending' | 'running' | 'completed' | 'failed';
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  created_at: string;
  repository?: {
    id: string;
    display_name: string;
    provider: string;
    owner_name: string;
    repo_name: string;
  };
}

async function fetchActiveJobs(): Promise<SyncJob[]> {
  const response = await api.sync.getActiveJobs();
  return response.data || [];
}

/**
 * Hook for tracking active (pending/running) sync jobs in real time.
 *
 * Uses Supabase Realtime subscription on the `sync_jobs` table for instant
 * updates, with a 2-second polling fallback for robustness.
 */
export function useSyncJobs() {
  const queryClient = useQueryClient();

  const { data: activeJobs = [], isLoading, error } = useQuery<SyncJob[], Error>({
    queryKey: ['sync', 'active-jobs'],
    queryFn: fetchActiveJobs,
    refetchInterval: 2000, // Poll every 2s as fallback
    refetchOnWindowFocus: true,
  });

  // Subscribe to real-time sync_jobs changes.
  // Use a unique channel name per hook instance: several components mount this
  // hook at once (e.g. GlobalSyncIndicator in the layout plus the issues/pulls
  // page). Supabase keys channels by name, so a shared name makes the second
  // caller invoke `.on('postgres_changes', ...)` on an already-subscribed
  // channel, which throws "cannot add postgres_changes callbacks after
  // subscribe()".
  const channelIdRef = useRef<string>('');
  if (!channelIdRef.current) {
    channelIdRef.current = `sync-jobs-active-${Math.random().toString(36).slice(2)}`;
  }

  useEffect(() => {
    const channel = supabase
      .channel(channelIdRef.current)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sync_jobs',
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['sync', 'active-jobs'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const count = activeJobs.length;
  const hasActiveJobs = count > 0;

  return {
    activeJobs,
    hasActiveJobs,
    count,
    isLoading,
    error,
  };
}
