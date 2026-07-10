import { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '../utils/logger';

type ProviderType = 'github' | 'gitcode';

interface RateLimitInfo {
  requests_remaining: number;
  requests_limit: number;
  reset_at: Date;
}

export class RateLimitService {
  constructor(private supabase: SupabaseClient) {}

  /**
   * Update rate limit information for a repository
   */
  async updateRateLimit(
    repositoryId: string,
    provider: ProviderType,
    rateLimitInfo: RateLimitInfo
  ): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('rate_limit_tracker')
        .upsert(
          {
            repository_id: repositoryId,
            provider,
            requests_remaining: rateLimitInfo.requests_remaining,
            requests_limit: rateLimitInfo.requests_limit,
            reset_at: rateLimitInfo.reset_at.toISOString(),
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: 'repository_id,provider',
            ignoreDuplicates: false,
          }
        );

      if (error) {
        logger.error('Failed to update rate limit', { repositoryId, provider, error });
        throw error;
      }

      logger.debug('Rate limit updated', {
        repositoryId,
        provider,
        remaining: rateLimitInfo.requests_remaining,
        limit: rateLimitInfo.requests_limit,
        reset_at: rateLimitInfo.reset_at,
      });
    } catch (error) {
      logger.error('Exception updating rate limit', { repositoryId, provider, error });
      throw error;
    }
  }

  /**
   * Get current rate limit information for a repository
   */
  async getRateLimit(
    repositoryId: string,
    provider: ProviderType
  ): Promise<RateLimitInfo | null> {
    try {
      const { data, error } = await this.supabase
        .from('rate_limit_tracker')
        .select('requests_remaining, requests_limit, reset_at')
        .eq('repository_id', repositoryId)
        .eq('provider', provider)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No rate limit record found
          return null;
        }
        logger.error('Failed to get rate limit', { repositoryId, provider, error });
        throw error;
      }

      if (!data) return null;

      return {
        requests_remaining: data.requests_remaining,
        requests_limit: data.requests_limit,
        reset_at: new Date(data.reset_at),
      };
    } catch (error) {
      logger.error('Exception getting rate limit', { repositoryId, provider, error });
      throw error;
    }
  }

  /**
   * Check if rate limit allows making a request
   * Returns true if request can be made, false otherwise
   */
  async canMakeRequest(
    repositoryId: string,
    provider: ProviderType,
    minRemainingRequests: number = 10
  ): Promise<{ allowed: boolean; reason?: string }> {
    try {
      const rateLimitInfo = await this.getRateLimit(repositoryId, provider);

      // If no rate limit info exists, allow the request (first time)
      if (!rateLimitInfo) {
        return { allowed: true };
      }

      // Check if rate limit has reset
      const now = new Date();
      if (rateLimitInfo.reset_at < now) {
        // Rate limit has reset, allow the request
        return { allowed: true };
      }

      // Check if enough requests remain
      if (rateLimitInfo.requests_remaining < minRemainingRequests) {
        const waitSeconds = Math.ceil(
          (rateLimitInfo.reset_at.getTime() - now.getTime()) / 1000
        );
        return {
          allowed: false,
          reason: `Rate limit threshold reached. ${rateLimitInfo.requests_remaining} requests remaining (minimum: ${minRemainingRequests}). Resets in ${waitSeconds} seconds.`,
        };
      }

      return { allowed: true };
    } catch (error) {
      logger.error('Exception checking rate limit', { repositoryId, provider, error });
      // Allow request if check fails (fail open)
      return { allowed: true };
    }
  }

  /**
   * Get rate limit status for all repositories in a project
   */
  async getProjectRateLimits(projectId: string): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('rate_limit_tracker')
        .select(`
          *,
          repository:repositories!inner(id, display_name, provider, project_id)
        `)
        .eq('repository.project_id', projectId);

      if (error) {
        logger.error('Failed to get project rate limits', { projectId, error });
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error('Exception getting project rate limits', { projectId, error });
      throw error;
    }
  }
}

export default RateLimitService;
