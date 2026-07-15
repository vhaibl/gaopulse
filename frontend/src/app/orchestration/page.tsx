'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import AgentTable from '@/components/orchestration/AgentTable';
import AgentGrid from '@/components/orchestration/AgentGrid';
import AgentGridSkeleton from '@/components/orchestration/AgentGridSkeleton';
import { SystemHealthPanel } from '@/components/orchestration/SystemHealthPanel';
import { useAgentSubscription } from '@/hooks/useAgentSubscription';
import { useMetrics } from '@/hooks/useMetrics';
import {
  KPICard,
  BurndownChart,
  TokenUsageChart,
  CostDistributionChart,
  TaskVelocityChart,
  AgentUtilizationChart,
} from '@/components/orchestration/charts';
import './dashboard.css';

// Code-split heavy modals (only loaded when opened).
const SpawnAgentModal = dynamic(
  () => import('@/components/orchestration/SpawnAgentModal').then((m) => m.default),
  {
    loading: () => (
      <div className="modal-backdrop">
        <div className="modal-loading"><div className="spinner" /></div>
      </div>
    ),
    ssr: false,
  }
);

const AgentDetailModal = dynamic(
  () => import('@/components/orchestration/AgentDetailModal').then((m) => m.default),
  {
    loading: () => (
      <div className="modal-backdrop">
        <div className="modal-loading"><div className="spinner" /></div>
      </div>
    ),
    ssr: false,
  }
);

export default function OrchestrationDashboard() {
  const queryClient = useQueryClient();
  const { agents, isLoading, error } = useAgentSubscription();
  const {
    data: metrics,
    isLoading: metricsLoading,
    error: metricsError,
  } = useMetrics('7d');
  const [isSpawnModalOpen, setIsSpawnModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  const summary = metrics?.summary;
  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(value);

  const formatNumber = (value: number) =>
    new Intl.NumberFormat('en-US').format(value);

  const formatTokens = (value: number) => {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
    return formatNumber(value);
  };

  const handleFilterChange = (filters: { status?: string; role?: string }) => {
    console.log('Filter changed:', filters);
    // Filters are applied within AgentTable component
  };

  const handleSortChange = (sortBy: string) => {
    console.log('Sort changed:', sortBy);
    // Sorting is applied within AgentTable component
  };

  const handleKillAgent = (_agentId: string) => {
    queryClient.invalidateQueries({ queryKey: ['orchestration', 'agents'] });
  };

  const handleViewDetails = (agentId: string) => {
    setSelectedAgentId(agentId);
    setIsDetailModalOpen(true);
  };

  const handleSpawnSuccess = () => {
    // Modal will auto-refresh the agent list via React Query invalidation
    console.log('Agent spawned successfully');
  };

  return (
    <div className="dashboard-container">
      <header className="dashboard-header">
        <div className="dashboard-header-content">
          <div>
            <h1>Agent Monitor Dashboard</h1>
            <p className="dashboard-subtitle">
              Monitor and manage orchestrated agents in real-time
            </p>
          </div>
          <div className="dashboard-actions">
            <div className="view-toggle">
              <button
                className={`view-toggle-button ${
                  viewMode === 'grid' ? 'view-toggle-button-active' : ''
                }`}
                onClick={() => setViewMode('grid')}
              >
                Grid
              </button>
              <button
                className={`view-toggle-button ${
                  viewMode === 'table' ? 'view-toggle-button-active' : ''
                }`}
                onClick={() => setViewMode('table')}
              >
                Table
              </button>
            </div>
            <button
              className="spawn-agent-button"
              onClick={() => setIsSpawnModalOpen(true)}
            >
              <span className="button-icon">+</span>
              Spawn Agent
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="error-banner">
          <strong>Error loading agents:</strong> {error.message}
        </div>
      )}

      {metricsError && (
        <div className="error-banner">
          <strong>Error loading metrics:</strong> {metricsError.message}
        </div>
      )}

      <SystemHealthPanel />

      <section className="kpi-grid" aria-label="Key metrics">
        <KPICard
          title="Total Agents"
          value={summary ? formatNumber(summary.totalAgents) : metricsLoading ? '...' : '0'}
          subtitle={summary ? `${summary.activeTasks} active tasks` : undefined}
        />
        <KPICard
          title="Tasks Completed"
          value={
            summary
              ? formatNumber(summary.completedTasks)
              : metricsLoading
                ? '...'
                : '0'
          }
          subtitle={summary ? `${summary.failedTasks} failed` : undefined}
        />
        <KPICard
          title="Total Cost"
          value={
            summary
              ? formatCurrency(summary.totalCost)
              : metricsLoading
                ? '...'
                : '$0.00'
          }
          subtitle={summary ? `${formatTokens(summary.totalTokens)} tokens` : undefined}
        />
        <KPICard
          title="Total Tokens"
          value={
            summary
              ? formatTokens(summary.totalTokens)
              : metricsLoading
                ? '...'
                : '0'
          }
          subtitle={summary ? `${summary.totalTasks} total tasks` : undefined}
        />
      </section>

      {isLoading ? (
        <AgentGridSkeleton count={6} />
      ) : viewMode === 'grid' ? (
        <AgentGrid
          agents={agents}
          onFilterChange={handleFilterChange}
          onSortChange={handleSortChange}
          onViewDetails={handleViewDetails}
          onKill={handleKillAgent}
        />
      ) : (
        <AgentTable
          agents={agents}
          onFilterChange={handleFilterChange}
          onSortChange={handleSortChange}
          onViewDetails={handleViewDetails}
          onKill={handleKillAgent}
        />
      )}

      <section className="chart-grid" aria-label="Metrics charts">
        <BurndownChart
          data={metrics?.burndown ?? []}
          loading={metricsLoading}
          error={metricsError}
        />
        <TokenUsageChart
          data={metrics?.tokenUsage ?? []}
          loading={metricsLoading}
          error={metricsError}
        />
        <CostDistributionChart
          data={metrics?.costDistribution ?? []}
          loading={metricsLoading}
          error={metricsError}
        />
        <TaskVelocityChart
          data={metrics?.velocity ?? []}
          loading={metricsLoading}
          error={metricsError}
        />
        <AgentUtilizationChart
          data={metrics?.utilization ?? []}
          loading={metricsLoading}
          error={metricsError}
        />
      </section>

      <AnimatePresence>
        {isSpawnModalOpen && (
          <SpawnAgentModal
            isOpen={isSpawnModalOpen}
            onClose={() => setIsSpawnModalOpen(false)}
            onSuccess={handleSpawnSuccess}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isDetailModalOpen && (
          <AgentDetailModal
            isOpen={isDetailModalOpen}
            onClose={() => {
              setIsDetailModalOpen(false);
              setSelectedAgentId(null);
            }}
            agentId={selectedAgentId}
            onKill={handleKillAgent}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

