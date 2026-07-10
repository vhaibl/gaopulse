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
import { getRoleColor } from './colors';
import './charts.css';

export interface AgentActivityTimelineProps {
  data: AgentUtilization[];
  loading?: boolean;
  error?: Error | null;
}

export function AgentActivityTimeline({ data, loading, error }: AgentActivityTimelineProps) {
  const chartData = data.map((d) => ({
    ...d,
    label: `${d.agent_role} (${d.agent_id.slice(0, 8)})`,
    active_hours: Math.round((d.active_time_minutes / 60) * 10) / 10,
  }));

  return (
    <ChartContainer
      title="Agent Activity Timeline"
      loading={loading}
      error={error}
      empty={!loading && !error && data.length === 0}
      fullWidth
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
            formatter={(value: any) => [`${value}h`, 'Active Time']}
          />
          <Bar dataKey="active_hours" name="Active Hours" radius={[0, 4, 4, 0]}>
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={getRoleColor(entry.agent_role)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default AgentActivityTimeline;
