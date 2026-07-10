'use client';

import React, { useState, useMemo } from 'react';
import AgentCard, { AgentCardProps } from './AgentCard';
import './AgentGrid.css';

export interface AgentGridProps {
  agents: AgentCardProps[];
  onFilterChange?: (filters: AgentFilters) => void;
  onSortChange?: (sortBy: SortOption) => void;
  onKill?: (agentId: string) => void;
  onViewDetails?: (agentId: string) => void;
}

export interface AgentFilters {
  status?: string;
  role?: string;
}

export type SortOption = 'activity' | 'cost' | 'tokens';

const ALL_STATUSES = ['idle', 'running', 'completed', 'failed', 'offline'];
const ALL_ROLES = ['researcher', 'architect', 'planner', 'implementor', 'reviewer'];

const STATUS_ACTIVITY_PRIORITY: Record<string, number> = {
  running: 0,
  blocked: 1,
  idle: 2,
  completed: 3,
  failed: 4,
  offline: 5,
};

export default function AgentGrid({
  agents,
  onFilterChange,
  onSortChange,
  onViewDetails,
  onKill,
}: AgentGridProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('activity');

  // Filter and sort agents
  const filteredAndSortedAgents = useMemo(() => {
    let result = [...agents];

    // Apply status filter
    if (statusFilter !== 'all') {
      result = result.filter((agent) => agent.status === statusFilter);
    }

    // Apply role filter
    if (roleFilter !== 'all') {
      result = result.filter((agent) => agent.role === roleFilter);
    }

    // Apply sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'activity': {
          // Primary: status (running > blocked > idle > completed > failed > offline)
          const priorityDiff =
            (STATUS_ACTIVITY_PRIORITY[a.status] ?? 99) -
            (STATUS_ACTIVITY_PRIORITY[b.status] ?? 99);
          if (priorityDiff !== 0) return priorityDiff;
          // Secondary: most recent activity
          return (
            new Date(b.last_activity_at || b.last_heartbeat).getTime() -
            new Date(a.last_activity_at || a.last_heartbeat).getTime()
          );
        }
        case 'cost':
          return Number(b.cost_usd || 0) - Number(a.cost_usd || 0);
        case 'tokens':
          return Number(b.tokens_consumed || 0) - Number(a.tokens_consumed || 0);
        default:
          return 0;
      }
    });

    return result;
  }, [agents, statusFilter, roleFilter, sortBy]);

  const handleStatusFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value;
    setStatusFilter(newStatus);
    onFilterChange?.({ status: newStatus === 'all' ? undefined : newStatus, role: roleFilter === 'all' ? undefined : roleFilter });
  };

  const handleRoleFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newRole = e.target.value;
    setRoleFilter(newRole);
    onFilterChange?.({ status: statusFilter === 'all' ? undefined : statusFilter, role: newRole === 'all' ? undefined : newRole });
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newSort = e.target.value as SortOption;
    setSortBy(newSort);
    onSortChange?.(newSort);
  };

  return (
    <div className="agent-grid-container">
      <div className="agent-grid-controls">
        <div className="control-group">
          <label htmlFor="status-filter" className="control-label">
            Status:
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={handleStatusFilterChange}
            className="control-select"
          >
            <option value="all">All</option>
            {ALL_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <label htmlFor="role-filter" className="control-label">
            Role:
          </label>
          <select
            id="role-filter"
            value={roleFilter}
            onChange={handleRoleFilterChange}
            className="control-select"
          >
            <option value="all">All</option>
            {ALL_ROLES.map((role) => (
              <option key={role} value={role}>
                {role.charAt(0).toUpperCase() + role.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <label htmlFor="sort-by" className="control-label">
            Sort by:
          </label>
          <select
            id="sort-by"
            value={sortBy}
            onChange={handleSortChange}
            className="control-select"
          >
            <option value="activity">Activity</option>
            <option value="cost">Cost</option>
            <option value="tokens">Tokens</option>
          </select>
        </div>

        <div className="agent-count">
          Showing {filteredAndSortedAgents.length} of {agents.length} agents
        </div>
      </div>

      {filteredAndSortedAgents.length === 0 ? (
        <div className="agent-grid-empty">
          <div className="empty-icon">🤖</div>
          <h3 className="empty-title">No agents found</h3>
          <p className="empty-message">
            {agents.length === 0
              ? 'No agents are currently running. Spawn an agent to get started.'
              : 'No agents match the selected filters. Try adjusting your filters.'}
          </p>
        </div>
      ) : (
        <div className="agent-grid">
          {filteredAndSortedAgents.map((agent) => (
            <AgentCard
              key={agent.id}
              {...agent}
              onViewDetails={onViewDetails}
              onKill={onKill}
            />
          ))}
        </div>
      )}
    </div>
  );
}
