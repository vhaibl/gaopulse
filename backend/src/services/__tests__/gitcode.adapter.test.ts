import axios from 'axios';
import { GitCodeAdapter } from '../gitcode.adapter';
import { logger } from '../../utils/logger';

jest.mock('axios');
jest.mock('../../utils/logger');

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('GitCodeAdapter', () => {
  let adapter: GitCodeAdapter;
  const mockToken = 'test-token-123';
  const mockAxiosInstance = {
    get: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockedAxios.create.mockReturnValue(mockAxiosInstance as any);
  });

  describe('Constructor', () => {
    it('should create adapter with PRIVATE-TOKEN auth by default', () => {
      adapter = new GitCodeAdapter(mockToken);

      expect(mockedAxios.create).toHaveBeenCalledWith({
        baseURL: 'https://api.gitcode.com/api/v5',
        headers: {
          'User-Agent': 'GaoPulse-App',
          'Accept': 'application/json',
          'PRIVATE-TOKEN': mockToken,
        },
        timeout: 30000,
      });
    });

    it('should create adapter with Bearer auth when specified', () => {
      adapter = new GitCodeAdapter(mockToken, 'https://api.gitcode.com/api/v5', 'Bearer');

      expect(mockedAxios.create).toHaveBeenCalledWith({
        baseURL: 'https://api.gitcode.com/api/v5',
        headers: {
          'User-Agent': 'GaoPulse-App',
          'Accept': 'application/json',
          'Authorization': `Bearer ${mockToken}`,
        },
        timeout: 30000,
      });
    });

    it('should create adapter with custom base URL', () => {
      const customURL = 'https://custom.gitcode.com/api/v5';
      adapter = new GitCodeAdapter(mockToken, customURL);

      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: customURL,
        })
      );
    });

    it('should set up request and response interceptors', () => {
      adapter = new GitCodeAdapter(mockToken);

      expect(mockAxiosInstance.interceptors.request.use).toHaveBeenCalled();
      expect(mockAxiosInstance.interceptors.response.use).toHaveBeenCalled();
    });
  });

  describe('listIssues', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should list issues successfully', async () => {
      const mockIssues = [
        {
          id: 1,
          iid: 101,
          title: 'Test Issue',
          state: 'opened',
          description: 'Test description',
          author: { username: 'testuser', id: 1, avatar_url: 'https://example.com/avatar.jpg' },
          labels: ['bug', 'critical'],
          assignees: [],
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
          closed_at: null,
          web_url: 'https://gitcode.com/owner/repo/issues/101',
        },
      ];

      mockAxiosInstance.get.mockResolvedValue({
        data: mockIssues,
        headers: { etag: 'W/"abc123"' },
        config: { url: '/repos/owner/repo/issues' },
      });

      const result = await adapter.listIssues('owner', 'repo');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        '/repos/owner/repo/issues',
        { params: {} }
      );
      expect(result.data).toEqual(mockIssues);
      expect(result.etag).toBe('W/"abc123"');
      expect(result.cached).toBe(false);
    });

    it('should list issues with options', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: [],
        headers: {},
        config: { url: '/repos/owner/repo/issues' },
      });

      await adapter.listIssues('owner', 'repo', {
        state: 'opened',
        page: 2,
        per_page: 50,
        labels: 'bug,critical',
      });

      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        '/repos/owner/repo/issues',
        {
          params: {
            state: 'opened',
            page: 2,
            per_page: 50,
            labels: 'bug,critical',
          },
        }
      );
    });

    it('should handle errors when listing issues', async () => {
      const error = new Error('API Error');
      mockAxiosInstance.get.mockRejectedValue(error);

      await expect(adapter.listIssues('owner', 'repo')).rejects.toThrow('API Error');
      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe('searchIssues', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should search issues with query parameter', async () => {
      const mockIssues = [
        {
          id: 1,
          iid: 101,
          title: 'Bug in search',
          state: 'opened',
          description: 'Search is broken',
          author: { username: 'testuser', id: 1, avatar_url: 'https://example.com/avatar.jpg' },
          labels: ['bug'],
          assignees: [],
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
          closed_at: null,
          web_url: 'https://gitcode.com/owner/repo/issues/101',
        },
      ];

      mockAxiosInstance.get.mockResolvedValue({
        data: mockIssues,
        headers: { etag: 'W/"abc123"' },
        config: { url: '/search/issues' },
      });

      const result = await adapter.searchIssues('owner', 'repo', 'search');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        '/search/issues',
        {
          params: { q: 'search', repo: 'owner/repo' },
        }
      );
      expect(result.data).toEqual(mockIssues);
      expect(result.etag).toBe('W/"abc123"');
      expect(result.cached).toBe(false);
    });

    it('should search issues with options', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: [],
        headers: {},
        config: { url: '/search/issues' },
      });

      await adapter.searchIssues('owner', 'repo', 'keyword', {
        state: 'opened',
        page: 2,
        per_page: 50,
      });

      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        '/search/issues',
        {
          params: {
            q: 'keyword',
            repo: 'owner/repo',
            state: 'opened',
            page: 2,
            limit: 50,
          },
        }
      );
    });

    it('should handle errors when searching issues', async () => {
      const error = new Error('API Error');
      mockAxiosInstance.get.mockRejectedValue(error);

      await expect(adapter.searchIssues('owner', 'repo', 'query')).rejects.toThrow('API Error');
      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe('listMergeRequests', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should list merge requests successfully', async () => {
      const mockMRs = [
        {
          id: 1,
          iid: 201,
          title: 'Test MR',
          state: 'opened',
          description: 'Test MR description',
          author: { username: 'testuser', id: 1, avatar_url: 'https://example.com/avatar.jpg' },
          source_branch: 'feature-branch',
          target_branch: 'main',
          labels: ['enhancement'],
          assignees: [],
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
          closed_at: null,
          merged_at: null,
          draft: false,
          web_url: 'https://gitcode.com/owner/repo/pulls/201',
          merge_status: 'can_be_merged',
          merged: false,
        },
      ];

      mockAxiosInstance.get.mockResolvedValue({
        data: mockMRs,
        headers: { etag: 'W/"def456"' },
        config: { url: '/repos/owner/repo/pulls' },
      });

      const result = await adapter.listMergeRequests('owner', 'repo');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        '/repos/owner/repo/pulls',
        { params: {} }
      );
      expect(result.data).toEqual(mockMRs);
      expect(result.etag).toBe('W/"def456"');
    });
  });

  describe('getIssue', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should get a single issue', async () => {
      const mockIssue = {
        id: 1,
        iid: 101,
        title: 'Test Issue',
        state: 'opened',
        description: 'Test description',
        author: { username: 'testuser', id: 1, avatar_url: 'https://example.com/avatar.jpg' },
        labels: ['bug'],
        assignees: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-02T00:00:00Z',
        closed_at: null,
        web_url: 'https://gitcode.com/owner/repo/issues/101',
      };

      mockAxiosInstance.get.mockResolvedValue({
        data: mockIssue,
        headers: {},
        config: { url: '/repos/owner/repo/issues/101' },
      });

      const result = await adapter.getIssue('owner', 'repo', 101);

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/repos/owner/repo/issues/101');
      expect(result.data).toEqual(mockIssue);
    });
  });

  describe('getMergeRequest', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should get a single merge request', async () => {
      const mockMR = {
        id: 1,
        iid: 201,
        title: 'Test MR',
        state: 'opened',
        description: 'Test description',
        author: { username: 'testuser', id: 1, avatar_url: 'https://example.com/avatar.jpg' },
        source_branch: 'feature',
        target_branch: 'main',
        labels: [],
        assignees: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-02T00:00:00Z',
        closed_at: null,
        merged_at: null,
        draft: false,
        web_url: 'https://gitcode.com/owner/repo/pulls/201',
        merge_status: 'can_be_merged',
        merged: false,
      };

      mockAxiosInstance.get.mockResolvedValue({
        data: mockMR,
        headers: {},
        config: { url: '/repos/owner/repo/pulls/201' },
      });

      const result = await adapter.getMergeRequest('owner', 'repo', 201);

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/repos/owner/repo/pulls/201');
      expect(result.data).toEqual(mockMR);
    });
  });

  describe('Rate Limiting', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should track rate limit status', () => {
      const status = adapter.getRateLimitStatus();

      expect(status.limit).toBe(4000);
      expect(status.remaining).toBe(400); // Starts with minute limit
      expect(status.used).toBe(0);
      expect(status.reset).toBeInstanceOf(Date);
    });

    it('should check if request can be made', () => {
      expect(adapter.canMakeRequest()).toBe(true);
    });
  });

  describe('Caching', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should clear cache', () => {
      adapter.clearCache();
      expect(logger.debug).toHaveBeenCalledWith('GitCode API cache cleared');
    });
  });

  describe('Pagination', () => {
    beforeEach(() => {
      adapter = new GitCodeAdapter(mockToken);
    });

    it('should paginate through all issues', async () => {
      const page1Issues = Array(100).fill(null).map((_, i) => ({
        id: i + 1,
        iid: i + 1,
        title: `Issue ${i + 1}`,
        state: 'opened' as const,
        description: null,
        author: { username: 'test', id: 1, avatar_url: '' },
        labels: [],
        assignees: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        closed_at: null,
        web_url: `https://gitcode.com/owner/repo/issues/${i + 1}`,
      }));

      const page2Issues = Array(50).fill(null).map((_, i) => ({
        id: i + 101,
        iid: i + 101,
        title: `Issue ${i + 101}`,
        state: 'opened' as const,
        description: null,
        author: { username: 'test', id: 1, avatar_url: '' },
        labels: [],
        assignees: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        closed_at: null,
        web_url: `https://gitcode.com/owner/repo/issues/${i + 101}`,
      }));

      mockAxiosInstance.get
        .mockResolvedValueOnce({
          data: page1Issues,
          headers: {},
          config: { url: '/repos/owner/repo/issues' },
        })
        .mockResolvedValueOnce({
          data: page2Issues,
          headers: {},
          config: { url: '/repos/owner/repo/issues' },
        });

      const allIssues = [];
      for await (const issue of adapter.listAllIssues('owner', 'repo')) {
        allIssues.push(issue);
      }

      expect(allIssues).toHaveLength(150);
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(2);
    });

    it('should stop pagination when rate limit is low', async () => {
      const mockIssues = Array(100).fill(null).map((_, i) => ({
        id: i + 1,
        iid: i + 1,
        title: `Issue ${i + 1}`,
        state: 'opened' as const,
        description: null,
        author: { username: 'test', id: 1, avatar_url: '' },
        labels: [],
        assignees: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        closed_at: null,
        web_url: `https://gitcode.com/owner/repo/issues/${i + 1}`,
      }));

      mockAxiosInstance.get.mockResolvedValue({
        data: mockIssues,
        headers: {},
        config: { url: '/repos/owner/repo/issues' },
      });

      // Simulate rate limit approaching by making many requests
      for (let i = 0; i < 395; i++) {
        (adapter as any).trackRequest();
      }

      const allIssues = [];
      for await (const issue of adapter.listAllIssues('owner', 'repo')) {
        allIssues.push(issue);
      }

      expect(allIssues).toHaveLength(100);
      expect(logger.warn).toHaveBeenCalledWith(
        'Approaching rate limit, pausing pagination',
        expect.any(Object)
      );
    });
  });
});
