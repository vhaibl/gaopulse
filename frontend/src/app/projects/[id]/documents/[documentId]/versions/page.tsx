'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { VersionHistory } from '@/components/documents/VersionHistory';
import { VersionDiff } from '@/components/documents/VersionDiff';
import { api } from '@/lib/api';

interface DocumentVersionDetail {
  id: string;
  document_id: string;
  version_number: number;
  content: string;
  created_by: string;
  created_at: string;
}

interface DiffState {
  oldVersion: DocumentVersionDetail;
  newVersion: DocumentVersionDetail;
}

export default function DocumentVersionsPage() {
  const params = useParams();
  const projectId = params.id as string;
  const documentId = params.documentId as string;

  const [diff, setDiff] = useState<DiffState | null>(null);
  const [viewedVersion, setViewedVersion] =
    useState<DocumentVersionDetail | null>(null);
  const [isLoadingPanel, setIsLoadingPanel] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleCompare = async (fromVersion: number, toVersion: number) => {
    setIsLoadingPanel(true);
    setPanelError(null);
    setViewedVersion(null);
    setDiff(null);
    try {
      const [oldResponse, newResponse] = await Promise.all([
        api.documents.getVersion(documentId, fromVersion),
        api.documents.getVersion(documentId, toVersion),
      ]);
      setDiff({
        oldVersion: oldResponse.version,
        newVersion: newResponse.version,
      });
    } catch (err: any) {
      setPanelError(err.message || 'Failed to load versions for comparison');
    } finally {
      setIsLoadingPanel(false);
    }
  };

  const handleView = async (versionNumber: number) => {
    setIsLoadingPanel(true);
    setPanelError(null);
    setDiff(null);
    setViewedVersion(null);
    try {
      const response = await api.documents.getVersion(
        documentId,
        versionNumber
      );
      setViewedVersion(response.version);
    } catch (err: any) {
      setPanelError(err.message || 'Failed to load version');
    } finally {
      setIsLoadingPanel(false);
    }
  };

  const handleRestored = (newVersionNumber?: number) => {
    setDiff(null);
    setViewedVersion(null);
    setPanelError(null);
    setNotice(
      newVersionNumber
        ? `Version restored as v${newVersionNumber}.`
        : 'Version restored.'
    );
  };

  const hasPanel =
    isLoadingPanel || panelError !== null || diff !== null || viewedVersion !== null;

  return (
    <div className="min-h-screen p-8" style={{ background: 'var(--bg)' }}>
      <div className="max-w-7xl mx-auto">
        <div className="mb-4">
          <Link
            href={`/projects/${projectId}/documents/${documentId}`}
            className="text-sm hover:underline"
            style={{ color: 'var(--signal)' }}
          >
            ← Back to document
          </Link>
        </div>

        <div className="mb-8">
          <h1
            className="text-3xl font-bold mb-2"
            style={{ color: 'var(--text-primary)' }}
          >
            Version history
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            View, compare, and restore previous versions of this document
          </p>
        </div>

        {notice && (
          <div
            className="p-3 rounded mb-6 flex items-center justify-between"
            style={{
              background: 'var(--signal-tint)',
              border: '1px solid var(--signal)',
            }}
          >
            <p style={{ color: 'var(--signal-strong)', fontSize: '0.875rem' }}>
              {notice}
            </p>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              style={{
                color: 'var(--signal-strong)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.875rem',
              }}
            >
              ✕
            </button>
          </div>
        )}

        <div
          className={hasPanel ? 'grid gap-6 lg:grid-cols-2' : ''}
        >
          <div>
            <VersionHistory
              documentId={documentId}
              onView={handleView}
              onCompare={handleCompare}
              onRestored={handleRestored}
            />
          </div>

          {hasPanel && (
            <div>
              {isLoadingPanel ? (
                <div
                  className="text-center py-12"
                  style={{
                    background: 'var(--surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Loading version content...
                  </p>
                </div>
              ) : panelError ? (
                <div
                  className="p-4 rounded"
                  style={{
                    background: 'var(--diff-remove-bg)',
                    border: '1px solid var(--diff-remove)',
                  }}
                >
                  <p
                    style={{
                      color: 'var(--diff-remove)',
                      fontSize: '0.875rem',
                    }}
                  >
                    {panelError}
                  </p>
                </div>
              ) : diff ? (
                <VersionDiff
                  oldContent={diff.oldVersion.content}
                  newContent={diff.newVersion.content}
                  oldLabel={`v${diff.oldVersion.version_number}`}
                  newLabel={`v${diff.newVersion.version_number}`}
                />
              ) : viewedVersion ? (
                <div
                  style={{
                    background: 'var(--surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    boxShadow: 'var(--shadow)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    className="px-4 py-3"
                    style={{
                      background: 'var(--surface-2)',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span
                      className="text-sm font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      v{viewedVersion.version_number} content
                    </span>
                  </div>
                  <pre
                    className="p-4 overflow-x-auto"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.8125rem',
                      color: 'var(--text-primary)',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      margin: 0,
                    }}
                  >
                    {viewedVersion.content}
                  </pre>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
