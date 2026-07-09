import { SupabaseClient } from '@supabase/supabase-js';
import { logger } from './logger';

export interface SyncThrottleCheck {
  allowed: boolean;
  waitSeconds?: number;
  lastSyncAt?: string;
}

const THROTTLE_MS = 60 * 1000; // Max one sync per minute per repository

/**
 * Check if a repository sync should be throttled.
 *
 * Enforces a per-repository minimum interval between syncs to avoid
 * hammering provider APIs. The `force` flag skips the throttle check.
 *
 * @param supabase - Supabase client
 * @param repositoryId - Repository UUID
 * @param force - Skip throttle check (default false)
 * @returns Throttle check result
 */
export async function checkSyncThrottle(
  supabase: SupabaseClient,
  repositoryId: string,
  force = false
): Promise<SyncThrottleCheck> {
  if (force) {
    return { allowed: true };
  }

  try {
    const { data: repository, error } = await supabase
      .from('repositories')
      .select('last_sync_at')
      .eq('id', repositoryId)
      .single();

    if (error || !repository) {
      logger.error('Failed to fetch repository for throttle check', {
        repositoryId,
        error,
      });
      return { allowed: true }; // Fail open
    }

    if (repository.last_sync_at) {
      const lastSyncTime = new Date(repository.last_sync_at).getTime();
      const timeSinceLastSync = Date.now() - lastSyncTime;

      if (timeSinceLastSync < THROTTLE_MS) {
        const waitSeconds = Math.ceil((THROTTLE_MS - timeSinceLastSync) / 1000);
        return {
          allowed: false,
          waitSeconds,
          lastSyncAt: repository.last_sync_at,
        };
      }
    }

    return { allowed: true };
  } catch (error) {
    logger.error('Exception during sync throttle check', { repositoryId, error });
    return { allowed: true }; // Fail open
  }
}
