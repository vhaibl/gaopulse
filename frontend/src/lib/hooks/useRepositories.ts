import { useQuery, UseQueryResult } from '@tanstack/react-query';
import { api } from '../api';
import { Repository } from '@gaopulse/shared';

/**
 * React Query hook for fetching repositories by project ID.
 *
 * @param projectId - The project ID to fetch repositories for
 * @returns Query result with repositories array, loading state, and error
 *
 * @example
 * ```tsx
 * const { data: repositories, isLoading, error } = useRepositories(projectId);
 *
 * if (isLoading) return <Spinner />;
 * if (error) return <ErrorMessage error={error} />;
 * return <RepositoryList repositories={repositories} />;
 * ```
 */
export function useRepositories(
  projectId: string
): UseQueryResult<Repository[], Error> {
  return useQuery({
    queryKey: ['repositories', projectId],
    queryFn: async () => {
      const response = await api.repositories.listByProject(projectId);
      // Backend returns { repositories: [...] }
      return response.repositories || response.data || [];
    },
    enabled: !!projectId,
  });
}
