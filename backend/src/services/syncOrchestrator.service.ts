import { SupabaseClient } from '@supabase/supabase-js';
import { IssueCacheService } from './issueCache.service';
import { RateLimitService } from './rateLimit.service';
import { CacheService } from './cache.service';
import { GitHubAdapter } from './github.adapter';
import { GitCodeAdapter } from './gitcode.adapter';
import { decryptToken } from '../utils/encryption';
import { checkSyncThrottle } from '../utils/syncThrottle';
import { logger } from '../utils/logger';

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export type ProviderType = 'github' | 'gitcode';
export type SyncType = 'issues' | 'pull_requests' | 'full';
export type SyncStatus = 'pending' | 'running' | 'completed' | 'failed';
export type OrchestrationStatus = 'pending' | 'running' | 'completed' | 'partial' | 'failed';

/**
 * Error types for sync operation classification
 */
export enum SyncErrorType {
  RATE_LIMIT = 'rate_limit',
  AUTH_FAILED = 'auth_failed',
  NOT_FOUND = 'not_found',
  NETWORK_ERROR = 'network_error',
  VALIDATION_ERROR = 'validation_error',
  UNKNOWN = 'unknown',
}

/**
 * Options for syncing repositories
 */
export interface SyncOptions {
  /** Force sync even if cache is fresh */
  force?: boolean;
  /** Issue/PR state filter */
  state?: 'open' | 'closed' | 'all';
  /** What to sync: issues, PRs, or both */
  syncType?: SyncType;
}

/**
 * Extended options for project-level sync
 */
export interface ProjectSyncOptions extends SyncOptions {
  /** Specific repository IDs to sync (default: all in project) */
  repositoryIds?: string[];
  /** Maximum number of parallel syncs (default: unlimited) */
  maxParallel?: number;
  /** Skip pre-flight rate limit check (default: false) */
  skipRateLimitCheck?: boolean;
}

/**
 * Repository information for synchronization
 */
export interface RepositoryInfo {
  id: string;
  project_id: string;
  display_name: string;
  provider: ProviderType;
  owner_name: string;
  repo_name: string;
  token_encrypted: string;
  is_validated: boolean;
  last_sync_at: string | null;
}

/**
 * Result from IssueCacheService sync operations
 */
export interface SyncResult {
  synced: number;
  cached: number;
  errors: number;
  linkedPRsFound: number;
  jobId?: string;
}

/**
 * Rate limit status for a single repository
 */
export interface RepositoryRateLimitStatus {
  repositoryId: string;
  displayName: string;
  provider: ProviderType;
  allowed: boolean;
  reason?: string;
  requestsRemaining?: number;
  requestsLimit?: number;
  resetAt?: Date;
}

/**
 * Result of rate limit pre-check for all repositories
 */
export interface RateLimitCheckResult {
  /** Overall: can start sync? */
  canProceed: boolean;
  /** Rate limit status per repository */
  repositories: RepositoryRateLimitStatus[];
  /** How many repos are rate limited */
  blockedCount: number;
  /** Human-readable summary */
  summary: string;
}

/**
 * Sync result for a single repository
 */
export interface RepositorySyncResult {
  repositoryId: string;
  displayName: string;
  provider: ProviderType;
  status: 'success' | 'failed' | 'rate_limited' | 'skipped';
  issues?: SyncResult;
  pullRequests?: SyncResult;
  error?: string;
  duration?: number;
  jobIds?: string[];
}

/**
 * Classified error with type and recovery information
 */
export interface ClassifiedError {
  type: SyncErrorType;
  message: string;
  originalError: any;
  recoverable: boolean;
}

/**
 * Aggregated result from project-level orchestration
 */
export interface OrchestratorResult {
  orchestrationJobId: string;
  projectId: string;
  status: OrchestrationStatus;
  totalRepositories: number;
  successful: number;
  failed: number;
  rateLimited: number;
  skipped: number;
  repositories: RepositorySyncResult[];
  jobIds: string[];
  totalDuration: number;
  summary: string;
  startedAt: Date;
  completedAt?: Date;
}

