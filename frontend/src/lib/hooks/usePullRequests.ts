import { useQuery, UseQueryResult } from '@tanstack/react-query';
import { PullRequest } from '@gaopulse/shared';
import { ApiError } from '../api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:3001';

/**
 * Fetch pull requests for a single repository with authentication.
 *
 * @param repositoryId - Repository ID to fetch pull requests from
 * @returns Promise resolving to array of pull requests
 */
async function fetchPullRequestsForRepository(repositoryId: string): Promise<PullRequest[]> {
  const token = localStorage.getItem('auth_token');

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  const response = await fetch(`${API_BASE_URL}/api/repositories/${repositoryId}/pulls`, {
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      error: 'Unknown error',
      message: response.statusText,
    }));

    throw new ApiError(
      errorData.message || errorData.error || 'Failed to fetch pull requests',
      response.status,
      errorData.details !== undefined ? errorData.details : errorData
    );
  }

  const data = await response.json();
  return data.pulls || data.data || [];
}

/**
 * React Query hook for fetching pull requests from multiple repositories.
 *
 * Fetches pull requests from all provided repositories in parallel and aggregates
 * the results into a single array. Cache-first strategy displays cached data
 * immediately while syncing in the background.
 *
 * @param repositoryIds - Array of repository IDs to fetch pull requests from
 * @returns Query result with aggregated pull requests array, loading state, and error
 *
 * @example
 * ```tsx
 * const { data: pullRequests, isLoading, isFetching, error } = usePullRequests(repositoryIds);
 *
 * if (isLoading) return <Spinner />;
 * if (error) return <ErrorMessage error={error} />;
 *
 * return (
 *   <div>
 *     {isFetching && <SyncIndicator />}
 *     <PullRequestList pulls={pullRequests} />
 *   </div>
 * );
 * ```
 */
export function usePullRequests(
  repositoryIds: string[]
): UseQueryResult<PullRequest[], Error> {
  return useQuery({
    queryKey: ['pullRequests', repositoryIds],
    queryFn: async () => {
      if (!repositoryIds.length) {
        return [];
      }

      // Fetch pull requests from all repositories in parallel
      const pullsPromises = repositoryIds.map((id) =>
        fetchPullRequestsForRepository(id).catch((error) => {
          console.error(`Failed to fetch pull requests for repository ${id}:`, error);
          // Return empty array on error to allow partial success
          return [] as PullRequest[];
        })
      );

      const pullsArrays = await Promise.all(pullsPromises);

      // Flatten and aggregate all pull requests
      return pullsArrays.flat();
    },
    enabled: repositoryIds.length > 0,
  });
}
