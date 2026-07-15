import { CacheService, CachedIssue, CachedPullRequest } from './cache.service';
import { GitHubAdapter, GitHubApiResponse, GitHubIssue, GitHubPullRequest } from './github.adapter';
import { GitCodeAdapter, GitCodeApiResponse, GitCodeIssue, GitCodeMergeRequest } from './gitcode.adapter';
import { extractLinkedPRs, extractLinkedIssues, LinkedPR, LinkedIssue } from '../utils/prLinkExtractor';
import RateLimitService from './rateLimit.service';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';
import { SupabaseClient } from '@supabase/supabase-js';

type ProviderType = 'github' | 'gitcode';
type SyncType = 'issues' | 'pull_requests' | 'full';
type SyncStatus = 'pending' | 'running' | 'completed' | 'failed';

interface SyncOptions {
  force?: boolean; // Force sync even if cache is fresh
  state?: 'open' | 'closed' | 'all';
}

interface SyncResult {
  synced: number;
  cached: number;
  errors: number;
  linkedPRsFound: number;
  jobId?: string;
}

/**
 * Issue Cache Service
 * Orchestrates caching of issues and pull requests from Git providers
 * with ETag support and linked PR extraction
 */
export class IssueCacheService {
  private rateLimitService?: RateLimitService;

  constructor(
    private cacheService: CacheService,
    private githubAdapter?: GitHubAdapter,
    private gitcodeAdapter?: GitCodeAdapter,
    private supabase?: SupabaseClient
  ) {
    if (supabase) {
      this.rateLimitService = new RateLimitService(supabase);
    }
  }

  // ============================================================================
  // ISSUE-PR RELATIONS
  // ============================================================================

  /**
   * Create issue-PR relations from extracted links
   */
  private async createIssuePRRelations(
    repositoryId: string,
    linkedPRsMap: Map<number, LinkedPR[]>
  ): Promise<void> {
    if (!this.supabase || linkedPRsMap.size === 0) return;

    try {
      // Get all issues and PRs for this repository to map provider IDs to UUIDs
      const { data: issues, error: issuesError } = await this.supabase
        .from('issues')
        .select('id, provider_issue_id')
        .eq('repository_id', repositoryId);

      if (issuesError) {
        logger.error('Failed to fetch issues for relation mapping', { error: issuesError });
        return;
      }

      const { data: prs, error: prsError } = await this.supabase
        .from('pull_requests')
        .select('id, provider_pr_id')
        .eq('repository_id', repositoryId);

      if (prsError) {
        logger.error('Failed to fetch PRs for relation mapping', { error: prsError });
        return;
      }

      // Create lookup maps
      const issueMap = new Map(
        (issues || []).map(i => [i.provider_issue_id, i.id])
      );
      const prMap = new Map(
        (prs || []).map(p => [p.provider_pr_id, p.id])
      );

      // Build relations
      const relations: Array<{
        issue_id: string;
        pr_id: string;
        relation_type: 'fixes' | 'references';
      }> = [];

      for (const [issueNumber, linkedPRs] of linkedPRsMap.entries()) {
        const issueId = issueMap.get(issueNumber);
        if (!issueId) continue;

        for (const linkedPR of linkedPRs) {
          const prId = prMap.get(linkedPR.prNumber);
          if (!prId) continue;

          // Determine relation type from keyword
          const relationKeyword = linkedPR.keyword.toLowerCase();
          const isFixesKeyword = ['fix', 'fixes', 'fixed', 'close', 'closes', 'closed', 'resolve', 'resolves', 'resolved'].includes(relationKeyword);

          relations.push({
            issue_id: issueId,
            pr_id: prId,
            relation_type: isFixesKeyword ? 'fixes' : 'references',
          });
        }
      }

      if (relations.length === 0) return;

      // Upsert relations (ignore duplicates)
      const { error: relationsError } = await this.supabase
        .from('issue_pr_relations')
        .upsert(relations, {
          onConflict: 'issue_id,pr_id',
          ignoreDuplicates: true,
        });

      if (relationsError) {
        logger.error('Failed to create issue-PR relations', { error: relationsError });
      } else {
        logger.info('Created issue-PR relations', {
          repositoryId,
          count: relations.length,
        });
      }
    } catch (error) {
      logger.error('Exception creating issue-PR relations', { repositoryId, error });
    }
  }

