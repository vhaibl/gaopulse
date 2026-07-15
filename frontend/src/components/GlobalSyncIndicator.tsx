'use client';

import { useEffect, useState } from 'react';
import { useSyncJobs } from '@/hooks/useSyncJobs';

export default function GlobalSyncIndicator() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Check authentication status
  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('auth_token');
      setIsAuthenticated(!!token);
    };

    checkAuth();

    // Listen for storage changes (login/logout in other tabs)
    window.addEventListener('storage', checkAuth);
    return () => window.removeEventListener('storage', checkAuth);
  }, []);

  const { activeJobs, hasActiveJobs, count } = useSyncJobs({
    enabled: isAuthenticated,
  });

  if (!hasActiveJobs) return null;

  const label = count === 1
    ? `Syncing ${activeJobs[0].repository?.display_name || 'repository'}…`
    : `Syncing ${count} repositories…`;

  return (
    <div
      className="global-sync-indicator"
      role="status"
      aria-live="polite"
      aria-label={label}
      style={{
        position: 'fixed',
        top: '1rem',
        right: '1rem',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
        padding: 'var(--space-2) var(--space-3)',
        boxShadow: 'var(--shadow)',
        animation: 'fadeIn 0.2s ease-in',
        maxHeight: '40px',
      }}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          color: 'var(--signal)',
          animation: 'spin 1s linear infinite',
        }}
        aria-hidden="true"
      >
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      </svg>

      <span
        style={{
          fontSize: '0.875rem',
          fontWeight: 500,
          fontFamily: 'var(--font-display)',
          color: 'var(--text-secondary)',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>

      <style>{`
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(-8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .global-sync-indicator {
          animation: fadeIn 0.2s ease-in;
        }

        @media (prefers-reduced-motion: reduce) {
          .global-sync-indicator {
            animation: none;
          }

          .global-sync-indicator svg {
            animation: none !important;
          }
        }

        @media (max-width: 640px) {
          .global-sync-indicator {
            top: 0.5rem;
            right: 0.5rem;
            padding: var(--space-1) var(--space-2);
          }

          .global-sync-indicator span {
            font-size: 0.8125rem;
          }
        }
      `}</style>
    </div>
  );
}
