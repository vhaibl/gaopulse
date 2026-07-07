'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { api } from '@/lib/api';

interface VersionCreator {
  id: string;
  email: string;
  username: string | null;
}

export interface DocumentVersionSummary {
  id: string;
  document_id: string;
  version_number: number;
  created_by: string;
  created_at: string;
  creator?: VersionCreator | VersionCreator[] | null;
}

interface VersionHistoryProps {
  documentId: string;
  /** Called when the user clicks [View] on a version */
  onView?: (versionNumber: number) => void;
  /**
   * Called when the user requests a comparison.
   * `fromVersion` is the older version, `toVersion` the newer one.
   */
  onCompare?: (fromVersion: number, toVersion: number) => void;
  /** Called after a successful restore with the new version number */
  onRestored?: (newVersionNumber: number) => void;
}

function creatorLabel(version: DocumentVersionSummary): string {
  const creator = Array.isArray(version.creator)
    ? version.creator[0]
    : version.creator;
  if (!creator) return 'Unknown author';
  return creator.username || creator.email;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function VersionHistory({
  documentId,
  onView,
  onCompare,
  onRestored,
}: VersionHistoryProps) {
  const [versions, setVersions] = useState<DocumentVersionSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restoringVersion, setRestoringVersion] = useState<number | null>(null);
  // Version numbers selected via checkboxes for a custom comparison (max 2)
  const [selected, setSelected] = useState<number[]>([]);

  const loadVersions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.documents.listVersions(documentId);
      // Backend returns versions sorted by version_number descending
      setVersions(response.versions || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load version history');
    } finally {
      setIsLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const toggleSelected = (versionNumber: number) => {
    setSelected((prev) => {
      if (prev.includes(versionNumber)) {
        return prev.filter((v) => v !== versionNumber);
      }
      if (prev.length >= 2) {
        // Keep the most recently picked one and add the new selection
        return [prev[prev.length - 1], versionNumber];
      }
      return [...prev, versionNumber];
    });
  };

  const handleCompareSelected = () => {
    if (selected.length !== 2 || !onCompare) return;
    const [a, b] = selected;
    onCompare(Math.min(a, b), Math.max(a, b));
  };

  const handleCompareWithPrevious = (versionNumber: number) => {
    if (!onCompare) return;
    onCompare(versionNumber - 1, versionNumber);
  };

  const handleRestore = async (versionNumber: number) => {
    setRestoringVersion(versionNumber);
    setError(null);
    try {
      const response = await api.documents.restoreVersion(
        documentId,
        versionNumber
      );
      await loadVersions();
      setSelected([]);
      onRestored?.(response.version?.version_number);
    } catch (err: any) {
      setError(err.message || 'Failed to restore version');
    } finally {
      setRestoringVersion(null);
    }
  };

  if (isLoading) {
    return (
      <div className="py-8 text-center">
        <p style={{ color: 'var(--text-secondary)' }}>Loading versions...</p>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div
          className="p-3 rounded mb-4"
          style={{
            background: 'var(--diff-remove-bg)',
            border: '1px solid var(--diff-remove)',
          }}
        >
          <p style={{ color: 'var(--diff-remove)', fontSize: '0.875rem' }}>
            {error}
          </p>
        </div>
      )}

      {onCompare && (
        <div className="flex items-center justify-between mb-4">
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem' }}>
            Select two versions to compare
          </p>
          <Button
            variant="secondary"
            disabled={selected.length !== 2}
            onClick={handleCompareSelected}
          >
            Compare selected
          </Button>
        </div>
      )}

      {versions.length === 0 ? (
        <div
          className="text-center py-8"
          style={{
            background: 'var(--surface)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border)',
          }}
        >
          <p style={{ color: 'var(--text-secondary)' }}>No versions yet.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {versions.map((version, index) => {
            const isLatest = index === 0;
            const isSelected = selected.includes(version.version_number);
            return (
              <li
                key={version.id}
                className="p-4"
                style={{
                  background: 'var(--surface)',
                  borderRadius: 'var(--radius-md)',
                  border: isSelected
                    ? '1px solid var(--signal)'
                    : '1px solid var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    {onCompare && (
                      <input
                        type="checkbox"
                        aria-label={`Select version ${version.version_number} for comparison`}
                        checked={isSelected}
                        onChange={() => toggleSelected(version.version_number)}
                        className="mt-1"
                        style={{ accentColor: 'var(--signal)' }}
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className="font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          v{version.version_number}
                        </span>
                        {isLatest && (
                          <span
                            className="px-2 py-0.5 text-xs font-medium"
                            style={{
                              background: 'var(--signal-tint)',
                              color: 'var(--signal-strong)',
                              borderRadius: 'var(--radius-sm)',
                            }}
                          >
                            Latest
                          </span>
                        )}
                      </div>
                      <p
                        style={{
                          color: 'var(--text-secondary)',
                          fontSize: '0.8125rem',
                        }}
                      >
                        {creatorLabel(version)} ·{' '}
                        {formatDateTime(version.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 justify-end">
                    {onView && (
                      <Button
                        variant="secondary"
                        onClick={() => onView(version.version_number)}
                      >
                        View
                      </Button>
                    )}
                    {onCompare && version.version_number > 1 && (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          handleCompareWithPrevious(version.version_number)
                        }
                      >
                        Compare with previous
                      </Button>
                    )}
                    {!isLatest && (
                      <Button
                        variant="secondary"
                        disabled={restoringVersion !== null}
                        onClick={() => handleRestore(version.version_number)}
                      >
                        {restoringVersion === version.version_number
                          ? 'Restoring...'
                          : 'Restore'}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
