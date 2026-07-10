'use client';

import type { ReactNode } from 'react';
import './charts.css';

export interface ChartContainerProps {
  title: string;
  loading?: boolean;
  error?: Error | null;
  empty?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

export function ChartContainer({
  title,
  loading = false,
  error = null,
  empty = false,
  fullWidth = false,
  children,
}: ChartContainerProps) {
  const className = `chart-card ${fullWidth ? 'chart-card-full' : ''}`;

  let content = children;
  if (error) {
    content = <div className="chart-error" role="alert">{error.message || 'Failed to load chart'}</div>;
  } else if (loading) {
    content = <div className="chart-loading">Loading chart data…</div>;
  } else if (empty) {
    content = <div className="chart-empty">No data available for this chart</div>;
  }

  return (
    <div className={className}>
      <h3 className="chart-card-title">{title}</h3>
      <div className="chart-wrapper">{content}</div>
    </div>
  );
}

export default ChartContainer;
