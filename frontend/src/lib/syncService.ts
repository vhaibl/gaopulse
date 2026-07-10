/**
 * Cache entry with metadata for ETags and sync tracking
 */
interface CacheEntry<T> {
  data: T;
  etag?: string;
  timestamp: number;
  lastSyncTimestamp: number;
}

/**
 * Sync configuration per resource
 */
interface SyncConfig {
  throttleMs: number; // Minimum time between syncs
  cacheKey: string;
}

/**
 * Sync result with status information
 */
interface SyncResult<T> {
  data: T;
  fromCache: boolean;
  synced: boolean;
  throttled: boolean;
  notModified: boolean;
}

import { handleAuthFailure } from './api';

/**
 * Core sync service with cache-first strategy
 * - Loads from cache instantly
 * - Triggers on-demand sync
 * - Uses conditional GET with ETag
 * - Updates cache on changes
 * - Includes sync throttling (configurable per resource)
 */
class CoreSyncService {
  private readonly API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
  private readonly CACHE_VERSION = 'v1';

  /**
   * Get authentication token
   */
  private getAuthToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('auth_token');
  }

  /**
   * Generate cache key with versioning
   */
  private getCacheKey(key: string): string {
    return `sync_cache_${this.CACHE_VERSION}_${key}`;
  }

  /**
   * Load data from cache
   */
  private loadFromCache<T>(cacheKey: string): CacheEntry<T> | null {
    if (typeof window === 'undefined') return null;

    try {
      const cached = localStorage.getItem(this.getCacheKey(cacheKey));
      if (!cached) return null;

      const entry: CacheEntry<T> = JSON.parse(cached);
      return entry;
    } catch (error) {
      console.error('Cache load error:', error);
      return null;
    }
  }

  /**
   * Save data to cache with metadata
   */
  private saveToCache<T>(cacheKey: string, data: T, etag?: string): void {
    if (typeof window === 'undefined') return;

    try {
      const entry: CacheEntry<T> = {
        data,
        etag,
        timestamp: Date.now(),
        lastSyncTimestamp: Date.now(),
      };

      localStorage.setItem(
        this.getCacheKey(cacheKey),
        JSON.stringify(entry)
      );
    } catch (error) {
      console.error('Cache save error:', error);
    }
  }

  /**
   * Update last sync timestamp without changing data
   */
  private updateSyncTimestamp(cacheKey: string): void {
    if (typeof window === 'undefined') return;

    const cached = this.loadFromCache(cacheKey);
    if (cached) {
      cached.lastSyncTimestamp = Date.now();
      try {
        localStorage.setItem(
          this.getCacheKey(cacheKey),
          JSON.stringify(cached)
        );
      } catch (error) {
        console.error('Timestamp update error:', error);
      }
    }
  }

  /**
   * Check if sync is throttled
   */
  private isThrottled(cacheKey: string, throttleMs: number): boolean {
    const cached = this.loadFromCache(cacheKey);
    if (!cached) return false;

    const timeSinceLastSync = Date.now() - cached.lastSyncTimestamp;
    return timeSinceLastSync < throttleMs;
  }

  /**
   * Perform HTTP request with conditional GET support
   */
  private async fetchWithETag<T>(
    endpoint: string,
    etag?: string,
    options: RequestInit = {}
  ): Promise<{ data: T | null; etag?: string; notModified: boolean }> {
    const token = this.getAuthToken();

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(etag && { 'If-None-Match': etag }),
      ...options.headers,
    };

    const response = await fetch(`${this.API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    // 304 Not Modified - data hasn't changed
    if (response.status === 304) {
      return { data: null, notModified: true };
    }

    // Handle authentication failures (expired/invalid token)
    if (response.status === 401 || response.status === 403) {
      handleAuthFailure();
      throw new Error('Authentication failed. Redirecting to login...');
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({
        error: 'Unknown error',
        message: response.statusText,
      }));

      throw new Error(
        errorData.message || errorData.error || `HTTP ${response.status}`
      );
    }

    const data = await response.json();
    const responseETag = response.headers.get('ETag') || undefined;

    return { data, etag: responseETag, notModified: false };
  }

  /**
   * Core sync method with cache-first strategy
   *
   * @param endpoint - API endpoint to sync from
   * @param config - Sync configuration
   * @param forceSync - Force sync even if throttled
   * @returns Sync result with data and metadata
   */
  async sync<T>(
    endpoint: string,
    config: SyncConfig,
    forceSync: boolean = false
  ): Promise<SyncResult<T | null>> {
    const { cacheKey, throttleMs } = config;

    // Step 1: Load from cache instantly
    const cached = this.loadFromCache<T>(cacheKey);

    // Step 2: Check throttling (unless forced)
    if (!forceSync && cached && this.isThrottled(cacheKey, throttleMs)) {
      return {
        data: cached.data,
        fromCache: true,
        synced: false,
        throttled: true,
        notModified: false,
      };
    }

    // Step 3: Trigger on-demand sync with conditional GET
    try {
      const { data, etag, notModified } = await this.fetchWithETag<T>(
        endpoint,
        cached?.etag
      );

      // Step 4a: Not modified - update sync timestamp only
      if (notModified && cached) {
        this.updateSyncTimestamp(cacheKey);
        return {
          data: cached.data,
          fromCache: true,
          synced: true,
          throttled: false,
          notModified: true,
        };
      }

      // Step 4b: Data changed or new - update cache
      if (data !== null) {
        this.saveToCache(cacheKey, data, etag);
        return {
          data,
          fromCache: false,
          synced: true,
          throttled: false,
          notModified: false,
        };
      }

      // Fallback to cache if available
      return {
        data: cached?.data || null,
        fromCache: !!cached,
        synced: false,
        throttled: false,
        notModified: false,
      };
    } catch (error) {
      console.error('Sync error:', error);

      // On error, return cached data if available
      if (cached) {
        return {
          data: cached.data,
          fromCache: true,
          synced: false,
          throttled: false,
          notModified: false,
        };
      }

      throw error;
    }
  }

  /**
   * Get data from cache only (no sync)
   */
  getCached<T>(cacheKey: string): T | null {
    const cached = this.loadFromCache<T>(cacheKey);
    return cached?.data || null;
  }

  /**
   * Invalidate cache for a specific key
   */
  invalidateCache(cacheKey: string): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(this.getCacheKey(cacheKey));
  }

  /**
   * Clear all sync cache
   */
  clearAllCache(): void {
    if (typeof window === 'undefined') return;

    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(`sync_cache_${this.CACHE_VERSION}_`)) {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      console.error('Cache clear error:', error);
    }
  }

  /**
   * Check if cache exists and is not expired
   */
  hasCached(cacheKey: string, maxAgeMs?: number): boolean {
    const cached = this.loadFromCache(cacheKey);
    if (!cached) return false;

    if (maxAgeMs) {
      const age = Date.now() - cached.timestamp;
      return age < maxAgeMs;
    }

    return true;
  }
}

// Export singleton instance
export const syncService = new CoreSyncService();

// Export types
export type { SyncConfig, SyncResult, CacheEntry };
