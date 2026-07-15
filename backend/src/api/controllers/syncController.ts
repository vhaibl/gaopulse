import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canAccessProject, canEditProject } from '../../utils/projectAccess';
import { decryptToken } from '../../utils/encryption';
import { checkSyncThrottle } from '../../utils/syncThrottle';
import IssueCacheService from '../../services/issueCache.service';
import { CacheService } from '../../services/cache.service';
import { GitHubAdapter } from '../../services/github.adapter';
import { GitCodeAdapter } from '../../services/gitcode.adapter';
import { SyncOrchestrator } from '../../services/syncOrchestrator.service';

export class SyncController {
  private issueCacheService: IssueCacheService;
  private cacheService: CacheService;

  constructor() {
    this.cacheService = new CacheService();
    const githubAdapter = new GitHubAdapter('');
    const gitcodeAdapter = new GitCodeAdapter('');
    this.issueCacheService = new IssueCacheService(
      this.cacheService,
      githubAdapter,
      gitcodeAdapter
    );
    // Note: syncOrchestrator is created per-request with supabase client
  }

  /**
   * Get cached issues for a repository
   * GET /api/repositories/:id/issues
   */
  async getRepositoryIssues(req: Request, res: Response): Promise<void> {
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
        .select('id, project_id, provider, owner_name, repo_name, last_sync_at')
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
        logger.warn(`User ${userId} attempted to access repository ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this repository',
        });
        return;
      }

      // Get cached issues from Supabase
      const state = (req.query.state as 'open' | 'closed' | 'all') || 'all';
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
      const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

      let query = supabase
        .from('issues')
        .select('*')
        .eq('repository_id', id);

      if (state !== 'all') {
        query = query.eq('state', state);
      }

      query = query
        .order('created_at_provider', { ascending: false })
        .range(offset, offset + limit - 1);

      const { data: issues, error: issuesError } = await query;

      if (issuesError) {
        logger.error('Failed to fetch issues from Supabase:', issuesError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch issues',
        });
        return;
      }

      res.status(200).json({
        data: issues || [],
        count: (issues || []).length,
        last_sync_at: repository.last_sync_at,
      });
    } catch (error) {
      logger.error('Get repository issues error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching issues',
      });
    }
  }

  /**
   * Get cached pull requests for a repository
   * GET /api/repositories/:id/pulls
   */
  async getRepositoryPRs(req: Request, res: Response): Promise<void> {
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
        .select('id, project_id, provider, owner_name, repo_name, last_sync_at')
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
        logger.warn(`User ${userId} attempted to access repository ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this repository',
        });
        return;
      }

      // Get cached pull requests from Supabase
      const state = (req.query.state as 'open' | 'closed' | 'merged' | 'all') || 'all';
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
      const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

      let query = supabase
        .from('pull_requests')
        .select('*')
        .eq('repository_id', id);

      if (state === 'merged') {
        query = query.not('merged_at_provider', 'is', null);
      } else if (state !== 'all') {
        query = query.eq('state', state);
      }

      query = query
        .order('created_at_provider', { ascending: false })
        .range(offset, offset + limit - 1);

      const { data: prs, error: prsError } = await query;

      if (prsError) {
        logger.error('Failed to fetch PRs from Supabase:', prsError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch pull requests',
        });
        return;
      }

      res.status(200).json({
        data: prs || [],
        count: (prs || []).length,
        last_sync_at: repository.last_sync_at,
      });
    } catch (error) {
      logger.error('Get repository pull requests error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching pull requests',
      });
    }
  }

  /**
   * Trigger repository synchronization
   * POST /api/repositories/:id/sync
   */
  async syncRepository(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const { syncType, force } = req.body || {};
      const forceSync = force === true || force === 'true';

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

      // Validate syncType
      const validSyncTypes = ['issues', 'pull_requests', 'full'];
      const type = syncType || 'full'; // Default to 'full' if not provided

      if (!validSyncTypes.includes(type)) {
        res.status(400).json({
          error: 'Bad request',
          message: `Invalid syncType. Must be one of: ${validSyncTypes.join(', ')}`,
        });
        return;
      }

      // Fetch repository with encrypted token
      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .select('id, project_id, provider, url, owner_name, repo_name, token_encrypted, is_validated, last_sync_at')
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
        logger.warn(`User ${userId} attempted to sync repository ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to sync this repository',
        });
        return;
      }

      // Check if repository is validated
      if (!repository.is_validated) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Repository must be validated before syncing',
        });
        return;
      }

      // Check throttling: max once per minute (unless forced)
      const throttleCheck = await checkSyncThrottle(supabase, id, forceSync);
      if (!throttleCheck.allowed) {
        res.status(429).json({
          error: 'Too many requests',
          message: `Please wait ${throttleCheck.waitSeconds} seconds before syncing again`,
          retry_after: throttleCheck.waitSeconds,
        });
        return;
      }

      // Decrypt token
      let decryptedToken: string;
      try {
        decryptedToken = decryptToken(repository.token_encrypted);
      } catch (error) {
        logger.error('Token decryption failed:', error);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to decrypt access token',
        });
        return;
      }

      // Update adapters with token
      const githubAdapter = new GitHubAdapter(
        repository.provider === 'github' ? decryptedToken : ''
      );
      const gitcodeAdapter = new GitCodeAdapter(
        repository.provider === 'gitcode' ? decryptedToken : ''
      );

      const issueCacheService = new IssueCacheService(
        this.cacheService,
        githubAdapter,
        gitcodeAdapter,
        supabase
      );

      // Perform sync based on type
      let result;

      try {
        if (type === 'issues') {
          result = await issueCacheService.syncIssues(
            id,
            repository.owner_name,
            repository.repo_name,
            repository.provider as 'github' | 'gitcode'
          );
        } else if (type === 'pull_requests') {
          result = await issueCacheService.syncPullRequests(
            id,
            repository.owner_name,
            repository.repo_name,
            repository.provider as 'github' | 'gitcode'
          );
        } else {
          // Full sync (both issues and PRs)
          result = await issueCacheService.syncRepository(
            id,
            repository.owner_name,
            repository.repo_name,
            repository.provider as 'github' | 'gitcode'
          );
        }

        // Update last_sync_at timestamp
        await supabase
          .from('repositories')
          .update({ last_sync_at: new Date().toISOString() })
          .eq('id', id);

        logger.info(`Repository sync completed: ${id}`, { result });

        res.status(200).json({
          success: true,
          message: 'Synchronization completed successfully',
          sync_type: type,
          result,
        });
      } catch (syncError: any) {
        logger.error('Sync operation failed:', {
          error: syncError,
          message: syncError.message,
          stack: syncError.stack,
          response: syncError.response?.data,
          status: syncError.response?.status,
        });

        // Provider auth/quota errors (401/403/429) are expected runtime
        // conditions (expired/invalid token, insufficient scope, rate limit),
        // not server errors. Return 200 with success:false so the browser does
        // not log a "Failed to load resource" console error; the frontend
        // inspects `success` and surfaces a friendly warning instead.
        const providerStatus =
          syncError?.response?.status || syncError?.status;
        if (
          providerStatus === 401 ||
          providerStatus === 403 ||
          providerStatus === 429 ||
          syncError.message?.includes('rate limit')
        ) {
          const message =
            providerStatus === 401
              ? 'Repository token is invalid or expired'
              : providerStatus === 403
                ? 'Repository token does not have access to this repository'
                : 'Provider rate limit exceeded. Please try again later.';
          res.status(200).json({
            success: false,
            error:
              providerStatus === 429 || syncError.message?.includes('rate limit')
                ? 'rate_limit'
                : 'provider_auth_error',
            message,
            provider_status: providerStatus || null,
            repository_id: id,
          });
          return;
        }

        res.status(500).json({
          error: 'Sync failed',
          message: syncError.message || 'An error occurred during synchronization',
          details: syncError.response?.data || syncError.toString(),
        });
      }
    } catch (error) {
      logger.error('Sync repository error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while syncing repository',
      });
    }
  }

  /**
   * Get synchronization status for a repository
   * GET /api/repositories/:id/sync/status
   */
  async getSyncStatus(req: Request, res: Response): Promise<void> {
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

      // Fetch repository
      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .select('id, project_id, last_sync_at')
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
        logger.warn(`User ${userId} attempted to check sync status for repository ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this repository',
        });
        return;
      }

      // Get sync metadata from cache
      const syncMetadata = this.cacheService.getSyncMetadata(id);

      // Get cache statistics
      const issuesCount = this.cacheService.getCachedIssues(id).length;
      const prsCount = this.cacheService.getCachedPullRequests(id).length;

      res.status(200).json({
        repository_id: id,
        last_sync_at: repository.last_sync_at,
        sync_metadata: syncMetadata || null,
        cache_stats: {
          issues_count: issuesCount,
          prs_count: prsCount,
        },
      });
    } catch (error) {
      logger.error('Get sync status error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching sync status',
      });
    }
  }

  /**
   * Trigger parallel synchronization for all repositories in a project
   * POST /api/projects/:id/sync
   */
  async syncProject(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const projectId = Array.isArray(rawId) ? rawId[0] : rawId;
      const { syncType, repositoryIds, maxParallel } = req.body || {};

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!projectId) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Project ID is required',
        });
        return;
      }

      // Verify user has edit access to the project
      const canEdit = await canEditProject(supabase, userId, projectId);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to sync project ${projectId} without edit access`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to sync this project',
        });
        return;
      }

      // Build sync options
      const options: any = {};
      if (syncType) {
        const validSyncTypes = ['issues', 'pull_requests', 'full'];
        if (!validSyncTypes.includes(syncType)) {
          res.status(400).json({
            error: 'Bad request',
            message: `Invalid syncType. Must be one of: ${validSyncTypes.join(', ')}`,
          });
          return;
        }
        options.syncType = syncType;
      }
      if (repositoryIds && Array.isArray(repositoryIds)) {
        options.repositoryIds = repositoryIds;
      }
      if (maxParallel && typeof maxParallel === 'number' && maxParallel > 0) {
        options.maxParallel = maxParallel;
      }

      logger.info(`Starting project sync for project ${projectId}`, { userId, options });

      // Create orchestrator with supabase client
      const syncOrchestrator = new SyncOrchestrator(supabase);

      // Trigger parallel sync via orchestrator
      const result = await syncOrchestrator.syncProjectRepositories(
        projectId,
        options
      );

      logger.info(`Project sync completed for ${projectId}`, {
        orchestrationJobId: result.orchestrationJobId,
        status: result.status,
        successful: result.successful,
        failed: result.failed,
      });

      res.status(200).json({
        message: 'Project synchronization initiated',
        job_id: result.orchestrationJobId,
        status: result.status,
        summary: {
          total_repositories: result.totalRepositories,
          successful: result.successful,
          failed: result.failed,
          rate_limited: result.rateLimited,
          skipped: result.skipped,
        },
        repositories: result.repositories,
      });
    } catch (error: any) {
      logger.error('Sync project error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error.message || 'An unexpected error occurred while syncing project',
      });
    }
  }

  /**
   * Get orchestration job status
   * GET /api/projects/:id/sync/status/:jobId
   */
  async getProjectSyncStatus(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawProjectId, jobId: rawJobId } = req.params;
      const projectId = Array.isArray(rawProjectId) ? rawProjectId[0] : rawProjectId;
      const jobId = Array.isArray(rawJobId) ? rawJobId[0] : rawJobId;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!projectId || !jobId) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Project ID and Job ID are required',
        });
        return;
      }

      // Verify user has access to the project
      const canAccess = await canAccessProject(supabase, userId, projectId);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to access project sync status ${projectId} without access`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this project',
        });
        return;
      }

      // Get orchestration job from database
      const { data: job, error } = await supabase
        .from('orchestration_jobs')
        .select('*')
        .eq('id', jobId)
        .eq('project_id', projectId)
        .single();

      if (error || !job) {
        logger.warn(`Orchestration job not found: ${jobId} for project ${projectId}`);
        res.status(404).json({
          error: 'Not found',
          message: 'Orchestration job not found',
        });
        return;
      }

      res.status(200).json({
        job_id: job.id,
        project_id: job.project_id,
        status: job.status,
        total_repositories: job.total_repositories,
        successful: job.successful,
        failed: job.failed,
        rate_limited: job.rate_limited,
        skipped: job.skipped,
        started_at: job.started_at,
        completed_at: job.completed_at,
        error_message: job.error_message,
        result: job.result,
      });
    } catch (error) {
      logger.error('Get project sync status error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching sync status',
      });
    }
  }
}

export const syncController = new SyncController();
