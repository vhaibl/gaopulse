'use client';

import { useState } from 'react';
import { CommentForm } from './CommentForm';
import type { Color as CommentColor } from '@/lib/commentColors';

export interface CommentTextSelection {
  start_offset: number;
  end_offset: number;
  selected_text: string;
  version_number?: number;
}

export interface CommentAuthor {
  id: string;
  email?: string;
  username?: string;
}

export interface DocumentComment {
  id: string;
  document_id: string;
  version_id: string;
  user_id: string;
  text_selection: CommentTextSelection | null;
  content: string;
  created_at: string;
  updated_at: string;
  author?: CommentAuthor | CommentAuthor[] | null;
}

export interface CommentThreadProps {
  comment: DocumentComment;
  /** Id of the currently signed-in user; enables edit/delete on own comments. */
  currentUserId?: string | null;
  /** Map of userId to color configuration for rendering author badges. */
  colorMap?: Map<string, CommentColor>;
  /** Called with the new content when the author saves an edit. */
  onEdit?: (commentId: string, content: string) => Promise<void> | void;
  /** Called when the author confirms deletion. */
  onDelete?: (commentId: string) => Promise<void> | void;
  /** Called when the comment card is hovered (for editor highlighting). */
  onCommentHover?: (commentId: string | null) => void;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Single comment card used by CommentSidebar.
 * Shows author, timestamp, quoted selection (if any), content,
 * and edit/delete actions for the comment author.
 */
export function CommentThread({
  comment,
  currentUserId,
  colorMap,
  onEdit,
  onDelete,
  onCommentHover,
}: CommentThreadProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isOwn = Boolean(currentUserId && comment.user_id === currentUserId);

  // Defensive handling: author can be object, array, or null due to Supabase FK join ambiguity
  const authorData = Array.isArray(comment.author)
    ? comment.author[0]
    : comment.author;
  const authorLabel =
    authorData?.username || authorData?.email || 'Unknown user';
  const wasEdited = comment.updated_at !== comment.created_at;

  // Get author's color from colorMap
  const authorColor = colorMap?.get(comment.user_id);

  console.log('[CommentThread]', {
    userId: comment.user_id.substring(0, 8),
    hasColorMap: !!colorMap,
    colorMapSize: colorMap?.size,
    authorColor: authorColor?.name,
  });

  const handleEditSubmit = async (content: string) => {
    if (!onEdit) return;
    await onEdit(comment.id, content);
    setIsEditing(false);
  };

  const handleDelete = async () => {
    if (!onDelete || isDeleting) return;
    setIsDeleting(true);
    setActionError(null);
    try {
      await onDelete(comment.id);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to delete comment');
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="p-3"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
      }}
      onMouseEnter={() => onCommentHover?.(comment.id)}
      onMouseLeave={() => onCommentHover?.(null)}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="min-w-0 flex items-center gap-2">
          {authorColor && (
            <div
              className="shrink-0"
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '2px',
                backgroundColor: authorColor.solid,
              }}
              title={authorColor.name}
            />
          )}
          <div className="min-w-0">
            <span
              className="block truncate text-sm font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {authorLabel}
            </span>
            <span
              className="block text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {formatTimestamp(comment.created_at)}
              {wasEdited && ' (edited)'}
            </span>
          </div>
        </div>

        {isOwn && !isEditing && (
          <div className="flex shrink-0 gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="text-xs font-medium hover:underline"
                style={{
                  color: 'var(--signal)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Edit
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="text-xs font-medium hover:underline"
                style={{
                  color: 'var(--diff-remove)',
                  background: 'none',
                  border: 'none',
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  padding: 0,
                  opacity: isDeleting ? 0.6 : 1,
                }}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            )}
          </div>
        )}
      </div>

      {comment.text_selection?.selected_text && (
        <blockquote
          className="my-2 px-2 py-1 text-xs"
          style={{
            background: 'var(--signal-tint)',
            borderLeft: '3px solid var(--signal)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-secondary)',
            fontStyle: 'italic',
            overflowWrap: 'anywhere',
          }}
        >
          {comment.text_selection.selected_text}
        </blockquote>
      )}

      {isEditing ? (
        <div className="mt-2">
          <CommentForm
            initialValue={comment.content}
            submitLabel="Save"
            onSubmit={handleEditSubmit}
            onCancel={() => setIsEditing(false)}
            autoFocus
          />
        </div>
      ) : (
        <p
          className="whitespace-pre-wrap text-sm"
          style={{ color: 'var(--text-primary)', overflowWrap: 'anywhere' }}
        >
          {comment.content}
        </p>
      )}

      {actionError && (
        <p
          className="mt-1"
          style={{ color: 'var(--diff-remove)', fontSize: '0.75rem' }}
        >
          {actionError}
        </p>
      )}
    </div>
  );
}
