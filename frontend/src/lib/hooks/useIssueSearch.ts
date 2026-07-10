import { useQuery, UseQueryResult } from '@tanstack/react-query';
import { Issue } from '@gaopulse/shared';
import { ApiError, handleAuthFailure } from '../api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:3001';

export interface IssueSearchSyncStatus {
  repositoryId: string;
  displayName: string;
  provider: string;
  status: 'success' | 'failed' | 'skipped';
  found?: number;
  synced?: number;
  cached?: number;
  errors?: number;
  error?: string;
  reason?: string;
}

export interface IssueSearchResponse {
  data: Issue[];
  count: number;
  query: string;
  sync: {
    repositories: IssueSearchSyncStatus[];
    total: number;
    successful: number;
    failed: number;
    skipped: number;
  };
}

/**
 * Search issues across project repositories.
 *
 * Backend performs cache-first search then triggers parallel API search for
 * each repository, syncs found issues to DB, and returns combined results with
 * sync status.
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
  return useQuery({
    queryKey: ['issueSearch', projectId, query],
    queryFn: () => searchIssues(projectId, query),
    enabled: query.trim().length > 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
}
