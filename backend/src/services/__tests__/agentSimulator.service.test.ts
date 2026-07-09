import { AgentSimulatorService } from '../agentSimulator.service';
import { SupabaseClient } from '@supabase/supabase-js';

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock db config
jest.mock('../../config/db', () => ({
  getServiceClient: jest.fn(),
}));

describe('AgentSimulatorService', () => {
  let service: AgentSimulatorService;
  let mockSupabase: any;

  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();

    // Create mock Supabase client with proper chaining
    mockSupabase = {
      from: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(),
    };

    // Create service with mocked supabase
    service = new AgentSimulatorService(mockSupabase as any);
  });

  describe('spawnAgent', () => {
    const mockAgentId = 'agent-uuid-123';

    beforeEach(() => {
      mockSupabase.single.mockResolvedValue({
        data: { id: mockAgentId },
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });
    });

    it('should create an agent with idle status and initial metrics', async () => {
      const role = 'researcher';
      const metadata = { test: 'data' };

      const agentId = await service.spawnAgent(role, metadata);

      // Verify agent insertion
      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_agents');
      expect(mockSupabase.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'researcher',
          status: 'idle',
          tokens_consumed: 0,
          cost_usd: 0.0,
          tasks_completed: 0,
          tasks_failed: 0,
          model: 'claude-sonnet-5-flash',
          capabilities: ['file_access', 'shell'],
          metadata: { test: 'data' },
        })
      );

      expect(agentId).toBe(mockAgentId);
    });

    it('should create agent_spawned event after successful spawn', async () => {
      const role = 'architect';

      await service.spawnAgent(role);

      // Find the event insert call
      const eventInsertCall = (mockSupabase.insert as jest.Mock).mock.calls.find(
        (call) => call[0].event_type === 'agent_spawned'
      );

      expect(eventInsertCall).toBeDefined();
      expect(eventInsertCall[0]).toMatchObject({
        agent_id: mockAgentId,
        event_type: 'agent_spawned',
        category: 'good',
        severity: 'info',
        actor: 'system',
      });
    });

    it('should create agent_spawned metric after successful spawn', async () => {
      const role = 'planner';

      await service.spawnAgent(role);

      // Find the metric insert call
      const metricInsertCall = (mockSupabase.insert as jest.Mock).mock.calls.find(
        (call) => call[0].metric_type === 'agent_spawned'
      );

      expect(metricInsertCall).toBeDefined();
      expect(metricInsertCall[0]).toMatchObject({
        agent_id: mockAgentId,
        metric_type: 'agent_spawned',
        value: 1,
        unit: 'count',
      });
    });

    it('should return null if agent creation fails', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Database error' } as any,
        count: null,
        status: 500,
        statusText: 'Error',
      });

      const agentId = await service.spawnAgent('implementor');

      expect(agentId).toBeNull();
    });

    it('should handle all valid agent roles', async () => {
      const roles: Array<'researcher' | 'architect' | 'planner' | 'implementor' | 'reviewer' | 'task_manager' | 'account_manager'> = [
        'researcher',
        'architect',
        'planner',
        'implementor',
        'reviewer',
        'task_manager',
        'account_manager',
      ];

      for (const role of roles) {
        const agentId = await service.spawnAgent(role);
        expect(agentId).toBe(mockAgentId);
      }
    });

    it('should handle exception during spawn', async () => {
      mockSupabase.single.mockRejectedValue(new Error('Connection error'));

      const agentId = await service.spawnAgent('researcher');

      expect(agentId).toBeNull();
    });
  });

  describe('updateHeartbeat', () => {
    const mockAgentId = 'agent-uuid-456';

    beforeEach(() => {
      mockSupabase.eq.mockResolvedValue({
        data: null,
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });
    });

    it('should update agent heartbeat and activity timestamps', async () => {
      await service.updateHeartbeat(mockAgentId);

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_agents');
      expect(mockSupabase.update).toHaveBeenCalledWith(
        expect.objectContaining({
          last_heartbeat: expect.any(String),
          last_activity_at: expect.any(String),
        })
      );
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', mockAgentId);
    });

    it('should create heartbeat metric', async () => {
      await service.updateHeartbeat(mockAgentId);

      const metricInsertCall = (mockSupabase.insert as jest.Mock).mock.calls.find(
        (call) => call[0].metric_type === 'heartbeat'
      );

      expect(metricInsertCall).toBeDefined();
      expect(metricInsertCall[0]).toMatchObject({
        agent_id: mockAgentId,
        metric_type: 'heartbeat',
        value: 1,
        unit: 'count',
      });
    });

    it('should handle update errors gracefully', async () => {
      mockSupabase.eq.mockResolvedValue({
        data: null,
        error: { message: 'Agent not found' } as any,
        count: null,
        status: 404,
        statusText: 'Not Found',
      });

      await expect(service.updateHeartbeat(mockAgentId)).resolves.not.toThrow();
    });
  });

  describe('simulateTaskExecution', () => {
    const mockAgentId = 'agent-uuid-789';
    const mockTaskId = 'task-uuid-101';

    beforeEach(() => {
      // Mock the sleep function to make tests instant
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it('should execute task simulation successfully', async () => {
      // Mock agent query
      mockSupabase.single
        .mockResolvedValueOnce({
          data: { role: 'researcher', tasks_failed: 2 },
          error: null,
        })
        .mockResolvedValueOnce({
          data: { tokens_consumed: 1000, tasks_completed: 5, cost_usd: 0.001 },
          error: null,
        });

      mockSupabase.eq.mockResolvedValue({
        data: null,
        error: null,
      });

      // Force success
      jest.spyOn(Math, 'random').mockReturnValue(0.99);

      const promise = service.simulateTaskExecution(mockAgentId, mockTaskId);

      // Fast-forward timers
      jest.runAllTimers();

      await promise;

      // Verify basic operations completed
      expect(mockSupabase.from).toHaveBeenCalled();
    });

    it('should handle agent fetch error', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: null,
        error: { message: 'Agent not found' } as any,
        count: null,
        status: 404,
        statusText: 'Not Found',
      });

      await expect(
        service.simulateTaskExecution(mockAgentId, mockTaskId)
      ).resolves.not.toThrow();
    });
  });

  describe('killAgent', () => {
    const mockAgentId = 'agent-uuid-kill';

    beforeEach(() => {
      mockSupabase.eq.mockResolvedValue({
        data: null,
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });
    });

    it('should set agent status to offline and clear current task', async () => {
      await service.killAgent(mockAgentId);

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_agents');
      expect(mockSupabase.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'offline',
          current_task_id: null,
          last_activity_at: expect.any(String),
        })
      );
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', mockAgentId);
    });

    it('should create agent_killed event', async () => {
      await service.killAgent(mockAgentId);

      const eventInsert = (mockSupabase.insert as jest.Mock).mock.calls.find(
        (call) => call[0].event_type === 'agent_killed'
      );

      expect(eventInsert).toBeDefined();
      expect(eventInsert[0]).toMatchObject({
        agent_id: mockAgentId,
        event_type: 'agent_killed',
        category: 'warn',
        severity: 'warning',
        actor: 'system',
      });
    });

    it('should create agent_killed metric', async () => {
      await service.killAgent(mockAgentId);

      const metricInsert = (mockSupabase.insert as jest.Mock).mock.calls.find(
        (call) => call[0].metric_type === 'agent_killed'
      );

      expect(metricInsert).toBeDefined();
      expect(metricInsert[0]).toMatchObject({
        agent_id: mockAgentId,
        metric_type: 'agent_killed',
        value: 1,
        unit: 'count',
      });
    });

    it('should handle kill errors gracefully', async () => {
      mockSupabase.eq.mockResolvedValue({
        data: null,
        error: { message: 'Update failed' } as any,
        count: null,
        status: 500,
        statusText: 'Error',
      });

      await expect(service.killAgent(mockAgentId)).resolves.not.toThrow();
    });
  });
});
