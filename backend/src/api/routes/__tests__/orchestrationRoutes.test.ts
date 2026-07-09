import request from 'supertest';
import express from 'express';
import orchestrationRoutes from '../orchestrationRoutes';
import { agentSimulator } from '../../../services/agentSimulator.service';
import { mockTaskGenerator } from '../../../services/mockTaskGenerator.service';

// Mock authentication middleware
jest.mock('../../../middleware/auth', () => ({
  authenticateToken: (req: any, res: any, next: any) => {
    // Mock authenticated user
    req.supabase = mockSupabase;
    next();
  },
}));

// Mock services
jest.mock('../../../services/agentSimulator.service');
jest.mock('../../../services/mockTaskGenerator.service');

// Create mock Supabase client with proper chaining
const createMockQueryBuilder = (resolvedValue: any) => {
  const mock: any = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    lte: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest.fn(),
    single: jest.fn(),
  };

  // Range and single return the resolved value
  mock.range.mockResolvedValue(resolvedValue);
  mock.single.mockResolvedValue(resolvedValue);

  return mock;
};

const mockSupabase: any = {
  from: jest.fn(),
};

// Setup from to return a new query builder each time
mockSupabase.from.mockImplementation(() => {
  return createMockQueryBuilder({ data: [], error: null, count: 0 });
});

// Create Express app for testing
const app = express();
app.use(express.json());
app.use('/api/orchestration', orchestrationRoutes);

