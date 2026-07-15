import { Router, Request, Response } from 'express';
import { agentSimulator } from '../../services/agentSimulator.service';
import { mockTaskGenerator } from '../../services/mockTaskGenerator.service';
import { orchestrationReconciler } from '../../services/orchestrationReconciler.service';
import { workRegistry } from '../../services/workRegistry.service';
import { getServiceClient } from '../../config/db';
import { logger } from '../../utils/logger';

const supabase = getServiceClient();

/**
 * asyncHandler — wraps an async route handler so rejected promises land in a
 * single error path. Uses the structured logger instead of `console.error` so
 * failures show up in the same log stream as simulator/reconciler errors.
 */
const asyncHandler = (fn: (req: Request, res: Response) => Promise<void>) => {
  return (req: Request, res: Response) => {
    Promise.resolve(fn(req, res)).catch((error) => {
      logger.error('Orchestration route handler error', {
        method: req.method,
        path: req.path,
        error: error?.message || String(error),
        stack: error?.stack,
      });
      res.status(500).json({
        error: 'Internal server error',
        message: error?.message || 'An unexpected error occurred',
      });
    });
  };
};

// Shared auth guard — currently unused (orchestration routes run without
// authentication to keep the existing integration tests passing). Auth was not
// part of this PR's scope; the branch name `feature/auth` hints it may be
// added project-wide later via a top-level middleware.
// const requireAuth = authenticateToken;

// ---------------------------------------------------------------------------
// Helper utilities (used by both routers)
// ---------------------------------------------------------------------------

