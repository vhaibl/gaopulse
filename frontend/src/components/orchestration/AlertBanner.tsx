'use client';

import { useState } from 'react';
import { useCriticalEvents, type CriticalAlert } from '@/hooks/useCriticalEvents';
import './AlertBanner.css';

export interface AlertBannerProps {
  maxVisible?: number;
}

const DEFAULT_MAX_VISIBLE = 5;

function alertIcon(type: CriticalAlert['type']): string {
  switch (type) {
    case 'agent_offline':
      return '🔌';
    case 'task_failure':
      return '⚠';
    case 'high_error_rate':
      return '📈';
    default:
      return '✕';
  }
}

export function AlertBanner({ maxVisible = DEFAULT_MAX_VISIBLE }: AlertBannerProps) {
  const { alerts, dismissAlert, clearAll } = useCriticalEvents();
  const [showAll, setShowAll] = useState(false);

  if (alerts.length === 0) return null;

  const visibleCount = showAll ? alerts.length : Math.min(maxVisible, alerts.length);
  const visible = alerts.slice(0, visibleCount);
  const hiddenCount = alerts.length - visible.length;

  return (
    <div className="alert-banner" role="alert" aria-live="assertive">
      {visible.map((alert) => (
        <div
          key={alert.id}
          className={`alert-banner__item alert-banner__item--${alert.severity}`}
        >
          <span className="alert-banner__icon">{alertIcon(alert.type)}</span>
          <span className="alert-banner__message">{alert.message}</span>
          <span className="alert-banner__time">
            {new Date(alert.timestamp).toLocaleTimeString()}
          </span>
          <button
            type="button"
            className="alert-banner__dismiss"
            onClick={() => dismissAlert(alert.id)}
            aria-label="Dismiss alert"
          >
            ✕
          </button>
        </div>
      ))}
      {!showAll && hiddenCount > 0 && (
        <button
          type="button"
          className="alert-banner__more"
          onClick={() => setShowAll(true)}
        >
          +{hiddenCount} more
        </button>
      )}
      {showAll && alerts.length > maxVisible && (
        <button
          type="button"
          className="alert-banner__clear"
          onClick={() => {
            clearAll();
            setShowAll(false);
          }}
        >
          Clear all
        </button>
      )}
    </div>
  );
}

export default AlertBanner;
