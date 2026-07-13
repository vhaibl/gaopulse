'use client';

import React from 'react';
import type { EventCategory } from '@gaopulse/shared';
import './EventFilter.css';

export interface EventFilterProps {
  agents: Array<{ id: string; role: string }>;
  onFilterChange: (filters: { category?: EventCategory; agent_id?: string }) => void;
}

const CATEGORY_OPTIONS: Array<EventCategory | 'all'> = [
  'all',
  'good',
  'bad',
  'warn',
  'info',
  'attention',
];

export default function EventFilter({ agents, onFilterChange }: EventFilterProps) {
  const [categoryFilter, setCategoryFilter] = React.useState<EventCategory | 'all'>('all');
  const [agentFilter, setAgentFilter] = React.useState<string>('all');

  const handleCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCategory = e.target.value as EventCategory | 'all';
    setCategoryFilter(newCategory);
    onFilterChange({
      category: newCategory === 'all' ? undefined : newCategory,
      agent_id: agentFilter === 'all' ? undefined : agentFilter,
    });
  };

  const handleAgentChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newAgent = e.target.value;
    setAgentFilter(newAgent);
    onFilterChange({
      category: categoryFilter === 'all' ? undefined : categoryFilter,
      agent_id: newAgent === 'all' ? undefined : newAgent,
    });
  };

  return (
    <div className="event-filter-container">
      <div className="filter-group">
        <label htmlFor="event-category-filter" className="filter-label">
          Category:
        </label>
        <select
          id="event-category-filter"
          value={categoryFilter}
          onChange={handleCategoryChange}
          className="filter-select"
        >
          {CATEGORY_OPTIONS.map((category) => (
            <option key={category} value={category}>
              {category.charAt(0).toUpperCase() + category.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label htmlFor="event-agent-filter" className="filter-label">
          Agent:
        </label>
        <select
          id="event-agent-filter"
          value={agentFilter}
          onChange={handleAgentChange}
          className="filter-select"
        >
          <option value="all">All Agents</option>
          {agents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.role} ({agent.id.substring(0, 8)})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
