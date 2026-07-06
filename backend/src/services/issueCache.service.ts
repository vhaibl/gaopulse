import { CacheService, CachedIssue, CachedPullRequest } from './cache.service';
import { GitHubAdapter, GitHubIssue, GitHubPullRequest } from './github.adapter';
import { GitCodeAdapter, GitCodeIssue, GitCodeMergeRequest } from './gitcode.adapter';
import { extractLinkedPRs, LinkedPR } from '../utils/prLinkExtractor';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

type ProviderType = 'github' | 'gitcode';

interface SyncOptions {
  force?: boolean; // Force sync even if cache is fresh
  state?: 'open' | 'closed' | 'all';
}

interface SyncResult {
  synced: number;
  cached: number;
  errors: number;
  linkedPRsFound: number;
}

/**
 * Issue Cache Service
 * Orchestrates caching of issues and pull requests from Git providers
 * with ETag support and linked PR extraction
 */
export class IssueCacheService {
  constructor(
    private cacheService: CacheService,
    private githubAdapter?: GitHubAdapter,
    private gitcodeAdapter?: GitCodeAdapter
  ) {}

  // ============================================================================
  // ISSUE SYNC
  // ============================================================================

  /**
   * Sync issues from API to cache with ETag support
   */
  async syncIssues(
    repositoryId: string,
    owner: string,
    repo: string,
    provider: ProviderType,
    options: SyncOptions = {}
  ): Promise<SyncResult> {
    logger.info('Starting issue sync', { repositoryId, owner, repo, provider });

    const result: SyncResult = {
      synced: 0,
      cached: 0,
      errors: 0,
      linkedPRsFound: 0,
    };

    try {
      // Update sync status to running
      this.cacheService.updateIssuesSyncMetadata(repositoryId, null, 'running');

      // Get existing sync metadata for ETag
      const metadata = this.cacheService.getSyncMetadata(repositoryId);
      const existingEtag = metadata?.issues_etag;

      // Fetch issues from provider
      let issues: Array<GitHubIssue | GitCodeIssue> = [];
      let responseEtag: string | undefined;
      let wasCached = false;

      if (provider === 'github' && this.githubAdapter) {
        const response = await this.githubAdapter.listIssues(owner, repo, {
          state: options.state || 'all',
          per_page: 100,
        });

        issues = response.data;
        responseEtag = response.etag;
        wasCached = response.cached;

        // If 304 Not Modified (cached response), no need to update
        if (wasCached && existingEtag === responseEtag) {
          logger.info('Issues not modified (304), using cache', { repositoryId });
          this.cacheService.updateIssuesSyncMetadata(repositoryId, responseEtag || null, 'completed');
          result.cached = issues.length;
          return result;
        }
      } else if (provider === 'gitcode' && this.gitcodeAdapter) {
        const stateMap: { [key: string]: 'opened' | 'closed' | 'all' } = {
          'open': 'opened',
          'closed': 'closed',
          'all': 'all'
        };
        const gitcodeState = stateMap[options.state || 'all'];

        const response = await this.gitcodeAdapter.listIssues(owner, repo, {
          state: gitcodeState,
          per_page: 100,
        });

        issues = response.data;
        responseEtag = response.etag;
        wasCached = response.cached;

        if (wasCached && existingEtag === responseEtag) {
          logger.info('Issues not modified (304), using cache', { repositoryId });
          this.cacheService.updateIssuesSyncMetadata(repositoryId, responseEtag || null, 'completed');
          result.cached = issues.length;
          return result;
        }
      }

      // Transform and cache issues
      const cachedIssues: Array<Omit<CachedIssue, 'cached_at'>> = [];

      for (const issue of issues) {
        try {
          const cachedIssue = this.transformIssueToCache(issue, repositoryId, provider);
          cachedIssues.push(cachedIssue);

          // Extract linked PRs from issue body
          const linkedPRs = extractLinkedPRs(cachedIssue.body);
          result.linkedPRsFound += linkedPRs.length;

          if (linkedPRs.length > 0) {
            logger.debug('Found linked PRs in issue', {
              issueNumber: cachedIssue.provider_issue_id,
              linkedPRs: linkedPRs.map((pr) => pr.prNumber),
            });
          }

          result.synced++;
        } catch (error) {
          logger.error('Failed to transform issue', { issue, error });
          result.errors++;
        }
      }

      // Batch cache issues
      if (cachedIssues.length > 0) {
        this.cacheService.cacheIssues(cachedIssues);
        this.cacheService.recordCacheOperation(repositoryId, 'issues', 'write');
      }

      // Update sync metadata with new ETag
      this.cacheService.updateIssuesSyncMetadata(
        repositoryId,
        responseEtag || null,
        'completed'
      );

      logger.info('Issue sync completed', { repositoryId, result });
      return result;
    } catch (error) {
      logger.error('Issue sync failed', { repositoryId, error });
      this.cacheService.updateIssuesSyncMetadata(repositoryId, null, 'failed');
      throw error;
    }
  }

