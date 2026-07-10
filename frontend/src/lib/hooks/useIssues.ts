import { useQuery, UseQueryResult } from '@tanstack/react-query';
import { Issue } from '@gaopulse/shared';
import { ApiError } from '../api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:3001';

/**
 * Fetch issues for a single repository with authentication.
 *
 * @param repositoryId - Repository ID to fetch issues from
 * @returns Promise resolving to array of issues
 */
async function fetchIssuesForRepository(repositoryId: string): Promise<Issue[]> {
  const token = localStorage.getItem('auth_token');

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  const response = await fetch(`${API_BASE_URL}/api/repositories/${repositoryId}/issues`, {
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      error: 'Unknown error',
      message: response.statusText,
    }));

    throw new ApiError(
      errorData.message || errorData.error || 'Failed to fetch issues',
      response.status,
      errorData.details !== undefined ? errorData.details : errorData
    );
  }

  const data = await response.json();
  return data.issues || data.data || [];
}

/**
 * React Query hook for fetching issues from multiple repositories.
 *
 * Fetches issues from all provided repositories in parallel and aggregates
 * the results into a single array. Cache-first strategy displays cached data
 * immediately while syncing in the background.
 *
 * @param repositoryIds - Array of repository IDs to fetch issues from
 * @returns Query result with aggregated issues array, loading state, and error
 *
 * @example
 * ```tsx
 * const { data: issues, isLoading, isFetching, error } = useIssues(repositoryIds);
 *
 * if (isLoading) return <Spinner />;
 * if (error) return <ErrorMessage error={error} />;
 *
 * return (
 *   <div>
 *     {isFetching && <SyncIndicator />}
 *     <IssueList issues={issues} />
 *   </div>
 * );
 * ```
 */
export function useIssues(
  repositoryIds: string[]
): UseQueryResult<Issue[], Error> {
  return useQuery({
    queryKey: ['issues', repositoryIds],
    queryFn: async () => {
      if (!repositoryIds.length) {
        return [];
      }

      // Fetch issues from all repositories in parallel
      const issuesPromises = repositoryIds.map((id) =>
        fetchIssuesForRepository(id).catch((error) => {
          console.error(`Failed to fetch issues for repository ${id}:`, error);
          // Return empty array on error to allow partial success
          return [] as Issue[];
        })
      );

      const issuesArrays = await Promise.all(issuesPromises);

      // Flatten and aggregate all issues
      return issuesArrays.flat();
    },
    enabled: repositoryIds.length > 0,
  });
}
