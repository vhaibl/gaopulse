/**
 * Agent Monitoring Service
 * Provides mock agent data for dashboard visualization.
 * In production, replace with real agent orchestration integration.
 */

export type AgentStatus = 'working' | 'idle' | 'paused' | 'offline';
export type AgentRole = 'planner' | 'implementer' | 'reviewer' | 'integrator' | 'manager';

export interface AgentMetrics {
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  successRate: number;
  totalTokens: number;
  totalCostUsd: number;
  avgTimeToResolutionS: number;
  tasksCompleted: number;
  tasksInProgress: number;
  tasksFailed: number;
}

export interface Agent {
  id: string;
  name: string;
  role: AgentRole;
  status: AgentStatus;
  currentTask: {
    id: string;
    title: string;
    status: string;
    progress: number;
  } | null;
  metrics: AgentMetrics;
  lastActiveAt: string;
  registeredAt: string;
}

export interface AggregateMetrics {
  totalAgents: number;
  activeAgents: number;
  idleAgents: number;
  pausedAgents: number;
  totalCostUsd: number;
  totalTokens: number;
  totalTasksCompleted: number;
  totalTasksInProgress: number;
  successRate: number;
  avgTimeToResolutionS: number;
}

export interface BurndownDataPoint {
  date: string;
  openIssues: number;
  openPRs: number;
  totalOpen: number;
  completedToday: number;
}

// Deterministic seeded random for stable mock data
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const ROLE_WEIGHTS: Record<AgentRole, number> = {
  planner: 0.15,
  implementer: 0.35,
  reviewer: 0.25,
  integrator: 0.15,
  manager: 0.10,
};

const STATUS_WEIGHTS: Record<AgentStatus, number> = {
  working: 0.40,
  idle: 0.35,
  paused: 0.15,
  offline: 0.10,
};

const TASK_TITLES = [
  'Implement user authentication',
  'Fix database connection pool',
  'Add search functionality',
  'Refactor API endpoints',
  'Write unit tests for auth',
  'Update documentation',
  'Fix pagination bug',
  'Add rate limiting',
  'Implement caching layer',
  'Fix CORS configuration',
  'Add WebSocket support',
  'Optimize database queries',
  'Add error handling middleware',
  'Implement file upload',
  'Fix memory leak in worker',
  'Add dark mode support',
  'Implement notifications',
  'Fix timezone handling',
  'Add export functionality',
  'Implement role-based access',
];

const TASK_STATUSES = ['open', 'in_progress', 'in_review', 'changes_requested', 'approved', 'closed'];

