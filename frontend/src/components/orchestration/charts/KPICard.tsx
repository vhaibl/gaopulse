'use client';

import './charts.css';

export interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
}

export function KPICard({ title, value, subtitle }: KPICardProps) {
  return (
    <div className="kpi-card" data-testid="kpi-card">
      <span className="kpi-card-label">{title}</span>
      <p className="kpi-card-value">{value}</p>
      {subtitle && <p className="kpi-card-sublabel">{subtitle}</p>}
    </div>
  );
}

export default KPICard;
