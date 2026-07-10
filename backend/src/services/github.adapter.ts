import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { logger } from '../utils/logger';

// Types
export interface GitHubRateLimit {
  limit: number;
  remaining: number;
  reset: Date;
  used: number;
}

export interface GitHubApiResponse<T> {
  data: T;
  rateLimit: GitHubRateLimit;
  etag?: string;
  cached: boolean;
}

export interface GitHubPaginationOptions {
  page?: number;
  per_page?: number;
  since?: string;
  until?: string;
}

export interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  body: string | null;
  user: {
    login: string;
    id: number;
    avatar_url: string;
  };
  labels: Array<{
    id: number;
    name: string;
    color: string;
  }>;
  assignees: Array<{
    login: string;
    id: number;
  }>;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  html_url: string;
  pull_request?: {
    url: string;
    html_url: string;
  };
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  body: string | null;
  user: {
    login: string;
    id: number;
    avatar_url: string;
  };
  head: {
    ref: string;
    sha: string;
  };
  base: {
    ref: string;
    sha: string;
  };
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  merged_at: string | null;
  draft: boolean;
  html_url: string;
  mergeable: boolean | null;
  mergeable_state: string;
  merged: boolean;
}

export interface GitHubListOptions extends GitHubPaginationOptions {
  state?: 'open' | 'closed' | 'all';
  sort?: 'created' | 'updated' | 'comments';
  direction?: 'asc' | 'desc';
  labels?: string;
}

export interface GitHubSearchOptions extends GitHubPaginationOptions {
  state?: 'open' | 'closed' | 'all';
  sort?: 'created' | 'updated' | 'comments';
  order?: 'asc' | 'desc';
}

interface CachedResponse {
  etag: string;
  data: any;
  timestamp: number;
}

/**
 * GitHub API Adapter
 * Handles GitHub API requests with pagination, conditional GET, and rate limit tracking
 */
export class GitHubAdapter {
  private client: AxiosInstance;
  private cache: Map<string, CachedResponse> = new Map();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor(private readonly token: string, baseURL = 'https://api.github.com') {
    this.client = axios.create({
      baseURL,
      headers: {
        'Accept': 'application/vnd.github.v3+json',
        'Authorization': `Bearer ${this.token}`,
        'User-Agent': 'GaoPulse-App',
      },
      timeout: 30000,
    });

    // Request interceptor for conditional GET
    this.client.interceptors.request.use((config) => {
      const cacheKey = this.getCacheKey(config);
      const cached = this.cache.get(cacheKey);

      if (cached && this.isCacheValid(cached)) {
        config.headers['If-None-Match'] = cached.etag;
        logger.debug('Using conditional GET', { url: config.url, etag: cached.etag });
      }

      return config;
    });

    // Response interceptor for caching and rate limit tracking
    this.client.interceptors.response.use(
      (response) => {
        this.logRateLimit(response);
        this.cacheResponse(response);
        return response;
      },
      (error) => {
        if (error.response) {
          this.logRateLimit(error.response);

          // Handle 304 Not Modified
          if (error.response.status === 304) {
            const cacheKey = this.getCacheKey(error.config);
            const cached = this.cache.get(cacheKey);

            if (cached) {
              logger.info('Using cached response (304 Not Modified)', { url: error.config.url });
              return {
                ...error.response,
                data: cached.data,
                status: 200,
                statusText: 'OK (Cached)',
                cached: true,
              };
            }
          }
        }

        return Promise.reject(error);
      }
    );
  }

