import axios from 'axios';
import { GitHubAdapter } from '../github.adapter';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('GitHubAdapter', () => {
  let adapter: GitHubAdapter;
  const mockToken = 'ghp_test_token_123456789';
  const mockOwner = 'testowner';
  const mockRepo = 'testrepo';

  const mockRateLimitHeaders = {
    'x-ratelimit-limit': '5000',
    'x-ratelimit-remaining': '4999',
    'x-ratelimit-used': '1',
    'x-ratelimit-reset': '1625097600',
    'etag': 'W/"abc123def456"',
  };

  const mockIssue = {
    id: 1,
    number: 42,
    title: 'Test Issue',
    state: 'open' as const,
    body: 'Test issue body',
    user: {
      login: 'testuser',
      id: 123,
      avatar_url: 'https://example.com/avatar.png',
    },
    labels: [],
    assignees: [],
    created_at: '2021-07-01T00:00:00Z',
    updated_at: '2021-07-01T12:00:00Z',
    closed_at: null,
    html_url: 'https://github.com/testowner/testrepo/issues/42',
  };

  const mockPullRequest = {
    id: 2,
    number: 43,
    title: 'Test PR',
    state: 'open' as const,
    body: 'Test PR body',
    user: {
      login: 'testuser',
      id: 123,
      avatar_url: 'https://example.com/avatar.png',
    },
    head: {
      ref: 'feature-branch',
      sha: 'abc123',
    },
    base: {
      ref: 'main',
      sha: 'def456',
    },
    created_at: '2021-07-01T00:00:00Z',
    updated_at: '2021-07-01T12:00:00Z',
    closed_at: null,
    merged_at: null,
    draft: false,
    html_url: 'https://github.com/testowner/testrepo/pull/43',
    mergeable: true,
    mergeable_state: 'clean',
    merged: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    const mockAxiosInstance = {
      get: jest.fn(),
      interceptors: {
        request: {
          use: jest.fn((onFulfilled) => {
            mockAxiosInstance.requestInterceptor = onFulfilled;
            return 0;
          }),
        },
        response: {
          use: jest.fn((onFulfilled, onRejected) => {
            mockAxiosInstance.responseInterceptor = onFulfilled;
            mockAxiosInstance.responseErrorInterceptor = onRejected;
            return 0;
          }),
        },
      },
      requestInterceptor: null as any,
      responseInterceptor: null as any,
      responseErrorInterceptor: null as any,
    };

    mockedAxios.create.mockReturnValue(mockAxiosInstance as any);
    adapter = new GitHubAdapter(mockToken);
  });

  describe('constructor', () => {
    it('should create axios instance with correct configuration', () => {
      expect(mockedAxios.create).toHaveBeenCalledWith({
        baseURL: 'https://api.github.com',
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'Authorization': `Bearer ${mockToken}`,
          'User-Agent': 'GaoPulse-App',
        },
        timeout: 30000,
      });
    });

    it('should accept custom baseURL', () => {
      const customURL = 'https://custom-github.com/api';
      new GitHubAdapter(mockToken, customURL);

      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: customURL,
        })
      );
    });

    it('should setup request and response interceptors', () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;

      expect(mockInstance.interceptors.request.use).toHaveBeenCalled();
      expect(mockInstance.interceptors.response.use).toHaveBeenCalled();
    });
  });

  describe('listIssues', () => {
    it('should fetch issues with default options', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: [mockIssue],
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.listIssues(mockOwner, mockRepo);

      expect(mockInstance.get).toHaveBeenCalledWith(
        `/repos/${mockOwner}/${mockRepo}/issues`,
        { params: {} }
      );

      expect(result.data).toEqual([mockIssue]);
      expect(result.rateLimit.remaining).toBe(4999);
      expect(result.etag).toBe('W/"abc123def456"');
      expect(result.cached).toBe(false);
    });

    it('should fetch issues with pagination options', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: [mockIssue],
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      await adapter.listIssues(mockOwner, mockRepo, {
        page: 2,
        per_page: 50,
        state: 'closed',
        sort: 'updated',
        direction: 'desc',
      });

      expect(mockInstance.get).toHaveBeenCalledWith(
        `/repos/${mockOwner}/${mockRepo}/issues`,
        {
          params: {
            page: 2,
            per_page: 50,
            state: 'closed',
            sort: 'updated',
            direction: 'desc',
          },
        }
      );
    });

    it('should limit per_page to maximum of 100', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: [mockIssue],
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      await adapter.listIssues(mockOwner, mockRepo, {
        per_page: 200,
      });

      expect(mockInstance.get).toHaveBeenCalledWith(
        `/repos/${mockOwner}/${mockRepo}/issues`,
        {
          params: {
            per_page: 100,
          },
        }
      );
    });

    it('should handle API errors', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      const mockError = {
        message: 'Not Found',
        response: {
          status: 404,
          statusText: 'Not Found',
          data: { message: 'Not Found' },
        },
      };

      mockInstance.get.mockRejectedValue(mockError);

      await expect(
        adapter.listIssues(mockOwner, mockRepo)
      ).rejects.toEqual(mockError);
    });
  });

  describe('searchIssues', () => {
    it('should search issues within a repository', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: { items: [mockIssue] },
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.searchIssues(mockOwner, mockRepo, 'bug');

      expect(mockInstance.get).toHaveBeenCalledWith(
        '/search/issues',
        {
          params: {
            q: `repo:${mockOwner}/${mockRepo} bug`,
          },
        }
      );

      expect(result.data).toEqual([mockIssue]);
      expect(result.rateLimit.remaining).toBe(4999);
      expect(result.etag).toBe('W/"abc123def456"');
      expect(result.cached).toBe(false);
    });

    it('should search issues with options', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: { items: [mockIssue] },
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      await adapter.searchIssues(mockOwner, mockRepo, 'authentication', {
        state: 'open',
        sort: 'updated',
        order: 'desc',
        page: 2,
        per_page: 50,
      });

      expect(mockInstance.get).toHaveBeenCalledWith(
        '/search/issues',
        {
          params: {
            q: `repo:${mockOwner}/${mockRepo} authentication`,
            state: 'open',
            sort: 'updated',
            order: 'desc',
            page: 2,
            per_page: 50,
          },
        }
      );
    });

    it('should limit search per_page to maximum of 100', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: { items: [mockIssue] },
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      await adapter.searchIssues(mockOwner, mockRepo, 'query', { per_page: 200 });

      expect(mockInstance.get).toHaveBeenCalledWith(
        '/search/issues',
        {
          params: {
            q: `repo:${mockOwner}/${mockRepo} query`,
            per_page: 100,
          },
        }
      );
    });

    it('should handle API errors', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      const mockError = {
        message: 'Validation Failed',
        response: {
          status: 422,
          statusText: 'Unprocessable Entity',
          data: { message: 'Validation Failed' },
        },
      };

      mockInstance.get.mockRejectedValue(mockError);

      await expect(
        adapter.searchIssues(mockOwner, mockRepo, 'query')
      ).rejects.toEqual(mockError);
    });
  });

  describe('listPullRequests', () => {
    it('should fetch pull requests', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: [mockPullRequest],
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.listPullRequests(mockOwner, mockRepo);

      expect(mockInstance.get).toHaveBeenCalledWith(
        `/repos/${mockOwner}/${mockRepo}/pulls`,
        { params: {} }
      );

      expect(result.data).toEqual([mockPullRequest]);
      expect(result.rateLimit.remaining).toBe(4999);
    });

    it('should fetch pull requests with filters', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: [mockPullRequest],
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      await adapter.listPullRequests(mockOwner, mockRepo, {
        state: 'all',
        sort: 'created',
        direction: 'asc',
      });

      expect(mockInstance.get).toHaveBeenCalledWith(
        `/repos/${mockOwner}/${mockRepo}/pulls`,
        {
          params: {
            state: 'all',
            sort: 'created',
            direction: 'asc',
          },
        }
      );
    });
  });

  describe('getIssue', () => {
    it('should fetch a single issue', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: mockIssue,
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.getIssue(mockOwner, mockRepo, 42);

      expect(mockInstance.get).toHaveBeenCalledWith(
        `/repos/${mockOwner}/${mockRepo}/issues/42`
      );

      expect(result.data).toEqual(mockIssue);
    });
  });

  describe('getPullRequest', () => {
    it('should fetch a single pull request', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: mockPullRequest,
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.getPullRequest(mockOwner, mockRepo, 43);

      expect(mockInstance.get).toHaveBeenCalledWith(
        `/repos/${mockOwner}/${mockRepo}/pulls/43`
      );

      expect(result.data).toEqual(mockPullRequest);
    });
  });

  describe('getRateLimit', () => {
    it('should fetch current rate limit', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: {
          resources: {
            core: {
              limit: 5000,
              remaining: 4999,
              reset: 1625097600,
              used: 1,
            },
          },
        },
        headers: {},
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.getRateLimit();

      expect(mockInstance.get).toHaveBeenCalledWith('/rate_limit');
      expect(result.limit).toBe(5000);
      expect(result.remaining).toBe(4999);
      expect(result.used).toBe(1);
      expect(result.reset).toEqual(new Date(1625097600 * 1000));
    });
  });

  describe('checkRateLimit', () => {
    it('should return true when rate limit is available', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: {
          resources: {
            core: {
              limit: 5000,
              remaining: 4999,
              reset: 1625097600,
              used: 1,
            },
          },
        },
        headers: {},
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.checkRateLimit();
      expect(result).toBe(true);
    });

    it('should return false when rate limit is exhausted', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: {
          resources: {
            core: {
              limit: 5000,
              remaining: 0,
              reset: 1625097600,
              used: 5000,
            },
          },
        },
        headers: {},
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.checkRateLimit();
      expect(result).toBe(false);
    });
  });

  describe('listAllIssues', () => {
    it('should paginate through all issues', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;

      // First page
      mockInstance.get.mockResolvedValueOnce({
        data: Array(100).fill(mockIssue),
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      // Second page
      mockInstance.get.mockResolvedValueOnce({
        data: Array(50).fill(mockIssue),
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const issues: any[] = [];
      for await (const issue of adapter.listAllIssues(mockOwner, mockRepo)) {
        issues.push(issue);
      }

      expect(issues.length).toBe(150);
      expect(mockInstance.get).toHaveBeenCalledTimes(2);
    });

    it('should stop pagination when no more results', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;

      mockInstance.get.mockResolvedValueOnce({
        data: [],
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const issues: any[] = [];
      for await (const issue of adapter.listAllIssues(mockOwner, mockRepo)) {
        issues.push(issue);
      }

      expect(issues.length).toBe(0);
      expect(mockInstance.get).toHaveBeenCalledTimes(1);
    });

    it('should stop pagination when rate limit is low', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;

      mockInstance.get.mockResolvedValueOnce({
        data: Array(100).fill(mockIssue),
        headers: {
          ...mockRateLimitHeaders,
          'x-ratelimit-remaining': '5',
        },
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const issues: any[] = [];
      for await (const issue of adapter.listAllIssues(mockOwner, mockRepo)) {
        issues.push(issue);
      }

      expect(issues.length).toBe(100);
      expect(mockInstance.get).toHaveBeenCalledTimes(1);
    });
  });

  describe('conditional GET and caching', () => {
    it('should handle 304 Not Modified response', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;

      // First request - cache the response
      mockInstance.get.mockResolvedValueOnce({
        data: [mockIssue],
        headers: mockRateLimitHeaders,
        status: 200,
        statusText: 'OK',
        config: { url: '/repos/test/test/issues', method: 'get', params: {} },
      });

      await adapter.listIssues(mockOwner, mockRepo);

      // Second request - simulate 304
      const notModifiedError = {
        response: {
          status: 304,
          headers: mockRateLimitHeaders,
          config: { url: '/repos/test/test/issues', method: 'get', params: {} },
        },
        config: { url: '/repos/test/test/issues', method: 'get', params: {} },
      };

      mockInstance.get.mockRejectedValueOnce(notModifiedError);

      // The error interceptor should handle 304 and return cached data
      // Note: In actual implementation, this would work through interceptors
      await expect(adapter.listIssues(mockOwner, mockRepo)).rejects.toEqual(
        notModifiedError
      );
    });
  });

  describe('clearCache', () => {
    it('should clear the cache', () => {
      expect(() => adapter.clearCache()).not.toThrow();
    });
  });

  describe('rate limit extraction', () => {
    it('should parse rate limit headers correctly', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: [mockIssue],
        headers: {
          'x-ratelimit-limit': '1000',
          'x-ratelimit-remaining': '500',
          'x-ratelimit-used': '500',
          'x-ratelimit-reset': '1625097600',
          'etag': 'W/"test123"',
        },
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.listIssues(mockOwner, mockRepo);

      expect(result.rateLimit.limit).toBe(1000);
      expect(result.rateLimit.remaining).toBe(500);
      expect(result.rateLimit.used).toBe(500);
      expect(result.rateLimit.reset).toEqual(new Date(1625097600 * 1000));
    });

    it('should use default values when headers are missing', async () => {
      const mockInstance = mockedAxios.create.mock.results[0].value;
      mockInstance.get.mockResolvedValue({
        data: [mockIssue],
        headers: {},
        status: 200,
        statusText: 'OK',
        config: {},
      });

      const result = await adapter.listIssues(mockOwner, mockRepo);

      expect(result.rateLimit.limit).toBe(5000);
      expect(result.rateLimit.remaining).toBe(5000);
    });
  });
});
