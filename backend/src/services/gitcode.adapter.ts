import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { logger } from '../utils/logger';

// Types
export interface GitCodeRateLimit {
  limit: number;
  remaining: number;
  reset: Date;
  used: number;
}

export interface GitCodeApiResponse<T> {
  data: T;
  rateLimit: GitCodeRateLimit;
  etag?: string;
  cached: boolean;
}

export interface GitCodePaginationOptions {
  page?: number;
  per_page?: number;
  since?: string;
  until?: string;
}

export interface GitCodeIssue {
  id: number;
  number: string; // GitCode uses number (string) for issues, not iid
  iid?: string | number; // Some GitCode API responses (e.g. search) use iid instead
  title: string;
  state: 'opened' | 'open' | 'closed';
  description: string | null;
  body?: string | null; // Some responses use 'body' instead of 'description'
  user?: {
    login: string;
    id: number | string;
    avatar_url: string;
  };
  author?: {
    username: string;
    id: number;
    avatar_url: string;
  };
  labels?: Array<{
    id: number;
    name: string;
    color: string;
  }> | Array<string>; // Can be either object or string array
  assignees?: Array<{
    username?: string;
    login?: string;
    id: number | string;
  }>;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  web_url: string;
  html_url?: string;
}

export interface GitCodeMergeRequest {
  id: number;
  iid: number;
  title: string;
  state: 'opened' | 'closed' | 'merged';
  description: string | null;
  user?: {
    login: string;
    id: number | string;
    avatar_url: string;
  };
  author?: {
    username: string;
    id: number;
    avatar_url: string;
  };
  source_branch: string;
  target_branch: string;
  labels?: Array<{
    id: number;
    name: string;
    color: string;
  }> | Array<string>; // Can be either object or string array
  assignees?: Array<{
    username?: string;
    login?: string;
    id: number | string;
  }>;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  merged_at: string | null;
  draft: boolean;
  web_url: string;
  merge_status: string;
  merged: boolean;
}

export interface GitCodeListOptions extends GitCodePaginationOptions {
  state?: 'opened' | 'closed' | 'all';
  sort?: 'created_at' | 'updated_at';
  order_by?: 'created_at' | 'updated_at';
  labels?: string;
}

export interface GitCodeSearchOptions extends GitCodePaginationOptions {
  state?: 'opened' | 'closed' | 'all';
  sort?: 'created_at' | 'updated_at';
  order_by?: 'created_at' | 'updated_at';
}

interface CachedResponse {
  etag: string;
  data: any;
  timestamp: number;
}

interface RateLimitState {
  requestsThisMinute: number;
  requestsThisHour: number;
  minuteResetTime: number;
  hourResetTime: number;
}

/**
 * GitCode API Adapter
 * Handles GitCode API requests with pagination, conditional GET, and rate limit tracking
 * 
 * Rate Limits: 400 requests/minute, 4000 requests/hour
 * Authentication: Bearer token or PRIVATE-TOKEN header
 * Base URL: https://gitcode.com/api/v5
 */
export class GitCodeAdapter {
  private client: AxiosInstance;
  private cache: Map<string, CachedResponse> = new Map();
  private rateLimitState: RateLimitState = {
    requestsThisMinute: 0,
    requestsThisHour: 0,
    minuteResetTime: Date.now() + 60000,
    hourResetTime: Date.now() + 3600000,
  };
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  private readonly RATE_LIMIT_PER_MINUTE = 400;
  private readonly RATE_LIMIT_PER_HOUR = 4000;

