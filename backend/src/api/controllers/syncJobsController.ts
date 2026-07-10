import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canAccessProject } from '../../utils/projectAccess';

export class SyncJobsController {
  /**
   * Get sync jobs for a repository
   * GET /api/repositories/:id/sync-jobs
   */
  async getRepositorySyncJobs(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;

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
        .select('id, project_id')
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
        logger.warn(`User ${userId} attempted to access sync jobs for repository ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this repository',
        });
        return;
      }

      // Get sync jobs
      const { data: jobs, error: jobsError } = await supabase
        .from('sync_jobs')
        .select('*')
        .eq('repository_id', id)
        .order('started_at', { ascending: false, nullsFirst: false })
        .limit(limit);

      if (jobsError) {
        logger.error('Failed to fetch sync jobs:', jobsError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch sync jobs',
        });
        return;
      }

      res.status(200).json({
        data: jobs || [],
        count: (jobs || []).length,
      });
    } catch (error) {
      logger.error('Get repository sync jobs error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching sync jobs',
      });
    }
  }

  /**
   * Get sync job details by ID
   * GET /api/sync-jobs/:id
   */
  async getSyncJobDetails(req: Request, res: Response): Promise<void> {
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
          message: 'Sync job ID is required',
        });
        return;
      }

      // Get sync job with repository info
      const { data: job, error: jobError } = await supabase
        .from('sync_jobs')
        .select(`
          *,
          repository:repositories!inner(id, project_id, display_name, provider, owner_name, repo_name)
        `)
        .eq('id', id)
        .single();

      if (jobError || !job) {
        logger.warn(`Sync job not found: ${id} for user ${userId}`);
        res.status(404).json({
          error: 'Not found',
          message: 'Sync job not found',
        });
        return;
      }

      // Verify user has access to the project
      const canAccess = await canAccessProject(supabase, userId, job.repository.project_id);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to access sync job ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this sync job',
        });
        return;
      }

      res.status(200).json({
        data: job,
      });
    } catch (error) {
      logger.error('Get sync job details error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching sync job details',
      });
    }
  }
}

export const syncJobsController = new SyncJobsController();