  /**
   * Create issue-PR relations from issue references extracted from PR bodies.
   *
   * This is the standard GitHub/GitCode convention where a PR body contains
   * "Fixes #123" / "Closes #456" to close issues. The map key is the PR's
   * provider number; each LinkedIssue.issueNumber references an issue.
   */
  private async createPRIssueRelations(
    repositoryId: string,
    linkedIssuesByPR: Map<number, LinkedIssue[]>
  ): Promise<void> {
    if (!this.supabase || linkedIssuesByPR.size === 0) return;

    try {
      // Get all issues and PRs for this repository to map provider IDs to UUIDs
      const { data: issues, error: issuesError } = await this.supabase
        .from('issues')
        .select('id, provider_issue_id')
        .eq('repository_id', repositoryId);

      if (issuesError) {
        logger.error('Failed to fetch issues for PR->issue relation mapping', { error: issuesError });
        return;
      }

      const { data: prs, error: prsError } = await this.supabase
        .from('pull_requests')
        .select('id, provider_pr_id')
        .eq('repository_id', repositoryId);

      if (prsError) {
        logger.error('Failed to fetch PRs for PR->issue relation mapping', { error: prsError });
        return;
      }

      // Create lookup maps
      const issueMap = new Map(
        (issues || []).map(i => [i.provider_issue_id, i.id])
      );
      const prMap = new Map(
        (prs || []).map(p => [p.provider_pr_id, p.id])
      );

      // Build relations: key = PR number, value = referenced issue numbers
      const relations: Array<{
        issue_id: string;
        pr_id: string;
        relation_type: 'fixes' | 'references';
      }> = [];

      for (const [prNumber, linkedIssues] of linkedIssuesByPR.entries()) {
        const prId = prMap.get(prNumber);
        if (!prId) continue;

        for (const linkedIssue of linkedIssues) {
          const issueId = issueMap.get(linkedIssue.issueNumber);
          if (!issueId) continue;

          const relationKeyword = linkedIssue.keyword.toLowerCase();
          const isFixesKeyword = ['fix', 'fixes', 'fixed', 'close', 'closes', 'closed', 'resolve', 'resolves', 'resolved'].includes(relationKeyword);

          relations.push({
            issue_id: issueId,
            pr_id: prId,
            relation_type: isFixesKeyword ? 'fixes' : 'references',
          });
        }
      }

      if (relations.length === 0) return;

      // Upsert relations (ignore duplicates - may overlap with issue-body extraction)
      const { error: relationsError } = await this.supabase
        .from('issue_pr_relations')
        .upsert(relations, {
          onConflict: 'issue_id,pr_id',
          ignoreDuplicates: true,
        });

      if (relationsError) {
        logger.error('Failed to create PR->issue relations', { error: relationsError });
      } else {
        logger.info('Created PR->issue relations', {
          repositoryId,
          count: relations.length,
        });
      }
    } catch (error) {
      logger.error('Exception creating PR->issue relations', { repositoryId, error });
    }
  }

  // ============================================================================
  // SYNC JOB MANAGEMENT
  // ============================================================================

  /**
   * Create a sync job record
   */
  private async createSyncJob(
    repositoryId: string,
    syncType: SyncType
  ): Promise<string | null> {
    if (!this.supabase) return null;

    try {
      const { data, error } = await this.supabase
        .from('sync_jobs')
        .insert({
          repository_id: repositoryId,
          sync_type: syncType,
          status: 'pending' as SyncStatus,
        })
        .select('id')
        .single();

      if (error) {
        logger.error('Failed to create sync job:', error);
        return null;
      }

      return data?.id || null;
    } catch (error) {
      logger.error('Exception creating sync job:', error);
      return null;
    }
  }

