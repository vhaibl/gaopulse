import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canAccessProject } from '../../utils/projectAccess';
import { CacheService } from '../../services/cache.service';
import { IssueCacheService } from '../../services/issueCache.service';
import { GitHubAdapter } from '../../services/github.adapter';
import { GitCodeAdapter } from '../../services/gitcode.adapter';
import { decryptToken } from '../../utils/encryption';

export class IssuesController {
  /**
   * Get related PRs for an issue
   * GET /api/issues/:id/related-prs
   */
  async getRelatedPRs(req: Request, res: Response): Promise<void> {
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
          message: 'Issue ID is required',
        });
        return;
      }

      // Get issue with repository info
      const { data: issue, error: issueError } = await supabase
        .from('issues')
        .select(`
          id,
          title,
          repository:repositories!inner(id, project_id, display_name)
        `)
        .eq('id', id)
        .single();

      if (issueError || !issue) {
        logger.warn(`Issue not found: ${id} for user ${userId}`);
        res.status(404).json({
          error: 'Not found',
          message: 'Issue not found',
        });
        return;
      }

      // Verify user has access to the project
      const repository = issue.repository as unknown as { id: string; project_id: string; display_name: string };
      const canAccess = await canAccessProject(supabase, userId, repository.project_id);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to access issue ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this issue',
        });
        return;
      }

      // Get related PRs through issue_pr_relations
      const { data: relations, error: relationsError } = await supabase
        .from('issue_pr_relations')
        .select(`
          relation_type,
          pr:pull_requests!inner(
            id,
            provider_pr_id,
            title,
            state,
            author,
            source_branch,
            target_branch,
            created_at_provider,
            updated_at_provider,
            merged_at_provider
          )
        `)
        .eq('issue_id', id);

      if (relationsError) {
        logger.error('Failed to fetch related PRs', { error: relationsError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch related PRs',
        });
        return;
      }

      res.status(200).json({
        data: relations || [],
        count: (relations || []).length,
      });
    } catch (error) {
      logger.error('Get related PRs error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching related PRs',
      });
    }
  }

  /**
   * Get related issues for a PR
   * GET /api/pull-requests/:id/related-issues
   */
  async getRelatedIssues(req: Request, res: Response): Promise<void> {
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
          message: 'Pull request ID is required',
        });
        return;
      }

      // Get PR with repository info
      const { data: pr, error: prError } = await supabase
        .from('pull_requests')
        .select(`
          id,
          title,
          repository:repositories!inner(id, project_id, display_name)
        `)
        .eq('id', id)
        .single();

      if (prError || !pr) {
        logger.warn(`Pull request not found: ${id} for user ${userId}`);
        res.status(404).json({
          error: 'Not found',
          message: 'Pull request not found',
        });
        return;
      }

      // Verify user has access to the project
      const repository = pr.repository as unknown as { id: string; project_id: string; display_name: string };
      const canAccess = await canAccessProject(supabase, userId, repository.project_id);
      if (!canAccess) {
        logger.warn(`User ${userId} attempted to access PR ${id} they don't have access to`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this pull request',
        });
        return;
      }

      // Get related issues through issue_pr_relations
      const { data: relations, error: relationsError } = await supabase
        .from('issue_pr_relations')
        .select(`
          relation_type,
          issue:issues!inner(
            id,
            provider_issue_id,
            title,
            state,
            author,
            created_at_provider,
            updated_at_provider,
            closed_at_provider
          )
        `)
        .eq('pr_id', id);

      if (relationsError) {
        logger.error('Failed to fetch related issues', { error: relationsError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch related issues',
        });
        return;
      }

      res.status(200).json({
        data: relations || [],
        count: (relations || []).length,
      });
    } catch (error) {
      logger.error('Get related issues error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching related issues',
      });
    }
  }

  /**
   * Search issues in a project
   * GET /api/projects/:id/issues/search?q=query
   *
   * Flow (cache-first + background remote):
   * 1. Search local cache (Supabase ilike) - instant
   * 2. Return cached results immediately with syncTriggered: true
   * 3. Fire-and-forget: trigger remote API search in background
   * 4. Frontend detects completion via useSyncJobs (Realtime on sync_jobs) and refetches
   */
  async searchIssues(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const query = req.query.q as string;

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

      if (!query || query.trim().length === 0) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Search query is required',
        });
        return;
      }

      // Verify user has access to the project
      const canAccess = await canAccessProject(supabase, userId, id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to access this project',
        });
        return;
      }

      // Fetch repositories with details needed for API search
      const { data: repositories, error: reposError } = await supabase
        .from('repositories')
        .select(
          'id, display_name, owner_name, repo_name, provider, token_encrypted, is_validated'
        )
        .eq('project_id', id);

      if (reposError) {
        logger.error('Failed to fetch repositories for search', { error: reposError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to search issues',
        });
        return;
      }

      const repositoryList = repositories || [];

      if (repositoryList.length === 0) {
        res.status(200).json({
          data: [],
          count: 0,
          query,
          sync: {
            repositories: [],
            total: 0,
            successful: 0,
            failed: 0,
            skipped: 0,
          },
        });
        return;
      }

      const repositoryIds = repositoryList.map((r) => r.id);
      const searchPattern = `%${query}%`;
      const issueSelect = `
        id,
        repository_id,
        provider_issue_id,
        title,
        body,
        state,
        author,
        labels,
        assignees,
        created_at_provider,
        updated_at_provider,
        closed_at_provider,
        repository:repositories!inner(id, display_name, owner_name, repo_name, provider)
      `;

      // 1. Search local cache first
      const { data: cachedIssues, error: searchError } = await supabase
        .from('issues')
        .select(issueSelect)
        .in('repository_id', repositoryIds)
        .or(`title.ilike.${searchPattern},body.ilike.${searchPattern}`)
        .order('updated_at_provider', { ascending: false })
        .limit(100);

      if (searchError) {
        logger.error('Failed to search issues', { error: searchError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to search issues',
        });
        return;
      }

      // 2. Return cached results immediately (instant response)
      res.status(200).json({
        data: cachedIssues || [],
        count: (cachedIssues || []).length,
        query,
        cached: true,
        syncTriggered: true,
      });

      // 3. Fire-and-forget: trigger remote API search in the background.
      //    The frontend detects completion via useSyncJobs (Realtime on sync_jobs)
      //    and refetches to pick up the newly synced results.
      for (const repo of repositoryList) {
        if (!repo.is_validated || !repo.token_encrypted) continue;

        // Run without awaiting - true background execution
        (async () => {
          try {
            const token = decryptToken(repo.token_encrypted);
            const githubAdapter =
              repo.provider === 'github' ? new GitHubAdapter(token) : undefined;
            const gitcodeAdapter =
              repo.provider === 'gitcode' ? new GitCodeAdapter(token) : undefined;
            const cacheService = new CacheService();
            const issueCacheService = new IssueCacheService(
              cacheService,
              githubAdapter,
              gitcodeAdapter,
              supabase
            );

            await issueCacheService.searchAndSyncIssues(
              repo.id,
              repo.owner_name,
              repo.repo_name,
              repo.provider,
              query
            );

            logger.info('Background issue search completed', {
              repositoryId: repo.id,
              query,
            });
          } catch (error) {
            logger.error('Background issue search failed', {
              repositoryId: repo.id,
              query,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        })();
      }
    } catch (error) {
      logger.error('Search issues error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while searching issues',
      });
    }
  }
}

export const issuesController = new IssuesController();
