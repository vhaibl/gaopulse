'use client';

import { useEffect, useState, useRef } from 'react';
import type { DocumentComment } from './CommentThread';
import type { Color } from '@/lib/commentColors';

export interface CommentTooltipProps {
  /** Comments to display in the tooltip */
  comments: DocumentComment[];
  /** Color map for author badges */
  colorMap: Map<string, Color>;
  /** Position of the tooltip */
  position: { top: number; left: number };
  /** Called when hovering over a comment in the tooltip */
  onCommentHover?: (commentId: string | null) => void;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Tooltip that appears when hovering over highlighted text.
 * Shows all comments associated with that text selection.
 */
export function CommentTooltip({
  comments,
  colorMap,
  position,
  onCommentHover,
}: CommentTooltipProps) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [adjustedPosition, setAdjustedPosition] = useState(position);

  // Adjust position to keep tooltip within viewport
  useEffect(() => {
    if (!tooltipRef.current) return;

    const tooltip = tooltipRef.current;
    const rect = tooltip.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let { top, left } = position;

    // Adjust horizontal position
    if (left + rect.width > viewportWidth - 20) {
      left = viewportWidth - rect.width - 20;
    }
    if (left < 20) {
      left = 20;
    }

    // Adjust vertical position
    if (top + rect.height > viewportHeight - 20) {
      top = position.top - rect.height - 10; // Show above the selection
    }
    if (top < 20) {
      top = 20;
    }

    setAdjustedPosition({ top, left });
  }, [position]);

  if (comments.length === 0) return null;

  return (
    <div
      ref={tooltipRef}
      className="fixed z-50 max-w-sm"
      style={{
        top: `${adjustedPosition.top}px`,
        left: `${adjustedPosition.left}px`,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-lg)',
        pointerEvents: 'auto',
      }}
    >
      <div className="max-h-[400px] overflow-y-auto">
        {comments.map((comment, index) => {
          // Defensive handling: author can be object, array, or null
          const authorData = Array.isArray(comment.author)
            ? comment.author[0]
            : comment.author;
          const authorLabel =
            authorData?.username || authorData?.email || 'Unknown user';
          const authorColor = colorMap.get(comment.user_id);

          return (
            <div
              key={comment.id}
              className="p-3"
              style={{
                borderBottom:
                  index < comments.length - 1 ? '1px solid var(--border)' : 'none',
              }}
              onMouseEnter={() => onCommentHover?.(comment.id)}
              onMouseLeave={() => onCommentHover?.(null)}
            >
              <div className="flex items-center gap-2 mb-1">
                {authorColor && (
                  <div
                    className="shrink-0"
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '2px',
                      backgroundColor: authorColor.solid,
                    }}
                    title={authorColor.name}
                  />
                )}
                <span
                  className="text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {authorLabel}
                </span>
                <span
                  className="text-xs ml-auto"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {formatTimestamp(comment.created_at)}
                </span>
              </div>

              <p
                className="text-sm whitespace-pre-wrap"
                style={{
                  color: 'var(--text-primary)',
                  overflowWrap: 'anywhere',
                }}
              >
                {comment.content}
              </p>
            </div>
          );
        })}
      </div>

      {/* Arrow pointing to the highlighted text */}
      <div
        className="absolute"
        style={{
          bottom: '-6px',
          left: '20px',
          width: 0,
          height: 0,
          borderLeft: '6px solid transparent',
          borderRight: '6px solid transparent',
          borderTop: '6px solid var(--surface)',
        }}
      />
    </div>
  );
}
