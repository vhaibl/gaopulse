'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { DocumentEditor } from '@/components/documents/DocumentEditor';
import { DocumentToolbar } from '@/components/documents/DocumentToolbar';
import { ConflictDialog } from '@/components/documents/ConflictDialog';
import { CommentSidebar, PendingSelection } from '@/components/documents/CommentSidebar';
import { CommentHighlighter } from '@/components/documents/CommentHighlighter';
import { TextSelectionHandler, SelectionOffsets } from '@/components/documents/TextSelectionHandler';
import { useDocumentDraft } from '@/lib/hooks/useDocumentDraft';
import { useCommentColors } from '@/lib/hooks/useCommentColors';
import { useCommentsSubscription } from '@/hooks/useCommentsSubscription';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import type { DocumentComment } from '@/components/documents/CommentThread';

interface DocumentData {
  id: string;
  project_id: string;
  title: string;
  slug: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  latest_version: number;
}

interface DocumentVersion {
  id: string;
  version_number: number;
  content: string;
  created_by: string;
  created_at: string;
}

export default function DocumentEditorPage() {
  const params = useParams();
  const projectId = params.id as string;
  const documentId = params.documentId as string;

  const [document, setDocument] = useState<DocumentData | null>(null);
  const [version, setVersion] = useState<DocumentVersion | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentContent, setCurrentContent] = useState('');
  const [baseVersion, setBaseVersion] = useState(1);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');

  const [conflictDialogOpen, setConflictDialogOpen] = useState(false);
  const [latestVersionFromConflict, setLatestVersionFromConflict] = useState(0);

  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);
  const [hoveredCommentId, setHoveredCommentId] = useState<string | null>(null);
  const [comments, setComments] = useState<DocumentComment[]>([]);

  const { colorMap } = useCommentColors(comments);

  // Realtime subscription for document comments
  const {
    comments: realtimeComments,
    isLoading: commentsLoading,
    error: _commentsError,
    connectionStatus,
    refetch: _refetch,
  } = useCommentsSubscription('document', documentId);

  // Sync realtime comments into local state
  useEffect(() => {
    if (realtimeComments.length > 0 || commentsLoading === false) {
      setComments(realtimeComments as DocumentComment[]);
    }
  }, [realtimeComments, commentsLoading]);

  useEffect(() => {
    console.log('[DocumentPage] ColorMap computed:', {
      commentsCount: comments.length,
      colorMapSize: colorMap.size,
      authors: Array.from(colorMap.keys()).map(k => k.substring(0, 8)),
    });
  }, [comments, colorMap]);

  const handleDraftRestore = useCallback((restoredContent: string) => {
    setCurrentContent(restoredContent);
    setIsDirty(true);
  }, []);

  const {
    saveDraft,
    clearDraft,
    draftRestored,
    dismissDraftNotice,
  } = useDocumentDraft({
    documentId,
    initialContent: version?.content || '',
    currentVersion: version?.version_number || 1,
    onRestore: handleDraftRestore,
  });

  useEffect(() => {
    const loadDocument = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await api.documents.get(documentId);
        setDocument(response.document);
        setVersion(response.version);
        setCurrentContent(response.version.content);
        setBaseVersion(response.version.version_number);
        setIsDirty(false);
      } catch (err: any) {
        setError(err.message || 'Failed to load document');
      } finally {
        setIsLoading(false);
      }
    };

    loadDocument();
  }, [documentId]);

  const handleLoadComments = useCallback(async () => {
    try {
      const response = await api.documents.listComments(documentId);
      setComments(response.comments || []);
    } catch (err: any) {
      console.error('Failed to load comments:', err);
    }
  }, [documentId]);

  // Realtime subscription will handle updates automatically
  // This is just for initial load via API (returns richer data with author info)
  useEffect(() => {
    handleLoadComments();
  }, [handleLoadComments]);

  // Reconcile with realtime updates - when realtime fires, refresh from API
  // to get the full author info (realtime payloads don't include joins)
  useEffect(() => {
    if (connectionStatus === 'connected' && realtimeComments.length > 0) {
      handleLoadComments();
    }
  }, [realtimeComments.length, connectionStatus]);

  const handleContentChange = useCallback((newContent: string) => {
    setCurrentContent(newContent);
    setIsDirty(newContent !== version?.content);
    saveDraft(newContent);
  }, [version?.content, saveDraft]);

  const handleSave = async (forceOverwrite = false) => {
    if (!document || !version) return;

    setIsSaving(true);
    try {
      const versionToUse = forceOverwrite ? latestVersionFromConflict : baseVersion;
      const response = await api.documents.createVersion(documentId, {
        content: currentContent,
        base_version: versionToUse,
      });

      // Success: update state and clear draft
      setVersion(response.version);
      setBaseVersion(response.version.version_number);
      setDocument((prev) => prev ? { ...prev, latest_version: response.version.version_number } : null);
      setIsDirty(false);
      clearDraft();
      setConflictDialogOpen(false);
    } catch (err: any) {
      if (err instanceof ApiError && err.statusCode === 409) {
        // Conflict: show dialog
        const details = err.details as any;
        if (details?.conflict && details?.latest_version) {
          setLatestVersionFromConflict(details.latest_version);
          setConflictDialogOpen(true);
        } else {
          setError('Conflict detected but details unavailable');
        }
      } else {
        setError(err.message || 'Failed to save document');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleOverwrite = () => {
    handleSave(true);
  };

  const handleCreateSelectionComment = useCallback((selection: SelectionOffsets) => {
    setPendingSelection(selection);
  }, []);

  const handleClearSelection = useCallback(() => {
    setPendingSelection(null);
  }, []);

  const handleCommentHover = useCallback((commentId: string | null) => {
    setHoveredCommentId(commentId);
  }, []);

  if (isLoading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center"
        style={{ background: 'var(--bg)' }}
      >
        <p style={{ color: 'var(--text-secondary)' }}>Loading document...</p>
      </div>
    );
  }

  if (error || !document) {
    return (
      <div className="min-h-screen p-8" style={{ background: 'var(--bg)' }}>
        <div className="max-w-4xl mx-auto">
          <Link
            href={`/projects/${projectId}/documents`}
            className="text-sm hover:underline"
            style={{ color: 'var(--signal)' }}
          >
            ← Back to documents
          </Link>
          <div
            className="p-4 rounded mt-6"
            style={{
              background: '#fef2f2',
              border: '1px solid #ef4444',
            }}
          >
            <p style={{ color: '#ef4444', fontSize: '0.875rem' }}>
              {error || 'Document not found'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-8" style={{ background: 'var(--bg)' }}>
      <div className="max-w-7xl mx-auto">
        <div className="mb-4">
          <Link
            href={`/projects/${projectId}/documents`}
            className="text-sm hover:underline"
            style={{ color: 'var(--signal)' }}
          >
            ← Back to documents
          </Link>
        </div>

        <div className="flex justify-between items-center mb-6">
          <h1
            className="text-3xl font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            {document.title}
          </h1>
          <ConnectionBadge status={connectionStatus} />
        </div>

        {/* Draft restored notice */}
        {draftRestored && (
          <div
            style={{
              padding: '12px 16px',
              background: 'var(--surface)',
              border: '1px solid var(--signal)',
              borderRadius: '8px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
              Draft restored from local storage
            </span>
            <button
              onClick={dismissDraftNotice}
              style={{
                padding: '4px 12px',
                background: 'transparent',
                color: 'var(--signal)',
                border: 'none',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              Dismiss
            </button>
          </div>
        )}

        <DocumentToolbar
          projectId={projectId}
          documentId={documentId}
          currentVersion={document.latest_version}
          isDirty={isDirty}
          isSaving={isSaving}
          onSave={() => handleSave(false)}
          mode={mode}
          onModeChange={setMode}
        />

        <div className="grid gap-6 lg:grid-cols-[1fr,380px]">
          <div>
            {mode === 'preview' ? (
              <CommentHighlighter
                comments={comments}
                colorMap={colorMap}
                hoveredCommentId={hoveredCommentId}
                onCommentHover={handleCommentHover}
              >
                <TextSelectionHandler
                  onCreateComment={handleCreateSelectionComment}
                  disabled={false}
                >
                  <DocumentEditor
                    initialContent={currentContent}
                    onContentChange={handleContentChange}
                    readOnly={true}
                    onCommentHover={handleCommentHover}
                  />
                </TextSelectionHandler>
              </CommentHighlighter>
            ) : (
              <DocumentEditor
                initialContent={currentContent}
                onContentChange={handleContentChange}
                readOnly={false}
                comments={comments}
                colorMap={colorMap}
                hoveredCommentId={hoveredCommentId}
                onCommentHover={handleCommentHover}
              />
            )}
          </div>

          <div>
            <CommentSidebar
              documentId={documentId}
              versionId={version?.id || ''}
              versionNumber={version?.version_number}
              pendingSelection={pendingSelection}
              onClearSelection={handleClearSelection}
              comments={comments}
              onCommentsChange={setComments}
              commentsLoading={commentsLoading}
              onCommentHover={handleCommentHover}
              colorMap={colorMap}
              connectionStatus={connectionStatus}
            />
          </div>
        </div>

        <ConflictDialog
          isOpen={conflictDialogOpen}
          latestVersion={latestVersionFromConflict}
          projectId={projectId}
          documentId={documentId}
          onOverwrite={handleOverwrite}
          onCancel={() => setConflictDialogOpen(false)}
        />
      </div>
    </div>
  );
}