  /**
   * Sync pull requests from API to cache with ETag support
   */
  async syncPullRequests(
    repositoryId: string,
    owner: string,
    repo: string,
    provider: ProviderType,
    options: SyncOptions = {}
  ): Promise<SyncResult> {
    logger.info('Starting PR sync', { repositoryId, owner, repo, provider });

    const result: SyncResult = {
      synced: 0,
      cached: 0,
      errors: 0,
      linkedPRsFound: 0,
    };

    try {
      // Update sync status to running
      this.cacheService.updatePullRequestsSyncMetadata(repositoryId, null, 'running');

      // Get existing sync metadata for ETag
      const metadata = this.cacheService.getSyncMetadata(repositoryId);
      const existingEtag = metadata?.pull_requests_etag;

      // Fetch PRs from provider
      let prs: Array<GitHubPullRequest | GitCodeMergeRequest> = [];
      let responseEtag: string | undefined;
      let wasCached = false;

      if (provider === 'github' && this.githubAdapter) {
        const response = await this.githubAdapter.listPullRequests(owner, repo, {
          state: options.state || 'all',
          per_page: 100,
        });

        prs = response.data;
        responseEtag = response.etag;
        wasCached = response.cached;

        if (wasCached && existingEtag === responseEtag) {
          logger.info('PRs not modified (304), using cache', { repositoryId });
          this.cacheService.updatePullRequestsSyncMetadata(repositoryId, responseEtag || null, 'completed');
          result.cached = prs.length;
          return result;
        }
      } else if (provider === 'gitcode' && this.gitcodeAdapter) {
        const stateMap: { [key: string]: 'opened' | 'closed' | 'all' } = {
          'open': 'opened',
          'closed': 'closed',
          'all': 'all'
        };
        const gitcodeState = stateMap[options.state || 'all'];

        const response = await this.gitcodeAdapter.listMergeRequests(owner, repo, {
          state: gitcodeState,
          per_page: 100,
        });

        prs = response.data;
        responseEtag = response.etag;
        wasCached = response.cached;

        if (wasCached && existingEtag === responseEtag) {
          logger.info('PRs not modified (304), using cache', { repositoryId });
          this.cacheService.updatePullRequestsSyncMetadata(repositoryId, responseEtag || null, 'completed');
          result.cached = prs.length;
          return result;
        }
      }

      // Transform and cache PRs
      const cachedPRs: Array<Omit<CachedPullRequest, 'cached_at'>> = [];

      for (const pr of prs) {
        try {
          const cachedPR = this.transformPRToCache(pr, repositoryId, provider);
          cachedPRs.push(cachedPR);
          result.synced++;
        } catch (error) {
          logger.error('Failed to transform PR', { pr, error });
          result.errors++;
        }
      }

      // Batch cache PRs
      if (cachedPRs.length > 0) {
        this.cacheService.cachePullRequests(cachedPRs);
        this.cacheService.recordCacheOperation(repositoryId, 'pull_requests', 'write');
      }

      // Update sync metadata with new ETag
      this.cacheService.updatePullRequestsSyncMetadata(
        repositoryId,
        responseEtag || null,
        'completed'
      );

      logger.info('PR sync completed', { repositoryId, result });
      return result;
    } catch (error) {
      logger.error('PR sync failed', { repositoryId, error });
      this.cacheService.updatePullRequestsSyncMetadata(repositoryId, null, 'failed');
      throw error;
    }
  }

