import { IssueCacheService } from '../issueCache.service';
import { CacheService } from '../cache.service';
import { GitHubAdapter } from '../github.adapter';
import { GitCodeAdapter } from '../gitcode.adapter';

jest.mock('uuid', () => ({
  v4: jest.fn().mockReturnValue('mock-uuid-1234'),
}));

jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('IssueCacheService', () => {
  let cacheService: jest.Mocked<CacheService>;
  let githubAdapter: jest.Mocked<GitHubAdapter>;
  let gitcodeAdapter: jest.Mocked<GitCodeAdapter>;
  let supabase: any;
  let service: IssueCacheService;

  const mockRepositoryId = 'repo-123';
  const mockOwner = 'testowner';
  const mockRepo = 'testrepo';

  const mockGitHubIssue = {
    id: 1,
    number: 42,
    title: 'Search result issue',
    state: 'open' as const,
    body: 'This issue matches the search query',
    user: {
      login: 'testuser',
      id: 123,
      avatar_url: 'https://example.com/avatar.png',
    },
    labels: [{ id: 1, name: 'bug', color: 'ff0000' }],
    assignees: [],
    created_at: '2021-07-01T00:00:00Z',
    updated_at: '2021-07-01T12:00:00Z',
    closed_at: null,
    html_url: 'https://github.com/testowner/testrepo/issues/42',
  };

  beforeEach(() => {
    cacheService = {
      cacheIssues: jest.fn(),
      recordCacheOperation: jest.fn(),
    } as unknown as jest.Mocked<CacheService>;

    githubAdapter = {
      searchIssues: jest.fn(),
    } as unknown as jest.Mocked<GitHubAdapter>;

    gitcodeAdapter = {
      searchIssues: jest.fn(),
    } as unknown as jest.Mocked<GitCodeAdapter>;

    supabase = {
      from: jest.fn().mockReturnThis(),
      upsert: jest.fn().mockReturnValue({ error: null }),
    };

    service = new IssueCacheService(
      cacheService as any,
      githubAdapter as any,
      undefined,
      supabase as any
    );
  });

  describe('searchAndSyncIssues', () => {
    it('should search GitHub issues and sync to database', async () => {
      githubAdapter.searchIssues.mockResolvedValue({
        data: [mockGitHubIssue],
        rateLimit: {
          limit: 5000,
          remaining: 4999,
          reset: new Date('2021-07-01T13:00:00Z'),
          used: 1,
        },
        etag: 'W/"abc123"',
        cached: false,
      });

      const result = await service.searchAndSyncIssues(
        mockRepositoryId,
        mockOwner,
        mockRepo,
        'github',
        'search query'
      );

      expect(githubAdapter.searchIssues).toHaveBeenCalledWith(
        mockOwner,
        mockRepo,
        'search query',
        { page: 1, per_page: 100 }
      );

      expect(result.found).toBe(1);
      expect(result.synced).toBe(1);
      expect(result.cached).toBe(0);
      expect(result.errors).toBe(0);
      expect(result.etag).toBe('W/"abc123"');

      expect(supabase.from).toHaveBeenCalledWith('issues');
      expect(supabase.upsert).toHaveBeenCalled();
      expect(cacheService.cacheIssues).toHaveBeenCalled();
      expect(cacheService.recordCacheOperation).toHaveBeenCalledWith(
        mockRepositoryId,
        'issues',
        'write'
      );
    });

    it('should return cached count when response is cached', async () => {
      githubAdapter.searchIssues.mockResolvedValue({
        data: [mockGitHubIssue],
        rateLimit: {
          limit: 5000,
          remaining: 4999,
          reset: new Date('2021-07-01T13:00:00Z'),
          used: 1,
        },
        etag: 'W/"abc123"',
        cached: true,
      });

      const result = await service.searchAndSyncIssues(
        mockRepositoryId,
        mockOwner,
        mockRepo,
        'github',
        'search query'
      );

      expect(result.cached).toBe(1);
    });

    it('should throw when adapter is not configured', async () => {
      const serviceWithoutAdapter = new IssueCacheService(
        cacheService as any,
        undefined,
        undefined,
        supabase as any
      );

      await expect(
        serviceWithoutAdapter.searchAndSyncIssues(
          mockRepositoryId,
          mockOwner,
          mockRepo,
          'github',
          'query'
        )
      ).rejects.toThrow('Adapter not configured for provider: github');
    });

    it('should handle GitCode search', async () => {
      const gitcodeService = new IssueCacheService(
        cacheService as any,
        undefined,
        gitcodeAdapter as any,
        supabase as any
      );

      const mockGitCodeIssue = {
        id: 1,
        number: '101',
        iid: 101,
        title: 'GitCode search issue',
        state: 'opened' as const,
        description: 'GitCode issue body',
        body: 'GitCode issue body',
        user: { login: 'testuser', id: 1, avatar_url: 'https://example.com/avatar.png' },
        labels: ['bug'],
        assignees: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-02T00:00:00Z',
        closed_at: null,
        web_url: 'https://gitcode.com/owner/repo/issues/101',
      };

      gitcodeAdapter.searchIssues.mockResolvedValue({
        data: [mockGitCodeIssue],
        rateLimit: {
          limit: 4000,
          remaining: 3999,
          reset: new Date('2024-01-01T01:00:00Z'),
          used: 1,
        },
        etag: 'W/"def456"',
        cached: false,
      });

      const result = await gitcodeService.searchAndSyncIssues(
        mockRepositoryId,
        mockOwner,
        mockRepo,
        'gitcode',
        'query'
      );

      expect(gitcodeAdapter.searchIssues).toHaveBeenCalledWith(
        mockOwner,
        mockRepo,
        'query',
        { page: 1, per_page: 50 }
      );
      expect(result.found).toBe(1);
      expect(result.synced).toBe(1);
    });
  });
});