function weightedPick<T extends string>(weights: Record<T, number>, rand: () => number): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [key, weight] of entries) {
    r -= weight;
    if (r <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function generateAgent(index: number, rand: () => number): Agent {
  const id = `agent-${String(index + 1).padStart(3, '0')}`;
  const role = weightedPick(ROLE_WEIGHTS, rand);
  const status = weightedPick(STATUS_WEIGHTS, rand);

  const totalRuns = Math.floor(rand() * 195) + 5;
  const successRate = 0.75 + rand() * 0.20;
  const successfulRuns = Math.floor(totalRuns * successRate);
  const failedRuns = totalRuns - successfulRuns;
  const totalTokens = Math.floor(rand() * 4900000) + 100000;
  const totalCostUsd = (totalTokens / 1000) * 0.01;
  const avgTime = 300 + rand() * 3300;
  const tasksCompleted = Math.floor(rand() * 90) + 10;

  const hasTask = status === 'working';
  const currentTask = hasTask
    ? {
        id: `ISSUE-${String(Math.floor(rand() * 100) + 1).padStart(4, '0')}`,
        title: TASK_TITLES[Math.floor(rand() * TASK_TITLES.length)],
        status: TASK_STATUSES[Math.floor(rand() * TASK_STATUSES.length)],
        progress: Math.floor(rand() * 80) + 10,
      }
    : null;

  const daysAgo = Math.floor(rand() * 29) + 1;
  const minsAgo = status === 'offline' ? Math.floor(rand() * 1440) + 60 : Math.floor(rand() * 10);

  return {
    id,
    name: `${role.charAt(0).toUpperCase() + role.slice(1)} Agent ${index + 1}`,
    role,
    status,
    currentTask,
    metrics: {
      totalRuns,
      successfulRuns,
      failedRuns,
      successRate,
      totalTokens,
      totalCostUsd,
      avgTimeToResolutionS: avgTime,
      tasksCompleted,
      tasksInProgress: status === 'working' ? Math.floor(rand() * 4) + 1 : 0,
      tasksFailed: Math.floor(rand() * 10),
    },
    lastActiveAt: new Date(Date.now() - minsAgo * 60 * 1000).toISOString(),
    registeredAt: new Date(Date.now() - daysAgo * 86400 * 1000).toISOString(),
  };
}

function generateAgents(count: number = 50): Agent[] {
  const rand = seededRandom(42);
  return Array.from({ length: count }, (_, i) => generateAgent(i, rand));
}

function generateBurndown(days: number = 30): BurndownDataPoint[] {
  const rand = seededRandom(123);
  const points: BurndownDataPoint[] = [];
  const now = new Date();
  let openIssues = Math.floor(rand() * 40) + 80;
  const targetOpen = Math.floor(rand() * 20) + 20;
  const deltaPerDay = (openIssues - targetOpen) / days;

  for (let i = days; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const variation = Math.floor(rand() * 9) - 5;
    openIssues = Math.max(0, Math.round(openIssues - deltaPerDay + variation));
    const openPRs = Math.floor(openIssues * 0.4);
    const completed = Math.max(0, Math.round(deltaPerDay - variation));

    points.push({
      date: date.toISOString().split('T')[0],
      openIssues,
      openPRs,
      totalOpen: openIssues + openPRs,
      completedToday: completed,
    });
  }
  return points;
}

// Cache generated data for consistent results within a session
let _cachedAgents: Agent[] | null = null;
let _cachedBurndown: BurndownDataPoint[] | null = null;

export function getAgents(options?: {
  statusFilter?: string;
  roleFilter?: string;
  limit?: number;
  offset?: number;
}): { agents: Agent[]; total: number } {
  if (!_cachedAgents) {
    _cachedAgents = generateAgents(50);
  }

  let agents = [..._cachedAgents];

  if (options?.statusFilter) {
    agents = agents.filter((a) => a.status === options.statusFilter);
  }
  if (options?.roleFilter) {
    agents = agents.filter((a) => a.role === options.roleFilter);
  }

  const total = agents.length;
  const offset = options?.offset ?? 0;
  const limit = options?.limit ?? 100;
  const paginated = agents.slice(offset, offset + limit);

  return { agents: paginated, total };
}

export function getAgentById(id: string): Agent | undefined {
  if (!_cachedAgents) {
    _cachedAgents = generateAgents(50);
  }
  return _cachedAgents.find((a) => a.id === id);
}

export function getAggregateMetrics(): AggregateMetrics {
  if (!_cachedAgents) {
    _cachedAgents = generateAgents(50);
  }

  const totalRuns = _cachedAgents.reduce((s, a) => s + a.metrics.totalRuns, 0);
  const successfulRuns = _cachedAgents.reduce((s, a) => s + a.metrics.successfulRuns, 0);

  return {
    totalAgents: _cachedAgents.length,
    activeAgents: _cachedAgents.filter((a) => a.status === 'working').length,
    idleAgents: _cachedAgents.filter((a) => a.status === 'idle').length,
    pausedAgents: _cachedAgents.filter((a) => a.status === 'paused').length,
    totalCostUsd: _cachedAgents.reduce((s, a) => s + a.metrics.totalCostUsd, 0),
    totalTokens: _cachedAgents.reduce((s, a) => s + a.metrics.totalTokens, 0),
    totalTasksCompleted: _cachedAgents.reduce((s, a) => s + a.metrics.tasksCompleted, 0),
    totalTasksInProgress: _cachedAgents.reduce((s, a) => s + a.metrics.tasksInProgress, 0),
    successRate: totalRuns > 0 ? successfulRuns / totalRuns : 0,
    avgTimeToResolutionS:
      _cachedAgents.reduce((s, a) => s + a.metrics.avgTimeToResolutionS, 0) / _cachedAgents.length,
  };
}

export function getBurndown(days: number = 30): BurndownDataPoint[] {
  if (!_cachedBurndown) {
    _cachedBurndown = generateBurndown(days);
  }
  return _cachedBurndown;
}