  /**
   * Sync both issues and PRs for a repository
   */
  async syncRepository(
    repositoryId: string,
    owner: string,
    repo: string,
    provider: ProviderType,
    options: SyncOptions = {}
  ): Promise<{ issues: SyncResult; pullRequests: SyncResult }> {
    const [issues, pullRequests] = await Promise.all([
      this.syncIssues(repositoryId, owner, repo, provider, options),
      this.syncPullRequests(repositoryId, owner, repo, provider, options),
    ]);

    return { issues, pullRequests };
  }

  // ============================================================================
  // CACHE RETRIEVAL WITH LINKED PRS
  // ============================================================================

  /**
   * Get cached issue with linked PRs extracted
   */
  getCachedIssueWithLinks(
    repositoryId: string,
    issueNumber: number
  ): { issue: CachedIssue; linkedPRs: LinkedPR[] } | null {
    const issue = this.cacheService.getCachedIssue(repositoryId, issueNumber);

    if (!issue) {
      this.cacheService.recordCacheOperation(repositoryId, 'issues', 'miss');
      return null;
    }

    this.cacheService.recordCacheOperation(repositoryId, 'issues', 'hit');

    const linkedPRs = extractLinkedPRs(issue.body);

    return {
      issue,
      linkedPRs,
    };
  }

  /**
   * Get all cached issues with their linked PRs
   */
  getCachedIssuesWithLinks(
    repositoryId: string,
    options: {
      state?: 'open' | 'closed' | 'all';
      limit?: number;
      offset?: number;
    } = {}
  ): Array<{ issue: CachedIssue; linkedPRs: LinkedPR[] }> {
    const issues = this.cacheService.getCachedIssues(repositoryId, options);

    return issues.map((issue) => ({
      issue,
      linkedPRs: extractLinkedPRs(issue.body),
    }));
  }

  /**
   * Search issues and extract linked PRs
   */
  searchIssuesWithLinks(
    repositoryId: string,
    query: string
  ): Array<{ issue: CachedIssue; linkedPRs: LinkedPR[] }> {
    const issues = this.cacheService.searchIssues(repositoryId, query);

    return issues.map((issue) => ({
      issue,
      linkedPRs: extractLinkedPRs(issue.body),
    }));
  }

  // ============================================================================
  // TRANSFORMATION HELPERS
  // ============================================================================

