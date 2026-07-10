import type { AgentRole } from '@gaopulse/shared';

export const ROLE_COLORS: Record<AgentRole | string, string> = {
  researcher: '#0E9C82',
  architect: '#087A66',
  planner: '#B8770F',
  implementor: '#C1432E',
  reviewer: '#1B7F6F',
  task_manager: '#22E6B5',
  account_manager: '#5B6560',
  explorer: '#0E9C82',
  verifier: '#087A66',
  integrator: '#B8770F',
  manager: '#1B231F',
  unknown: '#8A9089',
};

export const STATUS_COLORS: Record<string, string> = {
  idle: '#0E9C82',
  running: '#B8770F',
  blocked: '#C1432E',
  completed: '#22E6B5',
  failed: '#C1432E',
  offline: '#8A9089',
  paused: '#B8770F',
  pending: '#8A9089',
  in_progress: '#B8770F',
  ready: '#0E9C82',
};

export function getRoleColor(role: string): string {
  return ROLE_COLORS[role] || ROLE_COLORS.unknown;
}

export function getStatusColor(status: string): string {
  return STATUS_COLORS[status] || STATUS_COLORS.offline;
}

export const AGENT_ROLES: AgentRole[] = [
  'researcher',
  'architect',
  'planner',
  'implementor',
  'reviewer',
  'task_manager',
  'account_manager',
];
