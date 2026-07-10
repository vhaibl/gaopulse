'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { CommentTooltip } from './CommentTooltip';
import type { DocumentComment } from './CommentThread';
import type { Color } from '@/lib/commentColors';

export interface CommentHighlighterProps {
  /** Comments with text_selection to be highlighted */
  comments: DocumentComment[];
  /** Map of userId -> color configuration from assignColorsByAuthor */
  colorMap: Map<string, Color>;
  /** ID of the comment currently being hovered (emphasized highlight) */
  hoveredCommentId?: string | null;
  /** The document content container to apply highlights to */
  children: React.ReactNode;
  /** Callback when hovering over a comment in tooltip */
  onCommentHover?: (commentId: string | null) => void;
}

/**
 * Reconstructs a Range object from absolute character offsets
 * relative to root.textContent.
 *
 * Inverse operation of getAbsoluteOffset from TextSelectionHandler.
 * Walks the text nodes in document order, accumulating character count
 * until reaching the target offsets.
 */
function createRangeFromOffsets(
  root: Node,
  startOffset: number,
  endOffset: number
): Range | null {
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

  let currentOffset = 0;
  let startNode: Node | null = null;
  let startNodeOffset = 0;
  let endNode: Node | null = null;
  let endNodeOffset = 0;

  let node: Node | null = walker.nextNode();

  while (node) {
    const textLength = node.textContent?.length || 0;
    const nextOffset = currentOffset + textLength;

    // Find start boundary
    if (startNode === null && nextOffset > startOffset) {
      startNode = node;
      startNodeOffset = startOffset - currentOffset;
    }

    // Find end boundary
    if (endNode === null && nextOffset >= endOffset) {
      endNode = node;
      endNodeOffset = endOffset - currentOffset;
    }

    if (startNode && endNode) break;

    currentOffset = nextOffset;
    node = walker.nextNode();
  }

  if (!startNode || !endNode) {
    return null;
  }

  try {
    range.setStart(startNode, startNodeOffset);
    range.setEnd(endNode, endNodeOffset);
    return range;
  } catch (err) {
    console.warn('Failed to create range from offsets:', err);
    return null;
  }
}

/**
 * Check if the browser supports CSS Custom Highlight API.
 */
function supportsHighlightAPI(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof CSS !== 'undefined' &&
    'highlights' in CSS
  );
}

/**
 * Get absolute character offset of a point within a container's textContent.
 */
function getAbsoluteOffset(root: Node, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
}

/**
 * Find all comments whose text_selection overlaps with a given offset range.
 */
function findCommentsAtOffset(
  comments: DocumentComment[],
  startOffset: number,
  endOffset: number
): DocumentComment[] {
  return comments.filter((comment) => {
    if (!comment.text_selection) return false;
    const { start_offset, end_offset } = comment.text_selection;
    // Check if ranges overlap
    return !(end_offset <= startOffset || start_offset >= endOffset);
  });
}

/**
 * Applies syntax highlighting to comments using the CSS Custom Highlight API
 * when available, with a graceful fallback for unsupported browsers.
 *
 * For modern browsers:
 * - Uses CSS.highlights.set() to register ranges
 * - Supports overlapping highlights with automatic blending
 * - Efficient re-renders (no DOM mutations)
 *
 * For older browsers:
 * - Injects CSS classes for each comment color
 * - Falls back to transparent mode (highlights disabled)
 *
 * Highlights are emphasized when hoveredCommentId matches.
 */
