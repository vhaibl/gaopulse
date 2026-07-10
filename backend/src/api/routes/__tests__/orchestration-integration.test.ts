import request from 'supertest';
import app from '../../../index';
import { getServiceClient } from '../../../config/db';

jest.mock('uuid', () => ({
  v4: jest.fn(() => 'mock-uuid'),
  __esModule: true,
}));

const supabase = getServiceClient();

describe('Orchestration API Integration Tests', () => {
  let testAgentId: string;
  let testTaskId: string;

  beforeAll(async () => {
    // Create test agent
    const { data: agent } = await supabase
      .from('orchestration_agents')
      .insert({
        role: 'researcher',
        status: 'idle',
        model: 'claude-fable-5',
        tokens_consumed: 0,
        cost_usd: 0,
        tasks_completed: 0,
        tasks_failed: 0,
      })
      .select()
      .single();

    testAgentId = agent?.id || '';

    // Create test task
    const { data: task } = await supabase
      .from('orchestration_tasks')
      .insert({
        title: 'Test Task',
        description: 'Test task for integration testing',
        kind: 'task',
        status: 'pending',
        priority: 5,
      })
      .select()
      .single();

    testTaskId = task?.id || '';
  });

  afterAll(async () => {
    // Cleanup
    if (testAgentId) {
      await supabase.from('orchestration_agents').delete().eq('id', testAgentId);
    }
    if (testTaskId) {
      await supabase.from('orchestration_tasks').delete().eq('id', testTaskId);
    }
  });

  describe('GET /api/orchestration/agents', () => {
    it('should return list of agents', async () => {
      const response = await request(app)
        .get('/api/orchestration/agents')
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body).toHaveProperty('pagination');
    });

    it('should filter agents by role', async () => {
      const response = await request(app)
        .get('/api/orchestration/agents?role=researcher')
        .expect(200);

      expect(response.body.data.every((a: any) => a.role === 'researcher')).toBe(true);
    });
  });

  describe('GET /api/orchestration/agents/:id', () => {
    it('should return agent by id', async () => {
      const response = await request(app)
        .get(`/api/orchestration/agents/${testAgentId}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', testAgentId);
      expect(response.body).toHaveProperty('role', 'researcher');
    });

    it('should return 404 for non-existent agent', async () => {
      await request(app)
        .get('/api/orchestration/agents/00000000-0000-0000-0000-000000000000')
        .expect(404);
    });
  });

  describe('POST /api/orchestration/agents', () => {
    it('should spawn new agent', async () => {
      const response = await request(app)
        .post('/api/orchestration/agents')
        .send({ role: 'planner' })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('role', 'planner');
      expect(response.body).toHaveProperty('status', 'idle');

      // Cleanup
      await supabase.from('orchestration_agents').delete().eq('id', response.body.id);
    });

    it('should reject invalid role', async () => {
      await request(app)
        .post('/api/orchestration/agents')
        .send({ role: 'invalid_role' })
        .expect(400);
    });
  });

  describe('GET /api/orchestration/tasks', () => {
    it('should return list of tasks', async () => {
      const response = await request(app)
        .get('/api/orchestration/tasks')
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should filter tasks by status', async () => {
      const response = await request(app)
        .get('/api/orchestration/tasks?status=pending')
        .expect(200);

      expect(response.body.data.every((t: any) => t.status === 'pending')).toBe(true);
    });
  });

  describe('POST /api/orchestration/tasks', () => {
    it('should create single task', async () => {
      const response = await request(app)
        .post('/api/orchestration/tasks')
        .send({
          mode: 'single',
          title: 'New Test Task',
          description: 'Task created by integration test',
          kind: 'task',
          priority: 3,
        })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('title', 'New Test Task');

      // Cleanup
      await supabase.from('orchestration_tasks').delete().eq('id', response.body.id);
    });

    it('should reject task without title', async () => {
      await request(app)
        .post('/api/orchestration/tasks')
        .send({
          mode: 'single',
          description: 'No title',
        })
        .expect(400);
    });
  });

  describe('GET /api/orchestration/events', () => {
    it('should return list of events', async () => {
      const response = await request(app)
        .get('/api/orchestration/events')
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should filter events by category', async () => {
      const response = await request(app)
        .get('/api/orchestration/events?category=info')
        .expect(200);

      expect(response.body.data.every((e: any) => e.category === 'info')).toBe(true);
    });
  });

  describe('GET /api/orchestration/metrics', () => {
    it('should return metrics list', async () => {
      const response = await request(app)
        .get('/api/orchestration/metrics')
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('GET /api/orchestration/metrics/summary', () => {
    it('should return aggregated metrics', async () => {
      const response = await request(app)
        .get('/api/orchestration/metrics/summary')
        .expect(200);

      expect(response.body).toHaveProperty('totalTokens');
      expect(response.body).toHaveProperty('totalCost');
      expect(response.body).toHaveProperty('tasksByStatus');
      expect(typeof response.body.totalCost).toBe('number');
    });
  });

  describe('GET /api/orchestration/metrics/aggregate', () => {
    it('should return aggregated chart data', async () => {
      const response = await request(app)
        .get('/api/orchestration/metrics/aggregate?period=7d')
        .expect(200);

      expect(response.body).toHaveProperty('burndown');
      expect(response.body).toHaveProperty('tokenUsage');
      expect(response.body).toHaveProperty('costDistribution');
      expect(response.body).toHaveProperty('velocity');
      expect(response.body).toHaveProperty('utilization');
      expect(response.body).toHaveProperty('summary');
      expect(Array.isArray(response.body.burndown)).toBe(true);
      expect(Array.isArray(response.body.tokenUsage)).toBe(true);
      expect(Array.isArray(response.body.costDistribution)).toBe(true);
      expect(response.body.summary).toHaveProperty('totalAgents');
      expect(response.body.summary).toHaveProperty('totalTasks');
      expect(response.body.summary).toHaveProperty('totalCost');
      expect(response.body.summary).toHaveProperty('totalTokens');
    });

    it('should support 24h period', async () => {
      const response = await request(app)
        .get('/api/orchestration/metrics/aggregate?period=24h')
        .expect(200);

      expect(Array.isArray(response.body.burndown)).toBe(true);
      expect(response.body.burndown.length).toBeGreaterThan(0);
    });
  });
});