  constructor(
    private readonly token: string,
    baseURL = 'https://api.gitcode.com/api/v5',
    authType: 'Bearer' | 'PRIVATE-TOKEN' = 'PRIVATE-TOKEN'
  ) {
    const headers: Record<string, string> = {
      'User-Agent': 'GaoPulse-App',
      'Accept': 'application/json',
    };

    // GitCode supports both Bearer and PRIVATE-TOKEN authentication
    if (authType === 'Bearer') {
      headers['Authorization'] = `Bearer ${this.token}`;
    } else {
      headers['PRIVATE-TOKEN'] = this.token;
    }

    this.client = axios.create({
      baseURL,
      headers,
      timeout: 30000,
    });

    // Request interceptor for rate limiting and conditional GET
    this.client.interceptors.request.use(async (config) => {
      // Check and enforce rate limits
      await this.enforceRateLimit();

      // Conditional GET with ETag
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
        this.trackRequest();
        this.logRateLimit(response);
        this.cacheResponse(response);
        return response;
      },
      async (error) => {
        if (error.response) {
          this.trackRequest();
          this.logRateLimit(error.response);

          // Handle 429 Too Many Requests
          if (error.response.status === 429) {
            const retryAfter = this.getRetryAfter(error.response);
            logger.warn('GitCode rate limit exceeded', {
              retryAfter,
              url: error.config.url,
            });

            // Wait and retry if retry-after is reasonable (< 60 seconds)
            if (retryAfter > 0 && retryAfter <= 60) {
              logger.info('Waiting before retry', { seconds: retryAfter });
              await this.sleep(retryAfter * 1000);
              return this.client.request(error.config);
            }

            throw new Error(
              `GitCode rate limit exceeded. Retry after ${retryAfter} seconds.`
            );
          }

          // Handle 304 Not Modified
          if (error.response.status === 304) {
            const cacheKey = this.getCacheKey(error.config);
            const cached = this.cache.get(cacheKey);

            if (cached) {
              logger.info('Using cached response (304 Not Modified)', {
                url: error.config.url,
              });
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
   * GitCode endpoint: GET /repos/:owner/:repo/issues
   */
  async listIssues(
    owner: string,
    repo: string,
    options: GitCodeListOptions = {}
  ): Promise<GitCodeApiResponse<GitCodeIssue[]>> {
    const params = this.buildQueryParams(options);

    try {
      const response = await this.client.get<GitCodeIssue[]>(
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
   * Search issues within a repository
   * GitCode endpoint: GET /search/issues?q=query&repo=owner/repo
   */
  async searchIssues(
    owner: string,
    repo: string,
    query: string,
    options: GitCodeSearchOptions = {}
  ): Promise<GitCodeApiResponse<GitCodeIssue[]>> {
    const params = this.buildSearchParams(owner, repo, query, options);

    try {
      const response = await this.client.get<any>(
        '/search/issues',
        { params }
      );

      // GitCode /search/issues may return a bare array [...] or an envelope
      // like { items: [...] } / { data: [...] }. Normalize to a bare array.
      let issues: GitCodeIssue[];
      if (Array.isArray(response.data)) {
        issues = response.data;
      } else if (response.data && Array.isArray((response.data as any).items)) {
        issues = (response.data as any).items;
      } else if (response.data && Array.isArray((response.data as any).data)) {
        issues = (response.data as any).data;
      } else {
        issues = [];
      }

      return this.formatResponse<GitCodeIssue[]>({ ...response, data: issues });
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
   * List merge requests (pull requests) for a repository
   * GitCode endpoint: GET /repos/:owner/:repo/pulls
   */
  async listMergeRequests(
    owner: string,
    repo: string,
    options: GitCodeListOptions = {}
  ): Promise<GitCodeApiResponse<GitCodeMergeRequest[]>> {
    const params = this.buildQueryParams(options);

    try {
      const response = await this.client.get<GitCodeMergeRequest[]>(
        `/repos/${owner}/${repo}/pulls`,
        { params }
      );

      return this.formatResponse(response);
    } catch (error) {
      logger.error('Failed to list merge requests', {
        owner,
        repo,
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * Get a single issue
   * GitCode endpoint: GET /repos/:owner/:repo/issues/:number
   */
  async getIssue(
    owner: string,
    repo: string,
    issueNumber: number
  ): Promise<GitCodeApiResponse<GitCodeIssue>> {
    try {
      const response = await this.client.get<GitCodeIssue>(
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
   * Get a single merge request
   * GitCode endpoint: GET /repos/:owner/:repo/pulls/:number
   */
  async getMergeRequest(
    owner: string,
    repo: string,
    mrNumber: number
  ): Promise<GitCodeApiResponse<GitCodeMergeRequest>> {
    try {
      const response = await this.client.get<GitCodeMergeRequest>(
        `/repos/${owner}/${repo}/pulls/${mrNumber}`
      );

      return this.formatResponse(response);
    } catch (error) {
      logger.error('Failed to get merge request', {
        owner,
        repo,
        mrNumber,
        error: this.formatError(error),
      });
      throw error;
    }
  }

  /**
   * Get current rate limit status
   */
  getRateLimitStatus(): GitCodeRateLimit {
    const now = Date.now();

    // Reset counters if time windows have passed
    if (now >= this.rateLimitState.minuteResetTime) {
      this.rateLimitState.requestsThisMinute = 0;
      this.rateLimitState.minuteResetTime = now + 60000;
    }

    if (now >= this.rateLimitState.hourResetTime) {
      this.rateLimitState.requestsThisHour = 0;
      this.rateLimitState.hourResetTime = now + 3600000;
    }

    const minuteRemaining = Math.max(
      0,
      this.RATE_LIMIT_PER_MINUTE - this.rateLimitState.requestsThisMinute
    );
    const hourRemaining = Math.max(
      0,
      this.RATE_LIMIT_PER_HOUR - this.rateLimitState.requestsThisHour
    );

    return {
      limit: this.RATE_LIMIT_PER_HOUR,
      remaining: Math.min(minuteRemaining, hourRemaining),
      reset: new Date(
        Math.min(
          this.rateLimitState.minuteResetTime,
          this.rateLimitState.hourResetTime
        )
      ),
      used: this.rateLimitState.requestsThisHour,
    };
  }

  /**
   * Check if rate limit allows more requests
   */
  canMakeRequest(): boolean {
    const status = this.getRateLimitStatus();
    return status.remaining > 0;
  }

  /**
   * List all issues with automatic pagination
   */
  async *listAllIssues(
    owner: string,
    repo: string,
    options: Omit<GitCodeListOptions, 'page' | 'per_page'> = {}
  ): AsyncGenerator<GitCodeIssue, void, unknown> {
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
   * List all merge requests with automatic pagination
   */
  async *listAllMergeRequests(
    owner: string,
    repo: string,
    options: Omit<GitCodeListOptions, 'page' | 'per_page'> = {}
  ): AsyncGenerator<GitCodeMergeRequest, void, unknown> {
    let page = 1;
    const perPage = 100; // Max per page

    while (true) {
      const response = await this.listMergeRequests(owner, repo, {
        ...options,
        page,
        per_page: perPage,
      });

      if (response.data.length === 0) {
        break;
      }

      for (const mr of response.data) {
        yield mr;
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
    logger.debug('GitCode API cache cleared');
  }

  /**
   * Build search parameters from options
   */
  private buildSearchParams(
    owner: string,
    repo: string,
    query: string,
    options: GitCodeSearchOptions
  ): Record<string, any> {
    const params: Record<string, any> = {};

    params.q = query.trim();
    params.repo = `${owner}/${repo}`;

    if (options.page !== undefined) params.page = options.page;
    // GitCode /search/issues endpoint uses 'limit' (max 50) instead of 'per_page'
    if (options.per_page !== undefined) {
      params.limit = Math.min(options.per_page, 50);
    }
    if (options.state && options.state !== 'all') params.state = options.state;
    if (options.sort) params.sort = options.sort;
    if (options.order_by) params.order_by = options.order_by;

    return params;
  }

  /**
   * Build query parameters from options
   */
  private buildQueryParams(options: GitCodeListOptions): Record<string, any> {
    const params: Record<string, any> = {};

    if (options.page !== undefined) params.page = options.page;
    if (options.per_page !== undefined) params.per_page = Math.min(options.per_page, 100);
    if (options.state) params.state = options.state;
    if (options.sort) params.sort = options.sort;
    if (options.order_by) params.order_by = options.order_by;
    if (options.since) params.since = options.since;
    if (options.labels) params.labels = options.labels;

    return params;
  }

  /**
   * Track request for rate limiting
   */
  private trackRequest(): void {
    const now = Date.now();

    // Reset minute counter if needed
    if (now >= this.rateLimitState.minuteResetTime) {
      this.rateLimitState.requestsThisMinute = 0;
      this.rateLimitState.minuteResetTime = now + 60000;
    }

    // Reset hour counter if needed
    if (now >= this.rateLimitState.hourResetTime) {
      this.rateLimitState.requestsThisHour = 0;
      this.rateLimitState.hourResetTime = now + 3600000;
    }

    this.rateLimitState.requestsThisMinute++;
    this.rateLimitState.requestsThisHour++;
  }

  /**
   * Enforce rate limits before making request
   */
  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();

    // Reset counters if needed
    if (now >= this.rateLimitState.minuteResetTime) {
      this.rateLimitState.requestsThisMinute = 0;
      this.rateLimitState.minuteResetTime = now + 60000;
    }

    if (now >= this.rateLimitState.hourResetTime) {
      this.rateLimitState.requestsThisHour = 0;
      this.rateLimitState.hourResetTime = now + 3600000;
    }

    // Check minute limit
    if (this.rateLimitState.requestsThisMinute >= this.RATE_LIMIT_PER_MINUTE) {
      const waitTime = this.rateLimitState.minuteResetTime - now;
      logger.warn('Rate limit reached (minute), waiting', { waitMs: waitTime });
      await this.sleep(waitTime);
      this.rateLimitState.requestsThisMinute = 0;
      this.rateLimitState.minuteResetTime = Date.now() + 60000;
    }

    // Check hour limit
    if (this.rateLimitState.requestsThisHour >= this.RATE_LIMIT_PER_HOUR) {
      const waitTime = this.rateLimitState.hourResetTime - now;
      logger.warn('Rate limit reached (hour), waiting', { waitMs: waitTime });
      await this.sleep(waitTime);
      this.rateLimitState.requestsThisHour = 0;
      this.rateLimitState.hourResetTime = Date.now() + 3600000;
    }
  }

  /**
   * Get retry-after value from 429 response
   */
  private getRetryAfter(response: AxiosResponse): number {
    // Check Retry-After header (seconds or HTTP date)
    const retryAfter = response.headers['retry-after'];
    if (retryAfter) {
      const seconds = parseInt(retryAfter, 10);
      if (!isNaN(seconds)) {
        return seconds;
      }
      // Try parsing as HTTP date
      const date = new Date(retryAfter);
      if (!isNaN(date.getTime())) {
        return Math.max(0, Math.ceil((date.getTime() - Date.now()) / 1000));
      }
    }

    // Check X-RateLimit-Reset header (Unix timestamp)
    const resetHeader = response.headers['x-ratelimit-reset'];
    if (resetHeader) {
      const resetTime = parseInt(resetHeader, 10) * 1000;
      return Math.max(0, Math.ceil((resetTime - Date.now()) / 1000));
    }

    // Default to 60 seconds
    return 60;
  }

  /**
   * Extract rate limit from response headers (if provided by GitCode)
   */
  private extractRateLimitFromHeaders(response: AxiosResponse): Partial<GitCodeRateLimit> {
    const headers = response.headers;
    const rateLimit: Partial<GitCodeRateLimit> = {};

    if (headers['x-ratelimit-limit']) {
      rateLimit.limit = parseInt(headers['x-ratelimit-limit'], 10);
    }

    if (headers['x-ratelimit-remaining']) {
      rateLimit.remaining = parseInt(headers['x-ratelimit-remaining'], 10);
    }

    if (headers['x-ratelimit-reset']) {
      const resetTime = parseInt(headers['x-ratelimit-reset'], 10);
      rateLimit.reset = new Date(resetTime * 1000);
    }

    return rateLimit;
  }

  /**
   * Log rate limit information
   */
  private logRateLimit(response: AxiosResponse): void {
    const currentStatus = this.getRateLimitStatus();
    const headerRateLimit = this.extractRateLimitFromHeaders(response);

    logger.debug('GitCode API rate limit', {
      remaining: currentStatus.remaining,
      limit: currentStatus.limit,
      reset: currentStatus.reset,
      requestsThisMinute: this.rateLimitState.requestsThisMinute,
      requestsThisHour: this.rateLimitState.requestsThisHour,
      headerInfo: headerRateLimit,
      url: response.config.url,
    });

    if (currentStatus.remaining < 50) {
      logger.warn('GitCode API rate limit running low', {
        remaining: currentStatus.remaining,
        reset: currentStatus.reset,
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

      logger.debug('Cached GitCode API response', {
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
  private formatResponse<T>(response: AxiosResponse<T>): GitCodeApiResponse<T> {
    return {
      data: response.data,
      rateLimit: this.getRateLimitStatus(),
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

  /**
   * Sleep utility for rate limiting
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export default GitCodeAdapter;