  /**
   * Update sync job status
   */
  private async updateSyncJob(
    jobId: string,
    status: SyncStatus,
    errorMessage?: string
  ): Promise<void> {
    if (!this.supabase || !jobId) return;

    try {
      const updates: any = { status };

      if (status === 'running') {
        updates.started_at = new Date().toISOString();
      } else if (status === 'completed' || status === 'failed') {
        updates.completed_at = new Date().toISOString();
      }

      if (errorMessage) {
        updates.error_message = errorMessage;
      }

      const { error } = await this.supabase
        .from('sync_jobs')
        .update(updates)
        .eq('id', jobId);

      if (error) {
        logger.error('Failed to update sync job:', error);
      }
    } catch (error) {
      logger.error('Exception updating sync job:', error);
    }
  }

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

    // Create sync job
    const jobId = await this.createSyncJob(repositoryId, 'issues');
    result.jobId = jobId || undefined;

    try {
      // Check rate limit before making API request
      if (this.rateLimitService && !options.force) {
        const rateLimitCheck = await this.rateLimitService.canMakeRequest(
          repositoryId,
          provider,
          10 // Minimum 10 requests remaining
        );

        if (!rateLimitCheck.allowed) {
          const error = new Error(rateLimitCheck.reason || 'Rate limit exceeded');
          logger.warn('Rate limit check failed', { repositoryId, provider, reason: rateLimitCheck.reason });

          if (jobId) {
            await this.updateSyncJob(jobId, 'failed', rateLimitCheck.reason);
          }

          throw error;
        }
      }

      // Update job and cache metadata to running
      if (jobId) await this.updateSyncJob(jobId, 'running');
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

        // Update rate limit tracker
        if (this.rateLimitService && response.rateLimit) {
          await this.rateLimitService.updateRateLimit(repositoryId, provider, {
            requests_remaining: response.rateLimit.remaining,
            requests_limit: response.rateLimit.limit,
            reset_at: response.rateLimit.reset,
          });
        }

        // If 304 Not Modified (cached response), no need to update
        if (wasCached && existingEtag === responseEtag) {
          logger.info('Issues not modified (304), using cache', { repositoryId });
          this.cacheService.updateIssuesSyncMetadata(repositoryId, responseEtag || null, 'completed');
          if (jobId) await this.updateSyncJob(jobId, 'completed');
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

        // Update rate limit tracker
        if (this.rateLimitService && response.rateLimit) {
          await this.rateLimitService.updateRateLimit(repositoryId, provider, {
            requests_remaining: response.rateLimit.remaining,
            requests_limit: response.rateLimit.limit,
            reset_at: response.rateLimit.reset,
          });
        }

        if (wasCached && existingEtag === responseEtag) {
          logger.info('Issues not modified (304), using cache', { repositoryId });
          this.cacheService.updateIssuesSyncMetadata(repositoryId, responseEtag || null, 'completed');
          if (jobId) await this.updateSyncJob(jobId, 'completed');
          result.cached = issues.length;
          return result;
        }
      }

      // Transform and cache issues
      const cachedIssues: Array<Omit<CachedIssue, 'cached_at'>> = [];
      const linkedPRsMap = new Map<number, LinkedPR[]>();

      for (const issue of issues) {
        try {
          const cachedIssue = this.transformIssueToCache(issue, repositoryId, provider);

          // Skip issues with invalid provider_issue_id
          if (!cachedIssue.provider_issue_id || cachedIssue.provider_issue_id === 0) {
            logger.warn('Skipping issue with invalid provider_issue_id', { issue });
            result.errors++;
            continue;
          }

          cachedIssues.push(cachedIssue);

          // Extract linked PRs from issue body
          const linkedPRs = extractLinkedPRs(cachedIssue.body);
          result.linkedPRsFound += linkedPRs.length;

          if (linkedPRs.length > 0) {
            linkedPRsMap.set(cachedIssue.provider_issue_id, linkedPRs);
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

      // Batch save issues to Supabase
      if (cachedIssues.length > 0 && this.supabase) {
        // Transform issues for Supabase (convert timestamps to ISO strings, parse JSON fields)
        const supabaseIssues = cachedIssues.map(issue => ({
          id: issue.id,
          repository_id: issue.repository_id,
          provider_issue_id: issue.provider_issue_id,
          title: issue.title,
          body: issue.body,
          state: issue.state,
          author: issue.author,
          labels: JSON.parse(issue.labels),
          assignees: JSON.parse(issue.assignees),
          created_at_provider: new Date(issue.created_at_provider * 1000).toISOString(),
          updated_at_provider: new Date(issue.updated_at_provider * 1000).toISOString(),
          closed_at_provider: issue.closed_at_provider
            ? new Date(issue.closed_at_provider * 1000).toISOString()
            : null,
          etag: issue.etag,
        }));

        const { error: upsertError } = await this.supabase
          .from('issues')
          .upsert(supabaseIssues, {
            onConflict: 'repository_id,provider_issue_id',
            ignoreDuplicates: false,
          });

        if (upsertError) {
          logger.error('Failed to upsert issues to Supabase', { error: upsertError });
          result.errors += cachedIssues.length;
          throw new Error(`Failed to save issues to database: ${upsertError.message}`);
        }

        this.cacheService.recordCacheOperation(repositoryId, 'issues', 'write');

        // Create issue-PR relations after issues are saved
        if (linkedPRsMap.size > 0) {
          await this.createIssuePRRelations(repositoryId, linkedPRsMap);
        }
      }

      // Cache issues in SQLite
      if (cachedIssues.length > 0) {
        this.cacheService.cacheIssues(cachedIssues);
      }

      // Update sync metadata with new ETag
      this.cacheService.updateIssuesSyncMetadata(
        repositoryId,
        responseEtag || null,
        'completed'
      );

      // Mark job as completed
      if (jobId) await this.updateSyncJob(jobId, 'completed');

      logger.info('Issue sync completed', { repositoryId, result });
      return result;
    } catch (error) {
      logger.error('Issue sync failed', { repositoryId, error });
      this.cacheService.updateIssuesSyncMetadata(repositoryId, null, 'failed');

      // Mark job as failed
      if (jobId) {
        await this.updateSyncJob(
          jobId,
          'failed',
          error instanceof Error ? error.message : 'Unknown error'
        );
      }

      throw error;
    }
  }

  /**
   * Search issues from API and sync results to cache/DB
   */
  async searchAndSyncIssues(
    repositoryId: string,
    owner: string,
    repo: string,
    provider: ProviderType,
    query: string
  ): Promise<{ found: number; synced: number; cached: number; errors: number; etag?: string }> {
    logger.info('Starting issue search and sync', {
      repositoryId,
      owner,
      repo,
      provider,
      query,
    });

    const result = {
      found: 0,
      synced: 0,
      cached: 0,
      errors: 0,
      etag: undefined as string | undefined,
    };

    try {
      let issues: Array<GitHubIssue | GitCodeIssue> = [];
      let wasCached = false;

      if (provider === 'github' && this.githubAdapter) {
        const searchResponses: GitHubApiResponse<GitHubIssue[]>[] = [];
        let page = 1;
        const perPage = 100;

        while (true) {
          const response = await this.githubAdapter.searchIssues(owner, repo, query, {
            page,
            per_page: perPage,
          });
          searchResponses.push(response);

          if (page === 1) {
            result.etag = response.etag;
            wasCached = response.cached;
          }

          if (response.data.length === 0) {
            break;
          }

          issues.push(...response.data);

          if (response.data.length < perPage) {
            break;
          }

          page++;

          if (response.rateLimit.remaining < 10) {
            logger.warn('Approaching GitHub search rate limit, pausing pagination', {
              remaining: response.rateLimit.remaining,
              reset: response.rateLimit.reset,
            });
            break;
          }
        }

        const lastResponse = searchResponses[searchResponses.length - 1];
        if (this.rateLimitService && lastResponse?.rateLimit) {
          await this.rateLimitService.updateRateLimit(repositoryId, provider, {
            requests_remaining: lastResponse.rateLimit.remaining,
            requests_limit: lastResponse.rateLimit.limit,
            reset_at: lastResponse.rateLimit.reset,
          });
        }
      } else if (provider === 'gitcode' && this.gitcodeAdapter) {
        const searchResponses: GitCodeApiResponse<GitCodeIssue[]>[] = [];
        let page = 1;
        const perPage = 50; // GitCode /search/issues max limit is 50

        while (true) {
          const response = await this.gitcodeAdapter.searchIssues(owner, repo, query, {
            page,
            per_page: perPage,
          });
          searchResponses.push(response);

          if (page === 1) {
            result.etag = response.etag;
            wasCached = response.cached;
          }

          if (response.data.length === 0) {
            break;
          }

          issues.push(...response.data);

          if (response.data.length < perPage) {
            break;
          }

          page++;

          if (response.rateLimit.remaining < 10) {
            logger.warn('Approaching GitCode search rate limit, pausing pagination', {
              remaining: response.rateLimit.remaining,
              reset: response.rateLimit.reset,
            });
            break;
          }
        }

        const lastResponse = searchResponses[searchResponses.length - 1];
        if (this.rateLimitService && lastResponse?.rateLimit) {
          await this.rateLimitService.updateRateLimit(repositoryId, provider, {
            requests_remaining: lastResponse.rateLimit.remaining,
            requests_limit: lastResponse.rateLimit.limit,
            reset_at: lastResponse.rateLimit.reset,
          });
        }
      } else {
        throw new Error(`Adapter not configured for provider: ${provider}`);
      }

      result.found = issues.length;
      if (wasCached) {
        result.cached = issues.length;
      }

      // Transform and cache issues
      const cachedIssues: Array<Omit<CachedIssue, 'cached_at'>> = [];
      const linkedPRsMap = new Map<number, LinkedPR[]>();

      for (const issue of issues) {
        try {
          const cachedIssue = this.transformIssueToCache(issue, repositoryId, provider);

          if (!cachedIssue.provider_issue_id || cachedIssue.provider_issue_id === 0) {
            logger.warn('Skipping searched issue with invalid provider_issue_id', { issue });
            result.errors++;
            continue;
          }

          cachedIssues.push(cachedIssue);

          const linkedPRs = extractLinkedPRs(cachedIssue.body);
          if (linkedPRs.length > 0) {
            linkedPRsMap.set(cachedIssue.provider_issue_id, linkedPRs);
          }

          result.synced++;
        } catch (error) {
          logger.error('Failed to transform searched issue', { issue, error });
          result.errors++;
        }
      }

      // Batch save issues to Supabase
      if (cachedIssues.length > 0 && this.supabase) {
        const supabaseIssues = cachedIssues.map((issue) => ({
          id: issue.id,
          repository_id: issue.repository_id,
          provider_issue_id: issue.provider_issue_id,
          title: issue.title,
          body: issue.body,
          state: issue.state,
          author: issue.author,
          labels: JSON.parse(issue.labels),
          assignees: JSON.parse(issue.assignees),
          created_at_provider: new Date(issue.created_at_provider * 1000).toISOString(),
          updated_at_provider: new Date(issue.updated_at_provider * 1000).toISOString(),
          closed_at_provider: issue.closed_at_provider
            ? new Date(issue.closed_at_provider * 1000).toISOString()
            : null,
          etag: issue.etag,
        }));

        const { error: upsertError } = await this.supabase
          .from('issues')
          .upsert(supabaseIssues, {
            onConflict: 'repository_id,provider_issue_id',
            ignoreDuplicates: false,
          });

        if (upsertError) {
          logger.error('Failed to upsert searched issues to Supabase', { error: upsertError });
          result.errors += cachedIssues.length;
          throw new Error(`Failed to save searched issues to database: ${upsertError.message}`);
        }

        this.cacheService.recordCacheOperation(repositoryId, 'issues', 'write');

        if (linkedPRsMap.size > 0) {
          await this.createIssuePRRelations(repositoryId, linkedPRsMap);
        }
      }

      this.cacheService.cacheIssues(cachedIssues);

      logger.info('Issue search and sync completed', { repositoryId, query, result });
      return result;
    } catch (error) {
      logger.error('Issue search and sync failed', { repositoryId, query, error });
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

    // Create sync job
    const jobId = await this.createSyncJob(repositoryId, 'pull_requests');
    result.jobId = jobId || undefined;

    try {
      // Check rate limit before making API request
      if (this.rateLimitService && !options.force) {
        const rateLimitCheck = await this.rateLimitService.canMakeRequest(
          repositoryId,
          provider,
          10 // Minimum 10 requests remaining
        );

        if (!rateLimitCheck.allowed) {
          const error = new Error(rateLimitCheck.reason || 'Rate limit exceeded');
          logger.warn('Rate limit check failed', { repositoryId, provider, reason: rateLimitCheck.reason });

          if (jobId) {
            await this.updateSyncJob(jobId, 'failed', rateLimitCheck.reason);
          }

          throw error;
        }
      }

      // Update job and cache metadata to running
      if (jobId) await this.updateSyncJob(jobId, 'running');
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

        // Update rate limit tracker
        if (this.rateLimitService && response.rateLimit) {
          await this.rateLimitService.updateRateLimit(repositoryId, provider, {
            requests_remaining: response.rateLimit.remaining,
            requests_limit: response.rateLimit.limit,
            reset_at: response.rateLimit.reset,
          });
        }

        if (wasCached && existingEtag === responseEtag) {
          logger.info('PRs not modified (304), using cache', { repositoryId });
          this.cacheService.updatePullRequestsSyncMetadata(repositoryId, responseEtag || null, 'completed');
          if (jobId) await this.updateSyncJob(jobId, 'completed');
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

        // Update rate limit tracker
        if (this.rateLimitService && response.rateLimit) {
          await this.rateLimitService.updateRateLimit(repositoryId, provider, {
            requests_remaining: response.rateLimit.remaining,
            requests_limit: response.rateLimit.limit,
            reset_at: response.rateLimit.reset,
          });
        }

        if (wasCached && existingEtag === responseEtag) {
          logger.info('PRs not modified (304), using cache', { repositoryId });
          this.cacheService.updatePullRequestsSyncMetadata(repositoryId, responseEtag || null, 'completed');
          if (jobId) await this.updateSyncJob(jobId, 'completed');
          result.cached = prs.length;
          return result;
        }
      }

      // Transform and cache PRs
      const cachedPRs: Array<Omit<CachedPullRequest, 'cached_at'>> = [];
      const linkedIssuesByPR = new Map<number, LinkedIssue[]>();

      for (const pr of prs) {
        try {
          const cachedPR = this.transformPRToCache(pr, repositoryId, provider);

          // Skip PRs with invalid provider_pr_id
          if (!cachedPR.provider_pr_id || cachedPR.provider_pr_id === 0) {
            logger.warn('Skipping PR with invalid provider_pr_id', { pr });
            result.errors++;
            continue;
          }

          cachedPRs.push(cachedPR);

          // Extract linked issues from PR body (GitHub convention: "Fixes #123")
          const linkedIssues = extractLinkedIssues(cachedPR.body);
          result.linkedPRsFound += linkedIssues.length;

          if (linkedIssues.length > 0) {
            linkedIssuesByPR.set(cachedPR.provider_pr_id, linkedIssues);
            logger.debug('Found linked issues in PR body', {
              prNumber: cachedPR.provider_pr_id,
              linkedIssues: linkedIssues.map((issue) => issue.issueNumber),
            });
          }

          result.synced++;
        } catch (error) {
          logger.error('Failed to transform PR', { pr, error });
          result.errors++;
        }
      }

      // Batch save PRs to Supabase
      if (cachedPRs.length > 0 && this.supabase) {
        // Transform PRs for Supabase (convert timestamps to ISO strings, parse JSON fields)
        const supabasePRs = cachedPRs.map(pr => ({
          id: pr.id,
          repository_id: pr.repository_id,
          provider_pr_id: pr.provider_pr_id,
          title: pr.title,
          body: pr.body,
          state: pr.state,
          author: pr.author,
          source_branch: pr.source_branch,
          target_branch: pr.target_branch,
          labels: JSON.parse(pr.labels),
          assignees: JSON.parse(pr.assignees),
          created_at_provider: new Date(pr.created_at_provider * 1000).toISOString(),
          updated_at_provider: new Date(pr.updated_at_provider * 1000).toISOString(),
          merged_at_provider: pr.merged_at_provider
            ? new Date(pr.merged_at_provider * 1000).toISOString()
            : null,
          etag: pr.etag,
        }));

        const { error: upsertError } = await this.supabase
          .from('pull_requests')
          .upsert(supabasePRs, {
            onConflict: 'repository_id,provider_pr_id',
            ignoreDuplicates: false,
          });

        if (upsertError) {
          logger.error('Failed to upsert PRs to Supabase', { error: upsertError });
          result.errors += cachedPRs.length;
          throw new Error(`Failed to save pull requests to database: ${upsertError.message}`);
        }

        this.cacheService.recordCacheOperation(repositoryId, 'pull_requests', 'write');

        // Create issue-PR relations from issue references found in PR bodies
        if (linkedIssuesByPR.size > 0) {
          await this.createPRIssueRelations(repositoryId, linkedIssuesByPR);
        }
      }

      // Cache pull requests in SQLite
      if (cachedPRs.length > 0) {
        this.cacheService.cachePullRequests(cachedPRs);
      }

      // Update sync metadata with new ETag
      this.cacheService.updatePullRequestsSyncMetadata(
        repositoryId,
        responseEtag || null,
        'completed'
      );

      // Mark job as completed
      if (jobId) await this.updateSyncJob(jobId, 'completed');

      logger.info('PR sync completed', { repositoryId, result });
      return result;
    } catch (error) {
      logger.error('PR sync failed', { repositoryId, error });
      this.cacheService.updatePullRequestsSyncMetadata(repositoryId, null, 'failed');

      // Mark job as failed
      if (jobId) {
        await this.updateSyncJob(
          jobId,
          'failed',
          error instanceof Error ? error.message : 'Unknown error'
        );
      }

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

      // GitCode API returns labels as objects or strings (may be absent in search results)
      const labelsArray = (gcIssue.labels || []).map(label =>
        typeof label === 'string' ? label : label.name
      );

      // GitCode API uses 'user' field, not 'author'
      const authorName = gcIssue.user?.login || gcIssue.author?.username || 'unknown';

      // Assignees can have either 'username' or 'login' field (may be absent in search results)
      const assigneesArray = (gcIssue.assignees || []).map(a => a.username || a.login || 'unknown');

      // GitCode uses 'number' (string) or 'iid' for issues, need to parse to integer
      const issueNumber = parseInt(gcIssue.number || (gcIssue.iid as string) || '0', 10);

      // GitCode API might use 'body' instead of 'description'
      const bodyText = gcIssue.body !== undefined ? gcIssue.body : gcIssue.description;

      return {
        id: uuidv4(),
        repository_id: repositoryId,
        provider_issue_id: issueNumber,
        title: gcIssue.title,
        body: bodyText,
        state: gcIssue.state === 'opened' || gcIssue.state === 'open' ? 'open' : 'closed',
        author: authorName,
        labels: JSON.stringify(labelsArray),
        assignees: JSON.stringify(assigneesArray),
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

      // GitCode API returns labels as objects or strings (may be absent in search results)
      const labelsArray = (gcPR.labels || []).map(label =>
        typeof label === 'string' ? label : label.name
      );

      // GitCode API uses 'user' field, not 'author'
      const authorName = gcPR.user?.login || gcPR.author?.username || 'unknown';

      // Assignees can have either 'username' or 'login' field (may be absent in search results)
      const assigneesArray = (gcPR.assignees || []).map(a => a.username || a.login || 'unknown');

      return {
        id: uuidv4(),
        repository_id: repositoryId,
        provider_pr_id: gcPR.iid,
        title: gcPR.title,
        body: gcPR.description,
        state: gcPR.state === 'merged' ? 'merged' : gcPR.state === 'opened' ? 'open' : 'closed',
        author: authorName,
        source_branch: gcPR.source_branch,
        target_branch: gcPR.target_branch,
        labels: JSON.stringify(labelsArray),
        assignees: JSON.stringify(assigneesArray),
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
