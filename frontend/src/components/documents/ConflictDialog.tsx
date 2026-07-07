'use client';

import { useRouter } from 'next/navigation';

interface ConflictDialogProps {
  isOpen: boolean;
  latestVersion: number;
  projectId: string;
  documentId: string;
  onOverwrite: () => void;
  onCancel: () => void;
}

export function ConflictDialog({
  isOpen,
  latestVersion,
  projectId,
  documentId,
  onOverwrite,
  onCancel,
}: ConflictDialogProps) {
  const router = useRouter();

  if (!isOpen) return null;

  const handleViewChanges = () => {
    router.push(`/projects/${projectId}/documents/${documentId}/versions`);
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onCancel}
    >
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '12px',
          padding: '24px',
          maxWidth: '500px',
          width: '90%',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.2)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          style={{
            fontSize: '20px',
            fontWeight: 600,
            color: 'var(--text-primary)',
            marginBottom: '12px',
          }}
        >
          Conflict Detected
        </h2>

        <p
          style={{
            fontSize: '14px',
            color: 'var(--text-secondary)',
            lineHeight: 1.6,
            marginBottom: '24px',
          }}
        >
          This document has been updated to version <strong>{latestVersion}</strong> by another user
          while you were editing. You can view their changes or overwrite them with your version.
        </p>

        <div
          style={{
            display: 'flex',
            gap: '12px',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={onCancel}
            style={{
              padding: '10px 20px',
              background: 'var(--bg)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: 500,
              transition: 'all 0.2s ease',
            }}
          >
            Cancel
          </button>

          <button
            onClick={handleViewChanges}
            style={{
              padding: '10px 20px',
              background: 'var(--surface)',
              color: 'var(--signal)',
              border: '1px solid var(--signal)',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: 500,
              transition: 'all 0.2s ease',
            }}
          >
            View Their Changes
          </button>

          <button
            onClick={onOverwrite}
            style={{
              padding: '10px 20px',
              background: '#dc3545',
              color: '#ffffff',
              border: '1px solid #dc3545',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: 500,
              transition: 'all 0.2s ease',
            }}
          >
            Overwrite Anyway
          </button>
        </div>
      </div>
    </div>
  );
}
