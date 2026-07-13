'use client';

import Link from 'next/link';
import { useAgentSubscription } from '@/hooks/useAgentSubscription';
import { useEvents, EventsFilters } from '@/hooks/useEvents';
import { EventLog, EventFilter } from '@/components/orchestration';
import './events-page.css';

export default function EventsPage() {

  // Fetch agents for filter dropdown
  const { agents } = useAgentSubscription();

  // Fetch events with current filters
  const { events, total, isLoading, error } = useEvents({});

  // Handlers - SSE connection and TanStack Query handle filter changes automatically
  const handleFilterChange = (_filters: EventsFilters) => {
    // SSE reconnects on filter change, TanStack Query refetches on window focus
  };

  const handleViewDetails = (eventId: string) => {
    console.log('View event details:', eventId);
  };

  return (
    <div className="events-page-container">
      {/* Header */}
      <header className="events-page-header">
        <div>
          <h1 className="page-title">Event Log</h1>
          <p className="page-description">
            Comprehensive event audit trail with agent lifecycle events, task status changes, system alerts, and real-time monitoring. Filter and search through historical events.
          </p>
        </div>
        <Link href="/orchestration" className="back-link">
          ← Back to Dashboard
        </Link>
      </header>

      {/* Filters */}
      <div className="events-page-filters">
        <EventFilter
          agents={agents}
          onFilterChange={handleFilterChange}
        />
      </div>

      {/* Event Log */}
      <div className="events-page-content">
        {isLoading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading events...</p>
          </div>
        ) : error ? (
          <div className="error-state">
            <div className="error-icon">⚠</div>
            <h3>Error loading events</h3>
            <p>{error instanceof Error ? error.message : 'Failed to load event log'}</p>
            <button className="retry-button" onClick={() => window.location.reload()}>
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="events-stats">
              <span className="stat-item">
                Total events: <strong>{total.toLocaleString()}</strong>
              </span>
            </div>
            <EventLog
              events={events}
              onViewDetails={handleViewDetails}
            />
          </>
        )}
      </div>
    </div>
  );
}
