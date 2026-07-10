'use client';

import { useEffect, useState, useCallback } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

/* ---------- types ---------- */
type AgentStatus = 'working' | 'idle' | 'paused' | 'offline';
type AgentRole = 'planner' | 'implementer' | 'reviewer' | 'integrator' | 'manager';

interface AgentMetrics {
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

interface Agent {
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

interface AggregateMetrics {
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

interface BurndownPoint {
  date: string;
  openIssues: number;
  openPRs: number;
  totalOpen: number;
  completedToday: number;
}

/* ---------- helpers ---------- */
const statusColor: Record<AgentStatus, string> = {
  working: 'var(--signal)',
  idle: 'var(--text-secondary)',
  paused: 'var(--warning)',
  offline: 'var(--error)',
};

const statusBg: Record<AgentStatus, string> = {
  working: 'rgba(14,156,130,0.12)',
  idle: 'rgba(107,114,128,0.10)',
  paused: 'rgba(234,179,8,0.12)',
  offline: 'rgba(239,68,68,0.12)',
};

const roleEmoji: Record<AgentRole, string> = {
  planner: '📋',
  implementer: '⚙️',
  reviewer: '🔍',
  integrator: '🔗',
  manager: '👔',
};

function fmtCost(v: number): string {
  return v < 1 ? `$${v.toFixed(4)}` : `$${v.toFixed(2)}`;
}

function fmtDuration(seconds: number): string {
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  const now = Date.now();
  const diff = now - d.getTime();
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

/* ---------- sub-components ---------- */

function MetricCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 12,
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      minWidth: 160,
    }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>{value}</span>
      {sub && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{sub}</span>}
    </div>
  );
}

function StatusBadge({ status }: { status: AgentStatus }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      padding: '3px 10px',
      borderRadius: 9999,
      fontSize: 12,
      fontWeight: 600,
      background: statusBg[status],
      color: statusColor[status],
    }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: statusColor[status] }} />
      {status}
    </span>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{
        flex: 1,
        height: 6,
        background: 'var(--border)',
        borderRadius: 3,
        overflow: 'hidden',
        maxWidth: 100,
      }}>
        <div style={{
          height: '100%',
          width: `${value}%`,
          background: 'var(--signal)',
          borderRadius: 3,
          transition: 'width 0.6s ease',
        }} />
      </div>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 32 }}>{value}%</span>
    </div>
  );
}

function BurndownChart({ data }: { data: BurndownPoint[] }) {
  if (!data.length) return null;
  const W = 700, H = 200, PAD = 40;
  const maxVal = Math.max(...data.map((d) => d.totalOpen), 1);
  const xScale = (i: number) => PAD + (i / (data.length - 1)) * (W - PAD * 2);
  const yScale = (v: number) => H - PAD - (v / maxVal) * (H - PAD * 2);

  const linePoints = data.map((d, i) => `${xScale(i)},${yScale(d.totalOpen)}`).join(' ');
  const issuePoints = data.map((d, i) => `${xScale(i)},${yScale(d.openIssues)}`).join(' ');

  // X-axis labels (every 5th day)
  const xLabels = data.filter((_, i) => i % 5 === 0 || i === data.length - 1);

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, overflow: 'hidden' }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 12 }}>Burndown Chart</h3>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
        {/* Grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const y = yScale(frac * maxVal);
          return (
            <g key={frac}>
              <line x1={PAD} y1={y} x2={W - PAD} y2={y} stroke="var(--border)" strokeWidth={1} />
              <text x={PAD - 4} y={y + 4} textAnchor="end" fontSize={10} fill="var(--text-secondary)">{Math.round(frac * maxVal)}</text>
            </g>
          );
        })}
        {/* X labels */}
        {xLabels.map((d) => {
          const idx = data.indexOf(d);
          return (
            <text key={d.date} x={xScale(idx)} y={H - 5} textAnchor="middle" fontSize={9} fill="var(--text-secondary)">
              {d.date.slice(5)}
            </text>
          );
        })}
        {/* Total open line */}
        <polyline points={linePoints} fill="none" stroke="var(--signal)" strokeWidth={2.5} />
        {/* Issues only line */}
        <polyline points={issuePoints} fill="none" stroke="var(--text-secondary)" strokeWidth={1.5} strokeDasharray="4 3" />
        {/* Legend */}
        <line x1={W - PAD - 120} y1={12} x2={W - PAD - 100} y2={12} stroke="var(--signal)" strokeWidth={2.5} />
        <text x={W - PAD - 96} y={16} fontSize={10} fill="var(--text-secondary)">Total open</text>
        <line x1={W - PAD - 120} y1={28} x2={W - PAD - 100} y2={28} stroke="var(--text-secondary)" strokeWidth={1.5} strokeDasharray="4 3" />
        <text x={W - PAD - 96} y={32} fontSize={10} fill="var(--text-secondary)">Issues only</text>
      </svg>
    </div>
  );
}

