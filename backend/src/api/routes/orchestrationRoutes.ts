import { Router, Request, Response } from 'express';
import { agentSimulator } from '../../services/agentSimulator.service';
import { mockTaskGenerator } from '../../services/mockTaskGenerator.service';
import { getServiceClient } from '../../config/db';

const router = Router();
const supabase = getServiceClient();

/**
 * Helper: Parse pagination parameters
 */
function getPagination(req: Request): { page: number; limit: number; offset: number } {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

/**
 * Helper: Parse time range filters
 */
function getTimeRange(req: Request): { start?: string; end?: string } {
  const start = req.query.start_time as string;
  const end = req.query.end_time as string;
  return { start, end };
}

/**
 * Helper: Async handler wrapper to catch errors
 */
const asyncHandler = (fn: (req: Request, res: Response) => Promise<void>) => {
  return (req: Request, res: Response) => {
    Promise.resolve(fn(req, res)).catch((error) => {
      console.error('Route handler error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error.message || 'An unexpected error occurred',
      });
    });
  };
};

// =============================================================================
// AGENTS ROUTES
// =============================================================================

/**
 * @route   GET /api/orchestration/agents
 * @desc    List all agents with optional filters
 * @query   role - Filter by agent role
 * @query   status - Filter by agent status
 * @query   page - Page number (default: 1)
 * @query   limit - Items per page (default: 20, max: 100)
 * @access  Protected
 */
router.get('/agents',  asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { role, status } = req.query;

  let query = supabase
    .from('orchestration_agents')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (role) {
    query = query.eq('role', role);
  }

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error, count } = await query;

  if (error) {
    res.status(500).json({ error: 'Failed to fetch agents', details: error.message });
    return;
  }

  res.json({
    data,
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
}));

/**
 * @route   GET /api/orchestration/agents/:id
 * @desc    Get agent details by ID
 * @access  Protected
 */
router.get('/agents/:id',  asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  const { data, error } = await supabase
    .from('orchestration_agents')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    res.status(404).json({ error: 'Agent not found' });
    return;
  }

  res.json(data);
}));

/**
 * @route   POST /api/orchestration/agents
 * @desc    Spawn a new agent
 * @body    role - Agent role (required)
 * @body    metadata - Optional metadata object
 * @access  Protected
 */
router.post('/agents',  asyncHandler(async (req: Request, res: Response) => {
  const { role, metadata } = req.body;

  if (!role) {
    res.status(400).json({ error: 'Role is required' });
    return;
  }

  const validRoles = ['researcher', 'architect', 'planner', 'implementor', 'reviewer', 'task_manager', 'account_manager'];
  if (!validRoles.includes(role)) {
    res.status(400).json({
      error: 'Invalid role',
      message: `Role must be one of: ${validRoles.join(', ')}`,
    });
    return;
  }

  const agentId = await agentSimulator.spawnAgent(role, metadata);

  if (!agentId) {
    res.status(500).json({ error: 'Failed to spawn agent' });
    return;
  }

  // Fetch created agent
  const { data: agent } = await supabase
    .from('orchestration_agents')
    .select('*')
    .eq('id', agentId)
    .single();

  res.status(201).json(agent);
}));

/**
 * @route   PUT /api/orchestration/agents/:id/heartbeat
 * @desc    Update agent heartbeat timestamp
 * @access  Protected
 */
router.put('/agents/:id/heartbeat',  asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;

  await agentSimulator.updateHeartbeat(id);

  res.json({ message: 'Heartbeat updated', agentId: id });
}));

/**
 * @route   DELETE /api/orchestration/agents/:id
 * @desc    Kill an agent (set status to offline)
 * @access  Protected
 */
router.delete('/agents/:id',  asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;

  await agentSimulator.killAgent(id);

  res.json({ message: 'Agent killed', agentId: id });
}));

/**
 * @route   POST /api/orchestration/agents/:id/execute/:taskId
 * @desc    Simulate task execution by agent
 * @access  Protected
 */
