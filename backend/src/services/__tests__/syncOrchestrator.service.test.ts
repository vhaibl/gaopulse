import { SyncOrchestrator, SyncErrorType, ProviderType, OrchestrationStatus } from '../syncOrchestrator.service';
import { IssueCacheService } from '../issueCache.service';
import { RateLimitService } from '../rateLimit.service';
import { SupabaseClient } from '@supabase/supabase-js';
import * as syncThrottle from '../../utils/syncThrottle';
import { logger } from '../../utils/logger';

jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../utils/syncThrottle');

describe('SyncOrchestrator', () => {
  let orchestrator: SyncOrchestrator;
  let mockSupabase: jest.Mocked<SupabaseClient>;
  let mockIssueCacheService: jest.Mocked<IssueCacheService>;
  let mockRateLimitService: jest.Mocked<RateLimitService>;

  const mockProjectId = 'project-123';
  const mockRepositoryId = 'repo-456';

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock Supabase client
    mockSupabase = {
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      single: jest.fn(),
    } as any;

    // Mock IssueCacheService
    mockIssueCacheService = {
      syncIssues: jest.fn(),
      syncPullRequests: jest.fn(),
    } as any;

    // Mock RateLimitService
    mockRateLimitService = {
      canMakeRequest: jest.fn(),
      getRateLimit: jest.fn(),
      updateRateLimit: jest.fn(),
    } as any;

    orchestrator = new SyncOrchestrator(
      mockSupabase,
      mockIssueCacheService,
      mockRateLimitService
    );
  });

  describe('Error Classification', () => {
    it('should classify rate limit errors (429)', () => {
      const error = { response: { status: 429 }, message: 'Rate limit exceeded' };
      const classified = (orchestrator as any).classifyError(error);

      expect(classified.type).toBe(SyncErrorType.RATE_LIMIT);
      expect(classified.recoverable).toBe(true);
      expect(classified.message).toContain('Rate limit exceeded');
    });

    it('should classify authentication errors (401/403)', () => {
      const error401 = { response: { status: 401 }, message: 'Unauthorized' };
      const classified401 = (orchestrator as any).classifyError(error401);

      expect(classified401.type).toBe(SyncErrorType.AUTH_FAILED);
      expect(classified401.recoverable).toBe(false);

      const error403 = { response: { status: 403 }, message: 'Forbidden' };
      const classified403 = (orchestrator as any).classifyError(error403);

      expect(classified403.type).toBe(SyncErrorType.AUTH_FAILED);
      expect(classified403.recoverable).toBe(false);
    });

    it('should classify not found errors (404)', () => {
      const error = { response: { status: 404 }, message: 'Not found' };
      const classified = (orchestrator as any).classifyError(error);

      expect(classified.type).toBe(SyncErrorType.NOT_FOUND);
      expect(classified.recoverable).toBe(false);
    });

    it('should classify network errors', () => {
      const error = { code: 'ECONNREFUSED', message: 'Connection refused' };
      const classified = (orchestrator as any).classifyError(error);

      expect(classified.type).toBe(SyncErrorType.NETWORK_ERROR);
      expect(classified.recoverable).toBe(true);
    });

    it('should classify validation errors', () => {
      const error = { name: 'ValidationError', message: 'Invalid input' };
      const classified = (orchestrator as any).classifyError(error);

      expect(classified.type).toBe(SyncErrorType.VALIDATION_ERROR);
      expect(classified.recoverable).toBe(false);
    });

    it('should classify unknown errors', () => {
      const error = new Error('Something went wrong');
      const classified = (orchestrator as any).classifyError(error);

      expect(classified.type).toBe(SyncErrorType.UNKNOWN);
      expect(classified.recoverable).toBe(false);
    });
  });

  describe('Rate Limit Pre-Check', () => {
    const mockRepositories = [
      {
        id: 'repo-1',
        display_name: 'Repo 1',
        provider: 'github' as ProviderType,
        owner_name: 'owner1',
        repo_name: 'repo1',
      },
      {
        id: 'repo-2',
        display_name: 'Repo 2',
        provider: 'gitcode' as ProviderType,
        owner_name: 'owner2',
        repo_name: 'repo2',
      },
    ];

    it('should allow sync when all repositories have sufficient rate limits', async () => {
      mockRateLimitService.canMakeRequest
        .mockResolvedValueOnce({ allowed: true })
        .mockResolvedValueOnce({ allowed: true });

      mockRateLimitService.getRateLimit
        .mockResolvedValueOnce({
          requests_remaining: 4999,
          requests_limit: 5000,
          reset_at: new Date('2024-01-01T13:00:00Z'),
        })
        .mockResolvedValueOnce({
          requests_remaining: 399,
          requests_limit: 400,
          reset_at: new Date('2024-01-01T12:01:00Z'),
        });

      const result = await (orchestrator as any).checkRateLimits(mockRepositories);

      expect(result.canProceed).toBe(true);
      expect(result.blockedCount).toBe(0);
      expect(result.repositories).toHaveLength(2);
      expect(result.repositories[0].allowed).toBe(true);
      expect(result.repositories[1].allowed).toBe(true);
    });

    it('should block sync when some repositories are rate limited', async () => {
      mockRateLimitService.canMakeRequest
        .mockResolvedValueOnce({ allowed: true })
        .mockResolvedValueOnce({
          allowed: false,
          reason: 'Rate limit reached. Resets in 60 seconds.',
        });

      mockRateLimitService.getRateLimit
        .mockResolvedValueOnce({
          requests_remaining: 4999,
          requests_limit: 5000,
          reset_at: new Date('2024-01-01T13:00:00Z'),
        })
        .mockResolvedValueOnce({
          requests_remaining: 2,
          requests_limit: 400,
          reset_at: new Date('2024-01-01T12:01:00Z'),
        });

      const result = await (orchestrator as any).checkRateLimits(mockRepositories);

      expect(result.canProceed).toBe(false);
      expect(result.blockedCount).toBe(1);
      expect(result.repositories[0].allowed).toBe(true);
      expect(result.repositories[1].allowed).toBe(false);
      expect(result.repositories[1].reason).toContain('Rate limit reached');
      expect(result.summary).toContain('1 of 2 repositories are rate limited');
    });

    it('should include rate limit details in status', async () => {
      mockRateLimitService.canMakeRequest.mockResolvedValue({ allowed: true });

      mockRateLimitService.getRateLimit.mockResolvedValue({
        requests_remaining: 100,
        requests_limit: 5000,
        reset_at: new Date('2024-01-01T13:00:00Z'),
      });

      const result = await (orchestrator as any).checkRateLimits([mockRepositories[0]]);

      expect(result.repositories[0].requestsRemaining).toBe(100);
      expect(result.repositories[0].requestsLimit).toBe(5000);
      expect(result.repositories[0].resetAt).toEqual(new Date('2024-01-01T13:00:00Z'));
    });

    it('should handle repositories with no rate limit info', async () => {
      mockRateLimitService.canMakeRequest.mockResolvedValue({ allowed: true });
      mockRateLimitService.getRateLimit.mockResolvedValue(null);

      const result = await (orchestrator as any).checkRateLimits([mockRepositories[0]]);

      expect(result.canProceed).toBe(true);
      expect(result.repositories[0].requestsRemaining).toBeUndefined();
    });
  });

  describe('Sync Job Management', () => {
    it('should create sync job with correct initial status', async () => {
      const mockJobId = 'job-123';
      mockSupabase.insert.mockResolvedValue({
        data: [{ id: mockJobId }],
        error: null,
      } as any);

      const jobId = await (orchestrator as any).createSyncJob(
        mockRepositoryId,
        'issues',
        'pending'
      );

      expect(mockSupabase.from).toHaveBeenCalledWith('sync_jobs');
      expect(mockSupabase.insert).toHaveBeenCalledWith({
        repository_id: mockRepositoryId,
        sync_type: 'issues',
        status: 'pending',
        started_at: expect.any(String),
      });
      expect(jobId).toBe(mockJobId);
    });

    it('should update sync job status to running', async () => {
      const mockJobId = 'job-123';
      mockSupabase.update.mockResolvedValue({ error: null } as any);

      await (orchestrator as any).updateSyncJobStatus(mockJobId, 'running', null);

      expect(mockSupabase.from).toHaveBeenCalledWith('sync_jobs');
      expect(mockSupabase.update).toHaveBeenCalledWith({
        status: 'running',
        error_message: null,
      });
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', mockJobId);
    });

    it('should update sync job status to completed with result', async () => {
      const mockJobId = 'job-123';
      const mockResult = { synced: 42, cached: 10, errors: 0 };
      mockSupabase.update.mockResolvedValue({ error: null } as any);

      await (orchestrator as any).updateSyncJobStatus(
        mockJobId,
        'completed',
        null,
        mockResult
      );

      expect(mockSupabase.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'completed',
          completed_at: expect.any(String),
          result: mockResult,
        })
      );
    });

    it('should update sync job status to failed with error message', async () => {
      const mockJobId = 'job-123';
      const errorMessage = 'Authentication failed';
      mockSupabase.update.mockResolvedValue({ error: null } as any);

      await (orchestrator as any).updateSyncJobStatus(mockJobId, 'failed', errorMessage);

      expect(mockSupabase.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'failed',
          error_message: errorMessage,
          completed_at: expect.any(String),
        })
      );
    });

    it('should handle job update errors gracefully', async () => {
      const mockJobId = 'job-123';
      const dbError = new Error('Database error');
      mockSupabase.update.mockResolvedValue({ error: dbError } as any);

      await (orchestrator as any).updateSyncJobStatus(mockJobId, 'completed', null);

      expect(logger.error).toHaveBeenCalledWith(
        'Failed to update sync job status',
        expect.objectContaining({ jobId: mockJobId, error: dbError })
      );
    });
  });

  describe('Sync Throttling', () => {
    it('should skip throttled repositories', async () => {
      (syncThrottle.checkSyncThrottle as jest.Mock).mockResolvedValue({
        allowed: false,
        waitSeconds: 30,
      });

      const mockRepository = {
        id: mockRepositoryId,
        project_id: mockProjectId,
        display_name: 'Test Repo',
        provider: 'github' as ProviderType,
        owner_name: 'owner',
        repo_name: 'repo',
        token_encrypted: 'encrypted-token',
        is_validated: true,
        last_sync_at: new Date().toISOString(),
      };

      mockSupabase.single.mockResolvedValue({
        data: [mockRepository],
        error: null,
      });

      const result = await orchestrator.syncRepository(mockRepositoryId, {
        force: false,
        syncType: 'full',
      });

      expect(result.status).toBe('skipped');
      expect(result.error).toContain('throttled');
      expect(result.error).toContain('30 seconds');
      expect(mockIssueCacheService.syncIssues).not.toHaveBeenCalled();
    });

    it('should bypass throttle when force=true', async () => {
      (syncThrottle.checkSyncThrottle as jest.Mock).mockResolvedValue({
        allowed: true,
      });

      mockSupabase.single.mockResolvedValue({
        data: {
          id: mockRepositoryId,
          provider: 'github',
          owner_name: 'owner',
          repo_name: 'repo',
          token_encrypted: 'encrypted-token',
          is_validated: true,
        },
        error: null,
      });

      mockIssueCacheService.syncIssues.mockResolvedValue({
        synced: 5,
        cached: 0,
        errors: 0,
        linkedPRsFound: 0,
        jobId: 'job-123',
      });

      await orchestrator.syncRepository(mockRepositoryId, {
        force: true,
        syncType: 'issues',
      });

      expect(syncThrottle.checkSyncThrottle).toHaveBeenCalledWith(
        mockSupabase,
        mockRepositoryId,
        true
      );
    });
  });

  describe('Full Sync Flow', () => {
    const mockRepository = {
      id: mockRepositoryId,
      project_id: mockProjectId,
      display_name: 'Test Repo',
      provider: 'github' as ProviderType,
      owner_name: 'testowner',
      repo_name: 'testrepo',
      token_encrypted: 'encrypted-token',
      is_validated: true,
      last_sync_at: null,
    };

    beforeEach(() => {
      (syncThrottle.checkSyncThrottle as jest.Mock).mockResolvedValue({
        allowed: true,
      });

      mockSupabase.single.mockResolvedValue({
        data: mockRepository,
        error: null,
      });
    });

    it('should sync both issues and PRs when syncType is "full"', async () => {
      const mockIssuesResult = {
        synced: 10,
        cached: 5,
        errors: 0,
        linkedPRsFound: 2,
        jobId: 'issues-job-123',
      };

      const mockPRsResult = {
        synced: 7,
        cached: 3,
        errors: 0,
        linkedPRsFound: 0,
        jobId: 'prs-job-456',
      };

      mockIssueCacheService.syncIssues.mockResolvedValue(mockIssuesResult);
      mockIssueCacheService.syncPullRequests.mockResolvedValue(mockPRsResult);

      mockSupabase.insert.mockResolvedValue({
        data: [{ id: 'job-789' }],
        error: null,
      } as any);

      mockSupabase.update.mockResolvedValue({ error: null } as any);

      const result = await orchestrator.syncRepository(mockRepositoryId, {
        syncType: 'full',
      });

      expect(result.status).toBe('success');
      expect(result.issues).toEqual(mockIssuesResult);
      expect(result.pullRequests).toEqual(mockPRsResult);
      expect(result.jobIds).toEqual(['issues-job-123', 'prs-job-456']);
      expect(mockIssueCacheService.syncIssues).toHaveBeenCalledWith(
        mockRepositoryId,
        'testowner',
        'testrepo',
        'github',
        'all'
      );
      expect(mockIssueCacheService.syncPullRequests).toHaveBeenCalledWith(
        mockRepositoryId,
        'testowner',
        'testrepo',
        'github',
        'all'
      );
    });

    it('should sync only issues when syncType is "issues"', async () => {
      const mockIssuesResult = {
        synced: 10,
        cached: 0,
        errors: 0,
        linkedPRsFound: 0,
        jobId: 'issues-job-123',
      };

      mockIssueCacheService.syncIssues.mockResolvedValue(mockIssuesResult);
      mockSupabase.insert.mockResolvedValue({
        data: [{ id: 'job-123' }],
        error: null,
      } as any);
      mockSupabase.update.mockResolvedValue({ error: null } as any);

      const result = await orchestrator.syncRepository(mockRepositoryId, {
        syncType: 'issues',
      });

      expect(result.status).toBe('success');
      expect(result.issues).toEqual(mockIssuesResult);
      expect(result.pullRequests).toBeUndefined();
      expect(mockIssueCacheService.syncIssues).toHaveBeenCalled();
      expect(mockIssueCacheService.syncPullRequests).not.toHaveBeenCalled();
    });

    it('should sync only PRs when syncType is "pull_requests"', async () => {
      const mockPRsResult = {
        synced: 5,
        cached: 2,
        errors: 0,
        linkedPRsFound: 0,
        jobId: 'prs-job-456',
      };

      mockIssueCacheService.syncPullRequests.mockResolvedValue(mockPRsResult);
      mockSupabase.insert.mockResolvedValue({
        data: [{ id: 'job-456' }],
        error: null,
      } as any);
      mockSupabase.update.mockResolvedValue({ error: null } as any);

      const result = await orchestrator.syncRepository(mockRepositoryId, {
        syncType: 'pull_requests',
      });

      expect(result.status).toBe('success');
      expect(result.pullRequests).toEqual(mockPRsResult);
      expect(result.issues).toBeUndefined();
      expect(mockIssueCacheService.syncPullRequests).toHaveBeenCalled();
      expect(mockIssueCacheService.syncIssues).not.toHaveBeenCalled();
    });

    it('should handle sync errors and mark job as failed', async () => {
      const syncError = new Error('API error');
      mockIssueCacheService.syncIssues.mockRejectedValue(syncError);

      mockSupabase.insert.mockResolvedValue({
        data: [{ id: 'job-123' }],
        error: null,
      } as any);
      mockSupabase.update.mockResolvedValue({ error: null } as any);

      const result = await orchestrator.syncRepository(mockRepositoryId, {
        syncType: 'issues',
      });

      expect(result.status).toBe('failed');
      expect(result.error).toContain('API error');
      expect(logger.error).toHaveBeenCalledWith(
        'Repository sync failed',
        expect.objectContaining({
          repositoryId: mockRepositoryId,
        })
      );
    });

    it('should return rate_limited status when rate limit is hit', async () => {
      const rateLimitError = {
        response: { status: 429 },
        message: 'Rate limit exceeded',
      };
      mockIssueCacheService.syncIssues.mockRejectedValue(rateLimitError);

      mockSupabase.insert.mockResolvedValue({
        data: [{ id: 'job-123' }],
        error: null,
      } as any);
      mockSupabase.update.mockResolvedValue({ error: null } as any);

      const result = await orchestrator.syncRepository(mockRepositoryId, {
        syncType: 'issues',
      });

      expect(result.status).toBe('rate_limited');
      expect(result.error).toContain('Rate limit exceeded');
    });
  });

  describe('Orchestration Status Calculation', () => {
    it('should return "completed" when all repos succeed', () => {
      const results = [
        { status: 'success' as const, repositoryId: 'repo-1' },
        { status: 'success' as const, repositoryId: 'repo-2' },
      ];

      const status = (orchestrator as any).calculateOrchestrationStatus(results);

      expect(status).toBe('completed');
    });

    it('should return "failed" when all repos fail', () => {
      const results = [
        { status: 'failed' as const, repositoryId: 'repo-1' },
        { status: 'failed' as const, repositoryId: 'repo-2' },
      ];

      const status = (orchestrator as any).calculateOrchestrationStatus(results);

      expect(status).toBe('failed');
    });

    it('should return "partial" when some repos succeed and some fail', () => {
      const results = [
        { status: 'success' as const, repositoryId: 'repo-1' },
        { status: 'failed' as const, repositoryId: 'repo-2' },
        { status: 'rate_limited' as const, repositoryId: 'repo-3' },
      ];

      const status = (orchestrator as any).calculateOrchestrationStatus(results);

      expect(status).toBe('partial');
    });

    it('should return "completed" when some skipped but others succeeded', () => {
      const results = [
        { status: 'success' as const, repositoryId: 'repo-1' },
        { status: 'skipped' as const, repositoryId: 'repo-2' },
      ];

      const status = (orchestrator as any).calculateOrchestrationStatus(results);

      expect(status).toBe('completed');
    });
  });
});
