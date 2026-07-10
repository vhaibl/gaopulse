'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { AgentCardProps } from './AgentCard';
import './AgentTable.css';

export interface AgentTableProps {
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

export type SortOption = 'activity' | 'cost' | 'tokens' | 'created';

const ALL_STATUSES = ['idle', 'running', 'completed', 'failed', 'offline'];

const STATUS_ACTIVITY_PRIORITY: Record<string, number> = {
  running: 0,
  blocked: 1,
  idle: 2,
  completed: 3,
  failed: 4,
  offline: 5,
};

export default function AgentTable({
  agents,
  onFilterChange,
  onSortChange,
  onViewDetails,
}: AgentTableProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('activity');

  // Filter and sort agents
  const filteredAndSortedAgents = useMemo(() => {
    let result = [...agents];

    // Apply status filter
    if (statusFilter !== 'all') {
      result = result.filter((agent) => agent.status === statusFilter);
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
        case 'created':
          return (
            new Date(b.created_at || b.started_at).getTime() -
            new Date(a.created_at || a.started_at).getTime()
          );
        default:
          return 0;
      }
    });

    return result;
  }, [agents, statusFilter, sortBy]);

  const handleStatusFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value;
    setStatusFilter(newStatus);
    onFilterChange?.({ status: newStatus === 'all' ? undefined : newStatus });
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newSort = e.target.value as SortOption;
    setSortBy(newSort);
    onSortChange?.(newSort);
  };

  return (
    <div className="agent-table-container">
      <div className="agent-table-controls">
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
            <option value="created">Created</option>
            <option value="cost">Cost</option>
            <option value="tokens">Tokens</option>
          </select>
        </div>

        <div className="agent-count">
          Showing {filteredAndSortedAgents.length} of {agents.length} agents
        </div>
      </div>

      {filteredAndSortedAgents.length === 0 ? (
        <div className="agent-table-empty">
          <div className="empty-icon">🤖</div>
          <h3 className="empty-title">No agents found</h3>
          <p className="empty-message">
            {agents.length === 0
              ? 'No agents are currently running. Spawn an agent to get started.'
              : 'No agents match the selected filters. Try adjusting your filters.'}
          </p>
        </div>
      ) : (
        <div className="agents-scroll">
          <table>
            <thead>
              <tr>
                <th className="col-indicator"></th>
                <th className="col-agent-id">Agent ID</th>
                <th className="col-type">Type</th>
                <th className="col-status">Status</th>
                <th className="col-created">Created</th>
                <th className="col-duration">Duration</th>
                <th className="col-tokens">Tokens</th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSortedAgents.map((agent) => (
                <AgentRow
                  key={agent.id}
                  agent={agent}
                  onViewDetails={onViewDetails}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface AgentRowProps {
  agent: AgentCardProps;
  onViewDetails?: (agentId: string) => void;
}

function AgentRow({ agent, onViewDetails }: AgentRowProps) {
  const [elapsedTime, setElapsedTime] = useState<string>('0s');
  const [relativeTime, setRelativeTime] = useState<string>('just now');

  // Update elapsed time
  useEffect(() => {
    const updateElapsed = () => {
      const now = Date.now();
      const start = new Date(agent.started_at).getTime();
      const diffMs = now - start;

      const seconds = Math.floor(diffMs / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);

      if (days > 0) {
        setElapsedTime(`${days}d ${hours % 24}h`);
      } else if (hours > 0) {
        setElapsedTime(`${hours}h ${minutes % 60}m`);
      } else if (minutes > 0) {
        setElapsedTime(`${minutes}m`);
      } else {
        setElapsedTime(`${seconds}s`);
      }
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [agent.started_at]);

  // Update relative time
  useEffect(() => {
    const updateRelative = () => {
      const now = Date.now();
      const start = new Date(agent.started_at).getTime();
      const diffMs = now - start;

      const seconds = Math.floor(diffMs / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);

      if (days > 0) {
        setRelativeTime(`${days}d ago`);
      } else if (hours > 0) {
        setRelativeTime(`${hours}h ago`);
      } else if (minutes > 0) {
        setRelativeTime(`${minutes}m ago`);
      } else if (seconds > 5) {
        setRelativeTime(`${seconds}s ago`);
      } else {
        setRelativeTime('just now');
      }
    };

    updateRelative();
    const interval = setInterval(updateRelative, 5000);
    return () => clearInterval(interval);
  }, [agent.started_at]);

  const formatTokens = (tokens: number): string => {
    if (tokens >= 1000000) {
      return `${(tokens / 1000000).toFixed(1)}M`;
    } else if (tokens >= 1000) {
      return `${(tokens / 1000).toFixed(1)}K`;
    }
    return tokens.toString();
  };

  const getStatusColor = (status: AgentCardProps['status']): string => {
    switch (status) {
      case 'idle':
        return 'blue';
      case 'running':
        return 'yellow';
      case 'completed':
        return 'green';
      case 'failed':
        return 'red';
      case 'offline':
        return 'gray';
      default:
        return 'gray';
    }
  };

  const handleRowClick = () => {
    if (onViewDetails) {
      onViewDetails(agent.id);
    }
  };

  const shortId = agent.id.substring(0, 8);
  const statusColor = getStatusColor(agent.status);
  const isActive = agent.status === 'running';

  return (
    <tr onClick={handleRowClick} className="agent-row">
      <td className="col-indicator">
        {isActive && <span className="dot-active">●</span>}
      </td>
      <td className="col-agent-id">
        <div className="agent-id-cell">
          <span className="agent-id-short" title={agent.id}>{shortId}</span>
        </div>
      </td>
      <td className="col-type">
        <span className="type-badge">{agent.role}</span>
      </td>
      <td className="col-status">
        <span className={`status-badge status-${statusColor}`}>
          {agent.status}
        </span>
      </td>
      <td className="col-created">
        <span className="relative-time">{relativeTime}</span>
      </td>
      <td className="col-duration">
        <span className="duration-time">{elapsedTime}</span>
      </td>
      <td className="col-tokens">
        <span className="token-count">{formatTokens(agent.tokens_consumed)}</span>
      </td>
    </tr>
  );
}
