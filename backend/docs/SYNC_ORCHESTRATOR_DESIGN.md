# SyncOrchestrator Service Design

## Overview

The `SyncOrchestrator` service coordinates parallel synchronization of multiple repositories within a project. It builds on the existing `IssueCacheService` single-repository sync logic and extends it to handle project-level parallelism with isolation, error handling, and result aggregation.

## Architecture Goals

1. **Parallel Execution**: Sync multiple repositories simultaneously to minimize total sync time
2. **Worktree Isolation**: Use Claude Code's Agent tool with `isolation: 'worktree'` for safe parallel execution
3. **Partial Success Handling**: Continue syncing other repos even if some fail
4. **Rate Limit Protection**: Pre-check rate limits before starting to avoid wasted work
5. **Comprehensive Results**: Aggregate results with detailed status per repository
6. **Job Tracking**: Track both orchestration-level and repository-level sync jobs

## Service Architecture

### Core Service: `SyncOrchestrator`

```typescript
// backend/src/services/syncOrchestrator.service.ts

import { SupabaseClient } from '@supabase/supabase-js';
import { IssueCacheService } from './issueCache.service';
import { RateLimitService } from './rateLimit.service';
import { CacheService } from './cache.service';
import { GitHubAdapter } from './github.adapter';
import { GitCodeAdapter } from './gitcode.adapter';
import { decryptToken } from '../utils/encryption';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

export class SyncOrchestrator {
  private rateLimitService: RateLimitService;

  constructor(private supabase: SupabaseClient) {
    this.rateLimitService = new RateLimitService(supabase);
  }

  // Main orchestration method
  async syncProject(
    projectId: string,
    options: ProjectSyncOptions = {}
  ): Promise<OrchestratorResult>;

  // Pre-flight rate limit checks
  async preCheckRateLimits(
    repositories: RepositoryInfo[]
  ): Promise<RateLimitCheckResult>;

  // Sync single repository with Agent isolation
  async syncRepositoryWithIsolation(
    repository: RepositoryInfo,
    options: SyncOptions
  ): Promise<RepositorySyncResult>;

  // Aggregate results from all repositories
  aggregateResults(
    results: PromiseSettledResult<RepositorySyncResult>[]
  ): OrchestratorResult;

  // Create orchestration job record
  async createOrchestrationJob(
    projectId: string,
    repositoryCount: number
  ): Promise<string>;

  // Update orchestration job status
  async updateOrchestrationJob(
    jobId: string,
    status: OrchestrationStatus,
    result?: OrchestratorResult
  ): Promise<void>;
}
```

## TypeScript Interface Definitions

### Core Types

```typescript
// backend/src/types/sync.types.ts

export type ProviderType = 'github' | 'gitcode';
export type SyncType = 'issues' | 'pull_requests' | 'full';
export type SyncStatus = 'pending' | 'running' | 'completed' | 'failed';
export type OrchestrationStatus = 'pending' | 'running' | 'completed' | 'partial' | 'failed';

// Existing from IssueCacheService (reused)
export interface SyncOptions {
  force?: boolean; // Force sync even if cache is fresh
  state?: 'open' | 'closed' | 'all';
  syncType?: SyncType; // What to sync: issues, PRs, or both
}

// Extended for project-level sync
export interface ProjectSyncOptions extends SyncOptions {
  repositoryIds?: string[]; // Specific repos to sync (default: all in project)
  maxParallel?: number; // Max parallel syncs (default: unlimited)
  skipRateLimitCheck?: boolean; // Skip pre-flight rate limit check (default: false)
}

// Existing from IssueCacheService (reused)
export interface SyncResult {
  synced: number;
  cached: number;
  errors: number;
  linkedPRsFound: number;
  jobId?: string;
}
```

### Repository Information

```typescript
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
```

### Rate Limit Checking

```typescript
export interface RateLimitCheckResult {
  canProceed: boolean; // Overall: can start sync?
  repositories: RepositoryRateLimitStatus[];
  blockedCount: number; // How many repos are rate limited
  summary: string; // Human-readable summary
}

export interface RepositoryRateLimitStatus {
  repositoryId: string;
  displayName: string;
  provider: ProviderType;
  allowed: boolean;
  reason?: string; // Why blocked (if not allowed)
  requestsRemaining?: number;
  requestsLimit?: number;
  resetAt?: Date;
}
```

