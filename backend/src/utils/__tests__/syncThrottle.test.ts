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
});