import { checkSyncThrottle } from '../syncThrottle';

const mockSingle = jest.fn();
const mockSupabase = {
  from: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  single: mockSingle,
} as any;

describe('checkSyncThrottle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should allow sync when repository has never been synced', async () => {
    mockSingle.mockResolvedValue({ data: { last_sync_at: null }, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(true);
  });

  it('should allow sync when last sync was more than a minute ago', async () => {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    mockSingle.mockResolvedValue({ data: { last_sync_at: twoMinutesAgo }, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(true);
  });

  it('should throttle sync when last sync was less than a minute ago', async () => {
    const thirtySecondsAgo = new Date(Date.now() - 30 * 1000).toISOString();
    mockSingle.mockResolvedValue({ data: { last_sync_at: thirtySecondsAgo }, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(false);
    expect(result.waitSeconds).toBeGreaterThan(0);
    expect(result.waitSeconds).toBeLessThanOrEqual(30);
  });

  it('should skip throttle check when force is true', async () => {
    const tenSecondsAgo = new Date(Date.now() - 10 * 1000).toISOString();
    mockSingle.mockResolvedValue({ data: { last_sync_at: tenSecondsAgo }, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123', true);

    expect(result.allowed).toBe(true);
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it('should fail open when repository lookup fails', async () => {
    mockSingle.mockResolvedValue({ data: null, error: new Error('DB error') });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(true);
  });

  it('should return lastSyncAt in the response when throttled', async () => {
    const lastSyncAt = new Date(Date.now() - 30 * 1000).toISOString();
    mockSingle.mockResolvedValue({ data: { last_sync_at: lastSyncAt }, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(false);
    expect(result.lastSyncAt).toBe(lastSyncAt);
  });

  it('should calculate waitSeconds correctly at threshold boundary', async () => {
    // Exactly 59 seconds ago (1 second remaining)
    const fiftyNineSecondsAgo = new Date(Date.now() - 59 * 1000).toISOString();
    mockSingle.mockResolvedValue({ data: { last_sync_at: fiftyNineSecondsAgo }, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(false);
    expect(result.waitSeconds).toBe(1);
  });

  it('should allow sync exactly at 60 second threshold', async () => {
    const sixtySecondsAgo = new Date(Date.now() - 60 * 1000).toISOString();
    mockSingle.mockResolvedValue({ data: { last_sync_at: sixtySecondsAgo }, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(true);
  });

  it('should fail open when exception is thrown', async () => {
    mockSingle.mockRejectedValue(new Error('Network timeout'));

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(true);
  });

  it('should fail open when data is null without error', async () => {
    mockSingle.mockResolvedValue({ data: null, error: null });

    const result = await checkSyncThrottle(mockSupabase, 'repo-123');

    expect(result.allowed).toBe(true);
  });

  describe('Concurrent sync prevention', () => {
    it('should prevent multiple rapid syncs within 60 seconds', async () => {
      const firstSyncTime = new Date().toISOString();

      // First sync allowed (no last_sync_at)
      mockSingle.mockResolvedValue({ data: { last_sync_at: null }, error: null });
      const firstResult = await checkSyncThrottle(mockSupabase, 'repo-123');
      expect(firstResult.allowed).toBe(true);

      // Immediate second sync should be throttled
      mockSingle.mockResolvedValue({ data: { last_sync_at: firstSyncTime }, error: null });
      const secondResult = await checkSyncThrottle(mockSupabase, 'repo-123');
      expect(secondResult.allowed).toBe(false);
    });

    it('should allow force flag to bypass concurrent sync prevention', async () => {
      const justNow = new Date(Date.now() - 1000).toISOString(); // 1 second ago
      mockSingle.mockResolvedValue({ data: { last_sync_at: justNow }, error: null });

      const result = await checkSyncThrottle(mockSupabase, 'repo-123', true);

      expect(result.allowed).toBe(true);
      expect(mockSupabase.from).not.toHaveBeenCalled(); // Should skip DB check
    });
  });

  describe('Edge cases', () => {
    it('should handle future timestamp gracefully', async () => {
      const futureTime = new Date(Date.now() + 30 * 1000).toISOString(); // 30 seconds in future
      mockSingle.mockResolvedValue({ data: { last_sync_at: futureTime }, error: null });

      const result = await checkSyncThrottle(mockSupabase, 'repo-123');

      // Future timestamp means timeSinceLastSync is negative, so < THROTTLE_MS
      expect(result.allowed).toBe(false);
      expect(result.waitSeconds).toBeGreaterThan(0);
    });

    it('should handle very old last_sync_at', async () => {
      const veryOld = new Date('2020-01-01T00:00:00Z').toISOString();
      mockSingle.mockResolvedValue({ data: { last_sync_at: veryOld }, error: null });

      const result = await checkSyncThrottle(mockSupabase, 'repo-123');

      expect(result.allowed).toBe(true);
    });
  });
});