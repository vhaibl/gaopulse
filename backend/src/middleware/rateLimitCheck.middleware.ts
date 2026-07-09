import { Request, Response, NextFunction } from 'express';
import { RateLimitService } from '../services/rateLimit.service';
import { logger } from '../utils/logger';

type ProviderType = 'github' | 'gitcode';

// Extend Express Request to include rate limit check results
declare global {
  namespace Express {
    interface Request {
      rateLimitCheck?: {
        repositoryId: string;
        allowed: boolean;
        reason?: string;
        retryAfter?: number;
      };
      rateLimitChecks?: Array<{
        repositoryId: string;
        allowed: boolean;
        reason?: string;
        retryAfter?: number;
      }>;
    }
  }
}

/**
 * Middleware to check rate limits for a single repository before sync
 * Repository ID should be in req.params.id
 * Minimum requests threshold: 10
 */
export const checkRepositoryRateLimit = (minRemainingRequests: number = 10) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const supabase = req.supabase;

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Repository ID is required',
        });
        return;
      }

      if (!supabase) {
        logger.warn('Supabase client not available in rate limit middleware');
        // Fail-open: allow request if check fails
        next();
        return;
      }

      // Fetch repository to get provider
      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .select('id, provider')
        .eq('id', id)
        .single();

      if (repoError || !repository) {
        logger.warn(`Repository not found for rate limit check: ${id}`);
        // Fail-open: allow request if repository not found (will be handled by controller)
        next();
        return;
      }

      // Check rate limit
      const rateLimitService = new RateLimitService(supabase);
      const checkResult = await rateLimitService.canMakeRequest(
        id,
        repository.provider as ProviderType,
        minRemainingRequests
      );

      if (!checkResult.allowed) {
        // Get detailed rate limit info for retry-after calculation
        const rateLimitInfo = await rateLimitService.getRateLimit(
          id,
          repository.provider as ProviderType
        );

        let retryAfter = 60; // Default to 60 seconds
        if (rateLimitInfo && rateLimitInfo.reset_at) {
          const now = new Date();
          const resetTime = new Date(rateLimitInfo.reset_at);
          retryAfter = Math.ceil((resetTime.getTime() - now.getTime()) / 1000);
          retryAfter = Math.max(retryAfter, 1); // At least 1 second
        }

        logger.info('Rate limit check blocked sync', {
          repositoryId: id,
          provider: repository.provider,
          reason: checkResult.reason,
          retryAfter,
        });

        res.status(429).json({
          error: 'Rate limit threshold reached',
          message: checkResult.reason || 'Rate limit threshold reached. Please try again later.',
          retry_after: retryAfter,
          repository_id: id,
        });
        return;
      }

      // Attach check result to request for potential use in controller
      req.rateLimitCheck = {
        repositoryId: id,
        allowed: true,
      };

      logger.debug('Rate limit check passed', {
        repositoryId: id,
        provider: repository.provider,
      });

      next();
    } catch (error) {
      logger.error('Rate limit check middleware error:', {
        error,
        repositoryId: req.params.id,
      });
      // Fail-open: allow request if check fails
      next();
    }
  };
};

/**
 * Middleware to check rate limits for multiple repositories before project sync
 * Repository IDs should be provided in req.body.repositoryIds or fetched from project
 * Returns 429 if ALL repositories are rate limited
 * Allows partial sync if at least one repository has sufficient rate limit
 */
