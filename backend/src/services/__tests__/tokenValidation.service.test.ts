import axios from 'axios';
import { TokenValidationService, ValidationOptions, RateLimitInfo } from '../tokenValidation.service';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('TokenValidationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validateToken', () => {
    it('should route to GitHub validation for github platform', async () => {
      const options: ValidationOptions = {
        token: 'ghp_test123',
        platform: 'github',
      };

      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'testuser' },
        headers: {
          'x-ratelimit-limit': '5000',
          'x-ratelimit-remaining': '4999',
          'x-ratelimit-reset': '1234567890',
        },
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(true);
      expect(result.platform).toBe('github');
      expect(result.username).toBe('testuser');
    });

    it('should route to GitCode validation for gitcode platform', async () => {
      const options: ValidationOptions = {
        token: 'glpat_test123',
        platform: 'gitcode',
      };

      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'testuser' },
        headers: {},
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(true);
      expect(result.platform).toBe('gitcode');
      expect(result.username).toBe('testuser');
    });
  });

  describe('GitHub Token Validation', () => {
    it('should validate valid GitHub token with Bearer auth', async () => {
      const options: ValidationOptions = {
        token: 'ghp_validtoken',
        platform: 'github',
      };

      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'githubuser' },
        headers: {
          'x-ratelimit-limit': '5000',
          'x-ratelimit-remaining': '4950',
          'x-ratelimit-reset': '1720000000',
          'x-ratelimit-used': '50',
        },
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(true);
      expect(result.platform).toBe('github');
      expect(result.username).toBe('githubuser');
      expect(result.rateLimit).toEqual({
        limit: 5000,
        remaining: 4950,
        reset: 1720000000,
        used: 50,
      });
      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://api.github.com/user',
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer ghp_validtoken',
          }),
        })
      );
    });

    it('should return invalid for unauthorized GitHub token', async () => {
      const options: ValidationOptions = {
        token: 'ghp_invalidtoken',
        platform: 'github',
      };

      mockedAxios.get.mockResolvedValueOnce({
        status: 401,
        data: { message: 'Bad credentials' },
        headers: {},
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid or expired token');
    });

    it('should test GitHub repository access when owner and repo provided', async () => {
      const options: ValidationOptions = {
        token: 'ghp_validtoken',
        platform: 'github',
        owner: 'testowner',
        repo: 'testrepo',
      };

      // Mock user endpoint
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'githubuser' },
        headers: {
          'x-ratelimit-limit': '5000',
          'x-ratelimit-remaining': '4999',
          'x-ratelimit-reset': '1720000000',
        },
      });

      // Mock repo endpoint
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { name: 'testrepo', owner: { login: 'testowner' } },
        headers: {},
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(true);
      expect(result.repoAccess).toBe(true);
      expect(mockedAxios.get).toHaveBeenCalledTimes(2);
      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://api.github.com/repos/testowner/testrepo',
        expect.any(Object)
      );
    });

    it('should handle GitHub rate limit exhaustion', async () => {
      const options: ValidationOptions = {
        token: 'ghp_validtoken',
        platform: 'github',
      };

      mockedAxios.get.mockResolvedValueOnce({
        status: 403,
        data: { message: 'API rate limit exceeded' },
        headers: {
          'x-ratelimit-limit': '5000',
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1720000000',
        },
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(false);
      expect(result.rateLimit?.remaining).toBe(0);
    });
  });

  describe('GitCode Token Validation', () => {
    it('should validate valid GitCode token with PRIVATE-TOKEN header', async () => {
      const options: ValidationOptions = {
        token: 'glpat_validtoken',
        platform: 'gitcode',
      };

      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'gitcodeuser' },
        headers: {
          'ratelimit-limit': '1000',
          'ratelimit-remaining': '999',
          'ratelimit-reset': '1720000000',
        },
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(true);
      expect(result.platform).toBe('gitcode');
      expect(result.username).toBe('gitcodeuser');
      expect(result.rateLimit).toEqual({
        limit: 1000,
        remaining: 999,
        reset: 1720000000,
      });
      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://gitcode.com/api/v5/user',
        expect.objectContaining({
          headers: expect.objectContaining({
            'PRIVATE-TOKEN': 'glpat_validtoken',
          }),
        })
      );
    });

    it('should try multiple auth methods for GitCode', async () => {
      const options: ValidationOptions = {
        token: 'glpat_token',
        platform: 'gitcode',
      };

      // PRIVATE-TOKEN fails
      mockedAxios.get.mockResolvedValueOnce({
        status: 401,
        data: { message: 'Unauthorized' },
        headers: {},
      });

      // Bearer succeeds
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { username: 'gitcodeuser' },
        headers: {},
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(true);
      expect(result.username).toBe('gitcodeuser');
      expect(mockedAxios.get).toHaveBeenCalledTimes(2);
    });

    it('should test GitCode repository access when owner and repo provided', async () => {
      const options: ValidationOptions = {
        token: 'glpat_validtoken',
        platform: 'gitcode',
        owner: 'testowner',
        repo: 'testrepo',
      };

      // Mock user endpoint
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'gitcodeuser' },
        headers: {},
      });

      // Mock repo endpoint
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { name: 'testrepo' },
        headers: {},
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(true);
      expect(result.repoAccess).toBe(true);
      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://gitcode.com/api/v5/repos/testowner/testrepo',
        expect.any(Object)
      );
    });

    it('should handle all auth methods failing for GitCode', async () => {
      const options: ValidationOptions = {
        token: 'glpat_invalidtoken',
        platform: 'gitcode',
      };

      // All auth methods fail
      mockedAxios.get.mockResolvedValue({
        status: 401,
        data: { message: 'Unauthorized' },
        headers: {},
      });

      const result = await TokenValidationService.validateToken(options);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('all authentication methods');
      expect(mockedAxios.get).toHaveBeenCalledTimes(3); // PRIVATE-TOKEN, Bearer, query
    });
  });

  describe('Rate Limit Helpers', () => {
    it('should check if rate limit is low', () => {
      const rateLimit: RateLimitInfo = {
        limit: 5000,
        remaining: 100,
        reset: 1720000000,
      };

      const isLow = TokenValidationService.isRateLimitLow(rateLimit, 0.1);
      expect(isLow).toBe(true); // 100/5000 = 2% remaining, which is less than 10% threshold
    });

    it('should check if rate limit is not low', () => {
      const rateLimit: RateLimitInfo = {
        limit: 5000,
        remaining: 2500,
        reset: 1720000000,
      };

      const isLow = TokenValidationService.isRateLimitLow(rateLimit, 0.1);
      expect(isLow).toBe(false); // 50% remaining
    });

    it('should calculate time until reset', () => {
      const futureTimestamp = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
      const rateLimit: RateLimitInfo = {
        limit: 5000,
        remaining: 100,
        reset: futureTimestamp,
      };

      const timeUntilReset = TokenValidationService.getTimeUntilReset(rateLimit);
      expect(timeUntilReset).toBeGreaterThan(3500);
      expect(timeUntilReset).toBeLessThanOrEqual(3600);
    });

    it('should return 0 for past reset time', () => {
      const pastTimestamp = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago
      const rateLimit: RateLimitInfo = {
        limit: 5000,
        remaining: 5000,
        reset: pastTimestamp,
      };

      const timeUntilReset = TokenValidationService.getTimeUntilReset(rateLimit);
      expect(timeUntilReset).toBe(0);
    });
  });

  describe('Batch Validation', () => {
    it('should validate multiple tokens', async () => {
      const validations: ValidationOptions[] = [
        { token: 'ghp_token1', platform: 'github' },
        { token: 'glpat_token2', platform: 'gitcode' },
      ];

      // Mock GitHub response
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'user1' },
        headers: {},
      });

      // Mock GitCode response
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        data: { login: 'user2' },
        headers: {},
      });

      const results = await TokenValidationService.validateMultipleTokens(validations);

      expect(results).toHaveLength(2);
      expect(results[0].valid).toBe(true);
      expect(results[0].platform).toBe('github');
      expect(results[1].valid).toBe(true);
      expect(results[1].platform).toBe('gitcode');
    });
  });
});
