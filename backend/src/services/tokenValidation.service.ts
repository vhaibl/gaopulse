import axios, { AxiosError } from 'axios';
import { logger } from '../utils/logger';

// Types
export interface TokenValidationResult {
  valid: boolean;
  platform: 'github' | 'gitcode';
  username?: string;
  error?: string;
  rateLimit?: RateLimitInfo;
  repoAccess?: boolean;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number; // Unix timestamp
  used?: number;
}

export interface ValidationOptions {
  token: string;
  platform: 'github' | 'gitcode';
  owner?: string;
  repo?: string;
}

// Platform configurations
const GITHUB_API_BASE = 'https://api.github.com';
const GITCODE_API_BASE = 'https://gitcode.com/api/v5';

/**
 * Token Validation Service
 * Validates GitHub and GitCode API tokens and tests repository access
 */
export class TokenValidationService {
  /**
   * Validate token and optionally test repository access
   */
  static async validateToken(options: ValidationOptions): Promise<TokenValidationResult> {
    const { token, platform, owner, repo } = options;

    try {
      if (platform === 'github') {
        return await this.validateGitHubToken(token, owner, repo);
      } else if (platform === 'gitcode') {
        return await this.validateGitCodeToken(token, owner, repo);
      } else {
        return {
          valid: false,
          platform,
          error: `Unsupported platform: ${platform}`,
        };
      }
    } catch (err) {
      logger.error('Token validation error', { error: err, platform });
      return {
        valid: false,
        platform,
        error: 'An unexpected error occurred during validation',
      };
    }
  }

  /**
   * Validate GitHub token using Bearer authentication
   */
  private static async validateGitHubToken(
    token: string,
    owner?: string,
    repo?: string
  ): Promise<TokenValidationResult> {
    try {
      // Test basic authentication first
      const userResponse = await axios.get(`${GITHUB_API_BASE}/user`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'GaoPulse-Token-Validator',
        },
        validateStatus: (status) => status < 500, // Don't throw on 4xx
      });

      const rateLimit = this.extractGitHubRateLimit(userResponse.headers);

      if (userResponse.status === 401) {
        logger.warn('GitHub token validation failed - unauthorized', { status: userResponse.status });
        return {
          valid: false,
          platform: 'github',
          error: 'Invalid or expired token',
          rateLimit,
        };
      }

      if (userResponse.status === 403) {
        logger.warn('GitHub token validation failed - forbidden', { status: userResponse.status });
        return {
          valid: false,
          platform: 'github',
          error: 'Token does not have required permissions',
          rateLimit,
        };
      }

      if (userResponse.status !== 200) {
        logger.warn('GitHub token validation failed', { status: userResponse.status });
        return {
          valid: false,
          platform: 'github',
          error: `Unexpected status: ${userResponse.status}`,
          rateLimit,
        };
      }

      const username = userResponse.data.login;
      logger.info('GitHub token validated successfully', { username });

      // If owner and repo provided, test repository access
      let repoAccess: boolean | undefined;
      if (owner && repo) {
        repoAccess = await this.testGitHubRepoAccess(token, owner, repo);
      }

