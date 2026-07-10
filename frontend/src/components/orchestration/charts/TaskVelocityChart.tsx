'use client';

import { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { VelocityDataPoint } from '@gaopulse/shared';
import { ChartContainer } from './ChartContainer';
import './charts.css';

export interface TaskVelocityChartProps {
  data: VelocityDataPoint[];
  loading?: boolean;
  error?: Error | null;
}

export function TaskVelocityChart({ data, loading, error }: TaskVelocityChartProps) {
  const chartData = useMemo(() => {
    return data.map((d) => ({
      label: d.label || d.period,
      completed: d.tasks_completed,
      failed: d.tasks_failed,
    }));
  }, [data]);

  return (
    <ChartContainer
      title="Task Velocity"
      loading={loading}
      error={error}
      empty={!loading && !error && data.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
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
          <Area
            type="monotone"
            dataKey="completed"
            name="Completed"
            stackId="1"
            stroke="#0E9C82"
            fill="#0E9C82"
            fillOpacity={0.5}
          />
          <Area
            type="monotone"
            dataKey="failed"
            name="Failed"
            stackId="1"
            stroke="#C1432E"
            fill="#C1432E"
            fillOpacity={0.5}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default TaskVelocityChart;
