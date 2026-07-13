'use client';

import { useState, useMemo } from 'react';
import { useMetrics } from '@/hooks/useMetrics';
import type { AgentRole } from '@gaopulse/shared';
import './cost-dashboard.css';

const PERIODS = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
] as const;

type PeriodValue = (typeof PERIODS)[number]['value'];

// Categorical palette aligned with the design-system accent family.
// Each role maps deterministically to a hue so cards stay consistent across renders.
const ROLE_COLORS: Record<AgentRole, string> = {
  researcher: '#22E6B5',
  architect: '#3A86FF',
  planner: '#9B5DE5',
  task_manager: '#F0B429',
  implementor: '#F08080',
  reviewer: '#00F5D4',
  account_manager: '#F15BB5',
  explorer: '#E6C229',
  verifier: '#4682B4',
  integrator: '#17C29B',
  manager: '#B8770F',
};

const FALLBACK_COLOR = '#5F7A70';

function colorForRole(role: AgentRole): string {
  return ROLE_COLORS[role] ?? FALLBACK_COLOR;
}

function capitalize(role: AgentRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function formatTokens(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString();
}

function formatCost(usd: number): string {
  if (usd >= 1) return `$${usd.toFixed(2)}`;
  if (usd >= 0.01) return `$${usd.toFixed(3)}`;
  if (usd > 0) return `$${usd.toFixed(4)}`;
  return '$0';
}

export default function CostDashboardPage() {
  const [period, setPeriod] = useState<PeriodValue>('7d');
  const { data, isLoading, error, refetch } = useMetrics(period);

  const summary = data?.summary;
  const costDistribution = data?.costDistribution ?? [];
  const tokenUsage = data?.tokenUsage ?? [];

  // Aggregate per-role data from costDistribution — sum cost/tokens by role
  const rolesData = useMemo(
    () => {
      const byRole = new Map<string, { role: AgentRole; label: string; cost: number; tokens: number }>();
      for (const r of costDistribution) {
        const role = r.agent_role;
        const existing = byRole.get(role);
        const cost = parseFloat(r.cost_usd) || 0;
        const tokens = r.tokens_consumed || 0;
        if (existing) {
          existing.cost += cost;
          existing.tokens += tokens;
        } else {
          byRole.set(role, { role, label: capitalize(role), cost, tokens });
        }
      }
      // Compute percentages from aggregated costs
      const totalCostSum = [...byRole.values()].reduce((s, v) => s + v.cost, 0);
      return [...byRole.values()]
        .map((v) => ({
          ...v,
          percentage: totalCostSum > 0 ? (v.cost / totalCostSum) * 100 : 0,
        }))
        .sort((a, b) => b.cost - a.cost);
    },
    [costDistribution],
  );

  const totalCost = summary?.totalCost ?? 0;
  const totalTokens = summary?.totalTokens ?? 0;
  const totalTasks = summary?.totalTasks ?? 0;
  const completedTasks = summary?.completedTasks ?? 0;
  const activeTasks = summary?.activeTasks ?? 0;

  // Top cost contributors — individual agents (workers), not role aggregates.
  // Each row = one real agent's spend in the period, sorted desc, top 6.
  const topCostAgents = useMemo(
    () =>
      [...costDistribution]
        .map((c) => ({
          agent_id: c.agent_id,
          role: c.agent_role,
          label: capitalize(c.agent_role),
          cost: parseFloat(c.cost_usd) || 0,
          tokens: c.tokens_consumed || 0,
          percentage: c.percentage || 0,
        }))
        .sort((a, b) => b.cost - a.cost)
        .slice(0, 6),
    [costDistribution],
  );

  // Spark series from tokenUsage timestamps (real, aggregated per period point)
  const sparkSeries = useMemo(
    () =>
      tokenUsage.map((point) => ({
        label: point.label ?? point.timestamp,
        tokens: point.tokens,
      })),
    [tokenUsage],
  );

  const hasCostData = rolesData.length > 0;
  const hasSparkData = sparkSeries.length > 0;

  return (
    <div className="cost-dashboard">
      <header className="cost-dashboard__header">
        <div className="cost-dashboard__heading">
          <h1 className="page-title">Cost Dashboard</h1>
          <p className="page-description">
            Token usage and cost breakdown across agents. Updated every 5 seconds.
          </p>
        </div>
        <div className="cost-dashboard__period" role="group" aria-label="Time period">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              className={`period-pill ${period === p.value ? 'period-pill--active' : ''}`}
              onClick={() => setPeriod(p.value)}
              aria-pressed={period === p.value}
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          <strong>Error loading metrics:</strong> {error.message}
          <button type="button" className="error-banner__retry" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {/* KPI summary row */}
      <section className="cost-dashboard__kpis" aria-label="Summary">
        <article className="kpi-card">
          <span className="kpi-card__label">Total cost</span>
          <span className="kpi-card__value">{formatCost(totalCost)}</span>
        </article>
        <article className="kpi-card">
          <span className="kpi-card__label">Total tokens</span>
          <span className="kpi-card__value">{formatTokens(totalTokens)}</span>
        </article>
        <article className="kpi-card">
          <span className="kpi-card__label">Tasks</span>
          <span className="kpi-card__value">{totalTasks.toLocaleString()}</span>
          <span className="kpi-card__sub">
            {completedTasks} done · {activeTasks} active
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-card__label">Agents</span>
          <span className="kpi-card__value">{rolesData.length.toLocaleString()}</span>
        </article>
      </section>

      <div className="cost-dashboard__grid">
        {/* LEFT COLUMN */}
        <div className="cost-dashboard__column">
          <section className="cost-card" aria-label="Cost by agent role">
            <header className="cost-card__header">
              <h2 className="cost-card__title">Cost by role</h2>
              <p className="cost-card__subtitle">USD share per agent role</p>
            </header>

            {isLoading && !hasCostData ? (
              <div className="cost-card__empty">Loading…</div>
            ) : !hasCostData ? (
              <div className="cost-card__empty">
                No cost data recorded for the selected period.
              </div>
            ) : (
              <div className="bars">
                {rolesData.map((r) => (
                  <div key={r.role} className="bar-row">
                    <div className="bar-row__head">
                      <span className="bar-row__role">{r.label}</span>
                      <span className="bar-row__stats">
                        {formatCost(r.cost)} <span aria-hidden>·</span>{' '}
                        {r.percentage.toFixed(1)}%
                      </span>
                    </div>
                    <div className="bar-track" aria-hidden>
                      <div
                        className="bar-fill"
                        style={{
                          width: `${Math.max(r.percentage, 1)}%`,
                          backgroundColor: colorForRole(r.role),
                        }}
                      />
                    </div>
                    <div className="bar-row__foot">{formatTokens(r.tokens)} tokens</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="cost-card" aria-label="Role waterfall of task activity">
            <header className="cost-card__header">
              <h2 className="cost-card__title">Sequential tasks</h2>
              <p className="cost-card__subtitle">Role waterfall of task activity</p>
            </header>

            {hasCostData ? (
              <div className="waterfall">
                {rolesData.map((r) => {
                  const ticks = Math.max(Math.round(r.percentage / 10), 1);
                  return (
                    <div key={r.role} className="waterfall__row">
                      <div className="waterfall__label">{r.label}</div>
                      <div className="waterfall__track">
                        {Array.from({ length: ticks }).map((_, i) => (
                          <span
                            key={i}
                            className="waterfall__tick"
                            style={{
                              left: `${(i / ticks) * 100 + 2}%`,
                              backgroundColor: colorForRole(r.role),
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="cost-card__empty">No activity recorded for the selected period.</div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div className="cost-dashboard__column">
          <section className="cost-card" aria-label="Tokens over time">
            <header className="cost-card__header">
              <h2 className="cost-card__title">Token usage over time</h2>
              <p className="cost-card__subtitle">
                {hasSparkData ? `${sparkSeries.length} data points` : 'No data'}
              </p>
            </header>

            {hasSparkData ? (
              <>
                <div
                  className="spark-bar"
                  role="img"
                  aria-label={`Token usage over ${period}`}
                >
                  {sparkSeries.map((p, i) => {
                    const max = Math.max(...sparkSeries.map((s) => s.tokens), 1);
                    const heightPct = Math.max((p.tokens / max) * 100, 4);
                    return (
                      <div
                        key={`${p.label}-${i}`}
                        className="spark-bar__col"
                        style={{ height: `${heightPct}%` }}
                        title={`${p.label}: ${formatTokens(p.tokens)}`}
                      />
                    );
                  })}
                </div>
                <div className="spark-legend">
                  {rolesData.slice(0, 6).map((r) => (
                    <span key={r.role} className="legend-item">
                      <span
                        className="legend-dot"
                        style={{ backgroundColor: colorForRole(r.role) }}
                      />
                      {r.label} {r.tokens > 0 ? formatTokens(r.tokens) : ''}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div className="cost-card__empty">
                {isLoading ? 'Loading…' : 'No token usage recorded for the selected period.'}
              </div>
            )}
          </section>

          <section className="cost-card" aria-label="Token composition">
            <header className="cost-card__header">
              <h2 className="cost-card__title">Tokens</h2>
              <p className="cost-card__subtitle">{formatTokens(totalTokens)} total</p>
            </header>

            <div className="tokens-block">
              <span className="tokens-block__label">By role</span>
              {hasCostData ? (
                <>
                  <div
                    className="multi-bar"
                    role="img"
                    aria-label="Token share by role"
                  >
                    {rolesData.map((r) => (
                      <div
                        key={r.role}
                        className="multi-bar__segment"
                        style={{
                          width: `${r.percentage}%`,
                          backgroundColor: colorForRole(r.role),
                        }}
                      />
                    ))}
                  </div>
                  <div className="tokens-block__legend">
                    {rolesData.map((r) => (
                      <span key={r.role} className="legend-item">
                        <span
                          className="legend-dot"
                          style={{ backgroundColor: colorForRole(r.role) }}
                        />
                        {r.label} {formatTokens(r.tokens)}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <div className="cost-card__empty">No role data available.</div>
              )}
            </div>
          </section>

          <section className="cost-card" aria-label="Top cost contributors">
            <header className="cost-card__header">
              <h2 className="cost-card__title">Spikes</h2>
              <p className="cost-card__subtitle">Top cost agents · individual worker detail</p>
            </header>

            {topCostAgents.length > 0 ? (
              <ul className="spike-list">
                {topCostAgents.map((a) => {
                  const maxCost = topCostAgents[0]?.cost || 1;
                  const widthPct = Math.max((a.cost / maxCost) * 100, 2);
                  return (
                    <li key={a.agent_id} className="spike-row">
                      <span className="spike-row__id">{a.agent_id.slice(0, 6)}</span>
                      <span className="spike-row__role">{a.label}</span>
                      <span className="spike-row__bar">
                        <span
                          className="spike-row__fill"
                          style={{ width: `${widthPct}%` }}
                        />
                      </span>
                      <span className="spike-row__value">{a.percentage.toFixed(1)}%</span>
                      <span className="spike-row__tokens">{formatTokens(a.tokens)}</span>
                      <span className="spike-row__cost">{formatCost(a.cost)}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="cost-card__empty">No cost data recorded.</div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
