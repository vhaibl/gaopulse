import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canAccessProject } from '../../utils/projectAccess';
import { decryptToken } from '../../utils/encryption';
import IssueCacheService from '../../services/issueCache.service';
import { CacheService } from '../../services/cache.service';
import { GitHubAdapter } from '../../services/github.adapter';
import { GitCodeAdapter } from '../../services/gitcode.adapter';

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

      // Get cached issues
      const state = (req.query.state as 'open' | 'closed' | 'all') || 'all';
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
      const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : undefined;

      const issues = this.cacheService.getCachedIssues(id, {
        state,
        limit,
        offset,
      });

      // Parse JSON fields for response
      const formattedIssues = issues.map((issue) => ({
        ...issue,
        labels: JSON.parse(issue.labels || '[]'),
        assignees: JSON.parse(issue.assignees || '[]'),
      }));

      res.status(200).json({
        data: formattedIssues,
        count: formattedIssues.length,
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

      // Get cached pull requests
      const state = (req.query.state as 'open' | 'closed' | 'merged' | 'all') || 'all';
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
      const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : undefined;

      const prs = this.cacheService.getCachedPullRequests(id, {
        state: state === 'all' ? undefined : state,
        limit,
        offset,
      });

      // Parse JSON fields for response
      const formattedPRs = prs.map((pr) => ({
        ...pr,
        labels: JSON.parse(pr.labels || '[]'),
        assignees: JSON.parse(pr.assignees || '[]'),
      }));

      res.status(200).json({
        data: formattedPRs,
        count: formattedPRs.length,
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
      const { syncType } = req.body;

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
      const validSyncTypes = ['issues', 'prs', 'full'];
      const type = syncType || 'full';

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

      // Check throttling: max once per minute
      if (repository.last_sync_at) {
        const lastSyncTime = new Date(repository.last_sync_at).getTime();
        const now = Date.now();
        const timeSinceLastSync = now - lastSyncTime;
        const oneMinute = 60 * 1000;

        if (timeSinceLastSync < oneMinute) {
          const waitSeconds = Math.ceil((oneMinute - timeSinceLastSync) / 1000);
          res.status(429).json({
            error: 'Too many requests',
            message: `Please wait ${waitSeconds} seconds before syncing again`,
            retry_after: waitSeconds,
          });
          return;
        }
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
        gitcodeAdapter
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
        } else if (type === 'prs') {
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
          message: 'Synchronization completed successfully',
          sync_type: type,
          result,
        });
      } catch (syncError: any) {
        logger.error('Sync operation failed:', syncError);

        // Check for rate limit errors
        if (syncError.message?.includes('rate limit') || syncError.status === 429) {
          res.status(429).json({
            error: 'Rate limit exceeded',
            message: 'API rate limit exceeded. Please try again later.',
          });
          return;
        }

        res.status(500).json({
          error: 'Sync failed',
          message: syncError.message || 'An error occurred during synchronization',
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
}

export const syncController = new SyncController();
