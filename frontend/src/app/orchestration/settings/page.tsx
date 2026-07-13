'use client';

import { useState } from 'react';
import Link from 'next/link';
import useSettings from '@/hooks/useSettings';
import SettingsForm from '@/components/orchestration/SettingsForm';
import './settings-page.css';

export default function SettingsPage() {
  const { settings, isLoading, error, updateSetting, isUpdating } = useSettings();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleUpdate = async (key: string, value: Record<string, any>) => {
    try {
      await updateSetting(key, value);
      setSuccessMessage(`Setting "${key}" updated successfully`);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      console.error('Failed to update setting:', err);
    }
  };

  return (
    <div className="settings-page-container">
      <div className="settings-page-header">
        <div className="header-content">
          <Link href="/orchestration" className="back-link">
            ← Dashboard
          </Link>
          <h1 className="page-title">Orchestration Settings</h1>
          <p className="page-description">
            Configure system-wide settings for agents, rate limits, notifications, and features.
          </p>
        </div>
      </div>

      {successMessage && (
        <div className="success-banner">
          {successMessage}
        </div>
      )}

      {error && (
        <div className="error-banner">
          <strong>Error:</strong> {error.message}
        </div>
      )}

      <div className="settings-content">
        {isLoading ? (
          <div className="loading-container">
            <div className="loading-spinner"></div>
            <p className="loading-text">Loading settings...</p>
          </div>
        ) : settings.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">⚙️</div>
            <h2 className="empty-title">No Settings Found</h2>
            <p className="empty-message">
              No orchestration settings have been configured. Settings should be seeded during database migration.
            </p>
          </div>
        ) : (
          <SettingsForm
            settings={settings}
            onUpdate={handleUpdate}
            isUpdating={isUpdating}
          />
        )}
      </div>
    </div>
  );
}
