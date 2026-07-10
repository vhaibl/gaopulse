'use client';

import { useMemo } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { CostDistribution } from '@gaopulse/shared';
import { ChartContainer } from './ChartContainer';
import { getRoleColor } from './colors';
import './charts.css';

export interface CostDistributionChartProps {
  data: CostDistribution[];
  loading?: boolean;
  error?: Error | null;
}

export function CostDistributionChart({ data, loading, error }: CostDistributionChartProps) {
  const chartData = useMemo(() => {
    const byRole = new Map<string, { role: string; cost: number; tokens: number }>();
    for (const entry of data) {
      const role = entry.agent_role;
      const existing = byRole.get(role) || { role, cost: 0, tokens: 0 };
      existing.cost += parseFloat(entry.cost_usd) || 0;
      existing.tokens += entry.tokens_consumed || 0;
      byRole.set(role, existing);
    }
    return Array.from(byRole.values());
  }, [data]);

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
            label
          >
            {chartData.map((entry) => (
              <Cell key={entry.role} fill={getRoleColor(entry.role)} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value: any) => `$${(Number(value) || 0).toFixed(4)}`}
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

export default CostDistributionChart;
