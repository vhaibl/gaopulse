import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canAccessProject } from '../../utils/projectAccess';

export class SyncJobsController {
  /**
   * Get active sync jobs (pending/running) for the current user across all repositories.
   * RLS ensures only jobs for repositories the user can access are returned.
   * GET /api/repositories/sync-jobs/active
   */
  async getActiveSyncJobs(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      // RLS on sync_jobs joins through repositories -> projects -> project_members/owner,
      // so this automatically returns only jobs the user is allowed to see.
      const { data: jobs, error: jobsError } = await supabase
        .from('sync_jobs')
        .select(`
          id,
          repository_id,
          sync_type,
          status,
          started_at,
          completed_at,
          error_message,
          created_at,
          repository:repositories!inner(id, display_name, provider, owner_name, repo_name)
        `)
        .in('status', ['pending', 'running'])
        .order('created_at', { ascending: false });

      if (jobsError) {
        logger.error('Failed to fetch active sync jobs:', jobsError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch active sync jobs',
        });
        return;
      }

      res.status(200).json({
        data: jobs || [],
        count: (jobs || []).length,
      });
    } catch (error) {
      logger.error('Get active sync jobs error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching active sync jobs',
      });
    }
  }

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

  /**
   * Retry a failed sync job
   * POST /api/sync-jobs/:id/retry
   */
  async retrySyncJob(req: Request, res: Response): Promise<void> {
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
          repository:repositories!inner(id, project_id, display_name, provider, owner_name, repo_name, is_validated)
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

      // Verify user has edit access to the project
      const canAccess = await canAccessProject(supabase, userId, job.repository.project_id);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to retry sync job ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to retry this sync job',
        });
        return;
      }

      // Only allow retrying failed jobs
      if (job.status !== 'failed') {
        res.status(400).json({
          error: 'Bad request',
          message: `Cannot retry sync job with status: ${job.status}. Only failed jobs can be retried.`,
        });
        return;
      }

      // Check if repository is still validated
      if (!job.repository.is_validated) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Cannot retry sync job: repository token is no longer validated',
        });
        return;
      }

      // Reset job to pending status and clear error
      const { data: updatedJob, error: updateError } = await supabase
        .from('sync_jobs')
        .update({
          status: 'pending',
          error_message: null,
          started_at: null,
          completed_at: null,
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError) {
        logger.error('Failed to retry sync job:', updateError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to retry sync job',
        });
        return;
      }

      logger.info(`Sync job ${id} reset to pending for retry by user ${userId}`);

      res.status(200).json({
        data: updatedJob,
        message: 'Sync job queued for retry',
      });
    } catch (error) {
      logger.error('Retry sync job error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while retrying sync job',
      });
    }
  }

  /**
   * Cancel a running or pending sync job
   * POST /api/sync-jobs/:id/cancel
   */
  async cancelSyncJob(req: Request, res: Response): Promise<void> {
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
          repository:repositories!inner(id, project_id, display_name)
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

      // Verify user has edit access to the project
      const canAccess = await canAccessProject(supabase, userId, job.repository.project_id);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to cancel sync job ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to cancel this sync job',
        });
        return;
      }

      // Only allow cancelling pending or running jobs
      if (job.status !== 'pending' && job.status !== 'running') {
        res.status(400).json({
          error: 'Bad request',
          message: `Cannot cancel sync job with status: ${job.status}. Only pending or running jobs can be cancelled.`,
        });
        return;
      }

      // Update job to cancelled status
      const { data: updatedJob, error: updateError } = await supabase
        .from('sync_jobs')
        .update({
          status: 'failed',
          error_message: 'Cancelled by user',
          completed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError) {
        logger.error('Failed to cancel sync job:', updateError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to cancel sync job',
        });
        return;
      }

      logger.info(`Sync job ${id} cancelled by user ${userId}`);

      res.status(200).json({
        data: updatedJob,
        message: 'Sync job cancelled successfully',
      });
    } catch (error) {
      logger.error('Cancel sync job error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while cancelling sync job',
      });
    }
  }
}

export const syncJobsController = new SyncJobsController();
