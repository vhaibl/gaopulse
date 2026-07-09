import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canAccessProject } from '../../utils/projectAccess';
import RateLimitService from '../../services/rateLimit.service';

export class RateLimitController {
  /**
   * Get rate limit status for a repository
   * GET /api/repositories/:id/rate-limit
   */
  async getRepositoryRateLimit(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Repository ID is required',
        });
        return;
      }

      // Fetch repository and verify project access
      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .select('id, project_id, provider')
        .eq('id', id)
        .single();

      if (repoError || !repository) {
        logger.warn(`Repository not found: ${id} for user ${userId}`);
        res.status(404).json({
          error: 'Not found',
          message: 'Repository not found',
        });
        return;
      }

      // Verify user has access to the project
      const canAccess = await canAccessProject(supabase, userId, repository.project_id);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to access rate limit for repository ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this repository',
        });
        return;
      }

      // Get rate limit info
      const rateLimitService = new RateLimitService(supabase);
      const rateLimitInfo = await rateLimitService.getRateLimit(
        id,
        repository.provider as 'github' | 'gitcode'
      );

      if (!rateLimitInfo) {
        res.status(200).json({
          data: null,
          message: 'No rate limit information available yet. Sync the repository to populate rate limit data.',
        });
        return;
      }

      res.status(200).json({
        data: {
          repository_id: id,
          provider: repository.provider,
          requests_remaining: rateLimitInfo.requests_remaining,
          requests_limit: rateLimitInfo.requests_limit,
          reset_at: rateLimitInfo.reset_at.toISOString(),
        },
      });
    } catch (error) {
      logger.error('Get repository rate limit error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching rate limit information',
      });
    }
  }

  /**
   * Get rate limit status for all repositories in a project
   * GET /api/projects/:id/rate-limits
   */
  async getProjectRateLimits(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Project ID is required',
        });
        return;
      }

      // Verify user has access to the project
      const canAccess = await canAccessProject(supabase, userId, id);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to access project ${id} rate limits they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this project',
        });
        return;
      }

      // Get rate limits for all repositories in project
      const rateLimitService = new RateLimitService(supabase);
      const rateLimits = await rateLimitService.getProjectRateLimits(id);

      res.status(200).json({
        data: rateLimits,
        count: rateLimits.length,
      });
    } catch (error) {
      logger.error('Get project rate limits error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching rate limits',
      });
    }
  }
}

export const rateLimitController = new RateLimitController();
