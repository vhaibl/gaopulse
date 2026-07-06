import { Repository } from '@/types/repository';
import { syncService, SyncConfig, SyncResult } from './syncService';

/**
 * Repository-specific sync service
 * Provides high-level methods for syncing repository data
 * with built-in throttling (1 sync per minute per repository list)
 */
class RepositorySyncService {
  private readonly REPO_THROTTLE_MS = 60000; // 1 minute

  /**
   * Sync repositories for a specific project
   *
   * @param projectId - Project ID to sync repositories for
   * @param forceSync - Force sync even if throttled (default: false)
   * @returns Sync result with repository data
   */
  async syncProjectRepositories(
    projectId: string,
    forceSync: boolean = false
  ): Promise<SyncResult<Repository[] | null>> {
    const config: SyncConfig = {
      cacheKey: `project_${projectId}_repositories`,
      throttleMs: this.REPO_THROTTLE_MS,
    };

    return syncService.sync<Repository[]>(
      `/api/projects/${projectId}/repositories`,
      config,
      forceSync
    );
  }

  /**
   * Get cached repositories without syncing
   *
   * @param projectId - Project ID
   * @returns Cached repositories or null
   */
  getCachedRepositories(projectId: string): Repository[] | null {
    return syncService.getCached<Repository[]>(
      `project_${projectId}_repositories`
    );
  }

  /**
   * Invalidate cache for a project's repositories
   * Call this after creating, updating, or deleting a repository
   *
   * @param projectId - Project ID
   */
  invalidateProjectRepositories(projectId: string): void {
    syncService.invalidateCache(`project_${projectId}_repositories`);
  }

  /**
   * Check if repositories are cached and fresh
   *
   * @param projectId - Project ID
   * @param maxAgeMs - Maximum age in milliseconds (optional)
   * @returns true if cached and not expired
   */
  hasCachedRepositories(projectId: string, maxAgeMs?: number): boolean {
    return syncService.hasCached(
      `project_${projectId}_repositories`,
      maxAgeMs
    );
  }

  /**
   * Create a new repository and invalidate cache
   *
   * @param data - Repository creation data
   * @returns Created repository
   */
  async createRepository(data: any): Promise<Repository> {
    const response = await this.fetchApi('/api/repositories', {
      method: 'POST',
      body: JSON.stringify(data),
    });

    // Invalidate cache for the project
    this.invalidateProjectRepositories(data.project_id);

    return response;
  }

  /**
   * Delete a repository and invalidate cache
   *
   * @param id - Repository ID
   * @param projectId - Project ID (for cache invalidation)
   */
  async deleteRepository(id: string, projectId: string): Promise<void> {
    await this.fetchApi(`/api/repositories/${id}`, {
      method: 'DELETE',
    });

    // Invalidate cache for the project
    this.invalidateProjectRepositories(projectId);
  }

  /**
   * Update a repository and invalidate cache
   *
   * @param id - Repository ID
   * @param projectId - Project ID (for cache invalidation)
   * @param data - Update data
   */
  async updateRepository(
    id: string,
    projectId: string,
    data: Partial<Repository>
  ): Promise<Repository> {
    const response = await this.fetchApi(`/api/repositories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });

    // Invalidate cache for the project
    this.invalidateProjectRepositories(projectId);

    return response;
  }

  /**
   * Internal fetch helper
   */
  private async fetchApi(endpoint: string, options: RequestInit = {}): Promise<any> {
    const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    };

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({
        error: 'Unknown error',
        message: response.statusText,
      }));

      throw new Error(
        errorData.message || errorData.error || `HTTP ${response.status}`
      );
    }

    return response.json();
  }
}

// Export singleton instance
export const repositorySyncService = new RepositorySyncService();
