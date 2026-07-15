'use client';

import { useState } from 'react';
import { useAllSyncJobs } from '@/hooks/useAllSyncJobs';
import type { AllSyncJobsFilters } from '@/hooks/useAllSyncJobs';
import './sync-jobs-page.css';

type StatusFilter = 'all' | 'pending' | 'running' | 'completed' | 'failed';

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'running', label: 'Running' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
];

function formatDate(dateString: string | null): string {
  if (!dateString) return '—';
  const date = new Date(dateString);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(startedAt: string | null, completedAt: string | null): string {
  if (!startedAt || !completedAt) return '—';
  const start = new Date(startedAt).getTime();
  const end = new Date(completedAt).getTime();
  const durationMs = end - start;
  const seconds = Math.floor(durationMs / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'completed':
      return 'status-badge status-badge--completed';
    case 'failed':
      return 'status-badge status-badge--failed';
    case 'running':
      return 'status-badge status-badge--running';
    case 'pending':
      return 'status-badge status-badge--pending';
    default:
      return 'status-badge';
  }
}

function getSyncTypeLabel(syncType: string): string {
  switch (syncType) {
    case 'issues':
      return 'Issues';
    case 'pull_requests':
      return 'Pull Requests';
    case 'full':
      return 'Full Sync';
    default:
      return syncType;
  }
}

export default function SyncJobsPage() {
  const [filters, setFilters] = useState<AllSyncJobsFilters>({
    status: 'all',
    limit: 100,
  });

  const { jobs, isLoading, error, retryJob, cancelJob, isRetrying, isCancelling } = useAllSyncJobs(filters);

  const handleStatusChange = (status: StatusFilter) => {
    setFilters((prev) => ({ ...prev, status }));
  };

  const handleRetry = async (jobId: string) => {
    if (confirm('Retry this sync job?')) {
      try {
        await retryJob(jobId);
      } catch (error) {
        alert(`Failed to retry job: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  };

  const handleCancel = async (jobId: string) => {
    if (confirm('Cancel this sync job?')) {
      try {
        await cancelJob(jobId);
      } catch (error) {
        alert(`Failed to cancel job: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  };

  return (
    <div className="sync-jobs-page">
      <header className="sync-jobs-header">
        <div>
          <h1>Sync Jobs</h1>
          <p className="sync-jobs-subtitle">
            Monitor and manage repository synchronization jobs
          </p>
        </div>
      </header>

      <div className="sync-jobs-filters">
        <div className="filter-group">
          <label>Status:</label>
          <div className="filter-buttons">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                className={`filter-button ${
                  filters.status === option.value ? 'filter-button--active' : ''
                }`}
                onClick={() => handleStatusChange(option.value)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="error-banner">
          <strong>Error loading sync jobs:</strong> {error.message}
        </div>
      )}

      {isLoading ? (
        <div className="loading-state">
          <div className="spinner" />
          <p>Loading sync jobs...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="empty-state">
          <p>No sync jobs found</p>
          {filters.status !== 'all' && (
            <button
              className="text-button"
              onClick={() => setFilters({ ...filters, status: 'all' })}
            >
              Show all jobs
            </button>
          )}
        </div>
      ) : (
        <div className="sync-jobs-table-container">
          <table className="sync-jobs-table">
            <thead>
              <tr>
                <th>Repository</th>
                <th>Type</th>
                <th>Status</th>
                <th>Started</th>
                <th>Completed</th>
                <th>Duration</th>
                <th>Error</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td>
                    <div className="repository-cell">
                      <span className="repository-name">
                        {job.repository?.display_name || 'Unknown'}
                      </span>
                      <span className="repository-details">
                        {job.repository?.owner_name}/{job.repository?.repo_name}
                      </span>
                    </div>
                  </td>
                  <td>{getSyncTypeLabel(job.sync_type)}</td>
                  <td>
                    <span className={getStatusBadgeClass(job.status)}>
                      {job.status}
                    </span>
                  </td>
                  <td>{formatDate(job.started_at)}</td>
                  <td>{formatDate(job.completed_at)}</td>
                  <td>{formatDuration(job.started_at, job.completed_at)}</td>
                  <td>
                    {job.error_message ? (
                      <span className="error-message" title={job.error_message}>
                        {job.error_message.slice(0, 50)}
                        {job.error_message.length > 50 ? '...' : ''}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <div className="action-buttons">
                      {job.status === 'failed' && (
                        <button
                          className="action-button action-button--retry"
                          onClick={() => handleRetry(job.id)}
                          disabled={isRetrying}
                          title="Retry this job"
                        >
                          Retry
                        </button>
                      )}
                      {(job.status === 'pending' || job.status === 'running') && (
                        <button
                          className="action-button action-button--cancel"
                          onClick={() => handleCancel(job.id)}
                          disabled={isCancelling}
                          title="Cancel this job"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {jobs.length > 0 && (
        <div className="sync-jobs-footer">
          <p className="jobs-count">
            Showing {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
          </p>
        </div>
      )}
    </div>
  );
}