router.post('/agents/:id/execute/:taskId',  asyncHandler(async (req: Request, res: Response) => {
  const agentId = req.params.id as string;
  const taskId = req.params.taskId as string;

  // Verify agent exists
  const { data: agent, error: agentError } = await supabase
    .from('orchestration_agents')
    .select('id')
    .eq('id', agentId)
    .single();

  if (agentError || !agent) {
    res.status(404).json({ error: 'Agent not found' });
    return;
  }

  // Verify task exists
  const { data: task, error: taskError } = await supabase
    .from('orchestration_tasks')
    .select('id')
    .eq('id', taskId)
    .single();

  if (taskError || !task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  // Start simulation asynchronously (don't wait for completion)
  agentSimulator.simulateTaskExecution(agentId, taskId);

  res.json({
    message: 'Task execution started',
    agentId,
    taskId,
  });
}));

// =============================================================================
// TASKS ROUTES
// =============================================================================

/**
 * @route   GET /api/orchestration/tasks
 * @desc    List all tasks with filters and search
 * @query   status - Filter by task status
 * @query   kind - Filter by task kind (task/epic/subtask)
 * @query   assigned_agent_id - Filter by assigned agent
 * @query   search - Full-text search on title/description
 * @query   page - Page number (default: 1)
 * @query   limit - Items per page (default: 20, max: 100)
 * @access  Protected
 */
router.get('/tasks',  asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { status, kind, assigned_agent_id, search } = req.query;

  let query = supabase
    .from('orchestration_tasks')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) {
    query = query.eq('status', status);
  }

  if (kind) {
    query = query.eq('kind', kind);
  }

  if (assigned_agent_id) {
    query = query.eq('assigned_agent_id', assigned_agent_id);
  }

  if (search) {
    // Full-text search on title and description
    query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    res.status(500).json({ error: 'Failed to fetch tasks', details: error.message });
    return;
  }

  res.json({
    data,
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
}));

/**
 * @route   GET /api/orchestration/tasks/:id
 * @desc    Get task details by ID
 * @access  Protected
 */
router.get('/tasks/:id',  asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  const { data, error } = await supabase
    .from('orchestration_tasks')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  res.json(data);
}));

/**
 * @route   POST /api/orchestration/tasks
 * @desc    Create new task(s) - supports single task or batch generation
 * @body    mode - 'single' | 'batch' | 'tree'
 * @body    For single: { title, description, kind, status, priority, etc. }
 * @body    For batch: { count }
 * @body    For tree: { depth, branchingFactor }
 * @access  Protected
 */
router.post('/tasks',  asyncHandler(async (req: Request, res: Response) => {
  const { mode = 'single' } = req.body;

  if (mode === 'single') {
    // Create single task
    const {
      parent_task_id,
      title,
      description,
      kind = 'task',
      status = 'pending',
      priority = 0,
      progress_percent = 0,
      deadline,
      estimated_duration_minutes,
      dependencies = [],
      blocks = [],
      metadata = {},
    } = req.body;

    if (!title || !description) {
      res.status(400).json({ error: 'Title and description are required' });
      return;
    }

    const { data: task, error } = await supabase
      .from('orchestration_tasks')
      .insert({
        parent_task_id,
        title,
        description,
        kind,
        status,
        priority,
        progress_percent,
        deadline,
        estimated_duration_minutes,
        dependencies,
        blocks,
        metadata,
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: 'Failed to create task', details: error.message });
      return;
    }

    res.status(201).json(task);
    return;
  }

  if (mode === 'batch') {
    // Generate batch of independent tasks
    const { count = 10 } = req.body;

    if (count < 1 || count > 100) {
      res.status(400).json({ error: 'Count must be between 1 and 100' });
      return;
    }

    const tasks = await mockTaskGenerator.generateTaskData(count);

    res.status(201).json({
      message: `Generated ${tasks.length} tasks`,
      tasks,
    });
    return;
  }

  if (mode === 'tree') {
    // Generate hierarchical task tree
    const { depth = 2, branchingFactor = 3 } = req.body;

    if (depth < 0 || depth > 5) {
      res.status(400).json({ error: 'Depth must be between 0 and 5' });
      return;
    }

    if (branchingFactor < 1 || branchingFactor > 5) {
      res.status(400).json({ error: 'Branching factor must be between 1 and 5' });
      return;
    }

    const tasks = await mockTaskGenerator.generateTaskTree(depth, branchingFactor);

    res.status(201).json({
      message: `Generated task tree with ${tasks.length} tasks`,
      tasks,
    });
    return;
  }

  res.status(400).json({ error: 'Invalid mode. Must be single, batch, or tree' });
}));