  /**
   * Transform GitHub/GitCode issue to cached format
   */
  private transformIssueToCache(
    issue: GitHubIssue | GitCodeIssue,
    repositoryId: string,
    provider: ProviderType
  ): Omit<CachedIssue, 'cached_at'> {
    if (provider === 'github') {
      const ghIssue = issue as GitHubIssue;
      return {
        id: uuidv4(),
        repository_id: repositoryId,
        provider_issue_id: ghIssue.number,
        title: ghIssue.title,
        body: ghIssue.body,
        state: ghIssue.state === 'open' ? 'open' : 'closed',
        author: ghIssue.user.login,
        labels: JSON.stringify(ghIssue.labels.map((l) => l.name)),
        assignees: JSON.stringify(ghIssue.assignees.map((a) => a.login)),
        created_at_provider: Math.floor(new Date(ghIssue.created_at).getTime() / 1000),
        updated_at_provider: Math.floor(new Date(ghIssue.updated_at).getTime() / 1000),
        closed_at_provider: ghIssue.closed_at
          ? Math.floor(new Date(ghIssue.closed_at).getTime() / 1000)
          : null,
        etag: null,
      };
    } else {
      const gcIssue = issue as GitCodeIssue;
      return {
        id: uuidv4(),
        repository_id: repositoryId,
        provider_issue_id: gcIssue.iid,
        title: gcIssue.title,
        body: gcIssue.description,
        state: gcIssue.state === 'opened' ? 'open' : 'closed',
        author: gcIssue.author.username,
        labels: JSON.stringify(gcIssue.labels),
        assignees: JSON.stringify(gcIssue.assignees.map((a) => a.username)),
        created_at_provider: Math.floor(new Date(gcIssue.created_at).getTime() / 1000),
        updated_at_provider: Math.floor(new Date(gcIssue.updated_at).getTime() / 1000),
        closed_at_provider: gcIssue.closed_at
          ? Math.floor(new Date(gcIssue.closed_at).getTime() / 1000)
          : null,
        etag: null,
      };
    }
  }

  /**
   * Transform GitHub/GitCode PR to cached format
   */
  private transformPRToCache(
    pr: GitHubPullRequest | GitCodeMergeRequest,
    repositoryId: string,
    provider: ProviderType
  ): Omit<CachedPullRequest, 'cached_at'> {
    if (provider === 'github') {
      const ghPR = pr as GitHubPullRequest;
      return {
        id: uuidv4(),
        repository_id: repositoryId,
        provider_pr_id: ghPR.number,
        title: ghPR.title,
        body: ghPR.body,
        state: ghPR.merged ? 'merged' : ghPR.state === 'open' ? 'open' : 'closed',
        author: ghPR.user.login,
        source_branch: ghPR.head.ref,
        target_branch: ghPR.base.ref,
        labels: JSON.stringify([]), // GitHub PRs don't have labels in this response
        assignees: JSON.stringify([]), // GitHub PRs don't have assignees in this response
        created_at_provider: Math.floor(new Date(ghPR.created_at).getTime() / 1000),
        updated_at_provider: Math.floor(new Date(ghPR.updated_at).getTime() / 1000),
        merged_at_provider: ghPR.merged_at
          ? Math.floor(new Date(ghPR.merged_at).getTime() / 1000)
          : null,
        etag: null,
      };
    } else {
      const gcPR = pr as GitCodeMergeRequest;
      return {
        id: uuidv4(),
        repository_id: repositoryId,
        provider_pr_id: gcPR.iid,
        title: gcPR.title,
        body: gcPR.description,
        state: gcPR.state === 'merged' ? 'merged' : gcPR.state === 'opened' ? 'open' : 'closed',
        author: gcPR.author.username,
        source_branch: gcPR.source_branch,
        target_branch: gcPR.target_branch,
        labels: JSON.stringify(gcPR.labels),
        assignees: JSON.stringify(gcPR.assignees.map((a) => a.username)),
        created_at_provider: Math.floor(new Date(gcPR.created_at).getTime() / 1000),
        updated_at_provider: Math.floor(new Date(gcPR.updated_at).getTime() / 1000),
        merged_at_provider: gcPR.merged_at
          ? Math.floor(new Date(gcPR.merged_at).getTime() / 1000)
          : null,
        etag: null,
      };
    }
  }

  /**
   * Get the appropriate adapter for the provider
   * Note: Currently unused but kept for future extensibility
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private getAdapter(provider: ProviderType): GitHubAdapter | GitCodeAdapter {
    if (provider === 'github') {
      if (!this.githubAdapter) {
        throw new Error('GitHub adapter not configured');
      }
      return this.githubAdapter;
    } else {
      if (!this.gitcodeAdapter) {
        throw new Error('GitCode adapter not configured');
      }
      return this.gitcodeAdapter;
    }
  }
}

export default IssueCacheService;
