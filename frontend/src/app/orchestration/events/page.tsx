import Link from 'next/link';
import './coming-soon.css';

export default function EventsPage() {
  return (
    <div className="coming-soon-container">
      <div className="coming-soon-card">
        <div className="coming-soon-icon">⚡</div>
        <h1 className="coming-soon-title">Event Log</h1>
        <p className="coming-soon-description">
          Comprehensive event audit trail with agent lifecycle events, task status changes,
          system alerts, and real-time WebSocket monitoring. Filter and search through historical events.
        </p>
        <p className="phase-info">Coming in Phase 5</p>
        <Link href="/orchestration" className="back-link">
          ← Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