      return {
        valid: true,
        platform: 'github',
        username,
        rateLimit,
        repoAccess,
      };
    } catch (err) {
      logger.error('GitHub token validation error', { error: err });

      if (axios.isAxiosError(err)) {
        const axiosError = err as AxiosError;
        return {
          valid: false,
          platform: 'github',
          error: axiosError.message,
          rateLimit: axiosError.response?.headers
            ? this.extractGitHubRateLimit(axiosError.response.headers)
            : undefined,
        };
      }

      return {
        valid: false,
        platform: 'github',
        error: 'Network error or API unavailable',
      };
    }
  }

  /**
   * Test GitHub repository access
   */
  private static async testGitHubRepoAccess(
    token: string,
    owner: string,
    repo: string
  ): Promise<boolean> {
    try {
      const response = await axios.get(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'GaoPulse-Token-Validator',
          },
          validateStatus: (status) => status < 500,
        }
      );

      const hasAccess = response.status === 200;
      logger.info('GitHub repo access test', { owner, repo, hasAccess, status: response.status });
      return hasAccess;
    } catch (err) {
      logger.error('GitHub repo access test error', { error: err, owner, repo });
      return false;
    }
  }

  /**
   * Extract GitHub rate limit information from response headers
   */
  private static extractGitHubRateLimit(headers: any): RateLimitInfo | undefined {
    const limit = headers['x-ratelimit-limit'];
    const remaining = headers['x-ratelimit-remaining'];
    const reset = headers['x-ratelimit-reset'];
    const used = headers['x-ratelimit-used'];

    if (limit && remaining && reset) {
      return {
        limit: parseInt(limit, 10),
        remaining: parseInt(remaining, 10),
        reset: parseInt(reset, 10),
        used: used ? parseInt(used, 10) : undefined,
      };
    }

    return undefined;
  }

  /**
   * Validate GitCode token using multiple authentication methods
   * GitCode supports: PRIVATE-TOKEN header, Bearer token, or access_token query parameter
   */
  private static async validateGitCodeToken(
    token: string,
    owner?: string,
    repo?: string
  ): Promise<TokenValidationResult> {
    // Try PRIVATE-TOKEN header first (GitCode/GitLab style)
    let result = await this.tryGitCodeAuth(token, 'PRIVATE-TOKEN', owner, repo);
    if (result.valid) return result;

    // Try Bearer token
    result = await this.tryGitCodeAuth(token, 'Bearer', owner, repo);
    if (result.valid) return result;

    // Try query parameter
    result = await this.tryGitCodeAuth(token, 'query', owner, repo);
    if (result.valid) return result;

    logger.warn('GitCode token validation failed with all auth methods');
    return {
      valid: false,
      platform: 'gitcode',
      error: 'Token validation failed with all authentication methods',
    };
  }

  /**
   * Try GitCode authentication with specific method
   */
  private static async tryGitCodeAuth(
    token: string,
    authMethod: 'PRIVATE-TOKEN' | 'Bearer' | 'query',
    owner?: string,
    repo?: string
  ): Promise<TokenValidationResult> {
    try {
      // Build request configuration based on auth method
      const config: any = {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'GaoPulse-Token-Validator',
        },
        validateStatus: (status: number) => status < 500,
      };

      let url = `${GITCODE_API_BASE}/user`;

      if (authMethod === 'PRIVATE-TOKEN') {
        config.headers['PRIVATE-TOKEN'] = token;
      } else if (authMethod === 'Bearer') {
        config.headers['Authorization'] = `Bearer ${token}`;
      } else if (authMethod === 'query') {
        url += `?access_token=${encodeURIComponent(token)}`;
      }

      const userResponse = await axios.get(url, config);

      const rateLimit = this.extractGitCodeRateLimit(userResponse.headers);

      if (userResponse.status === 401) {
        return {
          valid: false,
          platform: 'gitcode',
          error: `Unauthorized with ${authMethod} method`,
          rateLimit,
        };
      }

      if (userResponse.status === 403) {
        return {
          valid: false,
          platform: 'gitcode',
          error: `Forbidden with ${authMethod} method`,
          rateLimit,
        };
      }

      if (userResponse.status !== 200) {
        return {
          valid: false,
          platform: 'gitcode',
          error: `Unexpected status ${userResponse.status} with ${authMethod} method`,
          rateLimit,
        };
      }

      const username = userResponse.data.login || userResponse.data.username;
      logger.info('GitCode token validated successfully', { username, authMethod });

      // If owner and repo provided, test repository access
      let repoAccess: boolean | undefined;
      if (owner && repo) {
        repoAccess = await this.testGitCodeRepoAccess(token, authMethod, owner, repo);
      }

      return {
        valid: true,
        platform: 'gitcode',
        username,
        rateLimit,
        repoAccess,
      };
    } catch (err) {
      logger.debug('GitCode auth attempt failed', { authMethod, error: err });

      if (axios.isAxiosError(err)) {
        const axiosError = err as AxiosError;
        return {
          valid: false,
          platform: 'gitcode',
          error: `${authMethod} failed: ${axiosError.message}`,
          rateLimit: axiosError.response?.headers
            ? this.extractGitCodeRateLimit(axiosError.response.headers)
            : undefined,
        };
      }

      return {
        valid: false,
        platform: 'gitcode',
        error: `${authMethod} failed: Network error`,
      };
    }
  }

  /**
   * Test GitCode repository access
   */
  private static async testGitCodeRepoAccess(
    token: string,
    authMethod: 'PRIVATE-TOKEN' | 'Bearer' | 'query',
    owner: string,
    repo: string
  ): Promise<boolean> {
    try {
      const config: any = {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'GaoPulse-Token-Validator',
        },
        validateStatus: (status: number) => status < 500,
      };

      let url = `${GITCODE_API_BASE}/repos/${owner}/${repo}`;

      if (authMethod === 'PRIVATE-TOKEN') {
        config.headers['PRIVATE-TOKEN'] = token;
      } else if (authMethod === 'Bearer') {
        config.headers['Authorization'] = `Bearer ${token}`;
      } else if (authMethod === 'query') {
        url += `?access_token=${encodeURIComponent(token)}`;
      }

      const response = await axios.get(url, config);

      const hasAccess = response.status === 200;
      logger.info('GitCode repo access test', { owner, repo, hasAccess, status: response.status, authMethod });
      return hasAccess;
    } catch (err) {
      logger.error('GitCode repo access test error', { error: err, owner, repo, authMethod });
      return false;
    }
  }

  /**
   * Extract GitCode rate limit information from response headers
   * GitCode uses RateLimit-* headers (similar to GitHub's X-RateLimit-*)
   */
  private static extractGitCodeRateLimit(headers: any): RateLimitInfo | undefined {
    // Try GitCode/GitLab style headers
    let limit = headers['ratelimit-limit'] || headers['x-ratelimit-limit'];
    let remaining = headers['ratelimit-remaining'] || headers['x-ratelimit-remaining'];
    let reset = headers['ratelimit-reset'] || headers['x-ratelimit-reset'];

    if (limit && remaining && reset) {
      return {
        limit: parseInt(limit, 10),
        remaining: parseInt(remaining, 10),
        reset: parseInt(reset, 10),
      };
    }

    return undefined;
  }

  /**
   * Batch validate multiple tokens
   */
  static async validateMultipleTokens(
    validations: ValidationOptions[]
  ): Promise<TokenValidationResult[]> {
    const results = await Promise.all(
      validations.map(options => this.validateToken(options))
    );

    return results;
  }

  /**
   * Check if rate limit is approaching exhaustion
   */
  static isRateLimitLow(rateLimit: RateLimitInfo, threshold: number = 0.1): boolean {
    if (!rateLimit) return false;
    const usageRatio = 1 - (rateLimit.remaining / rateLimit.limit);
    return usageRatio >= (1 - threshold); // Returns true if less than threshold remaining
  }

  /**
   * Get time until rate limit reset (in seconds)
   */
  static getTimeUntilReset(rateLimit: RateLimitInfo): number {
    if (!rateLimit) return 0;
    const now = Math.floor(Date.now() / 1000);
    return Math.max(0, rateLimit.reset - now);
  }
}

export default TokenValidationService;
