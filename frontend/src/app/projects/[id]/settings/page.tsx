'use client';

import { useParams } from 'next/navigation';

export default function ProjectSettingsPage() {
  const params = useParams();
  const projectId = params.id as string;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
          Settings
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          Manage project settings and preferences
        </p>
      </div>

      <div
        className="p-6"
        style={{
          background: 'var(--surface)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <h2 className="text-xl font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
          Project Settings
        </h2>
        <p style={{ color: 'var(--text-secondary)' }}>
          Project settings will be available in a future update. Project ID: <code className="font-mono">{projectId}</code>
        </p>
      </div>
    </div>
  );
}