### Repository Sync Results

```typescript
export interface RepositorySyncResult {
  repositoryId: string;
  displayName: string;
  provider: ProviderType;
  status: 'success' | 'failed' | 'rate_limited' | 'skipped';
  issues?: SyncResult; // Result for issues sync
  pullRequests?: SyncResult; // Result for PRs sync
  error?: string; // Error message if failed
  duration?: number; // Sync duration in milliseconds
  jobIds?: string[]; // Individual sync job IDs
}
```

### Orchestrator Result

```typescript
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
  totalDuration: number; // Total orchestration time in ms
  summary: string; // Human-readable summary
  startedAt: Date;
  completedAt?: Date;
}
```

## Database Schema Extensions

### New Table: `orchestration_jobs`

Track project-level sync orchestration:

```sql
CREATE TABLE orchestration_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'partial', 'failed')),
  total_repositories INTEGER NOT NULL DEFAULT 0,
  successful INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  rate_limited INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  result JSONB, -- Serialized OrchestratorResult
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_orchestration_jobs_project ON orchestration_jobs(project_id);
CREATE INDEX idx_orchestration_jobs_status ON orchestration_jobs(status);
CREATE INDEX idx_orchestration_jobs_created ON orchestration_jobs(created_at DESC);
```

## Error Handling Strategy

### Error Classification

Errors are classified into categories for better handling:

```typescript
export enum SyncErrorType {
  RATE_LIMIT = 'rate_limit',         // 429 or rate limit threshold
  AUTH_FAILED = 'auth_failed',       // 401/403 - invalid token
  NOT_FOUND = 'not_found',           // 404 - repo not found
  NETWORK_ERROR = 'network_error',   // Connection/timeout issues
  VALIDATION_ERROR = 'validation_error', // Invalid repo config
  UNKNOWN = 'unknown'                // Other errors
}

export interface ClassifiedError {
  type: SyncErrorType;
  message: string;
  originalError: any;
  recoverable: boolean; // Can retry help?
}

function classifyError(error: any): ClassifiedError {
  if (error.message?.includes('rate limit') || error.status === 429) {
    return {
      type: SyncErrorType.RATE_LIMIT,
      message: 'Rate limit exceeded',
      originalError: error,
      recoverable: true, // Can retry after reset
    };
  }
  
  if (error.status === 401 || error.status === 403) {
    return {
      type: SyncErrorType.AUTH_FAILED,
      message: 'Authentication failed - invalid or expired token',
      originalError: error,
      recoverable: false, // Need new token
    };
  }
  
  if (error.status === 404) {
    return {
      type: SyncErrorType.NOT_FOUND,
      message: 'Repository not found',
      originalError: error,
      recoverable: false, // Repo deleted or moved
    };
  }
  
  if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
    return {
      type: SyncErrorType.NETWORK_ERROR,
      message: 'Network connection failed',
      originalError: error,
      recoverable: true, // Can retry
    };
  }
  
  return {
    type: SyncErrorType.UNKNOWN,
    message: error.message || 'Unknown error',
    originalError: error,
    recoverable: false,
  };
}
```

### Error Handling Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    SyncOrchestrator.syncProject                  │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
        ┌─────────────────────────────┐
        │  Pre-Check Rate Limits      │
        │  (all repositories)         │
        └─────────┬───────────────────┘
                  │
                  ├─ Some blocked? ──► Mark as 'rate_limited', continue with others
                  │
                  ▼
        ┌─────────────────────────────┐
        │  Promise.allSettled()       │
        │  Sync each repository       │
        └─────────┬───────────────────┘
                  │
                  ├─► Repository 1 ──► Success ──► { status: 'success', ... }
                  │
                  ├─► Repository 2 ──► Rate Limit ──► { status: 'rate_limited', ... }
                  │
                  ├─► Repository 3 ──► Auth Failed ──► { status: 'failed', error: '...' }
                  │
                  └─► Repository N ──► Network Error ──► { status: 'failed', ... }
                  
                  ▼
        ┌─────────────────────────────┐
        │  Aggregate Results          │
        │  - Count success/fail       │
        │  - Classify errors          │
        │  - Calculate totals         │
        └─────────┬───────────────────┘
                  │
                  ▼
        ┌─────────────────────────────┐
        │  Determine Overall Status   │
        │  - All success? completed   │
        │  - Some fail? partial       │
        │  - All fail? failed         │
        └─────────┬───────────────────┘
                  │
                  ▼
        ┌─────────────────────────────┐
        │  Update Orchestration Job   │
        │  Store results in JSONB     │
        └─────────────────────────────┘
