'use client';

import React from 'react';
import { List } from 'react-window';
import type { OrchestrationEvent, EventCategory } from '@gaopulse/shared';
import './EventLog.css';

export interface EventLogProps {
  events: OrchestrationEvent[];
  onViewDetails?: (id: string) => void;
}

// Helper to format relative time
function formatRelativeTime(timestamp: string): string {
  const now = Date.now();
  const eventTime = new Date(timestamp).getTime();
  const diffMs = now - eventTime;

  const seconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 5) {
    return 'Just now';
  } else if (seconds < 60) {
    return `${seconds}s ago`;
  } else if (minutes < 60) {
    return `${minutes}m ago`;
  } else if (hours < 24) {
    return `${hours}h ago`;
  } else {
    return `${days}d ago`;
  }
}

// Helper to get badge class based on category
function getCategoryBadgeClass(category: EventCategory): string {
  const baseClass = 'event-category-badge';
  const categoryClasses: Record<EventCategory, string> = {
    good: `${baseClass} event-category-badge--good`, // green (--diff-add)
    bad: `${baseClass} event-category-badge--bad`, // red (--diff-remove)
    warn: `${baseClass} event-category-badge--warn`, // amber (--accent-amber)
    info: `${baseClass} event-category-badge--info`, // blue
    attention: `${baseClass} event-category-badge--attention`, // amber
  };
  return categoryClasses[category] || `${baseClass} event-category-badge--info`;
}

// Helper to format severity indicator
function getSeverityIndicator(severity: string): React.ReactNode {
  if (severity === 'error' || severity === 'critical') {
    return <span className="severity-indicator severity-error">!</span>;
  }
  if (severity === 'warning') {
    return <span className="severity-indicator severity-warn">⚠</span>;
  }
  if (severity === 'debug') {
    return <span className="severity-indicator severity-debug">•</span>;
  }
  // info - no indicator needed
  return null;
}

export default function EventLog({ events, onViewDetails }: EventLogProps) {
  const ROW_HEIGHT = 56;
  const VIRTUALIZE_THRESHOLD = 100;

  if (events.length === 0) {
    return (
      <div className="event-log-empty">
        <div className="empty-icon">⚡</div>
        <h3 className="empty-title">No events recorded</h3>
        <p className="empty-message">
          Event stream is waiting for activity. Events will appear here in real-time as agents and tasks execute.
        </p>
      </div>
    );
  }

  // Virtualize only large lists; small lists use the regular table for accessibility & DOM simplicity.
  if (events.length > VIRTUALIZE_THRESHOLD) {
    const RowComponent = (props: { index: number; style: React.CSSProperties }) => {
      const event = events[props.index];
      return (
        <div
          style={props.style}
          className="event-row event-row--virtualized"
          onClick={() => onViewDetails?.(event.id)}
        >
          <span className="col-severity">
            <span className={getCategoryBadgeClass(event.category)}>
              {getSeverityIndicator(event.severity)}
              <span className="category-label">{event.category}</span>
            </span>
          </span>
          <span className="col-event-type">
            <span className="event-type-text">{event.event_type}</span>
          </span>
          <span className="col-message">
            <span className="message-text" title={event.message}>
              {event.message}
            </span>
          </span>
          <span className="col-agent">
            {event.agent_id ? (
              <span className="agent-id" title={event.agent_id}>
                {event.agent_id.substring(0, 8)}
              </span>
            ) : (
              <span className="no-value">—</span>
            )}
          </span>
          <span className="col-task">
            {event.task_id ? (
              <span className="task-id" title={event.task_id}>
                {event.task_id.substring(0, 8)}
              </span>
            ) : (
              <span className="no-value">—</span>
            )}
          </span>
          <span className="col-timestamp">
            <span className="timestamp-relative">{formatRelativeTime(event.timestamp)}</span>
          </span>
        </div>
      );
    };

    return (
      <div className="event-log-container">
        <div className="events-scroll">
          <div className="event-table-header">
            <span className="col-severity">Severity</span>
            <span className="col-event-type">Event Type</span>
            <span className="col-message">Message</span>
            <span className="col-agent">Agent</span>
            <span className="col-task">Task</span>
            <span className="col-timestamp">Timestamp</span>
          </div>
          <List<{}>
            rowComponent={RowComponent}
            rowProps={{}}
            rowCount={events.length}
            rowHeight={ROW_HEIGHT}
            overscanCount={5}
            style={{ height: Math.min(600, events.length * ROW_HEIGHT) }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="event-log-container">
      <div className="events-scroll">
        <table className="event-table">
          <thead>
            <tr>
              <th className="col-severity">Severity</th>
              <th className="col-event-type">Event Type</th>
              <th className="col-message">Message</th>
              <th className="col-agent">Agent</th>
              <th className="col-task">Task</th>
              <th className="col-timestamp">Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr
                key={event.id}
                className="event-row"
                onClick={() => onViewDetails?.(event.id)}
              >
                <td className="col-severity">
                  <span className={getCategoryBadgeClass(event.category)}>
                    {getSeverityIndicator(event.severity)}
                    <span className="category-label">{event.category}</span>
                  </span>
                </td>
                <td className="col-event-type">
                  <span className="event-type-text">{event.event_type}</span>
                </td>
                <td className="col-message">
                  <span className="message-text" title={event.message}>
                    {event.message}
                  </span>
                </td>
                <td className="col-agent">
                  {event.agent_id ? (
                    <span className="agent-id" title={event.agent_id}>
                      {event.agent_id.substring(0, 8)}
                    </span>
                  ) : (
                    <span className="no-value">—</span>
                  )}
                </td>
                <td className="col-task">
                  {event.task_id ? (
                    <span className="task-id" title={event.task_id}>
                      {event.task_id.substring(0, 8)}
                    </span>
                  ) : (
                    <span className="no-value">—</span>
                  )}
                </td>
                <td className="col-timestamp">
                  <span className="timestamp-relative">{formatRelativeTime(event.timestamp)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}