/**
 * @route   PUT /api/orchestration/tasks/:id
 * @desc    Update a task
 * @body    Any task field (status, progress_percent, assigned_agent_id, etc.)
 * @access  Protected
 */
router.put('/tasks/:id',  asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const updates = req.body;

  // Remove id from updates to prevent changing primary key
  delete updates.id;
  delete updates.created_at; // Also prevent changing created_at

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: 'No valid fields to update' });
    return;
  }

  const { data: task, error } = await supabase
    .from('orchestration_tasks')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    res.status(500).json({ error: 'Failed to update task', details: error.message });
    return;
  }

  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  res.json(task);
}));

/**
 * @route   DELETE /api/orchestration/tasks/:id
 * @desc    Delete a task
 * @access  Protected
 */
router.delete('/tasks/:id',  asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  // Check if task has subtasks
  const { data: subtasks } = await supabase
    .from('orchestration_tasks')
    .select('id')
    .eq('parent_task_id', id);

  if (subtasks && subtasks.length > 0) {
    res.status(400).json({
      error: 'Cannot delete task with subtasks',
      message: `Task has ${subtasks.length} subtask(s). Delete them first or use cascade delete.`,
    });
    return;
  }

  const { error } = await supabase
    .from('orchestration_tasks')
    .delete()
    .eq('id', id);

  if (error) {
    res.status(500).json({ error: 'Failed to delete task', details: error.message });
    return;
  }

  res.json({ message: 'Task deleted', taskId: id });
}));

/**
 * @route   GET /api/orchestration/tasks/:id/subtasks
 * @desc    Get child tasks (subtasks) of a task
 * @access  Protected
 */
router.get('/tasks/:id/subtasks',  asyncHandler(async (req: Request, res: Response) => {
  const { id: parentId } = req.params;

  const { data, error } = await supabase
    .from('orchestration_tasks')
    .select('*')
    .eq('parent_task_id', parentId)
    .order('created_at', { ascending: true });

  if (error) {
    res.status(500).json({ error: 'Failed to fetch subtasks', details: error.message });
    return;
  }

  res.json(data || []);
}));

/**
 * @route   GET /api/orchestration/tasks/:id/dependencies
 * @desc    Get task dependencies with full task details
 * @access  Protected
 */
router.get('/tasks/:id/dependencies',  asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  // Fetch task with its dependencies array
  const { data: task, error: taskError } = await supabase
    .from('orchestration_tasks')
    .select('dependencies')
    .eq('id', id)
    .single();

  if (taskError || !task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const dependencies = (task.dependencies as string[]) || [];

  if (dependencies.length === 0) {
    res.json([]);
    return;
  }

  // Fetch all dependency tasks
  const { data: depTasks, error: depError } = await supabase
    .from('orchestration_tasks')
    .select('*')
    .in('id', dependencies);

  if (depError) {
    res.status(500).json({ error: 'Failed to fetch dependencies', details: depError.message });
    return;
  }

  res.json(depTasks || []);
}));

// =============================================================================
// METRICS ROUTES
// =============================================================================

/**
 * @route   GET /api/orchestration/metrics
 * @desc    Query metrics with filters
 * @query   agent_id - Filter by agent
 * @query   task_id - Filter by task
 * @query   metric_type - Filter by metric type
 * @query   start_time - ISO timestamp (filter >= start_time)
 * @query   end_time - ISO timestamp (filter <= end_time)
 * @query   page - Page number (default: 1)
 * @query   limit - Items per page (default: 50, max: 100)
 * @access  Protected
 */
router.get('/metrics',  asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { agent_id, task_id, metric_type } = req.query;
  const { start, end } = getTimeRange(req);

  let query = supabase
    .from('orchestration_metrics')
    .select('*', { count: 'exact' })
    .order('recorded_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (agent_id) {
    query = query.eq('agent_id', agent_id);
  }

  if (task_id) {
    query = query.eq('task_id', task_id);
  }

  if (metric_type) {
    query = query.eq('metric_type', metric_type);
  }

  if (start) {
    query = query.gte('recorded_at', start);
  }

  if (end) {
    query = query.lte('recorded_at', end);
  }

  const { data, error, count } = await query;

  if (error) {
    res.status(500).json({ error: 'Failed to fetch metrics', details: error.message });
    return;
  }

  res.json({
    data,
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
}));

