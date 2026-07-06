import { useState, useEffect, useCallback } from 'react';
import { Repository } from '@/types/repository';
import { repositorySyncService } from '@/lib/repositorySyncService';
import { SyncResult } from '@/lib/syncService';

interface UseRepositorySyncOptions {
  projectId: string;
  autoSync?: boolean; // Auto-sync on mount
  syncInterval?: number; // Auto-sync interval in ms (disabled by default)
}

interface UseRepositorySyncReturn {
  repositories: Repository[] | null;
  loading: boolean;
  error: Error | null;
  syncing: boolean;
  fromCache: boolean;
  throttled: boolean;
  notModified: boolean;
  sync: (force?: boolean) => Promise<void>;
  invalidate: () => void;
  createRepository: (data: any) => Promise<Repository>;
  deleteRepository: (id: string) => Promise<void>;
  updateRepository: (id: string, data: Partial<Repository>) => Promise<Repository>;
}

/**
 * React hook for repository syncing with cache-first strategy
 *
 * Features:
 * - Instant load from cache
 * - Background sync with throttling (1/min)
 * - Automatic cache invalidation on mutations
 * - Optional auto-sync interval
 *
 * @example
 * ```tsx
 * const { repositories, loading, sync, createRepository } = useRepositorySync({
 *   projectId: '123',
 *   autoSync: true,
 * });
 *
 * // Repositories load instantly from cache
 * // Background sync happens automatically
 * ```
 */
export function useRepositorySync({
  projectId,
  autoSync = true,
  syncInterval,
}: UseRepositorySyncOptions): UseRepositorySyncReturn {
  const [repositories, setRepositories] = useState<Repository[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMetadata, setSyncMetadata] = useState({
    fromCache: false,
    throttled: false,
    notModified: false,
  });

  /**
   * Perform sync operation
   */
  const sync = useCallback(
    async (force: boolean = false) => {
      setSyncing(true);
      setError(null);

      try {
        const result: SyncResult<Repository[] | null> =
          await repositorySyncService.syncProjectRepositories(projectId, force);

        if (result.data) {
          setRepositories(result.data);
        }

        setSyncMetadata({
          fromCache: result.fromCache,
          throttled: result.throttled,
          notModified: result.notModified,
        });
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Sync failed');
        setError(error);
        console.error('Repository sync error:', error);

        // Try to load from cache on error
        const cached = repositorySyncService.getCachedRepositories(projectId);
        if (cached) {
          setRepositories(cached);
          setSyncMetadata({
            fromCache: true,
            throttled: false,
            notModified: false,
          });
        }
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [projectId]
  );

  /**
   * Invalidate cache
   */
  const invalidate = useCallback(() => {
    repositorySyncService.invalidateProjectRepositories(projectId);
    setRepositories(null);
    setSyncMetadata({
      fromCache: false,
      throttled: false,
      notModified: false,
    });
  }, [projectId]);

  /**
   * Create repository with cache invalidation
   */
  const createRepository = useCallback(
    async (data: any) => {
      const repository = await repositorySyncService.createRepository(data);
      await sync(true); // Force sync after create
      return repository;
    },
    [sync]
  );

  /**
   * Delete repository with cache invalidation
   */
  const deleteRepository = useCallback(
    async (id: string) => {
      await repositorySyncService.deleteRepository(id, projectId);
      await sync(true); // Force sync after delete
    },
    [projectId, sync]
  );

  /**
   * Update repository with cache invalidation
   */
  const updateRepository = useCallback(
    async (id: string, data: Partial<Repository>) => {
      const repository = await repositorySyncService.updateRepository(
        id,
        projectId,
        data
      );
      await sync(true); // Force sync after update
      return repository;
    },
    [projectId, sync]
  );

  // Initial sync on mount
  useEffect(() => {
    if (autoSync) {
      sync(false);
    } else {
      // Just load from cache without syncing
      const cached = repositorySyncService.getCachedRepositories(projectId);
      if (cached) {
        setRepositories(cached);
        setSyncMetadata({
          fromCache: true,
          throttled: false,
          notModified: false,
        });
      }
      setLoading(false);
    }
  }, [projectId, autoSync, sync]);

  // Optional periodic sync
  useEffect(() => {
    if (!syncInterval) return;

    const intervalId = setInterval(() => {
      sync(false);
    }, syncInterval);

    return () => clearInterval(intervalId);
  }, [syncInterval, sync]);

  return {
    repositories,
    loading,
    error,
    syncing,
    fromCache: syncMetadata.fromCache,
    throttled: syncMetadata.throttled,
    notModified: syncMetadata.notModified,
    sync,
    invalidate,
    createRepository,
    deleteRepository,
    updateRepository,
  };
}
