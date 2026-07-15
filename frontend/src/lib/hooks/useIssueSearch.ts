import { useEffect, useState } from 'react';
import { useQuery, useQueryClient, UseQueryResult } from '@tanstack/react-query';
import { Issue } from '@gaopulse/shared';
import { ApiError, handleAuthFailure } from '../api';
import { useSyncJobs } from '@/hooks/useSyncJobs';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:3001';

export interface IssueSearchResponse {
  data: Issue[];
  count: number;
  query: string;
  cached?: boolean;
  syncTriggered?: boolean;
}

/**
 * Search issues across project repositories.
 *
 * Flow (cache-first + background remote):
 * 1. Backend returns cached results instantly (cached: true, syncTriggered: true)
 * 2. Backend fires remote search in the background (creates sync_jobs)
 * 3. This hook detects active sync jobs via useSyncJobs and refetches every 2s
 * 4. When sync jobs complete, does a final refetch to pick up updated results
 *
 * @param projectId - Project ID to search within
 * @param query - Search query string
 * @returns Query result with search response, loading state, and error
 */
async function searchIssues(projectId: string, query: string): Promise<IssueSearchResponse> {
  const token = localStorage.getItem('auth_token');

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  const response = await fetch(
    `${API_BASE_URL}/api/projects/${projectId}/issues/search?q=${encodeURIComponent(query)}`,
    { headers }
  );

  if (!response.ok) {
    // Handle authentication failures (expired/invalid token)
    if (response.status === 401 || response.status === 403) {
      handleAuthFailure();
    }

    const errorData = await response.json().catch(() => ({
      error: 'Unknown error',
      message: response.statusText,
    }));

    throw new ApiError(
      errorData.message || errorData.error || 'Failed to search issues',
      response.status,
      errorData.details !== undefined ? errorData.details : errorData
    );
  }

  return response.json();
}

export function useIssueSearch(
  projectId: string,
  query: string
): UseQueryResult<IssueSearchResponse, Error> {
  const queryClient = useQueryClient();
  const { hasActiveJobs } = useSyncJobs();
  const [wasSyncing, setWasSyncing] = useState(false);

  const result = useQuery<IssueSearchResponse, Error>({
    queryKey: ['issueSearch', projectId, query],
    queryFn: () => searchIssues(projectId, query),
    enabled: query.trim().length > 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    // Refetch every 2s while sync jobs are active (background remote search running)
    refetchInterval: hasActiveJobs ? 2000 : false,
  });

  // Track sync state: when jobs were active and now complete, do a final refetch
  useEffect(() => {
    if (hasActiveJobs) {
      setWasSyncing(true);
    } else if (wasSyncing) {
      // Sync jobs transitioned from active -> complete: refetch to pick up new results
      queryClient.invalidateQueries({ queryKey: ['issueSearch', projectId, query] });
      setWasSyncing(false);
    }
  }, [hasActiveJobs, wasSyncing, queryClient, projectId, query]);

  return result;
}
