'use client';

import { useSystemStatus } from '@/hooks/useSystemStatus';
import './SystemHealthPanel.css';

export function SystemHealthPanel() {
  const { data, isLoading, error } = useSystemStatus();

  if (error) {
    return (
      <div className="system-health-panel system-health-panel--error">
        <div className="system-health-panel__error">
          <span className="system-health-panel__error-icon">⚠</span>
          <span>Failed to load system status</span>
          <span className="system-health-panel__error-detail">{error.message}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="system-health-panel">
      <div className="system-health-panel__header">
        <h3 className="system-health-panel__title">System Health</h3>
        {isLoading ? (
          <span className="system-health-panel__badge system-health-panel__badge--loading">...</span>
        ) : data ? (
          <span
            className={`system-health-panel__badge system-health-panel__badge--${data.overall}`}
          >
            <span className="system-health-panel__dot" />
            {data.overall.charAt(0).toUpperCase() + data.overall.slice(1)}
          </span>
        ) : null}
      </div>

      <div className="system-health-panel__grid">
        <div className="system-health-panel__metric">
          <span className="system-health-panel__metric-label">Agents</span>
          {isLoading ? (
            <span className="system-health-panel__skeleton" />
          ) : (
            <span className="system-health-panel__metric-value">
              {data ? `${data.agents.online}/${data.agents.total} online` : '—'}
            </span>
          )}
          {data && (data.agents.offline > 0 || data.agents.failed > 0) && (
            <span className="system-health-panel__metric-detail">
              {data.agents.failed > 0 && <span className="text-critical">{data.agents.failed} failed</span>}
              {data.agents.offline > 0 && <span className="text-warning">{data.agents.offline} offline</span>}
            </span>
          )}
        </div>

        <div className="system-health-panel__metric">
          <span className="system-health-panel__metric-label">Error Rate</span>
          {isLoading ? (
            <span className="system-health-panel__skeleton" />
          ) : (
            <span className="system-health-panel__metric-value">
              {data ? `${data.errors.rate_per_min}/min` : '—'}
            </span>
          )}
          {data && (
            <span className="system-health-panel__metric-detail">
              {data.errors.last_5_min > 0
                ? `${data.errors.last_5_min} in last 5 min`
                : 'No recent errors'}
            </span>
          )}
        </div>

        <div className="system-health-panel__metric">
          <span className="system-health-panel__metric-label">Rate Limit</span>
          {isLoading ? (
            <span className="system-health-panel__skeleton" />
          ) : (
            <span className="system-health-panel__metric-value">
              {data ? 'Active' : '—'}
            </span>
          )}
          {data && data.rate_limits?.rate_limits && (
            <span className="system-health-panel__metric-detail">
              {Object.entries(data.rate_limits.rate_limits)
                .map(([provider, limit]) => `${provider}: ${limit}`)
                .join(' · ') || 'No limits configured'}
            </span>
          )}
        </div>

        <div className="system-health-panel__metric">
          <span className="system-health-panel__metric-label">Last Updated</span>
          {isLoading ? (
            <span className="system-health-panel__skeleton" />
          ) : (
            <span className="system-health-panel__metric-value">
              {data
                ? new Date(data.updated_at).toLocaleTimeString()
                : '—'}
            </span>
          )}
        </div>
      </div>

      {data?.reconcile && (
        <div className="system-health-panel__reconcile" role="status">
          <span className="system-health-panel__reconcile-icon">↻</span>
          <span className="system-health-panel__reconcile-text">
            Last reconcile:{' '}
            {data.reconcile.orphans_recovered > 0 &&
              `${data.reconcile.orphans_recovered} orphans recovered, `}
            {data.reconcile.tasks_reset > 0 &&
              `${data.reconcile.tasks_reset} tasks reset, `}
            {data.reconcile.runs_failed > 0 &&
              `${data.reconcile.runs_failed} runs failed, `}
            {data.reconcile.orphans_recovered === 0 &&
              data.reconcile.tasks_reset === 0 &&
              data.reconcile.runs_failed === 0 &&
              'no drift detected, '}
            at{' '}
            {new Date(data.reconcile.ran_at).toLocaleTimeString()}
          </span>
        </div>
      )}
    </div>
  );
}

export default SystemHealthPanel;