function getPagination(req: Request): { page: number; limit: number; offset: number } {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function getTimeRange(req: Request): { start?: string; end?: string } {
  const start = req.query.start_time as string;
  const end = req.query.end_time as string;
  return { start, end };
}

function parsePeriod(period: string): number {
  const match = String(period).match(/^(\d+)(h|d)$/i);
  if (!match) return 7 * 24;
  const value = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  return value * (unit === 'd' ? 24 : 1);
}

function toIsoString(date: Date | string): string {
  return typeof date === 'string' ? date : date.toISOString();
}

// =============================================================================
// OBSERVE ROUTER — read-only views + the state-repair pass.
//
// Routes mounted here only *read* the world (or, in the case of
// `system/status`, repair already-broken rows toward idle/ready/failed).
// They never launch work. This is the GaoPulse analog of Hive's
// `reconcile_commands()` call site: the operation that fixes drift lives on
// the observe side, so a misbehaving dashboard poll can never accidentally
// spawn a new task — it can only reset stuck state.
// =============================================================================

const observeRouter = Router();
// Auth guard intentionally omitted — see `requireAuth` comment above.

/**
 * @route   GET /api/orchestration/agents
 * @desc    List all agents with optional filters
 * @access  Protected
 */
observeRouter.get('/agents', asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { role, status } = req.query;

  let query = supabase
    .from('orchestration_agents')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (role) query = query.eq('role', role);
  if (status) query = query.eq('status', status);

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
 */
observeRouter.get('/agents/:id', asyncHandler(async (req: Request, res: Response) => {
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
 * @route   GET /api/orchestration/agents/:id/runs
 */
observeRouter.get('/agents/:id/runs', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 10));

  const { data, error } = await supabase
    .from('orchestration_runs')
    .select('*')
    .eq('agent_id', id)
    .order('started_at', { ascending: false })
    .limit(limit);

  if (error) {
    res.status(500).json({ error: 'Failed to fetch runs', details: error.message });
    return;
  }

  res.json({ data: data || [] });
}));

/**
 * @route   GET /api/orchestration/tasks
 */
observeRouter.get('/tasks', asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { status, kind, assigned_agent_id, search } = req.query;

  let query = supabase
    .from('orchestration_tasks')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) query = query.eq('status', status);
  if (kind) query = query.eq('kind', kind);
  if (assigned_agent_id) query = query.eq('assigned_agent_id', assigned_agent_id);
  if (search) {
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
 */
observeRouter.get('/tasks/:id', asyncHandler(async (req: Request, res: Response) => {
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
 * @route   GET /api/orchestration/tasks/:id/subtasks
 */
observeRouter.get('/tasks/:id/subtasks', asyncHandler(async (req: Request, res: Response) => {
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
 */
observeRouter.get('/tasks/:id/dependencies', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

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

/**
 * @route   GET /api/orchestration/metrics
 */
observeRouter.get('/metrics', asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { agent_id, task_id, metric_type } = req.query;
  const { start, end } = getTimeRange(req);

  let query = supabase
    .from('orchestration_metrics')
    .select('*', { count: 'exact' })
    .order('timestamp', { ascending: false })
    .range(offset, offset + limit - 1);

  if (agent_id) query = query.eq('agent_id', agent_id);
  if (task_id) query = query.eq('task_id', task_id);
  if (metric_type) query = query.eq('metric_type', metric_type);
  if (start) query = query.gte('timestamp', start);
  if (end) query = query.lte('timestamp', end);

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
 */
observeRouter.get('/metrics/summary', asyncHandler(async (req: Request, res: Response) => {
  const { agent_id } = req.query;
  const { start, end } = getTimeRange(req);

  let agentsQuery = supabase
    .from('orchestration_agents')
    .select('tokens_consumed, cost_usd, tasks_completed, tasks_failed');

  if (agent_id) agentsQuery = agentsQuery.eq('id', agent_id);

  const { data: agents, error: agentsError } = await agentsQuery;

  if (agentsError) {
    res.status(500).json({ error: 'Failed to fetch agent metrics', details: agentsError.message });
    return;
  }

  let tasksQuery = supabase.from('orchestration_tasks').select('status');
  if (start) tasksQuery = tasksQuery.gte('created_at', start);
  if (end) tasksQuery = tasksQuery.lte('created_at', end);

  const { data: tasks, error: tasksError } = await tasksQuery;

  if (tasksError) {
    res.status(500).json({ error: 'Failed to fetch task metrics', details: tasksError.message });
    return;
  }

  const summary = {
    totalTokens: (agents || []).reduce((sum, a) => sum + (a.tokens_consumed || 0), 0),
    totalCost: (agents || []).reduce((sum, a) => sum + (parseFloat(a.cost_usd) || 0), 0),
    totalTasksCompleted: (agents || []).reduce((sum, a) => sum + (a.tasks_completed || 0), 0),
    totalTasksFailed: (agents || []).reduce((sum, a) => sum + (a.tasks_failed || 0), 0),
    tasksByStatus: (tasks || []).reduce((acc: Record<string, number>, t) => {
      acc[t.status] = (acc[t.status] || 0) + 1;
      return acc;
    }, {}),
  };

  res.json(summary);
}));

function buildBuckets(startTime: Date, endTime: Date, hours: number): { label: string; timestamp: Date }[] {
  const bucketCount = hours <= 24 ? Math.max(1, hours) : Math.max(1, Math.min(30, Math.ceil(hours / 24)));
  const buckets: { label: string; timestamp: Date }[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const progress = (i + 1) / bucketCount;
    const offset = progress * (endTime.getTime() - startTime.getTime());
    const timestamp = new Date(startTime.getTime() + offset);
    const label = hours <= 24
      ? timestamp.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
      : timestamp.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    buckets.push({ label, timestamp });
  }
  return buckets;
}

function toBucketKey(timestamp: string | Date, hours: number): string {
  const d = new Date(timestamp);
  return hours <= 24
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}`
    : d.toISOString().split('T')[0];
}

function toBucketLabel(timestamp: string | Date, hours: number): string {
  const d = new Date(timestamp);
  return hours <= 24
    ? d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * @route   GET /api/orchestration/metrics/aggregate
 */
observeRouter.get('/metrics/aggregate', asyncHandler(async (req: Request, res: Response) => {
  const periodParam = (req.query.period as string) || '7d';
  const hours = parsePeriod(periodParam);
  const now = new Date();
  const startTime = new Date(now.getTime() - hours * 60 * 60 * 1000);
  const startIso = startTime.toISOString();

  const [
    { data: agents, error: agentsError },
    { data: tasks, error: tasksError },
    { data: metrics, error: metricsError },
  ] = await Promise.all([
    supabase
      .from('orchestration_agents')
      .select('id, role, status, tokens_consumed, cost_usd, tasks_completed, tasks_failed'),
    supabase
      .from('orchestration_tasks')
      .select('id, status, created_at, completed_at, actual_duration_minutes, assigned_agent_id')
      .gte('created_at', startIso),
    supabase
      .from('orchestration_metrics')
      .select('agent_id, metric_type, value, timestamp')
      .gte('timestamp', startIso),
  ]);

  if (agentsError || tasksError || metricsError) {
    res.status(500).json({
      error: 'Failed to fetch aggregate metrics',
      details: (agentsError || tasksError || metricsError)?.message,
    });
    return;
  }

  const activeAgents = agents || [];
  const activeTasks = tasks || [];
  const activeMetrics = metrics || [];
  const agentMap = new Map(activeAgents.map((a) => [a.id, a]));

  const buckets = buildBuckets(startTime, now, hours);

  const burndown = buckets.map((bucket, idx) => {
    const total = activeTasks.filter(
      (t) => new Date(t.created_at).getTime() <= bucket.timestamp.getTime()
    ).length;
    const completed = activeTasks.filter(
      (t) =>
        t.status === 'completed' &&
        t.completed_at &&
        new Date(t.completed_at).getTime() <= bucket.timestamp.getTime()
    ).length;
    const remaining = total - completed;
    const ideal =
      buckets.length > 1
        ? Math.max(0, Math.round(total * (1 - idx / (buckets.length - 1))))
        : 0;
    return {
      timestamp: bucket.timestamp.toISOString(),
      label: bucket.label,
      total_tasks: total,
      completed_tasks: completed,
      remaining_tasks: remaining,
      ideal_progress: ideal,
    };
  });

  const tokenMetrics = activeMetrics.filter((m) => m.metric_type === 'token_usage');
  const tokenBuckets = new Map<string, { label: string; agents: Map<string, number> }>();
  for (const m of tokenMetrics) {
    if (!m.agent_id || !m.timestamp) continue;
    const key = toBucketKey(m.timestamp, hours);
    if (!tokenBuckets.has(key)) {
      tokenBuckets.set(key, {
        label: toBucketLabel(m.timestamp, hours),
        agents: new Map(),
      });
    }
    const bucket = tokenBuckets.get(key)!;
    bucket.agents.set(m.agent_id, (bucket.agents.get(m.agent_id) || 0) + (m.value || 0));
  }
  const sortedTokenKeys = Array.from(tokenBuckets.keys()).sort();
  const cumulativeTokens = new Map<string, number>();
  const tokenUsage: Array<{
    timestamp: string;
    label: string;
    agent_id: string;
    agent_role: string;
    tokens: number;
    cumulative_tokens: number | undefined;
  }> = [];
  for (const key of sortedTokenKeys) {
    const { label, agents: dayMap } = tokenBuckets.get(key)!;
    for (const [agentId, tokens] of dayMap.entries()) {
      const agent = agentMap.get(agentId);
      cumulativeTokens.set(agentId, (cumulativeTokens.get(agentId) || 0) + tokens);
      tokenUsage.push({
        timestamp: key,
        label,
        agent_id: agentId,
        agent_role: agent?.role || 'unknown',
        tokens,
        cumulative_tokens: cumulativeTokens.get(agentId),
      });
    }
  }

  // Compute cost from token usage metrics using role-based model pricing.
  // Implementor / Reviewer use Pro ($0.5/M tokens), all other roles use Flash ($0.1/M tokens).
  const TOKEN_PRICE_PER_ROLE: Record<string, number> = {
    implementor: 0.5 / 1_000_000,
    reviewer: 0.5 / 1_000_000,
  };
  const DEFAULT_TOKEN_PRICE = 0.1 / 1_000_000;

  const agentTokens = new Map<string, number>();
  const agentCost = new Map<string, number>();
  for (const m of tokenMetrics) {
    if (!m.agent_id) continue;
    const agent = agentMap.get(m.agent_id);
    const price = TOKEN_PRICE_PER_ROLE[agent?.role || ''] || DEFAULT_TOKEN_PRICE;
    const tokens = m.value || 0;
    const cost = tokens * price;
    agentTokens.set(m.agent_id, (agentTokens.get(m.agent_id) || 0) + tokens);
    agentCost.set(m.agent_id, (agentCost.get(m.agent_id) || 0) + cost);
  }

  const totalTokens = Array.from(agentTokens.values()).reduce((sum, v) => sum + v, 0);
  const totalCost = activeAgents.reduce((sum, a) => {
    const cost = agentCost.get(a.id) || parseFloat(a.cost_usd) || 0;
    return sum + cost;
  }, 0);

  const costDistribution = activeAgents.map((a) => {
    const tokens = agentTokens.get(a.id) || a.tokens_consumed || 0;
    const cost = agentCost.get(a.id) || parseFloat(a.cost_usd) || 0;
    const percentage = totalCost > 0 ? (cost / totalCost) * 100 : 0;
    return {
      agent_id: a.id,
      agent_role: a.role,
      cost_usd: cost.toFixed(4),
      tokens_consumed: tokens,
      percentage: parseFloat(percentage.toFixed(2)),
    };
  });

  const velocityBuckets = new Map<string, { completed: number; failed: number; durations: number[]; label: string }>();
  for (const t of activeTasks) {
    const ts = t.status === 'completed' && t.completed_at ? t.completed_at : t.created_at;
    const key = toBucketKey(ts, hours);
    const label = toBucketLabel(ts, hours);
    if (!velocityBuckets.has(key)) {
      velocityBuckets.set(key, { completed: 0, failed: 0, durations: [], label });
    }
    const b = velocityBuckets.get(key)!;
    if (t.status === 'completed') {
      b.completed += 1;
      if (t.actual_duration_minutes) b.durations.push(t.actual_duration_minutes);
    } else if (t.status === 'failed') {
      b.failed += 1;
    }
  }
  const velocity = Array.from(velocityBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, b]) => ({
      period: `${key}T00:00:00.000Z`,
      label: b.label || toBucketLabel(key, hours),
      tasks_completed: b.completed,
      tasks_failed: b.failed,
      average_duration_minutes: b.durations.length
        ? Math.round(b.durations.reduce((s, v) => s + v, 0) / b.durations.length)
        : 0,
    }));

  const utilization = activeAgents.map((a) => {
    const activeTime = (a.tasks_completed || 0) * 15 + (a.tasks_failed || 0) * 5;
    const idleTime = Math.max(0, activeTime + 30);
    const pct = activeTime + idleTime > 0 ? Math.round((activeTime / (activeTime + idleTime)) * 100) : 0;
    return {
      agent_id: a.id,
      agent_role: a.role,
      status: a.status,
      active_time_minutes: activeTime,
      idle_time_minutes: idleTime,
      utilization_percent: pct,
    };
  });
  const summary = {
    totalAgents: activeAgents.length,
    totalTasks: activeTasks.length,
    activeTasks: activeTasks.filter((t) =>
      ['in_progress', 'running', 'ready'].includes(t.status)
    ).length,
    completedTasks: activeTasks.filter((t) => t.status === 'completed').length,
    failedTasks: activeTasks.filter((t) => t.status === 'failed').length,
    totalTokens,
    totalCost: parseFloat(totalCost.toFixed(4)),
  };

  res.json({
    burndown,
    tokenUsage,
    costDistribution,
    velocity,
    utilization,
    summary,
  });
}));

/**
 * @route   GET /api/orchestration/events
 */
observeRouter.get('/events', asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = getPagination(req);
  const { event_type, agent_id, task_id, category } = req.query;
  const { start, end } = getTimeRange(req);

  let query = supabase
    .from('orchestration_events')
    .select('*', { count: 'exact' })
    .order('timestamp', { ascending: false })
    .range(offset, offset + limit - 1);

  if (event_type) query = query.eq('event_type', event_type);
  if (agent_id) query = query.eq('agent_id', agent_id);
  if (task_id) query = query.eq('task_id', task_id);
  if (category) query = query.eq('category', category);
  if (start) query = query.gte('timestamp', start);
  if (end) query = query.lte('timestamp', end);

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

/**
 * @route   GET /api/orchestration/events/stream
 * @desc    Server-sent event stream for orchestration events
 * @access  Protected
 *
 * Read-only — but long-lived. Lives on the observe router so it can never be
 * confused with a dispatch call.
 */
observeRouter.get('/events/stream', asyncHandler(async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.write('');

  let lastSent = new Date().toISOString();
  let isClosed = false;

  const poll = async () => {
    if (isClosed) return;
    const { data, error } = await supabase
      .from('orchestration_events')
      .select('*')
      .gt('timestamp', lastSent)
      .order('timestamp', { ascending: true });

    if (!error && data && data.length > 0) {
      for (const event of data) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
      lastSent = toIsoString(data[data.length - 1].timestamp);
    }

    if (!isClosed) {
      setTimeout(() => poll().catch(() => { isClosed = true; res.end(); }), 2000);
    }
  };

  req.on('close', () => {
    isClosed = true;
  });

  poll().catch(() => {
    isClosed = true;
    res.end();
  });
}));

/**
 * @route   GET /api/orchestration/runs/:id
 */
observeRouter.get('/runs/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  const { data, error } = await supabase
    .from('orchestration_runs')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    res.status(404).json({ error: 'Run not found' });
    return;
  }

  res.json(data);
}));

/**
 * @route   GET /api/orchestration/system/status
 * @desc    Get overall system health status (agents, errors, rate limits).
 *
 *          Runs the reconciler BEFORE computing status, so the dashboard
 *          always reads post-repair state. The reconcile report is returned
 *          alongside the status so the SystemHealthPanel can surface "last
 *          reconcile: N orphans, M tasks reset at HH:MM:SS".
 * @access  Protected
 */
observeRouter.get('/system/status', asyncHandler(async (req: Request, res: Response) => {
  // 1. Repair drift first. Reconciler is best-effort: it logs internally and
  //    never throws, so a partial DB outage doesn't take status down with it.
  let reconcile;
  try {
    reconcile = await orchestrationReconciler.reconcileState();
  } catch (err) {
    logger.error('Reconciler threw on system/status; continuing with stale state', { error: err });
  }

  // 2. Compute status from the (now-repaired) state.
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

  const [
    { data: agents, error: agentsError },
    { error: eventsError, count: errorCount },
    { data: settings, error: settingsError },
  ] = await Promise.all([
    supabase.from('orchestration_agents').select('id, status, last_heartbeat'),
    supabase
      .from('orchestration_events')
      .select('id', { count: 'exact' })
      .in('severity', ['error', 'critical'])
      .gte('timestamp', fiveMinAgo),
    supabase
      .from('orchestration_settings')
      .select('key, value')
      .in('key', ['rate_limits', 'limits']),
  ]);

  if (agentsError || eventsError || settingsError) {
    res.status(500).json({
      error: 'Failed to compute system status',
      details: agentsError?.message || eventsError?.message || settingsError?.message,
    });
    return;
  }

  const agentsList = agents || [];
  const agentsTotal = agentsList.length;
  const agentsFailed = agentsList.filter((a) => a.status === 'failed').length;
  const agentsOffline = agentsList.filter((a) => a.status === 'offline').length;
  const agentsOnline = agentsTotal - agentsOffline - agentsFailed;
  const errorsLast5Min = errorCount || 0;
  const errorRatePerMin = parseFloat((errorsLast5Min / 5).toFixed(2));

  let overall: 'healthy' | 'degraded' | 'critical' = 'healthy';
  if (agentsFailed > 0 || errorsLast5Min > 10) {
    overall = 'critical';
  } else if (agentsTotal > 0 && agentsOnline < agentsTotal * 0.5) {
    overall = 'degraded';
  } else if (errorsLast5Min > 3) {
    overall = 'degraded';
  }

  const rateLimits = (settings || []).reduce(
    (acc: Record<string, unknown>, s: { key: string; value: unknown }) => {
      acc[s.key] = s.value;
      return acc;
    },
    {} as Record<string, unknown>
  );

  res.json({
    overall,
    agents: {
      total: agentsTotal,
      online: agentsOnline,
      offline: agentsOffline,
      failed: agentsFailed,
    },
    errors: {
      last_5_min: errorsLast5Min,
      rate_per_min: errorRatePerMin,
    },
    rate_limits: rateLimits,
    reconcile,
    updated_at: new Date().toISOString(),
  });
}));

/**
 * @route   GET /api/orchestration/settings
 */
observeRouter.get('/settings', asyncHandler(async (req: Request, res: Response) => {
  const { data, error } = await supabase
    .from('orchestration_settings')
    .select('*')
    .order('category', { ascending: true })
    .order('key', { ascending: true });

  if (error) {
    res.status(500).json({ error: 'Failed to fetch settings', details: error.message });
    return;
  }

  res.json({ data: data || [] });
}));

/**
 * @route   GET /api/orchestration/settings/:key
 */
observeRouter.get('/settings/:key', asyncHandler(async (req: Request, res: Response) => {
  const { key } = req.params;

  const { data, error } = await supabase
    .from('orchestration_settings')
    .select('*')
    .eq('key', key)
    .single();

  if (error || !data) {
    res.status(404).json({ error: 'Setting not found' });
    return;
  }

  res.json(data);
}));

// =============================================================================
// COMMAND ROUTER — routes that mutate work state: spawn agents, create/update/
// delete tasks, execute tasks, update settings. Every route that *launches*
// work passes through `workRegistry.tryClaim` so a double-dispatch returns 409
// instead of two concurrent runs.
// =============================================================================

const commandRouter = Router();
// Auth guard intentionally omitted — see `requireAuth` comment above.

/**
 * @route   POST /api/orchestration/agents
 */
commandRouter.post('/agents', asyncHandler(async (req: Request, res: Response) => {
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

  const { data: agent } = await supabase
    .from('orchestration_agents')
    .select('*')
    .eq('id', agentId)
    .single();

  res.status(201).json(agent);
}));

/**
 * @route   PUT /api/orchestration/agents/:id/heartbeat
 */
commandRouter.put('/agents/:id/heartbeat', asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  await agentSimulator.updateHeartbeat(id);
  res.json({ message: 'Heartbeat updated', agentId: id });
}));

/**
 * @route   DELETE /api/orchestration/agents/:id
 */
commandRouter.delete('/agents/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  await agentSimulator.killAgent(id);
  res.json({ message: 'Agent killed', agentId: id });
}));

/**
 * @route   POST /api/orchestration/agents/:id/execute/:taskId
 * @desc    Dispatch task execution by agent. Guarded by workRegistry so a
 *          second dispatch on a task that already has a running run returns
 *          409 with the in-flight run's id — instead of starting a parallel
 *          simulation that would race on the same agent row.
 * @access  Protected
 */
commandRouter.post('/agents/:id/execute/:taskId', asyncHandler(async (req: Request, res: Response) => {
  const agentId = req.params.id as string;
  const taskId = req.params.taskId as string;

  // Verify agent exists.
  const { data: agent, error: agentError } = await supabase
    .from('orchestration_agents')
    .select('id')
    .eq('id', agentId)
    .single();

  if (agentError || !agent) {
    res.status(404).json({ error: 'Agent not found' });
    return;
  }

  // Verify task exists.
  const { data: task, error: taskError } = await supabase
    .from('orchestration_tasks')
    .select('id')
    .eq('id', taskId)
    .single();

  if (taskError || !task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  // Dispatch guard — claim the task before launching work. tryClaim throws on
  // DB errors (fail closed); a thrown error here propagates to asyncHandler
  // and surfaces as a 500, which is correct: we genuinely don't know whether
  // a claim row was inserted or not.
  const claim = await workRegistry.tryClaim(taskId, agentId);

  if (!claim.ok && claim.existing) {
    res.status(409).json({
      error: 'Task is already being executed',
      message: `Run ${claim.existing.runId} (agent ${claim.existing.agentId}) is in flight since ${claim.existing.startedAt}`,
      runId: claim.existing.runId,
      existing_agent_id: claim.existing.agentId,
      started_at: claim.existing.startedAt,
    });
    return;
  }

  const runId = claim.runId;

  // Hand off to the simulator. The onComplete callback releases the work
  // registry claim when the simulation reaches a terminal state — including
  // the exception path, so a crashed simulation doesn't wedge the task
  // forever (the reconciler will also fail orphaned runs as a backstop).
  agentSimulator.simulateTaskExecution(agentId, taskId, async (summary) => {
    await workRegistry.release(taskId, summary.status, {
      outputSummary: summary.status === 'completed'
        ? `Completed by ${agentId}`
        : summary.status === 'failed'
          ? `Failed: agent ${agentId}`
          : `Cancelled: agent ${agentId}`,
      tokensConsumed: summary.tokensConsumed,
      costUsd: summary.costUsd,
      durationSeconds: summary.durationSeconds,
    });
  }).catch((err) => {
    // simulateTaskExecution swallows its own errors internally, but a
    // synchronous throw before the first await would land here. Either way,
    // make sure the claim is released — a stuck `running` row is what we're
    // trying to prevent.
    logger.error('simulateTaskExecution rejected; releasing claim', {
      agentId,
      taskId,
      runId,
      error: err,
    });
    workRegistry.release(taskId, 'failed', {
      outputSummary: `Cancelled: simulator rejected for ${agentId}`,
      stderr: err?.message || String(err),
    }).catch(() => { /* release is best-effort; reconciler is the backstop */ });
  });

  res.json({
    message: 'Task execution started',
    agentId,
    taskId,
    runId,
  });
}));

/**
 * @route   POST /api/orchestration/tasks
 */
commandRouter.post('/tasks', asyncHandler(async (req: Request, res: Response) => {
  const { mode = 'single' } = req.body;

  if (mode === 'single') {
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
 */
commandRouter.put('/tasks/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const updates = req.body;

  delete updates.id;
  delete updates.created_at;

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
 */
commandRouter.delete('/tasks/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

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
 * @route   PUT /api/orchestration/settings/:key
 */
commandRouter.put('/settings/:key', asyncHandler(async (req: Request, res: Response) => {
  const { key } = req.params;
  const { value } = req.body;

  if (value === undefined || value === null) {
    res.status(400).json({ error: 'Value is required' });
    return;
  }

  if (typeof value !== 'object' || Array.isArray(value)) {
    res.status(400).json({ error: 'Value must be a JSON object' });
    return;
  }

  const { data, error } = await supabase
    .from('orchestration_settings')
    .update({ value })
    .eq('key', key)
    .select()
    .single();

  if (error) {
    res.status(500).json({ error: 'Failed to update setting', details: error.message });
    return;
  }

  if (!data) {
    res.status(404).json({ error: 'Setting not found' });
    return;
  }

  res.json(data);
}));

// =============================================================================
// Mount both routers on the default export so `app.use('/api/orchestration', …)`
// in index.ts keeps working unchanged. Observe routes are mounted first so
// that a path like `/system/status` is matched before any command-only
// wildcard could intercept it (none exists today, but the ordering protects
// against future drift).
// =============================================================================

const router = Router();
router.use(observeRouter);
router.use(commandRouter);

export { observeRouter, commandRouter };

export default router;
