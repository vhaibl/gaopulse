'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import type { AgentUtilization } from '@gaopulse/shared';
import { ChartContainer } from './ChartContainer';
import { getStatusColor } from './colors';
import './charts.css';

export interface AgentUtilizationChartProps {
  data: AgentUtilization[];
  loading?: boolean;
  error?: Error | null;
}

export function AgentUtilizationChart({ data, loading, error }: AgentUtilizationChartProps) {
  const chartData = data.map((d) => ({
    ...d,
    label: `${d.agent_role} (${d.agent_id.slice(0, 8)})`,
  }));

  return (
    <ChartContainer
      title="Agent Utilization"
      loading={loading}
      error={error}
      empty={!loading && !error && data.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 8, right: 16, bottom: 8, left: 40 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis type="number" stroke="var(--text-secondary)" fontSize={12} />
          <YAxis
            type="category"
            dataKey="label"
            stroke="var(--text-secondary)"
            fontSize={12}
            width={120}
          />
          <Tooltip
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              color: 'var(--text-primary)',
            }}
            formatter={(value: any) => [`${value}%`, 'Utilization']}
          />
          <Bar dataKey="utilization_percent" name="Utilization" radius={[0, 4, 4, 0]}>
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={getStatusColor(entry.status)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default AgentUtilizationChart;