export const checkProjectRateLimits = (minRemainingRequests: number = 10) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id: projectId } = req.params;
      const { repositoryIds } = req.body || {};
      const supabase = req.supabase;

      if (!projectId) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Project ID is required',
        });
        return;
      }

      if (!supabase) {
        logger.warn('Supabase client not available in project rate limit middleware');
        // Fail-open: allow request if check fails
        next();
        return;
      }

      // Fetch repositories for the project
      let repoQuery = supabase
        .from('repositories')
        .select('id, provider, display_name')
        .eq('project_id', projectId);

      // Filter by specific repository IDs if provided
      if (repositoryIds && Array.isArray(repositoryIds) && repositoryIds.length > 0) {
        repoQuery = repoQuery.in('id', repositoryIds);
      }

      const { data: repositories, error: repoError } = await repoQuery;

      if (repoError) {
        logger.error('Failed to fetch repositories for rate limit check:', repoError);
        // Fail-open: allow request if fetch fails
        next();
        return;
      }

      if (!repositories || repositories.length === 0) {
        logger.warn(`No repositories found for project: ${projectId}`);
        // Allow request to proceed (controller will handle empty repository list)
        next();
        return;
      }

      // Check rate limits for all repositories
      const rateLimitService = new RateLimitService(supabase);
      const checks: Array<{
        repositoryId: string;
        displayName: string;
        allowed: boolean;
        reason?: string;
        retryAfter?: number;
      }> = [];

      for (const repo of repositories) {
        const checkResult = await rateLimitService.canMakeRequest(
          repo.id,
          repo.provider as ProviderType,
          minRemainingRequests
        );

        let retryAfter: number | undefined;
        if (!checkResult.allowed) {
          const rateLimitInfo = await rateLimitService.getRateLimit(
            repo.id,
            repo.provider as ProviderType
          );

          if (rateLimitInfo && rateLimitInfo.reset_at) {
            const now = new Date();
            const resetTime = new Date(rateLimitInfo.reset_at);
            retryAfter = Math.ceil((resetTime.getTime() - now.getTime()) / 1000);
            retryAfter = Math.max(retryAfter, 1);
          }
        }

        checks.push({
          repositoryId: repo.id,
          displayName: repo.display_name,
          allowed: checkResult.allowed,
          reason: checkResult.reason,
          retryAfter,
        });
      }

      // Count blocked repositories
      const blockedCount = checks.filter(c => !c.allowed).length;
      const totalCount = checks.length;

      // Block sync only if ALL repositories are rate limited
      if (blockedCount === totalCount) {
        // Find earliest reset time for retry-after
        const retryAfters = checks
          .map(c => c.retryAfter)
          .filter((r): r is number => r !== undefined);
        const minRetryAfter = retryAfters.length > 0 ? Math.min(...retryAfters) : 60;

        logger.info('All repositories rate limited for project sync', {
          projectId,
          totalCount,
          blockedCount,
          retryAfter: minRetryAfter,
        });

        res.status(429).json({
          error: 'Rate limit threshold reached',
          message: `All ${totalCount} repositories are rate limited. Please try again later.`,
          retry_after: minRetryAfter,
          project_id: projectId,
          blocked_repositories: checks.map(c => ({
            repository_id: c.repositoryId,
            display_name: c.displayName,
            reason: c.reason,
            retry_after: c.retryAfter,
          })),
        });
        return;
      }

      // Attach check results to request for controller to use
      req.rateLimitChecks = checks;

      if (blockedCount > 0) {
        logger.info('Partial rate limit blocking for project sync', {
          projectId,
          totalCount,
          blockedCount,
          allowedCount: totalCount - blockedCount,
        });
      } else {
        logger.debug('All repositories passed rate limit check', {
          projectId,
          totalCount,
        });
      }

      next();
    } catch (error) {
      logger.error('Project rate limit check middleware error:', {
        error,
        projectId: req.params.id,
      });
      // Fail-open: allow request if check fails
      next();
    }
  };
};

/**
 * Helper function to manually check rate limit for a repository
 * Can be used in controllers without middleware
 */
export async function checkRateLimitForRepository(
  supabase: any,
  repositoryId: string,
  provider: ProviderType,
  minRemainingRequests: number = 10
): Promise<{
  allowed: boolean;
  reason?: string;
  retryAfter?: number;
}> {
  try {
    const rateLimitService = new RateLimitService(supabase);
    const checkResult = await rateLimitService.canMakeRequest(
      repositoryId,
      provider,
      minRemainingRequests
    );

    if (!checkResult.allowed) {
      const rateLimitInfo = await rateLimitService.getRateLimit(repositoryId, provider);
      let retryAfter = 60;

      if (rateLimitInfo && rateLimitInfo.reset_at) {
        const now = new Date();
        const resetTime = new Date(rateLimitInfo.reset_at);
        retryAfter = Math.ceil((resetTime.getTime() - now.getTime()) / 1000);
        retryAfter = Math.max(retryAfter, 1);
      }

      return {
        allowed: false,
        reason: checkResult.reason,
        retryAfter,
      };
    }

    return { allowed: true };
  } catch (error) {
    logger.error('Manual rate limit check error:', { error, repositoryId });
    // Fail-open
    return { allowed: true };
  }
}
