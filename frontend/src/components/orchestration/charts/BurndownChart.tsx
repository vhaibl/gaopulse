'use client';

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
import type { BurndownDataPoint } from '@gaopulse/shared';
import { ChartContainer } from './ChartContainer';
import './charts.css';

export interface BurndownChartProps {
  data: BurndownDataPoint[];
  loading?: boolean;
  error?: Error | null;
}

export function BurndownChart({ data, loading, error }: BurndownChartProps) {
  return (
    <ChartContainer
      title="Burndown"
      loading={loading}
      error={error}
      empty={!loading && !error && data.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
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
          <Line
            type="monotone"
            dataKey="ideal_progress"
            name="Ideal"
            stroke="#8A9089"
            strokeDasharray="5 5"
            dot={false}
            strokeWidth={2}
          />
          <Line
            type="monotone"
            dataKey="remaining_tasks"
            name="Remaining"
            stroke="#0E9C82"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default BurndownChart;
