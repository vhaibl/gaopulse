'use client';

import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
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

export interface AllSyncJobsFilters {
  status?: 'all' | 'pending' | 'running' | 'completed' | 'failed';
  repositoryId?: string;
  limit?: number;
}

/**
 * Fetch all sync jobs from the backend.
 * Since there's no backend endpoint for all jobs yet, we'll fetch from Supabase directly.
 */
async function fetchAllSyncJobs(filters: AllSyncJobsFilters = {}): Promise<SyncJob[]> {
  let query = supabase
    .from('sync_jobs')
    .select(`
      id,
      repository_id,
      sync_type,
      status,
      started_at,
      completed_at,
      error_message,
      created_at,
      repositories!inner(id, display_name, provider, owner_name, repo_name)
    `)
    .order('created_at', { ascending: false });

  // Apply status filter
  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }

  // Apply repository filter
  if (filters.repositoryId) {
    query = query.eq('repository_id', filters.repositoryId);
  }

  // Apply limit
  if (filters.limit) {
    query = query.limit(filters.limit);
  } else {
    query = query.limit(100); // Default limit
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch sync jobs: ${error.message}`);
  }

  // Transform the response to match SyncJob interface
  const jobs = (data || []).map((job: any) => ({
    ...job,
    repository: Array.isArray(job.repositories) ? job.repositories[0] : job.repositories,
  }));

  return jobs as SyncJob[];
}

/**
 * Hook for managing all sync jobs with filtering, real-time updates, and actions.
 */
export function useAllSyncJobs(filters: AllSyncJobsFilters = {}) {
  const queryClient = useQueryClient();

  const queryKey = ['sync', 'all-jobs', filters];

  const { data: jobs = [], isLoading, error, refetch } = useQuery<SyncJob[], Error>({
    queryKey,
    queryFn: () => fetchAllSyncJobs(filters),
    refetchOnWindowFocus: true,
  });

  // Subscribe to real-time sync_jobs changes
  const channelIdRef = useRef<string>('');
  if (!channelIdRef.current) {
    channelIdRef.current = `sync-jobs-all-${Math.random().toString(36).slice(2)}`;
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
          queryClient.invalidateQueries({ queryKey: ['sync', 'all-jobs'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  // Retry mutation
  const retryMutation = useMutation({
    mutationFn: async (jobId: string) => {
      return api.sync.retryJob(jobId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sync', 'all-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['sync', 'active-jobs'] });
    },
  });

  // Cancel mutation
  const cancelMutation = useMutation({
    mutationFn: async (jobId: string) => {
      return api.sync.cancelJob(jobId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sync', 'all-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['sync', 'active-jobs'] });
    },
  });

  const retryJob = async (jobId: string) => {
    try {
      await retryMutation.mutateAsync(jobId);
    } catch (error) {
      console.error('Failed to retry job:', error);
      throw error;
    }
  };

  const cancelJob = async (jobId: string) => {
    try {
      await cancelMutation.mutateAsync(jobId);
    } catch (error) {
      console.error('Failed to cancel job:', error);
      throw error;
    }
  };

  return {
    jobs,
    isLoading,
    error,
    refetch,
    retryJob,
    cancelJob,
    isRetrying: retryMutation.isPending,
    isCancelling: cancelMutation.isPending,
  };
}