  /**
   * List issues for a repository
   */
  async listIssues(
    owner: string,
    repo: string,
    options: GitHubListOptions = {}
  ): Promise<GitHubApiResponse<GitHubIssue[]>> {
    const params = this.buildQueryParams(options);

    try {
      const response = await this.client.get<GitHubIssue[]>(
        `/repos/${owner}/${repo}/issues`,
        { params }
      );

      return this.formatResponse(response);
    } catch (error) {
      logger.error('Failed to list issues', {
        owner,
        repo,
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * Search issues within a repository using GitHub search API
   * GitHub endpoint: GET /search/issues?q=repo:owner/repo+query
   */
  async searchIssues(
    owner: string,
    repo: string,
    query: string,
    options: GitHubSearchOptions = {}
  ): Promise<GitHubApiResponse<GitHubIssue[]>> {
    const q = `repo:${owner}/${repo} ${query}`.trim();
    const params = this.buildSearchParams(q, options);

    try {
      const response = await this.client.get<{ items: GitHubIssue[] }>(
        '/search/issues',
        { params }
      );

      return this.formatSearchResponse(response);
    } catch (error) {
      logger.error('Failed to search issues', {
        owner,
        repo,
        query,
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * List pull requests for a repository
   */
  async listPullRequests(
    owner: string,
    repo: string,
    options: GitHubListOptions = {}
  ): Promise<GitHubApiResponse<GitHubPullRequest[]>> {
    const params = this.buildQueryParams(options);

    try {
      const response = await this.client.get<GitHubPullRequest[]>(
        `/repos/${owner}/${repo}/pulls`,
        { params }
      );

      return this.formatResponse(response);
    } catch (error) {
      logger.error('Failed to list pull requests', {
        owner,
        repo,
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * Get a single issue
   */
  async getIssue(
    owner: string,
    repo: string,
    issueNumber: number
  ): Promise<GitHubApiResponse<GitHubIssue>> {
    try {
      const response = await this.client.get<GitHubIssue>(
        `/repos/${owner}/${repo}/issues/${issueNumber}`
      );

      return this.formatResponse(response);
    } catch (error) {
      logger.error('Failed to get issue', {
        owner,
        repo,
        issueNumber,
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * Get a single pull request
   */
  async getPullRequest(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<GitHubApiResponse<GitHubPullRequest>> {
    try {
      const response = await this.client.get<GitHubPullRequest>(
        `/repos/${owner}/${repo}/pulls/${prNumber}`
      );

      return this.formatResponse(response);
    } catch (error) {
      logger.error('Failed to get pull request', {
        owner,
        repo,
        prNumber,
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * Get current rate limit status
   */
  async getRateLimit(): Promise<GitHubRateLimit> {
    try {
      const response = await this.client.get('/rate_limit');
      const core = response.data.resources.core;

      return {
        limit: core.limit,
        remaining: core.remaining,
        reset: new Date(core.reset * 1000),
        used: core.used,
      };
    } catch (error) {
      logger.error('Failed to get rate limit', {
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * Check if rate limit is available
   */
  async checkRateLimit(): Promise<boolean> {
    const rateLimit = await this.getRateLimit();
    return rateLimit.remaining > 0;
  }

  /**
   * List all issues with automatic pagination
   */
  async *listAllIssues(
    owner: string,
    repo: string,
    options: Omit<GitHubListOptions, 'page' | 'per_page'> = {}
  ): AsyncGenerator<GitHubIssue, void, unknown> {
    let page = 1;
    const perPage = 100; // Max per page

    while (true) {
      const response = await this.listIssues(owner, repo, {
        ...options,
        page,
        per_page: perPage,
      });

      if (response.data.length === 0) {
        break;
      }

      for (const issue of response.data) {
        yield issue;
      }

      if (response.data.length < perPage) {
        break;
      }

      page++;

      // Rate limit check
      if (response.rateLimit.remaining < 10) {
        logger.warn('Approaching rate limit, pausing pagination', {
          remaining: response.rateLimit.remaining,
          reset: response.rateLimit.reset,
        });
        break;
      }
    }
  }

  /**
   * List all pull requests with automatic pagination
   */
  async *listAllPullRequests(
    owner: string,
    repo: string,
    options: Omit<GitHubListOptions, 'page' | 'per_page'> = {}
  ): AsyncGenerator<GitHubPullRequest, void, unknown> {
    let page = 1;
    const perPage = 100; // Max per page

    while (true) {
      const response = await this.listPullRequests(owner, repo, {
        ...options,
        page,
        per_page: perPage,
      });

      if (response.data.length === 0) {
        break;
      }

      for (const pr of response.data) {
        yield pr;
      }

      if (response.data.length < perPage) {
        break;
      }

      page++;

      // Rate limit check
      if (response.rateLimit.remaining < 10) {
        logger.warn('Approaching rate limit, pausing pagination', {
          remaining: response.rateLimit.remaining,
          reset: response.rateLimit.reset,
        });
        break;
      }
    }
  }

  /**
   * Clear the cache
   */
  clearCache(): void {
    this.cache.clear();
    logger.debug('GitHub API cache cleared');
  }

  /**
   * Build search parameters from options
   */
  private buildSearchParams(q: string, options: GitHubSearchOptions): Record<string, any> {
    const params: Record<string, any> = { q };

    if (options.page !== undefined) params.page = options.page;
    if (options.per_page !== undefined) params.per_page = Math.min(options.per_page, 100);
    if (options.state && options.state !== 'all') params.state = options.state;
    if (options.sort) params.sort = options.sort;
    if (options.order) params.order = options.order;
    if (options.since) params.since = options.since;

    return params;
  }

  /**
   * Format search response (wraps { items: T[] } into standard response)
   */
  private formatSearchResponse<T>(response: AxiosResponse<{ items: T[] }>): GitHubApiResponse<T[]> {
    return {
      data: response.data.items,
      rateLimit: this.extractRateLimit(response),
      etag: response.headers['etag'],
      cached: (response as any).cached || false,
    };
  }

  /**
   * Build query parameters from options
   */
  private buildQueryParams(options: GitHubListOptions): Record<string, any> {
    const params: Record<string, any> = {};

    if (options.page !== undefined) params.page = options.page;
    if (options.per_page !== undefined) params.per_page = Math.min(options.per_page, 100);
    if (options.state) params.state = options.state;
    if (options.sort) params.sort = options.sort;
    if (options.direction) params.direction = options.direction;
    if (options.since) params.since = options.since;
    if (options.labels) params.labels = options.labels;

    return params;
  }

  /**
   * Extract rate limit from response headers
   */
  private extractRateLimit(response: AxiosResponse): GitHubRateLimit {
    return {
      limit: parseInt(response.headers['x-ratelimit-limit'] || '5000', 10),
      remaining: parseInt(response.headers['x-ratelimit-remaining'] || '5000', 10),
      reset: new Date(parseInt(response.headers['x-ratelimit-reset'] || '0', 10) * 1000),
      used: parseInt(response.headers['x-ratelimit-used'] || '0', 10),
    };
  }

  /**
   * Log rate limit information
   */
  private logRateLimit(response: AxiosResponse): void {
    const rateLimit = this.extractRateLimit(response);

    logger.debug('GitHub API rate limit', {
      remaining: rateLimit.remaining,
      limit: rateLimit.limit,
      reset: rateLimit.reset,
      url: response.config.url,
    });

    if (rateLimit.remaining < 100) {
      logger.warn('GitHub API rate limit running low', {
        remaining: rateLimit.remaining,
        reset: rateLimit.reset,
      });
    }
  }

  /**
   * Generate cache key from request config
   */
  private getCacheKey(config: AxiosRequestConfig): string {
    const url = config.url || '';
    const params = JSON.stringify(config.params || {});
    return `${config.method}:${url}:${params}`;
  }

  /**
   * Cache response with ETag
   */
  private cacheResponse(response: AxiosResponse): void {
    const etag = response.headers['etag'];

    if (etag && response.config.method === 'get') {
      const cacheKey = this.getCacheKey(response.config);

      this.cache.set(cacheKey, {
        etag,
        data: response.data,
        timestamp: Date.now(),
      });

      logger.debug('Cached GitHub API response', {
        url: response.config.url,
        etag,
      });
    }
  }

  /**
   * Check if cached response is still valid
   */
  private isCacheValid(cached: CachedResponse): boolean {
    return Date.now() - cached.timestamp < this.CACHE_TTL;
  }

  /**
   * Format response with metadata
   */
  private formatResponse<T>(response: AxiosResponse<T>): GitHubApiResponse<T> {
    return {
      data: response.data,
      rateLimit: this.extractRateLimit(response),
      etag: response.headers['etag'],
      cached: (response as any).cached || false,
    };
  }

  /**
   * Format error for logging
   */
  private formatError(error: any): any {
    if (axios.isAxiosError(error)) {
      return {
        message: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
      };
    }
    return error;
  }
}

export default GitHubAdapter;