```

## Integration with Agent Tool

### Agent Tool Usage

The orchestrator uses Claude Code's Agent tool for parallel execution with worktree isolation:

```typescript
async syncRepositoryWithIsolation(
  repository: RepositoryInfo,
  options: SyncOptions
): Promise<RepositorySyncResult> {
  const startTime = Date.now();
  
  try {
    // Decrypt token
    const token = decryptToken(repository.token_encrypted);
    
    // Create adapters
    const githubAdapter = new GitHubAdapter(
      repository.provider === 'github' ? token : ''
    );
    const gitcodeAdapter = new GitCodeAdapter(
      repository.provider === 'gitcode' ? token : ''
    );
    
    // Create service instance
    const cacheService = new CacheService();
    const issueCacheService = new IssueCacheService(
      cacheService,
      githubAdapter,
      gitcodeAdapter,
      this.supabase
    );
    
    // Perform sync based on type
    let result;
    const syncType = options.syncType || 'full';
    
    if (syncType === 'issues') {
      result = {
        issues: await issueCacheService.syncIssues(
          repository.id,
          repository.owner_name,
          repository.repo_name,
          repository.provider,
          options
        ),
      };
    } else if (syncType === 'pull_requests') {
      result = {
        pullRequests: await issueCacheService.syncPullRequests(
          repository.id,
          repository.owner_name,
          repository.repo_name,
          repository.provider,
          options
        ),
      };
    } else {
      // Full sync
      const fullResult = await issueCacheService.syncRepository(
        repository.id,
        repository.owner_name,
        repository.repo_name,
        repository.provider,
        options
      );
      result = {
        issues: fullResult.issues,
        pullRequests: fullResult.pullRequests,
      };
    }
    
    // Update last_sync_at
    await this.supabase
      .from('repositories')
      .update({ last_sync_at: new Date().toISOString() })
      .eq('id', repository.id);
    
    const duration = Date.now() - startTime;
    
    return {
      repositoryId: repository.id,
      displayName: repository.display_name,
      provider: repository.provider,
      status: 'success',
      issues: result.issues,
      pullRequests: result.pullRequests,
      duration,
      jobIds: [
        result.issues?.jobId,
        result.pullRequests?.jobId,
      ].filter(Boolean) as string[],
    };
  } catch (error: any) {
    const classified = classifyError(error);
    const duration = Date.now() - startTime;
    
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
```

### Note on Agent Tool

In the actual implementation, when calling from a controller or higher-level service, you would use:

```typescript
// Pseudo-code - this would be in the controller or orchestration layer
const syncPromises = repositories.map(repo => 
  Agent({
    description: `Sync repository ${repo.display_name}`,
    prompt: `Sync repository ${repo.id} with owner=${repo.owner_name}, repo=${repo.repo_name}, provider=${repo.provider}`,
    isolation: 'worktree', // Key: worktree isolation for parallel safety
    subagent_type: 'core-dev:backend-developer',
  })
);

const results = await Promise.allSettled(syncPromises);
```

However, the `SyncOrchestrator` service itself provides the synchronous implementation that agents will execute.

## Integration with Existing Services

### IssueCacheService

The orchestrator **reuses** `IssueCacheService` for individual repository syncs:

- `syncIssues()` - Issues only
- `syncPullRequests()` - PRs only
- `syncRepository()` - Both issues and PRs

No changes needed to `IssueCacheService`.

### RateLimitService

Used for pre-flight checks:

```typescript
async preCheckRateLimits(
  repositories: RepositoryInfo[]
): Promise<RateLimitCheckResult> {
  const checks: RepositoryRateLimitStatus[] = [];
  
  for (const repo of repositories) {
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
  }
  
  const blockedCount = checks.filter(c => !c.allowed).length;
  const canProceed = blockedCount < repositories.length; // At least one can proceed
  
  return {
    canProceed,
    repositories: checks,
    blockedCount,
    summary: blockedCount === 0
      ? 'All repositories ready for sync'
      : `${blockedCount} of ${repositories.length} repositories rate limited`,
  };
}
```

### SyncController

New endpoint for project-level sync:

```typescript
// POST /api/projects/:id/sync
async syncProject(req: Request, res: Response): Promise<void> {
  const { id: projectId } = req.params;
  const options: ProjectSyncOptions = req.body || {};
  
  const orchestrator = new SyncOrchestrator(req.supabase);
  
  // Start sync (this will run in background or return immediately)
  const result = await orchestrator.syncProject(projectId, options);
  
  res.status(200).json(result);
}

// GET /api/projects/:id/sync/status/:jobId
async getOrchestrationStatus(req: Request, res: Response): Promise<void> {
  const { jobId } = req.params;
  
  const { data, error } = await req.supabase
    .from('orchestration_jobs')
    .select('*')
    .eq('id', jobId)
    .single();
  
  if (error || !data) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }
  
  res.status(200).json(data);
}
```

## Example Usage

### Basic Project Sync

```typescript
const orchestrator = new SyncOrchestrator(supabase);

const result = await orchestrator.syncProject('project-uuid-123');

console.log(result);
// {
//   orchestrationJobId: 'orch-job-uuid',
//   projectId: 'project-uuid-123',
//   status: 'partial',
//   totalRepositories: 5,
//   successful: 3,
//   failed: 1,
//   rateLimited: 1,
//   skipped: 0,
//   repositories: [
//     { repositoryId: '...', status: 'success', ... },
//     { repositoryId: '...', status: 'success', ... },
//     { repositoryId: '...', status: 'success', ... },
//     { repositoryId: '...', status: 'failed', error: 'Auth failed' },
//     { repositoryId: '...', status: 'rate_limited', error: '...' },
//   ],
//   totalDuration: 12500,
//   summary: '3 of 5 repositories synced successfully, 1 failed, 1 rate limited',
//   startedAt: Date,
//   completedAt: Date,
// }
```

### Selective Repository Sync

```typescript
const result = await orchestrator.syncProject('project-uuid-123', {
  repositoryIds: ['repo-1', 'repo-2'], // Only sync these repos
  syncType: 'issues', // Only sync issues, not PRs
});
```

### With Parallelism Control

```typescript
const result = await orchestrator.syncProject('project-uuid-123', {
  maxParallel: 3, // Max 3 concurrent syncs
  force: true, // Force sync even if cache is fresh
});
```

## Implementation Roadmap

### Phase 1: Core Service (No Agent Tool)
1. Implement `SyncOrchestrator` class with basic parallel sync using `Promise.allSettled`
2. Add rate limit pre-checking
3. Implement result aggregation
4. Create `orchestration_jobs` table and job tracking
5. Add error classification

### Phase 2: Controller Integration
1. Add `POST /api/projects/:id/sync` endpoint
2. Add `GET /api/projects/:id/sync/status/:jobId` endpoint
3. Add permission checks (user must have access to project)
4. Add throttling (max once per minute per project)

### Phase 3: Agent Tool Integration
1. Modify controller to spawn agents with `isolation: 'worktree'`
2. Pass repository sync tasks to agents
3. Collect and aggregate agent results
4. Handle agent failures gracefully

### Phase 4: UI Integration
1. Add "Sync All Repositories" button to project page
2. Show sync progress indicator
3. Display per-repository status
4. Show rate limit warnings

### Phase 5: Advanced Features
1. Implement `maxParallel` limiting (queue management)
2. Add retry logic for failed syncs
3. Add webhook support (optional - not in v1)
4. Add background job queue (optional - for large projects)

## Performance Considerations

### Parallel Execution Benefits

**Sequential Sync (Current):**
- 5 repositories × 10 seconds each = 50 seconds total

**Parallel Sync (With Orchestrator):**
- 5 repositories × 10 seconds each = 10 seconds total (5x speedup!)

### Memory Usage

Each parallel sync requires:
- Adapter instances (GitHub/GitCode)
- Cache service instance
- Database connection (reuses Supabase client pool)

For large projects (50+ repositories), consider implementing `maxParallel` limiting.

### Database Connection Pooling

Supabase client handles connection pooling automatically. No special configuration needed for parallel operations.

## Testing Strategy

### Unit Tests

```typescript
// backend/src/services/__tests__/syncOrchestrator.service.test.ts

describe('SyncOrchestrator', () => {
  describe('preCheckRateLimits', () => {
    it('should allow sync when all repos have sufficient rate limit', async () => {
      // Mock RateLimitService.canMakeRequest to return { allowed: true }
      const result = await orchestrator.preCheckRateLimits(repositories);
      expect(result.canProceed).toBe(true);
      expect(result.blockedCount).toBe(0);
    });
    
    it('should block sync when all repos are rate limited', async () => {
      // Mock RateLimitService.canMakeRequest to return { allowed: false }
      const result = await orchestrator.preCheckRateLimits(repositories);
      expect(result.canProceed).toBe(false);
      expect(result.blockedCount).toBe(repositories.length);
    });
  });
  
  describe('syncProject', () => {
    it('should sync all repositories in parallel', async () => {
      const result = await orchestrator.syncProject(projectId);
      expect(result.status).toBe('completed');
      expect(result.successful).toBe(repositories.length);
    });
    
    it('should handle partial failures gracefully', async () => {
      // Mock one repo to fail
      const result = await orchestrator.syncProject(projectId);
      expect(result.status).toBe('partial');
      expect(result.successful).toBeGreaterThan(0);
      expect(result.failed).toBeGreaterThan(0);
    });
  });
  
  describe('aggregateResults', () => {
    it('should correctly count success/fail/rate_limited', () => {
      const results = [
        { status: 'fulfilled', value: { status: 'success' } },
        { status: 'fulfilled', value: { status: 'failed' } },
        { status: 'fulfilled', value: { status: 'rate_limited' } },
      ];
      
      const aggregated = orchestrator.aggregateResults(results);
      expect(aggregated.successful).toBe(1);
      expect(aggregated.failed).toBe(1);
      expect(aggregated.rateLimited).toBe(1);
    });
  });
});
```

### Integration Tests

```typescript
describe('SyncOrchestrator Integration', () => {
  it('should sync real repositories and update database', async () => {
    // Use test repositories with valid tokens
    const result = await orchestrator.syncProject(testProjectId);
    
    // Verify database updates
    const { data: repos } = await supabase
      .from('repositories')
      .select('last_sync_at')
      .eq('project_id', testProjectId);
    
    repos.forEach(repo => {
      expect(repo.last_sync_at).not.toBeNull();
    });
  });
});
```

## Security Considerations

1. **Token Handling**: Tokens are decrypted only within the sync method, never logged or exposed
2. **Permission Checks**: User must have access to project before triggering sync
3. **Rate Limit Enforcement**: Pre-check prevents unnecessary API calls
4. **Error Messages**: Sanitize error messages before returning to client (no token leaks)
5. **Job Access**: Orchestration job results only accessible to project members

## Monitoring and Observability

### Logging Points

```typescript
logger.info('Starting project sync', {
  projectId,
  repositoryCount,
  orchestrationJobId,
});

logger.info('Rate limit pre-check completed', {
  canProceed,
  blockedCount,
});

logger.info('Repository sync completed', {
  repositoryId,
  status,
  duration,
});

logger.info('Project sync completed', {
  orchestrationJobId,
  status,
  successful,
  failed,
  rateLimited,
  totalDuration,
});
```

### Metrics to Track

- Sync success rate per project
- Average sync duration per repository
- Rate limit hit frequency
- Error types distribution
- Parallel execution speedup factor

## Future Enhancements

1. **Progressive UI Updates**: Stream sync progress to frontend via WebSocket
2. **Retry Logic**: Automatically retry failed syncs with exponential backoff
3. **Priority Queue**: Sync repositories in order of importance (most active first)
4. **Caching Optimization**: Share cache across multiple users for same repository
5. **Webhook Support**: Real-time updates instead of polling (requires provider webhook setup)
6. **Smart Scheduling**: Sync during off-peak hours to minimize rate limit impact

---

**Document Version**: 1.0  
**Last Updated**: 2026-07-08  
**Author**: Backend Developer Agent (Claude Code)
