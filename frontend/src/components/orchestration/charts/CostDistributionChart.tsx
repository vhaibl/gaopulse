'use client';

import { useCallback, useMemo, useRef } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { PieLabelRenderProps } from 'recharts';
import type { CostDistribution } from '@gaopulse/shared';
import { ChartContainer } from './ChartContainer';
import { getRoleColor } from './colors';
import './charts.css';

export interface CostDistributionChartProps {
  data: CostDistribution[];
  loading?: boolean;
  error?: Error | null;
}

interface ChartEntry {
  role: string;
  cost: number;
  tokens: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildChartData(data: CostDistribution[]): ChartEntry[] {
  const byRole = new Map<string, ChartEntry>();
  for (const entry of data) {
    const role = entry.agent_role;
    const prev = byRole.get(role) ?? { role, cost: 0, tokens: 0 };
    prev.cost = round2(prev.cost + (parseFloat(entry.cost_usd) || 0));
    prev.tokens += entry.tokens_consumed || 0;
    byRole.set(role, prev);
  }
  return Array.from(byRole.values());
}

/** Stable serialisation — only changes when rounded values differ. */
function stableKey(data: CostDistribution[]): string {
  return data
    .map((d) => `${d.agent_role}:${round2(parseFloat(d.cost_usd) || 0)}`)
    .sort()
    .join('|');
}

function CostDistributionChart({ data, loading, error }: CostDistributionChartProps) {
  const stableRef = useRef<ChartEntry[]>([]);

  const chartData = useMemo(() => {
    const next = buildChartData(data);
    if (stableRef.current.length === 0) {
      stableRef.current = next;
    } else if (stableKey(data) !== stableKey(Array.from(stableRef.current, (e) => ({
      agent_role: e.role,
      cost_usd: String(e.cost),
      tokens_consumed: e.tokens,
    }) as unknown as CostDistribution))) {
      stableRef.current = next;
    }
    return stableRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableKey(data)]);

  const total = useMemo(() => chartData.reduce((s, c) => s + c.cost, 0), [chartData]);

  const renderLabel = useCallback(
    (props: PieLabelRenderProps) => {
      // nameKey="role" → props.name is the role; dataKey="cost" → props.value is the cost.
      const role = String(props.name ?? '');
      const cost = Number(props.value ?? 0);
      const pct = total > 0 ? (cost / total) * 100 : 0;
      return `${role} $${cost.toFixed(2)} (${pct < 0.1 ? '<0.1' : pct.toFixed(1)}%)`;
    },
    [total],
  );

  const tooltipFormatter = useCallback(
    (value: unknown) => `$${Number(value ?? 0).toFixed(2)}`,
    [],
  );

  return (
    <ChartContainer
      title="Cost Distribution"
      loading={loading}
      error={error}
      empty={!loading && !error && data.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="cost"
            nameKey="role"
            cx="50%"
            cy="50%"
            outerRadius={90}
            label={renderLabel}
            isAnimationActive={false}
          >
            {chartData.map((entry) => (
              <Cell key={entry.role} fill={getRoleColor(entry.role)} />
            ))}
          </Pie>
          <Tooltip
            formatter={tooltipFormatter}
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              color: 'var(--text-primary)',
            }}
          />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

/** Stable data reference — poll data only triggers re-render when rounded values differ. */
export { CostDistributionChart };
export default CostDistributionChart;