/**
 * @route   GET /api/orchestration/metrics/summary
 * @desc    Get aggregated metrics summary
 * @query   agent_id - Optional filter by agent
 * @query   start_time - ISO timestamp (filter >= start_time)
 * @query   end_time - ISO timestamp (filter <= end_time)
 * @access  Protected
 */
router.get('/metrics/summary',  asyncHandler(async (req: Request, res: Response) => {
  const { agent_id } = req.query;
  const { start, end } = getTimeRange(req);

  // Aggregate metrics using raw SQL for better performance
  // Note: Supabase RPC functions would be better for complex aggregations
  // For now, we'll fetch all relevant data and aggregate in memory

  let agentsQuery = supabase
    .from('orchestration_agents')
    .select('tokens_consumed, cost_usd, tasks_completed, tasks_failed');

  if (agent_id) {
    agentsQuery = agentsQuery.eq('id', agent_id);
  }

  const { data: agents, error: agentsError } = await agentsQuery;

  if (agentsError) {
    res.status(500).json({ error: 'Failed to fetch agent metrics', details: agentsError.message });
    return;
  }

  let tasksQuery = supabase
    .from('orchestration_tasks')
    .select('status');

  if (start) {
    tasksQuery = tasksQuery.gte('created_at', start);
  }

  if (end) {
    tasksQuery = tasksQuery.lte('created_at', end);
  }

  const { data: tasks, error: tasksError } = await tasksQuery;

  if (tasksError) {
    res.status(500).json({ error: 'Failed to fetch task metrics', details: tasksError.message });
    return;
  }

  // Aggregate results
  const summary = {
    totalTokens: agents?.reduce((sum, a) => sum + (a.tokens_consumed || 0), 0) || 0,
    totalCost: agents?.reduce((sum, a) => sum + (a.cost_usd || 0), 0) || 0,
    totalTasksCompleted: agents?.reduce((sum, a) => sum + (a.tasks_completed || 0), 0) || 0,
    totalTasksFailed: agents?.reduce((sum, a) => sum + (a.tasks_failed || 0), 0) || 0,
    tasksByStatus: tasks?.reduce((acc: Record<string, number>, t) => {
      acc[t.status] = (acc[t.status] || 0) + 1;
      return acc;
    }, {}) || {},
  };

  res.json(summary);
}));

// =============================================================================
// EVENTS ROUTES
// =============================================================================

/**
 * @route   GET /api/orchestration/events
 * @desc    List events with filters and pagination
 * @query   event_type - Filter by event type
 * @query   agent_id - Filter by agent
 * @query   task_id - Filter by task
 * @query   category - Filter by category (good/bad/warn/info)
 * @query   start_time - ISO timestamp (filter >= start_time)
 * @query   end_time - ISO timestamp (filter <= end_time)
 * @query   page - Page number (default: 1)
 * @query   limit - Items per page (default: 50, max: 100)
 * @access  Protected
 */
router.get('/events',  asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { event_type, agent_id, task_id, category } = req.query;
  const { start, end } = getTimeRange(req);

  let query = supabase
    .from('orchestration_events')
    .select('*', { count: 'exact' })
    .order('timestamp', { ascending: false })
    .range(offset, offset + limit - 1);

  if (event_type) {
    query = query.eq('event_type', event_type);
  }

  if (agent_id) {
    query = query.eq('agent_id', agent_id);
  }

  if (task_id) {
    query = query.eq('task_id', task_id);
  }

  if (category) {
    query = query.eq('category', category);
  }

  if (start) {
    query = query.gte('timestamp', start);
  }

  if (end) {
    query = query.lte('timestamp', end);
  }

  const { data, error, count } = await query;

  if (error) {
    res.status(500).json({ error: 'Failed to fetch events', details: error.message });
    return;
  }

  res.json({
    data,
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
}));

export default router;
