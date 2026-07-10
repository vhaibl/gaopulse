import Link from 'next/link';
import './coming-soon.css';

export default function SettingsPage() {
  return (
    <div className="coming-soon-container">
      <div className="coming-soon-card">
        <div className="coming-soon-icon">⚙️</div>
        <h1 className="coming-soon-title">Orchestration Settings</h1>
        <p className="coming-soon-description">
          Configure orchestration system settings including agent defaults, resource limits,
          notification preferences, and integration options. Manage global orchestration policies.
        </p>
        <p className="phase-info">Planned for future release</p>
        <Link href="/orchestration" className="back-link">
          ← Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