export function CommentHighlighter({
  comments,
  colorMap,
  hoveredCommentId,
  children,
  onCommentHover,
}: CommentHighlighterProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Tooltip state
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const [tooltipComments, setTooltipComments] = useState<DocumentComment[]>([]);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const tooltipTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      console.warn('[CommentHighlighter] No container ref');
      return;
    }

    // Wait for next tick to ensure DOM is ready
    const timeoutId = setTimeout(() => {
      const supportsAPI = supportsHighlightAPI();

      console.log('[CommentHighlighter] Effect triggered:', {
        commentsCount: comments.length,
        highlightableCount: comments.filter(c => c.text_selection).length,
        colorMapSize: colorMap.size,
        supportsAPI,
        hoveredCommentId,
        textContent: container.textContent?.length || 0,
      });

      if (!supportsAPI) {
        // Fallback: inject CSS classes for comment colors
        // In practice, we'll skip DOM manipulation and just disable highlights
        console.info('CSS Custom Highlight API not supported, highlights disabled');
        return;
      }

      // Check if container has text content
      if (!container.textContent || container.textContent.length === 0) {
        console.warn('[CommentHighlighter] Container has no text content yet');
        return;
      }

      // Clear existing highlights
      if (CSS.highlights) {
        CSS.highlights.clear();
      }

      // Filter comments with valid text selections
      const highlightableComments = comments.filter(
        c => c.text_selection !== null && c.text_selection !== undefined
      );

      console.log('[CommentHighlighter] Processing', highlightableComments.length, 'highlightable comments');

    // Create and register highlights for each comment
    for (const comment of highlightableComments) {
      if (!comment.text_selection) continue;

      const { start_offset, end_offset } = comment.text_selection;

      console.log('[CommentHighlighter] Creating range for comment', comment.id, {
        start: start_offset,
        end: end_offset,
        userId: comment.user_id.substring(0, 8),
      });

      const range = createRangeFromOffsets(container, start_offset, end_offset);

      if (!range) {
        console.warn(`Failed to create range for comment ${comment.id}`);
        continue;
      }

      const color = colorMap.get(comment.user_id);
      if (!color) {
        console.warn(`No color assigned for user ${comment.user_id}`);
        continue;
      }

      console.log('[CommentHighlighter] Registering highlight', comment.id, 'with color', color.name);

      // Determine if this comment is emphasized
      const isEmphasized = hoveredCommentId === comment.id;
      const highlightName = `comment-${comment.id}`;

      // Create Highlight object with the range
      const highlight = new Highlight(range);

      // Register the highlight
      CSS.highlights.set(highlightName, highlight);

      // Inject dynamic CSS for this highlight
      // We need to set the color via a style tag since ::highlight pseudo
      // doesn't support inline styles
      const styleId = `highlight-style-${comment.id}`;
      let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;

      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = styleId;
        document.head.appendChild(styleEl);
      }

      // Increase opacity when hovered
      const backgroundColor = isEmphasized
        ? color.bg.replace('0.25', '0.45')
        : color.bg;

      styleEl.textContent = `
        ::highlight(${highlightName}) {
          background-color: ${backgroundColor};
          color: inherit;
        }
      `;
    }
    }, 100); // Wait 100ms for DOM to render

    // Cleanup function: remove timeout and style tags
    return () => {
      clearTimeout(timeoutId);

      if (CSS.highlights) {
        CSS.highlights.clear();
      }

      // Remove all injected style tags
      const highlightableComments = comments.filter(
        c => c.text_selection !== null && c.text_selection !== undefined
      );
      for (const comment of highlightableComments) {
        const styleId = `highlight-style-${comment.id}`;
        const styleEl = document.getElementById(styleId);
        if (styleEl) {
          styleEl.remove();
        }
      }
    };
  }, [comments, colorMap, hoveredCommentId]);

  // Handle mouse move to show tooltip
  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (comments.length === 0) return;

      const container = containerRef.current;
      if (!container) return;

      // Check if mouse is over the container
      if (!container.contains(e.target as Node)) {
        // Mouse left the container
        if (tooltipTimeoutRef.current) {
          clearTimeout(tooltipTimeoutRef.current);
        }
        tooltipTimeoutRef.current = setTimeout(() => {
          setTooltipVisible(false);
        }, 100);
        return;
      }

      // Get the character offset at the mouse position
      const range = document.caretRangeFromPoint(e.clientX, e.clientY);
      if (!range) return;

      // Calculate absolute offset
      const offset = getAbsoluteOffset(container, range.startContainer, range.startOffset);

      // Find comments at this offset
      const commentsAtOffset = findCommentsAtOffset(comments, offset, offset + 1);

      if (commentsAtOffset.length > 0) {
        // Clear any pending hide timeout
        if (tooltipTimeoutRef.current) {
          clearTimeout(tooltipTimeoutRef.current);
          tooltipTimeoutRef.current = null;
        }

        // Show tooltip
        setTooltipComments(commentsAtOffset);
        setTooltipPosition({
          top: e.clientY + 10,
          left: e.clientX,
        });
        setTooltipVisible(true);
      } else {
        // No comments at this position, hide tooltip with a delay
        if (tooltipTimeoutRef.current) {
          clearTimeout(tooltipTimeoutRef.current);
        }
        tooltipTimeoutRef.current = setTimeout(() => {
          setTooltipVisible(false);
        }, 100);
      }
    },
    [comments]
  );

  // Attach/detach mouse move listener
  useEffect(() => {
    const container = containerRef.current;
    if (!container || comments.length === 0) return;

    container.addEventListener('mousemove', handleMouseMove);

    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      if (tooltipTimeoutRef.current) {
        clearTimeout(tooltipTimeoutRef.current);
      }
    };
  }, [handleMouseMove, comments.length]);

  return (
    <>
      <div ref={containerRef} data-comment-highlighter>
        {children}
      </div>

      {/* Tooltip for hovering over highlighted text */}
      {tooltipVisible && tooltipComments.length > 0 && (
        <CommentTooltip
          comments={tooltipComments}
          colorMap={colorMap}
          position={tooltipPosition}
          onCommentHover={onCommentHover}
        />
      )}
    </>
  );
}
