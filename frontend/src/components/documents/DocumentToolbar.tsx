'use client';

import Link from 'next/link';

interface DocumentToolbarProps {
  projectId: string;
  documentId: string;
  currentVersion: number;
  isDirty: boolean;
  isSaving: boolean;
  onSave: () => void;
  mode: 'edit' | 'preview';
  onModeChange: (mode: 'edit' | 'preview') => void;
}

export function DocumentToolbar({
  projectId,
  documentId,
  currentVersion,
  isDirty,
  isSaving,
  onSave,
  mode,
  onModeChange,
}: DocumentToolbarProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 16px',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: '8px',
        marginBottom: '16px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* Save button */}
        <button
          onClick={onSave}
          disabled={!isDirty || isSaving}
          style={{
            padding: '8px 16px',
            background: isDirty && !isSaving ? 'var(--signal)' : 'var(--surface)',
            color: isDirty && !isSaving ? '#ffffff' : 'var(--text-secondary)',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            cursor: isDirty && !isSaving ? 'pointer' : 'not-allowed',
            fontWeight: 500,
            fontSize: '14px',
            transition: 'all 0.2s ease',
          }}
        >
          {isSaving ? 'Saving...' : 'Save'}
        </button>

        {/* Dirty indicator */}
        {isDirty && (
          <span
            style={{
              fontSize: '13px',
              color: 'var(--text-secondary)',
              fontStyle: 'italic',
            }}
          >
            Unsaved changes
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {/* Mode toggle */}
        <div
          style={{
            display: 'flex',
            background: 'var(--bg)',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            padding: '2px',
          }}
        >
          <button
            onClick={() => onModeChange('edit')}
            style={{
              padding: '6px 12px',
              background: mode === 'edit' ? 'var(--surface)' : 'transparent',
              color: mode === 'edit' ? 'var(--text-primary)' : 'var(--text-secondary)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: mode === 'edit' ? 500 : 400,
              transition: 'all 0.2s ease',
            }}
          >
            Edit
          </button>
          <button
            onClick={() => onModeChange('preview')}
            style={{
              padding: '6px 12px',
              background: mode === 'preview' ? 'var(--surface)' : 'transparent',
              color: mode === 'preview' ? 'var(--text-primary)' : 'var(--text-secondary)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: mode === 'preview' ? 500 : 400,
              transition: 'all 0.2s ease',
            }}
          >
            Preview
          </button>
        </div>

        {/* Version badge */}
        <Link
          href={`/projects/${projectId}/documents/${documentId}/versions`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '6px 12px',
            background: 'var(--bg)',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            color: 'var(--text-primary)',
            fontSize: '13px',
            fontWeight: 500,
            textDecoration: 'none',
            transition: 'all 0.2s ease',
          }}
        >
          v{currentVersion}
        </Link>
      </div>
    </div>
  );
}
