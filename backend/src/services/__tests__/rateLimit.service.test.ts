import { RateLimitService } from '../rateLimit.service';
import { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '../../utils/logger';

jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('RateLimitService', () => {
  let service: RateLimitService;
  let mockSupabase: any;
  let mockFrom: any;

  const mockRepositoryId = 'repo-123';
  const mockProvider = 'github' as const;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock chain for Supabase fluent interface
    mockFrom = {
      select: jest.fn().mockReturnThis(),
      upsert: jest.fn(),
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(),
    };

    mockSupabase = {
      from: jest.fn().mockReturnValue(mockFrom),
    };

    service = new RateLimitService(mockSupabase);
  });

  describe('updateRateLimit', () => {
    it('should successfully update rate limit information', async () => {
      const rateLimitInfo = {
        requests_remaining: 4999,
        requests_limit: 5000,
        reset_at: new Date('2024-01-01T13:00:00Z'),
      };

      mockFrom.upsert.mockResolvedValue({ error: null, data: null });

      await service.updateRateLimit(mockRepositoryId, mockProvider, rateLimitInfo);

      expect(mockSupabase.from).toHaveBeenCalledWith('rate_limit_tracker');
      expect(mockFrom.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          repository_id: mockRepositoryId,
          provider: mockProvider,
          requests_remaining: 4999,
          requests_limit: 5000,
          reset_at: '2024-01-01T13:00:00.000Z',
        }),
        expect.objectContaining({
          onConflict: 'repository_id,provider',
          ignoreDuplicates: false,
        })
      );
      expect(logger.debug).toHaveBeenCalledWith(
        'Rate limit updated',
        expect.objectContaining({
          repositoryId: mockRepositoryId,
          provider: mockProvider,
          remaining: 4999,
        })
      );
    });

    it('should throw error when upsert fails', async () => {
      const rateLimitInfo = {
        requests_remaining: 100,
        requests_limit: 5000,
        reset_at: new Date(),
      };

      const dbError = new Error('Database error');
      mockFrom.upsert.mockResolvedValue({ error: dbError, data: null });

      await expect(
        service.updateRateLimit(mockRepositoryId, mockProvider, rateLimitInfo)
      ).rejects.toThrow('Database error');

      expect(logger.error).toHaveBeenCalledWith(
        'Failed to update rate limit',
        expect.objectContaining({ repositoryId: mockRepositoryId, error: dbError })
      );
    });

    it('should handle GitCode provider correctly', async () => {
      const rateLimitInfo = {
        requests_remaining: 399,
        requests_limit: 400,
        reset_at: new Date('2024-01-01T12:01:00Z'),
      };

      mockFrom.upsert.mockResolvedValue({ error: null, data: null });

      await service.updateRateLimit(mockRepositoryId, 'gitcode', rateLimitInfo);

      expect(mockFrom.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: 'gitcode',
          requests_remaining: 399,
          requests_limit: 400,
        }),
        expect.any(Object)
      );
    });
  });

  describe('getRateLimit', () => {
    it('should return rate limit information when it exists', async () => {
      const mockData = {
        requests_remaining: 4500,
        requests_limit: 5000,
        reset_at: '2024-01-01T13:00:00.000Z',
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.getRateLimit(mockRepositoryId, mockProvider);

      expect(mockSupabase.from).toHaveBeenCalledWith('rate_limit_tracker');
      expect(mockFrom.select).toHaveBeenCalledWith(
        'requests_remaining, requests_limit, reset_at'
      );
      expect(mockFrom.eq).toHaveBeenCalledWith('repository_id', mockRepositoryId);
      expect(mockFrom.eq).toHaveBeenCalledWith('provider', mockProvider);

      expect(result).toEqual({
        requests_remaining: 4500,
        requests_limit: 5000,
        reset_at: new Date('2024-01-01T13:00:00.000Z'),
      });
    });

    it('should return null when no rate limit record exists (PGRST116)', async () => {
      const notFoundError = { code: 'PGRST116', message: 'Not found' };
      mockFrom.single.mockResolvedValue({ data: null, error: notFoundError });

      const result = await service.getRateLimit(mockRepositoryId, mockProvider);

      expect(result).toBeNull();
      expect(logger.error).not.toHaveBeenCalled();
    });

    it('should throw error for database failures other than PGRST116', async () => {
      const dbError = { code: 'DB_ERROR', message: 'Connection lost' };
      mockFrom.single.mockResolvedValue({ data: null, error: dbError });

      await expect(service.getRateLimit(mockRepositoryId, mockProvider)).rejects.toEqual(
        dbError
      );

      expect(logger.error).toHaveBeenCalledWith(
        'Failed to get rate limit',
        expect.objectContaining({ repositoryId: mockRepositoryId })
      );
    });

    it('should return null when data is null', async () => {
      mockFrom.single.mockResolvedValue({ data: null, error: null });

      const result = await service.getRateLimit(mockRepositoryId, mockProvider);

      expect(result).toBeNull();
    });
  });

  describe('canMakeRequest', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2024-01-01T12:00:00Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should allow request when no rate limit info exists (first time)', async () => {
      const notFoundError = { code: 'PGRST116', message: 'Not found' };
      mockFrom.single.mockResolvedValue({ data: null, error: notFoundError });

      const result = await service.canMakeRequest(mockRepositoryId, mockProvider);

      expect(result.allowed).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it('should allow request when rate limit has reset', async () => {
      const mockData = {
        requests_remaining: 5,
        requests_limit: 5000,
        reset_at: '2024-01-01T11:59:00.000Z', // 1 minute ago
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, mockProvider);

      expect(result.allowed).toBe(true);
    });

    it('should allow request when requests remaining is above threshold', async () => {
      const mockData = {
        requests_remaining: 100,
        requests_limit: 5000,
        reset_at: '2024-01-01T13:00:00.000Z', // 1 hour in future
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, mockProvider, 10);

      expect(result.allowed).toBe(true);
    });

    it('should block request when requests remaining is below threshold', async () => {
      const mockData = {
        requests_remaining: 5,
        requests_limit: 5000,
        reset_at: '2024-01-01T12:05:00.000Z', // 5 minutes in future
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, mockProvider, 10);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Rate limit threshold reached');
      expect(result.reason).toContain('5 requests remaining');
      expect(result.reason).toContain('minimum: 10');
      expect(result.reason).toMatch(/Resets in \d+ seconds/);
    });

    it('should use custom minRemainingRequests threshold', async () => {
      const mockData = {
        requests_remaining: 25,
        requests_limit: 5000,
        reset_at: '2024-01-01T13:00:00.000Z',
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, mockProvider, 50);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('25 requests remaining');
      expect(result.reason).toContain('minimum: 50');
    });

    it('should calculate wait time correctly for rate limited requests', async () => {
      const resetAt = new Date('2024-01-01T12:10:30.000Z'); // 10 minutes 30 seconds in future
      const mockData = {
        requests_remaining: 2,
        requests_limit: 400,
        reset_at: resetAt.toISOString(),
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, 'gitcode', 10);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Resets in 630 seconds'); // 10:30 = 630 seconds (Math.ceil)
    });

    it('should fail open when rate limit check throws exception', async () => {
      mockFrom.single.mockRejectedValue(new Error('Network error'));

      const result = await service.canMakeRequest(mockRepositoryId, mockProvider);

      expect(result.allowed).toBe(true);
      expect(logger.error).toHaveBeenCalledWith(
        'Exception checking rate limit',
        expect.objectContaining({ repositoryId: mockRepositoryId })
      );
    });

    it('should handle GitCode rate limits (400/min, 4000/hour)', async () => {
      const mockData = {
        requests_remaining: 8,
        requests_limit: 400,
        reset_at: '2024-01-01T12:01:00.000Z', // 1 minute in future
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, 'gitcode', 10);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('8 requests remaining');
    });
  });

  describe('getProjectRateLimits', () => {
    const mockProjectId = 'project-456';

    it('should return rate limits for all repositories in project', async () => {
      const mockData = [
        {
          repository_id: 'repo-1',
          provider: 'github',
          requests_remaining: 4999,
          requests_limit: 5000,
          reset_at: '2024-01-01T13:00:00Z',
          repository: {
            id: 'repo-1',
            display_name: 'Test Repo 1',
            provider: 'github',
            project_id: mockProjectId,
          },
        },
        {
          repository_id: 'repo-2',
          provider: 'gitcode',
          requests_remaining: 350,
          requests_limit: 400,
          reset_at: '2024-01-01T12:05:00Z',
          repository: {
            id: 'repo-2',
            display_name: 'Test Repo 2',
            provider: 'gitcode',
            project_id: mockProjectId,
          },
        },
      ];

      mockFrom.eq.mockResolvedValue({ data: mockData, error: null });

      const result = await service.getProjectRateLimits(mockProjectId);

      expect(mockSupabase.from).toHaveBeenCalledWith('rate_limit_tracker');
      expect(mockFrom.select).toHaveBeenCalledWith(
        expect.stringContaining('repository:repositories')
      );
      expect(mockFrom.eq).toHaveBeenCalledWith('repository.project_id', mockProjectId);

      expect(result).toEqual(mockData);
      expect(result).toHaveLength(2);
    });

    it('should return empty array when no rate limits exist', async () => {
      mockFrom.eq.mockResolvedValue({ data: [], error: null });

      const result = await service.getProjectRateLimits(mockProjectId);

      expect(result).toEqual([]);
    });

    it('should throw error when database query fails', async () => {
      const dbError = new Error('Database connection lost');
      mockFrom.eq.mockResolvedValue({ data: null, error: dbError });

      await expect(service.getProjectRateLimits(mockProjectId)).rejects.toThrow(
        'Database connection lost'
      );

      expect(logger.error).toHaveBeenCalledWith(
        'Failed to get project rate limits',
        expect.objectContaining({ projectId: mockProjectId, error: dbError })
      );
    });

    it('should handle null data gracefully', async () => {
      mockFrom.eq.mockResolvedValue({ data: null, error: null });

      const result = await service.getProjectRateLimits(mockProjectId);

      expect(result).toEqual([]);
    });
  });

  describe('Rate Limit Scenarios', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2024-01-01T12:00:00Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should handle GitHub rate limit exhaustion scenario', async () => {
      const mockData = {
        requests_remaining: 0,
        requests_limit: 5000,
        reset_at: '2024-01-01T13:00:00.000Z', // Resets in 1 hour
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, 'github', 1);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('0 requests remaining');
      expect(result.reason).toContain('Resets in 3600 seconds');
    });

    it('should handle GitCode per-minute rate limit', async () => {
      const mockData = {
        requests_remaining: 1,
        requests_limit: 400,
        reset_at: '2024-01-01T12:00:30.000Z', // Resets in 30 seconds
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, 'gitcode', 5);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Resets in 30 seconds');
    });

    it('should allow request exactly at threshold', async () => {
      const mockData = {
        requests_remaining: 10,
        requests_limit: 5000,
        reset_at: '2024-01-01T13:00:00.000Z',
      };

      mockFrom.single.mockResolvedValue({ data: mockData, error: null });

      const result = await service.canMakeRequest(mockRepositoryId, 'github', 10);

      expect(result.allowed).toBe(true);
    });
  });
});
