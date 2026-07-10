'use client';

import { useState } from 'react';
import { useMetrics } from '@/hooks/useMetrics';
import {
  KPICard,
  BurndownChart,
  TokenUsageChart,
  CostDistributionChart,
  TaskVelocityChart,
  AgentUtilizationChart,
  AgentActivityTimeline,
} from '@/components/orchestration/charts';
import './metrics-page.css';

const PERIODS = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
];

export default function MetricsPage() {
  const [period, setPeriod] = useState('7d');
  const { data, isLoading, error } = useMetrics(period);

  const summary = data?.summary;

  const formatTokens = (value: number | undefined): string => {
    if (value === undefined) return '—';
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
    return value.toString();
  };

  const formatCost = (value: number | undefined): string => {
    if (value === undefined) return '—';
    return `$${value.toFixed(4)}`;
  };

  return (
    <div className="metrics-page-container">
      <header className="metrics-header">
        <div className="metrics-header-content">
          <div>
            <h1>Metrics Dashboard</h1>
            <p className="metrics-subtitle">
              System-wide performance metrics and historical trends
            </p>
          </div>
          <div className="period-selector">
            <span className="period-selector-label">Period:</span>
            {PERIODS.map((p) => (
              <button
                key={p.value}
                className={`period-button ${period === p.value ? 'period-button-active' : ''}`}
                onClick={() => setPeriod(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          <strong>Error loading metrics:</strong> {error.message}
        </div>
      )}

      <div className="kpi-grid">
        <KPICard
          title="Total Agents"
          value={summary?.totalAgents ?? '—'}
          subtitle={summary ? `${summary.activeTasks} active tasks` : undefined}
        />
        <KPICard
          title="Active Tasks"
          value={summary?.activeTasks ?? '—'}
          subtitle={summary ? `${summary.totalTasks} total tasks` : undefined}
        />
        <KPICard
          title="Total Cost"
          value={formatCost(summary?.totalCost)}
          subtitle="USD"
        />
        <KPICard
          title="Tokens Consumed"
          value={formatTokens(summary?.totalTokens)}
          subtitle="Total"
        />
      </div>

      <div className="charts-grid">
        <BurndownChart
          data={data?.burndown || []}
          loading={isLoading}
          error={error}
        />

        <TokenUsageChart
          data={data?.tokenUsage || []}
          loading={isLoading}
          error={error}
        />

        <CostDistributionChart
          data={data?.costDistribution || []}
          loading={isLoading}
          error={error}
        />

        <TaskVelocityChart
          data={data?.velocity || []}
          loading={isLoading}
          error={error}
        />

        <AgentUtilizationChart
          data={data?.utilization || []}
          loading={isLoading}
          error={error}
        />

        <AgentActivityTimeline
          data={data?.utilization || []}
          loading={isLoading}
          error={error}
        />
      </div>
    </div>
  );
}
