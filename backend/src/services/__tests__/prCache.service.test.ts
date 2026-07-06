import { PRCacheService, PullRequestInput } from '../prCache.service';
import path from 'path';
import fs from 'fs';

describe('PRCacheService', () => {
  let cacheService: PRCacheService;
  let testDbPath: string;

  beforeEach(() => {
    // Use a temporary test database
    testDbPath = path.join(__dirname, `test-cache-${Date.now()}.db`);
    cacheService = new PRCacheService(testDbPath);
  });

  afterEach(() => {
    // Clean up
    cacheService.close();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('storePullRequest and getPullRequest', () => {
    it('should store and retrieve a pull request', () => {
      const repositoryId = 'repo-123';
      const pr: PullRequestInput = {
        provider_pr_id: 101,
        title: 'feat: add new feature',
        body: 'This PR adds a new feature',
        state: 'open',
        author: 'testuser',
        source_branch: 'feature/test',
        target_branch: 'main',
        labels: ['enhancement', 'feature'],
        assignees: ['reviewer1'],
        created_at_provider: '2024-01-01T10:00:00Z',
        updated_at_provider: '2024-01-02T10:00:00Z',
      };

      cacheService.storePullRequest(repositoryId, pr, 'etag-123');

      const cached = cacheService.getPullRequest(repositoryId, 101);

      expect(cached).not.toBeNull();
      expect(cached?.provider_pr_id).toBe(101);
      expect(cached?.title).toBe('feat: add new feature');
      expect(cached?.state).toBe('open');
      expect(cached?.etag).toBe('etag-123');
      expect(JSON.parse(cached?.labels || '[]')).toEqual(['enhancement', 'feature']);
      expect(JSON.parse(cached?.assignees || '[]')).toEqual(['reviewer1']);
    });

    it('should update an existing pull request', () => {
      const repositoryId = 'repo-123';
      const pr: PullRequestInput = {
        provider_pr_id: 101,
        title: 'feat: add new feature',
        body: 'This PR adds a new feature',
        state: 'open',
        author: 'testuser',
        source_branch: 'feature/test',
        target_branch: 'main',
        labels: ['enhancement'],
        assignees: [],
        created_at_provider: '2024-01-01T10:00:00Z',
        updated_at_provider: '2024-01-02T10:00:00Z',
      };

      cacheService.storePullRequest(repositoryId, pr, 'etag-123');

      // Update the PR
      const updatedPr: PullRequestInput = {
        ...pr,
        title: 'feat: add new feature (updated)',
        state: 'merged',
        merged_at_provider: '2024-01-03T10:00:00Z',
      };

      cacheService.storePullRequest(repositoryId, updatedPr, 'etag-456');

      const cached = cacheService.getPullRequest(repositoryId, 101);

      expect(cached?.title).toBe('feat: add new feature (updated)');
      expect(cached?.state).toBe('merged');
      expect(cached?.etag).toBe('etag-456');
      expect(cached?.merged_at_provider).not.toBeNull();
    });

    it('should return null for non-existent PR', () => {
      const cached = cacheService.getPullRequest('repo-123', 999);
      expect(cached).toBeNull();
    });
  });

  describe('getPullRequests', () => {
    beforeEach(() => {
      const repositoryId = 'repo-123';
      const prs: PullRequestInput[] = [
        {
          provider_pr_id: 101,
          title: 'PR 1',
          body: 'Body 1',
          state: 'open',
          author: 'user1',
          source_branch: 'feat-1',
          target_branch: 'main',
          labels: [],
          assignees: [],
          created_at_provider: '2024-01-01T10:00:00Z',
          updated_at_provider: '2024-01-05T10:00:00Z',
        },
        {
          provider_pr_id: 102,
          title: 'PR 2',
          body: 'Body 2',
          state: 'merged',
          author: 'user2',
          source_branch: 'feat-2',
          target_branch: 'main',
          labels: [],
          assignees: [],
          created_at_provider: '2024-01-02T10:00:00Z',
          updated_at_provider: '2024-01-04T10:00:00Z',
          merged_at_provider: '2024-01-04T10:00:00Z',
        },
        {
          provider_pr_id: 103,
          title: 'PR 3',
          body: 'Body 3',
          state: 'open',
          author: 'user3',
          source_branch: 'feat-3',
          target_branch: 'main',
          labels: [],
          assignees: [],
          created_at_provider: '2024-01-03T10:00:00Z',
          updated_at_provider: '2024-01-03T10:00:00Z',
        },
      ];

      cacheService.storePullRequests(repositoryId, prs);
    });

    it('should retrieve all PRs for a repository', () => {
      const prs = cacheService.getPullRequests('repo-123');
      expect(prs).toHaveLength(3);
    });

    it('should filter PRs by state', () => {
      const openPrs = cacheService.getPullRequests('repo-123', { state: 'open' });
      expect(openPrs).toHaveLength(2);
      expect(openPrs.every((pr) => pr.state === 'open')).toBe(true);

      const mergedPrs = cacheService.getPullRequests('repo-123', { state: 'merged' });
      expect(mergedPrs).toHaveLength(1);
      expect(mergedPrs[0].state).toBe('merged');
    });

    it('should respect limit and offset', () => {
      const prs1 = cacheService.getPullRequests('repo-123', { limit: 2 });
      expect(prs1).toHaveLength(2);

      const prs2 = cacheService.getPullRequests('repo-123', { limit: 2, offset: 2 });
      expect(prs2).toHaveLength(1);
    });

    it('should order by updated_at_provider DESC', () => {
      const prs = cacheService.getPullRequests('repo-123');
      // PR 101 has the latest update (2024-01-05)
      expect(prs[0].provider_pr_id).toBe(101);
    });
  });

  describe('extractLinkedIssues', () => {
    it('should extract issues with "fixes" keyword', () => {
      const body = 'This PR fixes #123 and resolves the problem.';
      const issues = cacheService.extractLinkedIssues(body, 'repo-123');

      expect(issues).toHaveLength(1);
      expect(issues[0].issue_number).toBe(123);
      expect(issues[0].relation_type).toBe('fixes');
    });

    it('should extract issues with "closes" keyword', () => {
      const body = 'Closes #456';
      const issues = cacheService.extractLinkedIssues(body, 'repo-123');

      expect(issues).toHaveLength(1);
      expect(issues[0].issue_number).toBe(456);
      expect(issues[0].relation_type).toBe('closes');
    });

    it('should extract issues with "resolves" keyword', () => {
      const body = 'This resolves #789';
      const issues = cacheService.extractLinkedIssues(body, 'repo-123');

      expect(issues).toHaveLength(1);
      expect(issues[0].issue_number).toBe(789);
      expect(issues[0].relation_type).toBe('resolves');
    });

    it('should extract multiple issues', () => {
      const body = 'Fixes #123, closes #456, and resolves #789';
      const issues = cacheService.extractLinkedIssues(body, 'repo-123');

      expect(issues).toHaveLength(3);
      expect(issues.map((i) => i.issue_number)).toEqual([123, 456, 789]);
    });

    it('should extract simple issue references', () => {
      const body = 'Related to #123 and #456.';
      const issues = cacheService.extractLinkedIssues(body, 'repo-123');

      expect(issues).toHaveLength(2);
      expect(issues.every((i) => i.relation_type === 'references')).toBe(true);
    });

    it('should not duplicate issues when using both keyword and simple reference', () => {
      const body = 'Fixes #123 and also see #123 for details.';
      const issues = cacheService.extractLinkedIssues(body, 'repo-123');

      // Should only have one entry for #123
      expect(issues).toHaveLength(1);
      expect(issues[0].issue_number).toBe(123);
      expect(issues[0].relation_type).toBe('fixes'); // Keyword takes precedence
    });

    it('should handle null body', () => {
      const issues = cacheService.extractLinkedIssues(null, 'repo-123');
      expect(issues).toHaveLength(0);
    });

    it('should handle body with no issue references', () => {
      const body = 'This PR adds a new feature without referencing any issues.';
      const issues = cacheService.extractLinkedIssues(body, 'repo-123');
      expect(issues).toHaveLength(0);
    });

    it('should handle complex markdown body', () => {
      const body = `
        ## Description
        This PR implements the new authentication feature.

        ## Changes
        - Added JWT support
        - Updated middleware

        ## Issues
        Fixes #123
        Closes #456

        See also #789 for background.
      `;

      const issues = cacheService.extractLinkedIssues(body, 'repo-123');

      expect(issues).toHaveLength(3);
      expect(issues.find((i) => i.issue_number === 123)?.relation_type).toBe('fixes');
      expect(issues.find((i) => i.issue_number === 456)?.relation_type).toBe('closes');
      expect(issues.find((i) => i.issue_number === 789)?.relation_type).toBe('references');
    });
  });

  describe('getPullRequestWithLinkedIssues', () => {
    it('should return PR with extracted linked issues', () => {
      const repositoryId = 'repo-123';
      const pr: PullRequestInput = {
        provider_pr_id: 101,
        title: 'feat: add feature',
        body: 'This PR fixes #123 and resolves #456',
        state: 'open',
        author: 'testuser',
        source_branch: 'feature/test',
        target_branch: 'main',
        labels: [],
        assignees: [],
        created_at_provider: '2024-01-01T10:00:00Z',
        updated_at_provider: '2024-01-02T10:00:00Z',
      };

      cacheService.storePullRequest(repositoryId, pr);

      const result = cacheService.getPullRequestWithLinkedIssues(repositoryId, 101);

      expect(result).not.toBeNull();
      expect(result?.linked_issues).toHaveLength(2);
      expect(result?.linked_issues.map((i) => i.issue_number)).toEqual([123, 456]);
    });

    it('should return null for non-existent PR', () => {
      const result = cacheService.getPullRequestWithLinkedIssues('repo-123', 999);
      expect(result).toBeNull();
    });
  });

  describe('sync metadata', () => {
    it('should get and update sync metadata', () => {
      const repositoryId = 'repo-123';

      // Initial state
      let metadata = cacheService.getSyncMetadata(repositoryId);
      expect(metadata).toBeNull();

      // Update metadata
      cacheService.updateSyncMetadata(repositoryId, {
        etag: 'etag-123',
        syncStatus: 'running',
      });

      metadata = cacheService.getSyncMetadata(repositoryId);
      expect(metadata).not.toBeNull();
      expect(metadata?.pull_requests_etag).toBe('etag-123');
      expect(metadata?.pull_requests_sync_status).toBe('running');
      expect(metadata?.pull_requests_last_sync_at).not.toBeNull();

      // Update status
      cacheService.updateSyncMetadata(repositoryId, {
        syncStatus: 'completed',
      });

      metadata = cacheService.getSyncMetadata(repositoryId);
      expect(metadata?.pull_requests_sync_status).toBe('completed');
      expect(metadata?.pull_requests_etag).toBe('etag-123'); // Should preserve etag
    });
  });

  describe('invalidateCache', () => {
    it('should invalidate cache and reset metadata', () => {
      const repositoryId = 'repo-123';
      const pr: PullRequestInput = {
        provider_pr_id: 101,
        title: 'Test PR',
        body: 'Test body',
        state: 'open',
        author: 'testuser',
        source_branch: 'test',
        target_branch: 'main',
        labels: [],
        assignees: [],
        created_at_provider: '2024-01-01T10:00:00Z',
        updated_at_provider: '2024-01-02T10:00:00Z',
      };

      cacheService.storePullRequest(repositoryId, pr, 'etag-123');
      cacheService.updateSyncMetadata(repositoryId, {
        etag: 'etag-123',
        syncStatus: 'completed',
      });

      // Verify data exists
      expect(cacheService.getPullRequest(repositoryId, 101)).not.toBeNull();

      // Invalidate
      cacheService.invalidateCache(repositoryId);

      // Verify data is gone
      expect(cacheService.getPullRequest(repositoryId, 101)).toBeNull();

      const metadata = cacheService.getSyncMetadata(repositoryId);
      expect(metadata?.pull_requests_etag).toBeNull();
      expect(metadata?.pull_requests_sync_status).toBe('pending');
    });
  });

  describe('statistics', () => {
    it('should record and retrieve cache statistics', () => {
      const repositoryId = 'repo-123';

      // Trigger some cache operations
      cacheService.getPullRequest(repositoryId, 999); // miss
      cacheService.getPullRequest(repositoryId, 999); // miss

      const pr: PullRequestInput = {
        provider_pr_id: 101,
        title: 'Test PR',
        body: 'Test',
        state: 'open',
        author: 'test',
        source_branch: 'test',
        target_branch: 'main',
        labels: [],
        assignees: [],
        created_at_provider: '2024-01-01T10:00:00Z',
        updated_at_provider: '2024-01-02T10:00:00Z',
      };

      cacheService.storePullRequest(repositoryId, pr); // write
      cacheService.getPullRequest(repositoryId, 101); // hit

      const stats = cacheService.getStatistics(repositoryId, 1);

      expect(stats.length).toBeGreaterThan(0);

      const operations = stats.map((s) => s.operation);
      expect(operations).toContain('miss');
      expect(operations).toContain('write');
      expect(operations).toContain('hit');
    });
  });

  describe('storePullRequests (batch)', () => {
    it('should store multiple PRs in a transaction', () => {
      const repositoryId = 'repo-123';
      const prs: PullRequestInput[] = [
        {
          provider_pr_id: 101,
          title: 'PR 1',
          body: 'Body 1',
          state: 'open',
          author: 'user1',
          source_branch: 'feat-1',
          target_branch: 'main',
          labels: ['bug'],
          assignees: [],
          created_at_provider: '2024-01-01T10:00:00Z',
          updated_at_provider: '2024-01-01T10:00:00Z',
        },
        {
          provider_pr_id: 102,
          title: 'PR 2',
          body: 'Body 2',
          state: 'closed',
          author: 'user2',
          source_branch: 'feat-2',
          target_branch: 'main',
          labels: ['enhancement'],
          assignees: ['reviewer1'],
          created_at_provider: '2024-01-02T10:00:00Z',
          updated_at_provider: '2024-01-02T10:00:00Z',
        },
      ];

      cacheService.storePullRequests(repositoryId, prs, 'etag-batch');

      const cachedPrs = cacheService.getPullRequests(repositoryId);
      expect(cachedPrs).toHaveLength(2);

      const pr1 = cacheService.getPullRequest(repositoryId, 101);
      expect(pr1?.etag).toBe('etag-batch');

      const pr2 = cacheService.getPullRequest(repositoryId, 102);
      expect(pr2?.etag).toBe('etag-batch');
    });
  });
});
