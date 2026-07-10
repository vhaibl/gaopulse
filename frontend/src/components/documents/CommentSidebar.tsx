'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { CommentThread, DocumentComment } from './CommentThread';
import { CommentForm } from './CommentForm';
import type { Color } from '@/lib/commentColors';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import type { ConnectionStatus } from '@/hooks/useCommentsSubscription';

export interface PendingSelection {
  start_offset: number;
  end_offset: number;
  selected_text: string;
}

export interface CommentSidebarProps {
  documentId: string;
  /** Latest version id — required by the backend when creating a comment. */
  versionId: string;
  /** Version number stored inside text_selection for anchoring. */
  versionNumber?: number;
  /**
   * Selection captured by TextSelectionHandler awaiting a comment.
   * When set, the sidebar shows a quoted-selection comment form.
   */
  pendingSelection?: PendingSelection | null;
  /** Called after a selection comment is created or the user cancels it. */
  onClearSelection?: () => void;
  /** Override for the signed-in user's id; decoded from the auth JWT if omitted. */
  currentUserId?: string | null;
  /** Called when a comment is hovered (for editor highlighting). */
  onCommentHover?: (commentId: string | null) => void;
  /** Comments array passed from parent (page manages loading). */
  comments?: DocumentComment[];
  /** Called when comments change (for parent to update state). */
  onCommentsChange?: (comments: DocumentComment[]) => void;
  /** Loading state from parent. */
  commentsLoading?: boolean;
  /** Color map from parent (computed with useCommentColors). */
  colorMap?: Map<string, Color>;
  /** Realtime connection status from parent. */
  connectionStatus?: ConnectionStatus;
}

/**
 * Extract the current user's id from the Supabase access token stored in
 * localStorage under 'auth_token' (the `sub` claim of the JWT payload).
 */
function getCurrentUserIdFromToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('auth_token');
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

/**
 * Panel listing all comments on a document, with forms for adding
 * general comments and comments anchored to a text selection.
 */
export function CommentSidebar({
  documentId,
  versionId,
  versionNumber,
  pendingSelection = null,
  onClearSelection,
  currentUserId: currentUserIdProp,
  onCommentHover,
  comments: commentsProp = [],
  onCommentsChange,
  commentsLoading = false,
  colorMap: colorMapProp,
  connectionStatus = 'connected',
}: CommentSidebarProps) {
  const [comments, setComments] = useState<DocumentComment[]>(commentsProp);
  const [isLoading, setIsLoading] = useState(commentsLoading);
  const [error, setError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(
    currentUserIdProp ?? null
  );

  // Use color map from parent if provided, otherwise create empty map
  // (Parent should always provide colorMap via useCommentColors)
  const colorMap = colorMapProp || new Map<string, Color>();

  // Sync comments from parent
  useEffect(() => {
    console.log('[CommentSidebar] Received comments from parent:', commentsProp.length);
    setComments(commentsProp);
  }, [commentsProp]);

  // Sync loading state from parent
  useEffect(() => {
    setIsLoading(commentsLoading);
  }, [commentsLoading]);

  useEffect(() => {
    if (currentUserIdProp !== undefined) {
      setCurrentUserId(currentUserIdProp);
    } else {
      setCurrentUserId(getCurrentUserIdFromToken());
    }
  }, [currentUserIdProp]);

  const loadComments = useCallback(async () => {
    setError(null);
    try {
      const response = await api.documents.listComments(documentId);
      const newComments = response.comments || [];
      setComments(newComments);
      onCommentsChange?.(newComments);
    } catch (err: any) {
      setError(err?.message || 'Failed to load comments');
    }
  }, [documentId, onCommentsChange]);

  const handleCreate = async (
    content: string,
    selection?: PendingSelection
  ) => {
    await api.documents.createComment(documentId, {
      content,
      version_id: versionId,
      ...(selection && {
        text_selection: {
          start_offset: selection.start_offset,
          end_offset: selection.end_offset,
          selected_text: selection.selected_text,
          version_number: versionNumber ?? 1,
        },
      }),
    });
    if (selection) {
      onClearSelection?.();
    }
    await loadComments();
  };

  const handleEdit = async (commentId: string, content: string) => {
    await api.documents.updateComment(commentId, { content });
    await loadComments();
  };

  const handleDelete = async (commentId: string) => {
    await api.documents.deleteComment(commentId);
    const updatedComments = comments.filter((c) => c.id !== commentId);
    setComments(updatedComments);
    onCommentsChange?.(updatedComments);
  };

  const handleCommentHover = useCallback(
    (commentId: string | null) => {
      onCommentHover?.(commentId);
    },
    [onCommentHover]
  );

  return (
    <aside
      className="flex flex-col gap-4 p-4"
      style={{
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)',
      }}
    >
      <div className="flex items-center justify-between">
        <h2
          className="text-base font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          Comments
        </h2>
        <div className="flex items-center gap-2">
          <ConnectionBadge status={connectionStatus} />
          <span
            className="px-2 py-0.5 text-xs font-medium"
            style={{
              background: 'var(--surface)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-full)',
            }}
          >
            {comments.length}
          </span>
        </div>
      </div>

      {pendingSelection && (
        <div
          className="p-3"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--signal)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <p
            className="mb-1 text-xs font-semibold"
            style={{ color: 'var(--signal)' }}
          >
            Comment on selection
          </p>
          <blockquote
            className="mb-2 px-2 py-1 text-xs"
            style={{
              background: 'var(--signal-tint)',
              borderLeft: '3px solid var(--signal)',
              borderRadius: 'var(--radius-sm)',
              color: 'var(--text-secondary)',
              fontStyle: 'italic',
              overflowWrap: 'anywhere',
            }}
          >
            {pendingSelection.selected_text}
          </blockquote>
          <CommentForm
            placeholder="Comment on the selected text..."
            onSubmit={(content) => handleCreate(content, pendingSelection)}
            onCancel={onClearSelection}
            autoFocus
          />
        </div>
      )}

      {error && (
        <div
          className="p-3"
          style={{
            background: 'var(--diff-remove-bg)',
            border: '1px solid var(--diff-remove)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <p style={{ color: 'var(--diff-remove)', fontSize: '0.8125rem' }}>
            {error}
          </p>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Loading comments...
        </p>
      ) : comments.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          No comments yet. Select text in the document or write a comment
          below.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {comments.length} comment{comments.length !== 1 ? 's' : ''}
          </p>
          {comments.map((comment) => (
            <CommentThread
              key={comment.id}
              comment={comment}
              currentUserId={currentUserId}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onCommentHover={handleCommentHover}
              colorMap={colorMap}
            />
          ))}
        </div>
      )}

      <div
        className="pt-3"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <CommentForm
          placeholder="Add a comment on this document..."
          onSubmit={(content) => handleCreate(content)}
        />
      </div>
    </aside>
  );
}