/* ---------- main page ---------- */
export default function AgentMonitorPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [metrics, setMetrics] = useState<AggregateMetrics | null>(null);
  const [burndown, setBurndown] = useState<BurndownPoint[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (roleFilter) params.set('role', roleFilter);

      const qs = params.toString() ? `?${params.toString()}` : '';

      const [agentsRes, metricsRes, burndownRes] = await Promise.all([
        fetch(`${API}/agents${qs}`),
        fetch(`${API}/agents/aggregate`),
        fetch(`${API}/agents/burndown?days=30`),
      ]);

      if (!agentsRes.ok || !metricsRes.ok || !burndownRes.ok) {
        throw new Error('Failed to fetch agent data');
      }

      const [agentsData, metricsData, burndownData] = await Promise.all([
        agentsRes.json(),
        metricsRes.json(),
        burndownRes.json(),
      ]);

      setAgents(agentsData.agents);
      setMetrics(metricsData);
      setBurndown(burndownData);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, roleFilter]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 6000);
    return () => clearInterval(interval);
  }, [fetchData]);

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
        Loading agent monitoring data…
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--error)' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ padding: '24px 32px', maxWidth: 1400, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
        Agent Monitoring
      </h1>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 24 }}>
        Real-time overview of all AI agents, their tasks, and performance metrics.
      </p>

      {/* Metric cards */}
      {metrics && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 24 }}>
          <MetricCard label="Active Agents" value={String(metrics.activeAgents)} sub={`of ${metrics.totalAgents} total`} />
          <MetricCard label="Success Rate" value={`${(metrics.successRate * 100).toFixed(1)}%`} />
          <MetricCard label="Total Cost" value={fmtCost(metrics.totalCostUsd)} sub={`${(metrics.totalTokens / 1000000).toFixed(1)}M tokens`} />
          <MetricCard label="Avg Resolution" value={fmtDuration(metrics.avgTimeToResolutionS)} />
          <MetricCard label="Tasks Done" value={String(metrics.totalTasksCompleted)} />
          <MetricCard label="In Progress" value={String(metrics.totalTasksInProgress)} />
        </div>
      )}

      {/* Burndown chart */}
      <div style={{ marginBottom: 24 }}>
        <BurndownChart data={burndown} />
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center' }}>
        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Filter:</label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)',
            background: 'var(--surface)', color: 'var(--text-primary)', fontSize: 13,
          }}
        >
          <option value="">All statuses</option>
          <option value="working">Working</option>
          <option value="idle">Idle</option>
          <option value="paused">Paused</option>
          <option value="offline">Offline</option>
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          style={{
            padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)',
            background: 'var(--surface)', color: 'var(--text-primary)', fontSize: 13,
          }}
        >
          <option value="">All roles</option>
          <option value="planner">Planner</option>
          <option value="implementer">Implementer</option>
          <option value="reviewer">Reviewer</option>
          <option value="integrator">Integrator</option>
          <option value="manager">Manager</option>
        </select>
      </div>

      {/* Agents table */}
      <div style={{
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 12, overflow: 'hidden',
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['Agent', 'Status', 'Role', 'Current Task', 'Progress', 'Cost', 'Success Rate', 'Last Active'].map((h) => (
                <th key={h} style={{
                  textAlign: 'left', padding: '10px 14px', fontWeight: 600,
                  color: 'var(--text-secondary)', fontSize: 11, textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => (
              <tr
                key={a.id}
                onClick={() => setSelectedAgent(a)}
                style={{
                  cursor: 'pointer',
                  borderBottom: '1px solid var(--border)',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--background)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {a.name}
                </td>
                <td style={{ padding: '10px 14px' }}>
                  <StatusBadge status={a.status} />
                </td>
                <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>
                  {roleEmoji[a.role]} {a.role}
                </td>
                <td style={{ padding: '10px 14px', color: 'var(--text-primary)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {a.currentTask?.title || '—'}
                </td>
                <td style={{ padding: '10px 14px' }}>
                  {a.currentTask ? <ProgressBar value={a.currentTask.progress} /> : '—'}
                </td>
                <td style={{ padding: '10px 14px', color: 'var(--text-primary)' }}>
                  {fmtCost(a.metrics.totalCostUsd)}
                </td>
                <td style={{ padding: '10px 14px', color: 'var(--text-primary)' }}>
                  {(a.metrics.successRate * 100).toFixed(1)}%
                </td>
                <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>
                  {fmtTime(a.lastActiveAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Agent detail modal */}
      {selectedAgent && (
        <div
          onClick={() => setSelectedAgent(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--surface)', borderRadius: 16, padding: 32,
              maxWidth: 520, width: '90%', maxHeight: '80vh', overflow: 'auto',
              boxShadow: '0 25px 50px rgba(0,0,0,0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>
                {roleEmoji[selectedAgent.role]} {selectedAgent.name}
              </h2>
              <button
                onClick={() => setSelectedAgent(null)}
                style={{
                  background: 'none', border: 'none', fontSize: 20, cursor: 'pointer',
                  color: 'var(--text-secondary)', padding: 4,
                }}
              >✕</button>
            </div>

            <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
              <StatusBadge status={selectedAgent.status} />
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{selectedAgent.role}</span>
            </div>

            {selectedAgent.currentTask && (
              <div style={{ background: 'var(--background)', borderRadius: 10, padding: 16, marginBottom: 20 }}>
                <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, textTransform: 'uppercase' }}>Current Task</h4>
                <p style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 8 }}>{selectedAgent.currentTask.title}</p>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {selectedAgent.currentTask.id} · {selectedAgent.currentTask.status}
                </p>
                <ProgressBar value={selectedAgent.currentTask.progress} />
              </div>
            )}

            <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 12, textTransform: 'uppercase' }}>Metrics</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                ['Total Runs', String(selectedAgent.metrics.totalRuns)],
                ['Success Rate', `${(selectedAgent.metrics.successRate * 100).toFixed(1)}%`],
                ['Total Cost', fmtCost(selectedAgent.metrics.totalCostUsd)],
                ['Avg Resolution', fmtDuration(selectedAgent.metrics.avgTimeToResolutionS)],
                ['Tasks Completed', String(selectedAgent.metrics.tasksCompleted)],
                ['Tasks Failed', String(selectedAgent.metrics.tasksFailed)],
                ['Tokens Used', `${(selectedAgent.metrics.totalTokens / 1000).toFixed(0)}K`],
                ['In Progress', String(selectedAgent.metrics.tasksInProgress)],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{k}</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