describe('Orchestration Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mockSupabase.from to return fresh query builders
    mockSupabase.from.mockImplementation(() => {
      return createMockQueryBuilder({ data: [], error: null, count: 0 });
    });
  });

  // ============================================================================
  // AGENTS ROUTES
  // ============================================================================

  describe('GET /api/orchestration/agents', () => {
    it('should list all agents with pagination', async () => {
      const mockAgents = [
        { id: 'agent-1', role: 'researcher', status: 'idle', created_at: '2024-01-01' },
        { id: 'agent-2', role: 'architect', status: 'running', created_at: '2024-01-02' },
      ];

      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: mockAgents,
          error: null,
          count: 2,
        })
      );

      const response = await request(app)
        .get('/api/orchestration/agents')
        .expect(200);

      expect(response.body).toMatchObject({
        data: mockAgents,
        pagination: {
          page: 1,
          limit: 20,
          total: 2,
          totalPages: 1,
        },
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_agents');
    });

    it('should filter agents by role', async () => {
      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: [],
          error: null,
          count: 0,
        })
      );

      await request(app)
        .get('/api/orchestration/agents?role=researcher')
        .expect(200);

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_agents');
    });

    it('should filter agents by status', async () => {
      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: [],
          error: null,
          count: 0,
        })
      );

      await request(app)
        .get('/api/orchestration/agents?status=running')
        .expect(200);

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_agents');
    });

    it('should handle custom pagination parameters', async () => {
      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: [],
          error: null,
          count: 100,
        })
      );

      await request(app)
        .get('/api/orchestration/agents?page=3&limit=10')
        .expect(200);
    });

    it('should handle database errors', async () => {
      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: null,
          error: { message: 'Database error' },
          count: null,
        })
      );

      const response = await request(app)
        .get('/api/orchestration/agents')
        .expect(500);

      expect(response.body).toMatchObject({
        error: 'Failed to fetch agents',
      });
    });
  });

  describe('GET /api/orchestration/agents/:id', () => {
    it('should return agent by ID', async () => {
      const mockAgent = {
        id: 'agent-123',
        role: 'implementor',
        status: 'idle',
        tokens_consumed: 5000,
      };

      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: mockAgent,
          error: null,
        })
      );

      const response = await request(app)
        .get('/api/orchestration/agents/agent-123')
        .expect(200);

      expect(response.body).toMatchObject(mockAgent);
      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_agents');
    });

    it('should return 404 for non-existent agent', async () => {
      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: null,
          error: { message: 'Not found' },
        })
      );

      const response = await request(app)
        .get('/api/orchestration/agents/nonexistent')
        .expect(404);

      expect(response.body).toMatchObject({ error: 'Agent not found' });
    });
  });

  describe('POST /api/orchestration/agents', () => {
    it('should spawn a new agent successfully', async () => {
      const mockAgentId = 'agent-new-123';
      const mockAgent = {
        id: mockAgentId,
        role: 'researcher',
        status: 'idle',
        tokens_consumed: 0,
      };

      (agentSimulator.spawnAgent as jest.Mock).mockResolvedValue(mockAgentId);

      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: mockAgent,
          error: null,
        })
      );

      const response = await request(app)
        .post('/api/orchestration/agents')
        .send({ role: 'researcher', metadata: { test: 'data' } })
        .expect(201);

      expect(response.body).toMatchObject(mockAgent);
      expect(agentSimulator.spawnAgent).toHaveBeenCalledWith('researcher', { test: 'data' });
    });

    it('should return 400 if role is missing', async () => {
      const response = await request(app)
        .post('/api/orchestration/agents')
        .send({})
        .expect(400);

      expect(response.body).toMatchObject({ error: 'Role is required' });
    });

    it('should return 400 for invalid role', async () => {
      const response = await request(app)
        .post('/api/orchestration/agents')
        .send({ role: 'invalid_role' })
        .expect(400);

      expect(response.body.error).toBe('Invalid role');
    });

    it('should accept all valid roles', async () => {
      const validRoles = [
        'researcher',
        'architect',
        'planner',
        'implementor',
        'reviewer',
        'task_manager',
        'account_manager',
      ];

      for (const role of validRoles) {
        (agentSimulator.spawnAgent as jest.Mock).mockResolvedValue('agent-id');

        mockSupabase.from.mockReturnValueOnce(
          createMockQueryBuilder({
            data: { id: 'agent-id', role },
            error: null,
          })
        );

        await request(app)
          .post('/api/orchestration/agents')
          .send({ role })
          .expect(201);
      }
    });

    it('should return 500 if agent spawn fails', async () => {
      (agentSimulator.spawnAgent as jest.Mock).mockResolvedValue(null);

      const response = await request(app)
        .post('/api/orchestration/agents')
        .send({ role: 'researcher' })
        .expect(500);

      expect(response.body).toMatchObject({ error: 'Failed to spawn agent' });
    });
  });

  describe('PUT /api/orchestration/agents/:id/heartbeat', () => {
    it('should update agent heartbeat', async () => {
      (agentSimulator.updateHeartbeat as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .put('/api/orchestration/agents/agent-123/heartbeat')
        .expect(200);

      expect(response.body).toMatchObject({
        message: 'Heartbeat updated',
        agentId: 'agent-123',
      });
      expect(agentSimulator.updateHeartbeat).toHaveBeenCalledWith('agent-123');
    });
  });

  describe('DELETE /api/orchestration/agents/:id', () => {
    it('should kill an agent', async () => {
      (agentSimulator.killAgent as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .delete('/api/orchestration/agents/agent-456')
        .expect(200);

      expect(response.body).toMatchObject({
        message: 'Agent killed',
        agentId: 'agent-456',
      });
      expect(agentSimulator.killAgent).toHaveBeenCalledWith('agent-456');
    });
  });

  describe('POST /api/orchestration/agents/:id/execute/:taskId', () => {
    it('should start task execution', async () => {
      mockSupabase.from
        .mockReturnValueOnce(
          createMockQueryBuilder({
            data: { id: 'agent-123' },
            error: null,
          })
        )
        .mockReturnValueOnce(
          createMockQueryBuilder({
            data: { id: 'task-456' },
            error: null,
          })
        );

      (agentSimulator.simulateTaskExecution as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/api/orchestration/agents/agent-123/execute/task-456')
        .expect(200);

      expect(response.body).toMatchObject({
        message: 'Task execution started',
        agentId: 'agent-123',
        taskId: 'task-456',
      });
      expect(agentSimulator.simulateTaskExecution).toHaveBeenCalledWith('agent-123', 'task-456');
    });

    it('should return 404 if agent not found', async () => {
      mockSupabase.from.mockReturnValueOnce(
        createMockQueryBuilder({
          data: null,
          error: { message: 'Not found' },
        })
      );

      const response = await request(app)
        .post('/api/orchestration/agents/nonexistent/execute/task-456')
        .expect(404);

      expect(response.body).toMatchObject({ error: 'Agent not found' });
    });

    it('should return 404 if task not found', async () => {
      mockSupabase.from
        .mockReturnValueOnce(
          createMockQueryBuilder({
            data: { id: 'agent-123' },
            error: null,
          })
        )
        .mockReturnValueOnce(
          createMockQueryBuilder({
            data: null,
            error: { message: 'Not found' },
          })
        );

      const response = await request(app)
        .post('/api/orchestration/agents/agent-123/execute/nonexistent')
        .expect(404);

      expect(response.body).toMatchObject({ error: 'Task not found' });
    });
  });

  // ============================================================================
  // TASKS ROUTES
  // ============================================================================

  describe('GET /api/orchestration/tasks', () => {
    it('should list all tasks with pagination', async () => {
      const mockTasks = [
        { id: 'task-1', title: 'Task 1', status: 'pending', kind: 'task' },
        { id: 'task-2', title: 'Task 2', status: 'in_progress', kind: 'epic' },
      ];

      mockSupabase.range.mockResolvedValue({
        data: mockTasks,
        error: null,
        count: 2,
      });

      const response = await request(app)
        .get('/api/orchestration/tasks')
        .expect(200);

      expect(response.body).toMatchObject({
        data: mockTasks,
        pagination: {
          page: 1,
          limit: 20,
          total: 2,
          totalPages: 1,
        },
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_tasks');
    });

    it('should filter tasks by status', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/tasks?status=completed')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('status', 'completed');
    });

    it('should filter tasks by kind', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/tasks?kind=epic')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('kind', 'epic');
    });

    it('should filter tasks by assigned agent', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/tasks?assigned_agent_id=agent-123')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('assigned_agent_id', 'agent-123');
    });

    it('should support full-text search', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/tasks?search=authentication')
        .expect(200);

      expect(mockSupabase.or).toHaveBeenCalledWith('title.ilike.%authentication%,description.ilike.%authentication%');
    });

    it('should handle database errors', async () => {
      mockSupabase.range.mockResolvedValue({
        data: null,
        error: { message: 'Database error' },
        count: null,
      });

      const response = await request(app)
        .get('/api/orchestration/tasks')
        .expect(500);

      expect(response.body.error).toBe('Failed to fetch tasks');
    });
  });

  describe('GET /api/orchestration/tasks/:id', () => {
    it('should return task by ID', async () => {
      const mockTask = {
        id: 'task-789',
        title: 'Implement feature',
        status: 'in_progress',
        kind: 'task',
      };

      mockSupabase.single.mockResolvedValue({
        data: mockTask,
        error: null,
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/task-789')
        .expect(200);

      expect(response.body).toMatchObject(mockTask);
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'task-789');
    });

    it('should return 404 for non-existent task', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Not found' },
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/nonexistent')
        .expect(404);

      expect(response.body).toMatchObject({ error: 'Task not found' });
    });
  });

  describe('POST /api/orchestration/tasks', () => {
    it('should create a single task', async () => {
      const mockTask = {
        id: 'task-new',
        title: 'New task',
        description: 'Task description',
        kind: 'task',
        status: 'pending',
      };

      mockSupabase.single.mockResolvedValue({
        data: mockTask,
        error: null,
      });

      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({
          mode: 'single',
          title: 'New task',
          description: 'Task description',
        })
        .expect(201);

      expect(response.body).toMatchObject(mockTask);
      expect(mockSupabase.insert).toHaveBeenCalled();
    });

    it('should return 400 if title or description is missing', async () => {
      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({ mode: 'single' })
        .expect(400);

      expect(response.body).toMatchObject({ error: 'Title and description are required' });
    });

    it('should generate batch tasks', async () => {
      const mockTasks = [
        { id: 'task-1', title: 'Task 1' },
        { id: 'task-2', title: 'Task 2' },
      ];

      (mockTaskGenerator.generateTaskData as jest.Mock).mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({ mode: 'batch', count: 2 })
        .expect(201);

      expect(response.body).toMatchObject({
        message: 'Generated 2 tasks',
        tasks: mockTasks,
      });
      expect(mockTaskGenerator.generateTaskData).toHaveBeenCalledWith(2);
    });

    it('should return 400 for invalid batch count', async () => {
      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({ mode: 'batch', count: 150 })
        .expect(400);

      expect(response.body).toMatchObject({ error: 'Count must be between 1 and 100' });
    });

    it('should generate task tree', async () => {
      const mockTasks = [
        { id: 'epic-1', title: 'Epic', kind: 'epic' },
        { id: 'task-1', title: 'Task', kind: 'task', parent_task_id: 'epic-1' },
      ];

      (mockTaskGenerator.generateTaskTree as jest.Mock).mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({ mode: 'tree', depth: 2, branchingFactor: 3 })
        .expect(201);

      expect(response.body).toMatchObject({
        message: 'Generated task tree with 2 tasks',
        tasks: mockTasks,
      });
      expect(mockTaskGenerator.generateTaskTree).toHaveBeenCalledWith(2, 3);
    });

    it('should return 400 for invalid tree depth', async () => {
      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({ mode: 'tree', depth: 10 })
        .expect(400);

      expect(response.body).toMatchObject({ error: 'Depth must be between 0 and 5' });
    });

    it('should return 400 for invalid branching factor', async () => {
      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({ mode: 'tree', depth: 2, branchingFactor: 10 })
        .expect(400);

      expect(response.body).toMatchObject({ error: 'Branching factor must be between 1 and 5' });
    });

    it('should return 400 for invalid mode', async () => {
      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({ mode: 'invalid' })
        .expect(400);

      expect(response.body).toMatchObject({ error: 'Invalid mode. Must be single, batch, or tree' });
    });
  });

  describe('PUT /api/orchestration/tasks/:id', () => {
    it('should update a task', async () => {
      const updatedTask = {
        id: 'task-update',
        title: 'Updated task',
        status: 'completed',
        progress_percent: 100,
      };

      mockSupabase.single.mockResolvedValue({
        data: updatedTask,
        error: null,
      });

      const response = await request(app)
        .put('/api/orchestration/tasks/task-update')
        .send({ status: 'completed', progress_percent: 100 })
        .expect(200);

      expect(response.body).toMatchObject(updatedTask);
      expect(mockSupabase.update).toHaveBeenCalled();
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'task-update');
    });

    it('should return 400 if no valid fields to update', async () => {
      const response = await request(app)
        .put('/api/orchestration/tasks/task-123')
        .send({ id: 'cannot-change', created_at: 'cannot-change' })
        .expect(400);

      expect(response.body).toMatchObject({ error: 'No valid fields to update' });
    });

    it('should return 404 if task not found', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: null,
      });

      const response = await request(app)
        .put('/api/orchestration/tasks/nonexistent')
        .send({ status: 'completed' })
        .expect(404);

      expect(response.body).toMatchObject({ error: 'Task not found' });
    });

    it('should handle database errors', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Update failed' },
      });

      const response = await request(app)
        .put('/api/orchestration/tasks/task-123')
        .send({ status: 'completed' })
        .expect(500);

      expect(response.body.error).toBe('Failed to update task');
    });
  });

  describe('DELETE /api/orchestration/tasks/:id', () => {
    it('should delete a task', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [],
        error: null,
      });

      mockSupabase.eq.mockResolvedValue({
        data: null,
        error: null,
      });

      const response = await request(app)
        .delete('/api/orchestration/tasks/task-delete')
        .expect(200);

      expect(response.body).toMatchObject({
        message: 'Task deleted',
        taskId: 'task-delete',
      });
      expect(mockSupabase.delete).toHaveBeenCalled();
    });

    it('should return 400 if task has subtasks', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [{ id: 'subtask-1' }, { id: 'subtask-2' }],
        error: null,
      });

      const response = await request(app)
        .delete('/api/orchestration/tasks/task-with-subtasks')
        .expect(400);

      expect(response.body.error).toBe('Cannot delete task with subtasks');
      expect(response.body.message).toContain('2 subtask(s)');
    });

    it('should handle database errors', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [],
        error: null,
      });

      mockSupabase.eq.mockResolvedValue({
        data: null,
        error: { message: 'Delete failed' },
      });

      const response = await request(app)
        .delete('/api/orchestration/tasks/task-123')
        .expect(500);

      expect(response.body.error).toBe('Failed to delete task');
    });
  });

  describe('GET /api/orchestration/tasks/:id/subtasks', () => {
    it('should return subtasks of a task', async () => {
      const mockSubtasks = [
        { id: 'subtask-1', parent_task_id: 'task-parent', title: 'Subtask 1' },
        { id: 'subtask-2', parent_task_id: 'task-parent', title: 'Subtask 2' },
      ];

      mockSupabase.order.mockResolvedValue({
        data: mockSubtasks,
        error: null,
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/task-parent/subtasks')
        .expect(200);

      expect(response.body).toEqual(mockSubtasks);
      expect(mockSupabase.eq).toHaveBeenCalledWith('parent_task_id', 'task-parent');
      expect(mockSupabase.order).toHaveBeenCalledWith('created_at', { ascending: true });
    });

    it('should return empty array if no subtasks', async () => {
      mockSupabase.order.mockResolvedValue({
        data: [],
        error: null,
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/task-no-children/subtasks')
        .expect(200);

      expect(response.body).toEqual([]);
    });

    it('should handle database errors', async () => {
      mockSupabase.order.mockResolvedValue({
        data: null,
        error: { message: 'Query failed' },
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/task-123/subtasks')
        .expect(500);

      expect(response.body.error).toBe('Failed to fetch subtasks');
    });
  });

  describe('GET /api/orchestration/tasks/:id/dependencies', () => {
    it('should return task dependencies with full details', async () => {
      const mockTask = {
        dependencies: ['dep-1', 'dep-2'],
      };

      const mockDepTasks = [
        { id: 'dep-1', title: 'Dependency 1', status: 'completed' },
        { id: 'dep-2', title: 'Dependency 2', status: 'in_progress' },
      ];

      mockSupabase.single.mockResolvedValue({
        data: mockTask,
        error: null,
      });

      mockSupabase.in.mockResolvedValue({
        data: mockDepTasks,
        error: null,
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/task-123/dependencies')
        .expect(200);

      expect(response.body).toEqual(mockDepTasks);
      expect(mockSupabase.in).toHaveBeenCalledWith('id', ['dep-1', 'dep-2']);
    });

    it('should return empty array if task has no dependencies', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { dependencies: [] },
        error: null,
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/task-no-deps/dependencies')
        .expect(200);

      expect(response.body).toEqual([]);
    });

    it('should return 404 if task not found', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Not found' },
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/nonexistent/dependencies')
        .expect(404);

      expect(response.body).toMatchObject({ error: 'Task not found' });
    });

    it('should handle database errors when fetching dependencies', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { dependencies: ['dep-1'] },
        error: null,
      });

      mockSupabase.in.mockResolvedValue({
        data: null,
        error: { message: 'Query failed' },
      });

      const response = await request(app)
        .get('/api/orchestration/tasks/task-123/dependencies')
        .expect(500);

      expect(response.body.error).toBe('Failed to fetch dependencies');
    });
  });

  // ============================================================================
  // METRICS ROUTES
  // ============================================================================

  describe('GET /api/orchestration/metrics', () => {
    it('should query metrics with pagination', async () => {
      const mockMetrics = [
        { id: 'metric-1', metric_type: 'token_usage', value: 1000 },
        { id: 'metric-2', metric_type: 'duration', value: 120 },
      ];

      mockSupabase.range.mockResolvedValue({
        data: mockMetrics,
        error: null,
        count: 2,
      });

      const response = await request(app)
        .get('/api/orchestration/metrics')
        .expect(200);

      expect(response.body).toMatchObject({
        data: mockMetrics,
        pagination: {
          page: 1,
          limit: 20,
          total: 2,
        },
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_metrics');
      expect(mockSupabase.order).toHaveBeenCalledWith('recorded_at', { ascending: false });
    });

    it('should filter metrics by agent_id', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/metrics?agent_id=agent-123')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('agent_id', 'agent-123');
    });

    it('should filter metrics by task_id', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/metrics?task_id=task-456')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('task_id', 'task-456');
    });

    it('should filter metrics by metric_type', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/metrics?metric_type=token_usage')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('metric_type', 'token_usage');
    });

    it('should filter metrics by time range', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/metrics?start_time=2024-01-01T00:00:00Z&end_time=2024-01-31T23:59:59Z')
        .expect(200);

      expect(mockSupabase.gte).toHaveBeenCalledWith('recorded_at', '2024-01-01T00:00:00Z');
      expect(mockSupabase.lte).toHaveBeenCalledWith('recorded_at', '2024-01-31T23:59:59Z');
    });

    it('should handle database errors', async () => {
      mockSupabase.range.mockResolvedValue({
        data: null,
        error: { message: 'Database error' },
        count: null,
      });

      const response = await request(app)
        .get('/api/orchestration/metrics')
        .expect(500);

      expect(response.body.error).toBe('Failed to fetch metrics');
    });
  });

  describe('GET /api/orchestration/metrics/summary', () => {
    it('should return aggregated metrics summary', async () => {
      const mockAgents = [
        { tokens_consumed: 5000, cost_usd: 0.005, tasks_completed: 10, tasks_failed: 1 },
        { tokens_consumed: 3000, cost_usd: 0.003, tasks_completed: 8, tasks_failed: 0 },
      ];

      const mockTasks = [
        { status: 'completed' },
        { status: 'completed' },
        { status: 'in_progress' },
        { status: 'pending' },
      ];

      mockSupabase.select
        .mockResolvedValueOnce({
          data: mockAgents,
          error: null,
        })
        .mockResolvedValueOnce({
          data: mockTasks,
          error: null,
        });

      const response = await request(app)
        .get('/api/orchestration/metrics/summary')
        .expect(200);

      expect(response.body).toMatchObject({
        totalTokens: 8000,
        totalCost: 0.008,
        totalTasksCompleted: 18,
        totalTasksFailed: 1,
        tasksByStatus: {
          completed: 2,
          in_progress: 1,
          pending: 1,
        },
      });
    });

    it('should filter summary by agent_id', async () => {
      mockSupabase.select
        .mockResolvedValueOnce({
          data: [],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [],
          error: null,
        });

      await request(app)
        .get('/api/orchestration/metrics/summary?agent_id=agent-123')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'agent-123');
    });

    it('should filter summary by time range', async () => {
      mockSupabase.select
        .mockResolvedValueOnce({
          data: [],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [],
          error: null,
        });

      await request(app)
        .get('/api/orchestration/metrics/summary?start_time=2024-01-01T00:00:00Z')
        .expect(200);

      expect(mockSupabase.gte).toHaveBeenCalledWith('created_at', '2024-01-01T00:00:00Z');
    });

    it('should handle empty data gracefully', async () => {
      mockSupabase.select
        .mockResolvedValueOnce({
          data: [],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [],
          error: null,
        });

      const response = await request(app)
        .get('/api/orchestration/metrics/summary')
        .expect(200);

      expect(response.body).toMatchObject({
        totalTokens: 0,
        totalCost: 0,
        totalTasksCompleted: 0,
        totalTasksFailed: 0,
        tasksByStatus: {},
      });
    });

    it('should handle database errors', async () => {
      mockSupabase.select.mockResolvedValue({
        data: null,
        error: { message: 'Database error' },
      });

      const response = await request(app)
        .get('/api/orchestration/metrics/summary')
        .expect(500);

      expect(response.body.error).toBe('Failed to fetch agent metrics');
    });
  });

  // ============================================================================
  // EVENTS ROUTES
  // ============================================================================

  describe('GET /api/orchestration/events', () => {
    it('should list events with pagination', async () => {
      const mockEvents = [
        { id: 'event-1', event_type: 'agent_spawned', category: 'good', severity: 'info' },
        { id: 'event-2', event_type: 'task_completed', category: 'good', severity: 'info' },
      ];

      mockSupabase.range.mockResolvedValue({
        data: mockEvents,
        error: null,
        count: 2,
      });

      const response = await request(app)
        .get('/api/orchestration/events')
        .expect(200);

      expect(response.body).toMatchObject({
        data: mockEvents,
        pagination: {
          page: 1,
          limit: 20,
          total: 2,
        },
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('orchestration_events');
      expect(mockSupabase.order).toHaveBeenCalledWith('event_time', { ascending: false });
    });

    it('should filter events by event_type', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/events?event_type=task_failed')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('event_type', 'task_failed');
    });

    it('should filter events by agent_id', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/events?agent_id=agent-789')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('agent_id', 'agent-789');
    });

    it('should filter events by task_id', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/events?task_id=task-101')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('task_id', 'task-101');
    });

    it('should filter events by category', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/events?category=bad')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('category', 'bad');
    });

    it('should filter events by time range', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/events?start_time=2024-01-01T00:00:00Z&end_time=2024-01-31T23:59:59Z')
        .expect(200);

      expect(mockSupabase.gte).toHaveBeenCalledWith('event_time', '2024-01-01T00:00:00Z');
      expect(mockSupabase.lte).toHaveBeenCalledWith('event_time', '2024-01-31T23:59:59Z');
    });

    it('should support multiple filters simultaneously', async () => {
      mockSupabase.range.mockResolvedValue({
        data: [],
        error: null,
        count: 0,
      });

      await request(app)
        .get('/api/orchestration/events?agent_id=agent-123&category=bad&event_type=task_failed')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('agent_id', 'agent-123');
      expect(mockSupabase.eq).toHaveBeenCalledWith('category', 'bad');
      expect(mockSupabase.eq).toHaveBeenCalledWith('event_type', 'task_failed');
    });

    it('should handle database errors', async () => {
      mockSupabase.range.mockResolvedValue({
        data: null,
        error: { message: 'Database error' },
        count: null,
      });

      const response = await request(app)
        .get('/api/orchestration/events')
        .expect(500);

      expect(response.body.error).toBe('Failed to fetch events');
    });
  });
});
