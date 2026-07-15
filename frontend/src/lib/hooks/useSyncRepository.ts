import { useMutation, useQueryClient, UseMutationResult } from '@tanstack/react-query';
import { ApiError } from '../api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:3001';

interface SyncRepositoryParams {
  repositoryId: string;
  syncType?: 'issues' | 'pull_requests' | 'full';
}

interface SyncRepositoryResponse {
  success: boolean;
  message: string;
  jobId?: string;
}

/**
 * Trigger synchronization for a repository.
 *
 * @param params - Repository ID and optional sync type
 * @returns Promise resolving to sync response
 */
async function syncRepository(params: SyncRepositoryParams): Promise<SyncRepositoryResponse> {
  const { repositoryId, syncType = 'full' } = params;
  const token = localStorage.getItem('auth_token');

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  const response = await fetch(`${API_BASE_URL}/api/repositories/${repositoryId}/sync`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ syncType }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      error: 'Unknown error',
      message: response.statusText,
    }));

    throw new ApiError(
      errorData.message || errorData.error || 'Failed to sync repository',
      response.status,
      errorData.details !== undefined ? errorData.details : errorData
    );
  }

  const data = await response.json();

  // The backend returns 200 with success:false for expected provider-side
  // failures (expired/invalid token, rate limit). Surface those as errors here
  // so the mutation's onError (console.warn) fires — without triggering a
  // browser-level "Failed to load resource" console error.
  if (data && data.success === false) {
    throw new ApiError(
      data.message || data.error || 'Sync failed',
      response.status,
      data
    );
  }

  return data;
}

/**
 * React Query mutation hook for triggering repository synchronization.
 *
 * Triggers on-demand sync for a repository and invalidates related queries
 * on success to refetch updated data from cache.
 *
 * @returns Mutation result with mutate function, loading state, and error
 *
 * @example
 * ```tsx
 * const { mutate: syncRepo, isPending, error } = useSyncRepository();
 *
 * const handleSync = () => {
 *   syncRepo(
 *     { repositoryId: repo.id, syncType: 'issues' },
 *     {
 *       onSuccess: () => {
 *         toast.success('Sync completed');
 *       },
 *       onError: (error) => {
 *         toast.error(`Sync failed: ${error.message}`);
 *       },
 *     }
 *   );
 * };
 *
 * return (
 *   <button onClick={handleSync} disabled={isPending}>
 *     {isPending ? 'Syncing...' : 'Sync Repository'}
 *   </button>
 * );
 * ```
 *
 * @example
 * With async/await using mutateAsync:
 * ```tsx
 * const { mutateAsync: syncRepo } = useSyncRepository();
 *
 * const handleSync = async () => {
 *   try {
 *     await syncRepo({ repositoryId: repo.id });
 *     toast.success('Sync completed');
 *   } catch (error) {
 *     toast.error(`Sync failed: ${error.message}`);
 *   }
 * };
 * ```
 */
export function useSyncRepository(): UseMutationResult<
  SyncRepositoryResponse,
  Error,
  SyncRepositoryParams,
  unknown
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: syncRepository,
    onSuccess: (_data, variables) => {
      // Invalidate issues and pull requests queries to refetch updated data
      // Use broad invalidation to catch all related queries
      queryClient.invalidateQueries({
        queryKey: ['issues'],
        refetchType: 'active', // Only refetch queries currently being used
      });

      queryClient.invalidateQueries({
        queryKey: ['pullRequests'],
        refetchType: 'active',
      });

      // Also invalidate repositories query to update last_sync_at timestamp
      queryClient.invalidateQueries({
        queryKey: ['repositories'],
        refetchType: 'active',
      });

      console.log(`Successfully synced repository ${variables.repositoryId}`);
    },
    onError: (error, variables) => {
      // Sync failures are non-fatal: the UI continues to display cached data.
      // A 401/4xx from the provider typically means the stored repository token
      // is expired or invalid, which is an expected runtime condition rather than
      // an application error. Log as a warning so it does not pollute the console
      // error stream.
      console.warn(`Failed to sync repository ${variables.repositoryId}:`, error);
    },
  });
}
