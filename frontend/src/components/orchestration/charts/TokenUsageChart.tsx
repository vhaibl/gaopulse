'use client';

import { useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { TokenUsageDataPoint } from '@gaopulse/shared';
import { ChartContainer } from './ChartContainer';
import { AGENT_ROLES, getRoleColor } from './colors';
import './charts.css';

export interface TokenUsageChartProps {
  data: TokenUsageDataPoint[];
  loading?: boolean;
  error?: Error | null;
}

export function TokenUsageChart({ data, loading, error }: TokenUsageChartProps) {
  const chartData = useMemo(() => {
    const byLabel = new Map<string, Record<string, number>>();
    for (const point of data) {
      const label = point.label || point.timestamp;
      if (!byLabel.has(label)) {
        byLabel.set(label, {});
      }
      const bucket = byLabel.get(label)!;
      bucket[point.agent_role] = (bucket[point.agent_role] || 0) + point.tokens;
    }
    return Array.from(byLabel.entries()).map(([label, roles]) => ({
      label,
      ...roles,
    }));
  }, [data]);

  const presentRoles = useMemo(() => {
    const roles = new Set(data.map((d) => d.agent_role));
    return AGENT_ROLES.filter((r) => roles.has(r));
  }, [data]);

  return (
    <ChartContainer
      title="Token Usage by Role"
      loading={loading}
      error={error}
      empty={!loading && !error && data.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
          <YAxis stroke="var(--text-secondary)" fontSize={12} />
          <Tooltip
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              color: 'var(--text-primary)',
            }}
          />
          <Legend />
          {presentRoles.map((role) => (
            <Line
              key={role}
              type="monotone"
              dataKey={role}
              name={role}
              stroke={getRoleColor(role)}
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default TokenUsageChart;