// ============================================================================
// SYNC ORCHESTRATOR SERVICE
// ============================================================================

/**
 * SyncOrchestrator coordinates parallel synchronization of multiple repositories
 * within a project. It handles rate limit checking, error classification, and
 * result aggregation.
 *
 * Key features:
 * - Parallel execution using Promise.allSettled
 * - Pre-flight rate limit checks
 * - Partial success handling
 * - Comprehensive error classification
 * - Job tracking and status reporting
 */
export class SyncOrchestrator {
  private rateLimitService: RateLimitService;

  constructor(private supabase: SupabaseClient) {
    this.rateLimitService = new RateLimitService(supabase);
  }

  /**
   * Sync all repositories in a project with parallel execution
   *
   * This is the main orchestration method that coordinates syncing multiple
   * repositories in parallel. It performs pre-flight rate limit checks,
   * executes syncs using Promise.allSettled for partial success handling,
   * and aggregates results with detailed status per repository.
   *
   * @param projectId - UUID of the project to sync
   * @param options - Sync options (repository filters, sync type, etc.)
   * @returns Orchestrator result with per-repository status
   *
   * @example
   * ```typescript
   * const orchestrator = new SyncOrchestrator(supabase);
   * const result = await orchestrator.syncProjectRepositories('project-uuid');
   *
   * console.log(result.summary);
   * // "3 of 5 repositories synced successfully, 1 failed, 1 rate limited"
   * ```
   */
  async syncProjectRepositories(
    projectId: string,
    options: ProjectSyncOptions = {}
  ): Promise<OrchestratorResult> {
    const startTime = Date.now();
    const startedAt = new Date();

    logger.info('Starting project sync orchestration', { projectId, options });

    // Create orchestration job record
    const orchestrationJobId = await this.createOrchestrationJob(projectId, 0);

    try {
      // Fetch repositories for this project
      const repositories = await this.fetchProjectRepositories(projectId, options);

      if (repositories.length === 0) {
        logger.warn('No repositories found for project', { projectId });
        const result: OrchestratorResult = {
          orchestrationJobId,
          projectId,
          status: 'completed',
          totalRepositories: 0,
          successful: 0,
          failed: 0,
          rateLimited: 0,
          skipped: 0,
          repositories: [],
          jobIds: [],
          totalDuration: Date.now() - startTime,
          summary: 'No repositories to sync',
          startedAt,
          completedAt: new Date(),
        };

        await this.updateOrchestrationJob(orchestrationJobId, 'completed', result);
        return result;
      }

      logger.info('Fetched repositories for sync', {
        projectId,
        repositoryCount: repositories.length,
      });

      // Update job with repository count
      await this.supabase
        .from('orchestration_jobs')
        .update({ total_repositories: repositories.length })
        .eq('id', orchestrationJobId);

      // Pre-flight rate limit check
      let rateLimitCheck: RateLimitCheckResult | null = null;
      if (!options.skipRateLimitCheck) {
        rateLimitCheck = await this.checkProjectRateLimits(repositories);
        logger.info('Rate limit pre-check completed', {
          canProceed: rateLimitCheck.canProceed,
          blockedCount: rateLimitCheck.blockedCount,
          summary: rateLimitCheck.summary,
        });
      }

      // Update job status to running
      await this.updateOrchestrationJob(orchestrationJobId, 'running');

      // Filter out rate-limited repositories if check was performed
      const repositoriesToSync = rateLimitCheck
        ? repositories.filter((repo) => {
            const status = rateLimitCheck.repositories.find(
              (r) => r.repositoryId === repo.id
            );
            return status?.allowed !== false;
          })
        : repositories;

      const rateLimitedRepos = rateLimitCheck
        ? repositories.filter((repo) => {
            const status = rateLimitCheck.repositories.find(
              (r) => r.repositoryId === repo.id
            );
            return status?.allowed === false;
          })
        : [];

      logger.info('Starting parallel repository sync', {
        totalRepositories: repositories.length,
        toSync: repositoriesToSync.length,
        rateLimited: rateLimitedRepos.length,
      });

      // Sync repositories in parallel using Promise.allSettled
      const syncPromises = repositoriesToSync.map((repo) =>
        this.syncSingleRepository(repo, options)
      );

      const settledResults = await Promise.allSettled(syncPromises);

      // Add rate-limited repositories to results
      const rateLimitedResults: RepositorySyncResult[] = rateLimitedRepos.map((repo) => {
        const status = rateLimitCheck?.repositories.find((r) => r.repositoryId === repo.id);
        return {
          repositoryId: repo.id,
          displayName: repo.display_name,
          provider: repo.provider,
          status: 'rate_limited',
          error: status?.reason || 'Rate limit exceeded',
          duration: 0,
        };
      });

      // Aggregate results
      const result = this.aggregateResults(
        settledResults,
        rateLimitedResults,
        orchestrationJobId,
        projectId,
        startedAt,
        startTime
      );

      // Update orchestration job with final status
      await this.updateOrchestrationJob(orchestrationJobId, result.status, result);

      logger.info('Project sync orchestration completed', {
        orchestrationJobId,
        status: result.status,
        successful: result.successful,
        failed: result.failed,
        rateLimited: result.rateLimited,
        totalDuration: result.totalDuration,
      });

      return result;
    } catch (error) {
      logger.error('Project sync orchestration failed', { projectId, error });

      const result: OrchestratorResult = {
        orchestrationJobId,
        projectId,
        status: 'failed',
        totalRepositories: 0,
        successful: 0,
        failed: 0,
        rateLimited: 0,
        skipped: 0,
        repositories: [],
        jobIds: [],
        totalDuration: Date.now() - startTime,
        summary: `Orchestration failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        startedAt,
        completedAt: new Date(),
      };

      await this.updateOrchestrationJob(orchestrationJobId, 'failed', result);
      throw error;
    }
  }

  /**
   * Pre-flight rate limit check for all repositories
   *
   * Checks if repositories have sufficient rate limit quota before starting
   * sync operations. This prevents wasted API calls and provides early
   * feedback to users about rate limit constraints.
   *
   * @param repositories - List of repositories to check
   * @returns Rate limit check result with per-repository status
   *
   * @example
   * ```typescript
   * const check = await orchestrator.checkProjectRateLimits(repositories);
   * if (!check.canProceed) {
   *   console.log(`${check.blockedCount} repositories are rate limited`);
   * }
   * ```
   */
  async checkProjectRateLimits(
    repositories: RepositoryInfo[]
  ): Promise<RateLimitCheckResult> {
    logger.debug('Checking rate limits for repositories', {
      count: repositories.length,
    });

    const checks: RepositoryRateLimitStatus[] = [];

    for (const repo of repositories) {
      try {
        const check = await this.rateLimitService.canMakeRequest(
          repo.id,
          repo.provider,
          10 // Minimum 10 requests needed for sync
        );

        const status: RepositoryRateLimitStatus = {
          repositoryId: repo.id,
          displayName: repo.display_name,
          provider: repo.provider,
          allowed: check.allowed,
          reason: check.reason,
        };

        // Get detailed rate limit info
        const rateLimitInfo = await this.rateLimitService.getRateLimit(
          repo.id,
          repo.provider
        );

        if (rateLimitInfo) {
          status.requestsRemaining = rateLimitInfo.requests_remaining;
          status.requestsLimit = rateLimitInfo.requests_limit;
          status.resetAt = rateLimitInfo.reset_at;
        }

        checks.push(status);
      } catch (error) {
        logger.error('Failed to check rate limit for repository', {
          repositoryId: repo.id,
          error,
        });

        // Fail open: allow the request if check fails
        checks.push({
          repositoryId: repo.id,
          displayName: repo.display_name,
          provider: repo.provider,
          allowed: true,
        });
      }
    }

    const blockedCount = checks.filter((c) => !c.allowed).length;
    const canProceed = blockedCount < repositories.length; // At least one can proceed

    return {
      canProceed,
      repositories: checks,
      blockedCount,
      summary:
        blockedCount === 0
          ? 'All repositories ready for sync'
          : `${blockedCount} of ${repositories.length} repositories rate limited`,
    };
  }

  /**
   * Classify error by type for better handling and reporting
   *
   * Analyzes errors from sync operations and classifies them into categories
   * (rate limit, auth failed, not found, network error, etc.) to enable
   * appropriate error handling and recovery strategies.
   *
   * @param error - Error object from sync operation
   * @returns Classified error with type and recovery information
   *
   * @example
   * ```typescript
   * try {
   *   await syncRepository(...);
   * } catch (error) {
   *   const classified = orchestrator.classifyError(error);
   *   if (classified.recoverable) {
   *     // Can retry
   *   }
   * }
   * ```
   */
  classifyError(error: any): ClassifiedError {
    // Rate limit errors
    if (error.message?.includes('rate limit') || error.status === 429) {
      return {
        type: SyncErrorType.RATE_LIMIT,
        message: 'Rate limit exceeded',
        originalError: error,
        recoverable: true, // Can retry after reset
      };
    }

    // Authentication errors
    if (error.status === 401 || error.status === 403) {
      return {
        type: SyncErrorType.AUTH_FAILED,
        message: 'Authentication failed - invalid or expired token',
        originalError: error,
        recoverable: false, // Need new token
      };
    }

    // Not found errors
    if (error.status === 404) {
      return {
        type: SyncErrorType.NOT_FOUND,
        message: 'Repository not found',
        originalError: error,
        recoverable: false, // Repo deleted or moved
      };
    }

    // Network errors
    if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      return {
        type: SyncErrorType.NETWORK_ERROR,
        message: 'Network connection failed',
        originalError: error,
        recoverable: true, // Can retry
      };
    }

    // Validation errors
    if (error.message?.includes('validation') || error.message?.includes('invalid')) {
      return {
        type: SyncErrorType.VALIDATION_ERROR,
        message: error.message || 'Validation failed',
        originalError: error,
        recoverable: false, // Configuration issue
      };
    }

    // Unknown errors
    return {
      type: SyncErrorType.UNKNOWN,
      message: error.message || 'Unknown error',
      originalError: error,
      recoverable: false,
    };
  }

  /**
   * Aggregate results from parallel sync operations
   *
   * Processes results from Promise.allSettled and combines them into a
   * comprehensive orchestration result with counts, status determination,
   * and human-readable summary.
   *
   * @param settledResults - Results from Promise.allSettled
   * @param rateLimitedResults - Pre-identified rate-limited repositories
   * @param orchestrationJobId - Job ID for tracking
   * @param projectId - Project UUID
   * @param startedAt - Sync start timestamp
   * @param startTime - Sync start time in milliseconds
   * @returns Aggregated orchestrator result
   */
  aggregateResults(
    settledResults: PromiseSettledResult<RepositorySyncResult>[],
    rateLimitedResults: RepositorySyncResult[],
    orchestrationJobId: string,
    projectId: string,
    startedAt: Date,
    startTime: number
  ): OrchestratorResult {
    const allResults: RepositorySyncResult[] = [];

    // Process settled results
    for (const result of settledResults) {
      if (result.status === 'fulfilled') {
        allResults.push(result.value);
      } else {
        // Rejected promise - shouldn't happen with proper error handling, but handle it
        logger.error('Unexpected rejected promise in sync results', {
          error: result.reason,
        });
        allResults.push({
          repositoryId: 'unknown',
          displayName: 'Unknown',
          provider: 'github',
          status: 'failed',
          error: result.reason instanceof Error ? result.reason.message : 'Unknown error',
        });
      }
    }

    // Add rate-limited results
    allResults.push(...rateLimitedResults);

    // Count by status
    const successful = allResults.filter((r) => r.status === 'success').length;
    const failed = allResults.filter((r) => r.status === 'failed').length;
    const rateLimited = allResults.filter((r) => r.status === 'rate_limited').length;
    const skipped = allResults.filter((r) => r.status === 'skipped').length;
    const totalRepositories = allResults.length;

    // Determine overall status
    let status: OrchestrationStatus;
    if (successful === totalRepositories) {
      status = 'completed';
    } else if (successful === 0) {
      status = 'failed';
    } else {
      status = 'partial';
    }

    // Generate summary
    const parts: string[] = [];
    if (successful > 0) {
      parts.push(`${successful} succeeded`);
    }
    if (failed > 0) {
      parts.push(`${failed} failed`);
    }
    if (rateLimited > 0) {
      parts.push(`${rateLimited} rate limited`);
    }
    if (skipped > 0) {
      parts.push(`${skipped} skipped`);
    }

    const summary =
      parts.length > 0
        ? `${successful} of ${totalRepositories} repositories synced successfully${parts.length > 1 ? `, ${parts.slice(1).join(', ')}` : ''}`
        : `No repositories synced`;

    // Collect child sync job IDs
    const jobIds = allResults
      .flatMap((r) => r.jobIds || [])
      .filter((id): id is string => Boolean(id));

    return {
      orchestrationJobId,
      projectId,
      status,
      totalRepositories,
      successful,
      failed,
      rateLimited,
      skipped,
      repositories: allResults,
      jobIds,
      totalDuration: Date.now() - startTime,
      summary,
      startedAt,
      completedAt: new Date(),
    };
  }

  // ============================================================================
  // PRIVATE HELPER METHODS
  // ============================================================================

  /**
   * Fetch repositories for a project with optional filtering
   */
  private async fetchProjectRepositories(
    projectId: string,
    options: ProjectSyncOptions
  ): Promise<RepositoryInfo[]> {
    let query = this.supabase
      .from('repositories')
      .select('*')
      .eq('project_id', projectId)
      .eq('is_validated', true); // Only sync validated repositories

    // Filter by specific repository IDs if provided
    if (options.repositoryIds && options.repositoryIds.length > 0) {
      query = query.in('id', options.repositoryIds);
    }

    const { data, error } = await query;

    if (error) {
      logger.error('Failed to fetch repositories', { projectId, error });
      throw new Error(`Failed to fetch repositories: ${error.message}`);
    }

    return (data || []) as RepositoryInfo[];
  }

  /**
   * Sync a single repository with full error handling
   */
  private async syncSingleRepository(
    repository: RepositoryInfo,
    options: SyncOptions
  ): Promise<RepositorySyncResult> {
    const startTime = Date.now();

    logger.info('Starting repository sync', {
      repositoryId: repository.id,
      displayName: repository.display_name,
      provider: repository.provider,
    });

    try {
      // Check sync throttling (max once per minute unless forced)
      const throttleCheck = await checkSyncThrottle(
        this.supabase,
        repository.id,
        options.force
      );

      if (!throttleCheck.allowed) {
        logger.warn('Repository sync throttled', {
          repositoryId: repository.id,
          waitSeconds: throttleCheck.waitSeconds,
        });

        return {
          repositoryId: repository.id,
          displayName: repository.display_name,
          provider: repository.provider,
          status: 'skipped',
          error: `Throttled: please wait ${throttleCheck.waitSeconds} seconds before syncing again`,
          duration: 0,
          jobIds: [],
        };
      }

      // Decrypt token
      const token = decryptToken(repository.token_encrypted);

      // Create adapters
      const githubAdapter =
        repository.provider === 'github' ? new GitHubAdapter(token) : undefined;
      const gitcodeAdapter =
        repository.provider === 'gitcode' ? new GitCodeAdapter(token) : undefined;

      // Create service instances
      const cacheService = new CacheService();
      const issueCacheService = new IssueCacheService(
        cacheService,
        githubAdapter,
        gitcodeAdapter,
        this.supabase
      );

      // Perform sync based on type
      let issuesResult: SyncResult | undefined;
      let pullRequestsResult: SyncResult | undefined;

      const syncType = options.syncType || 'full';

      if (syncType === 'issues') {
        issuesResult = await issueCacheService.syncIssues(
          repository.id,
          repository.owner_name,
          repository.repo_name,
          repository.provider,
          options
        );
      } else if (syncType === 'pull_requests') {
        pullRequestsResult = await issueCacheService.syncPullRequests(
          repository.id,
          repository.owner_name,
          repository.repo_name,
          repository.provider,
          options
        );
      } else {
        // Full sync
        const fullResult = await issueCacheService.syncRepository(
          repository.id,
          repository.owner_name,
          repository.repo_name,
          repository.provider,
          options
        );
        issuesResult = fullResult.issues;
        pullRequestsResult = fullResult.pullRequests;
      }

      // Update last_sync_at timestamp
      await this.supabase
        .from('repositories')
        .update({ last_sync_at: new Date().toISOString() })
        .eq('id', repository.id);

      const duration = Date.now() - startTime;

      const result: RepositorySyncResult = {
        repositoryId: repository.id,
        displayName: repository.display_name,
        provider: repository.provider,
        status: 'success',
        issues: issuesResult,
        pullRequests: pullRequestsResult,
        duration,
        jobIds: [issuesResult?.jobId, pullRequestsResult?.jobId].filter(
          Boolean
        ) as string[],
      };

      logger.info('Repository sync completed', {
        repositoryId: repository.id,
        status: 'success',
        duration,
      });

      return result;
    } catch (error: any) {
      const classified = this.classifyError(error);
      const duration = Date.now() - startTime;

      logger.error('Repository sync failed', {
        repositoryId: repository.id,
        errorType: classified.type,
        message: classified.message,
        duration,
      });

      return {
        repositoryId: repository.id,
        displayName: repository.display_name,
        provider: repository.provider,
        status: classified.type === SyncErrorType.RATE_LIMIT ? 'rate_limited' : 'failed',
        error: classified.message,
        duration,
      };
    }
  }

  /**
   * Create an orchestration job record in the database
   */
  private async createOrchestrationJob(
    projectId: string,
    repositoryCount: number
  ): Promise<string> {
    try {
      const { data, error } = await this.supabase
        .from('orchestration_jobs')
        .insert({
          project_id: projectId,
          status: 'pending',
          total_repositories: repositoryCount,
        })
        .select('id')
        .single();

      if (error) {
        logger.error('Failed to create orchestration job', { projectId, error });
        throw error;
      }

      logger.debug('Created orchestration job', {
        jobId: data.id,
        projectId,
        repositoryCount,
      });

      return data.id;
    } catch (error) {
      logger.error('Exception creating orchestration job', { projectId, error });
      throw error;
    }
  }

  /**
   * Update orchestration job status and result
   */
  private async updateOrchestrationJob(
    jobId: string,
    status: OrchestrationStatus,
    result?: OrchestratorResult
  ): Promise<void> {
    try {
      const updates: any = { status };

      if (status === 'running') {
        updates.started_at = new Date().toISOString();
      } else if (status === 'completed' || status === 'partial' || status === 'failed') {
        updates.completed_at = new Date().toISOString();
      }

      if (result) {
        updates.successful = result.successful;
        updates.failed = result.failed;
        updates.rate_limited = result.rateLimited;
        updates.skipped = result.skipped;
        updates.result = result;
        updates.job_ids = result.jobIds;

        if (result.status === 'failed') {
          updates.error_message = result.summary;
        }
      }

      const { error } = await this.supabase
        .from('orchestration_jobs')
        .update(updates)
        .eq('id', jobId);

      if (error) {
        logger.error('Failed to update orchestration job', { jobId, error });
      }
    } catch (error) {
      logger.error('Exception updating orchestration job', { jobId, error });
    }
  }
}

export default SyncOrchestrator;
