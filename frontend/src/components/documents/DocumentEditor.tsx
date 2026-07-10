'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import rehypeSanitize from 'rehype-sanitize';
import '@uiw/react-md-editor/markdown-editor.css';
import '@uiw/react-markdown-preview/markdown.css';
import { CommentTooltip } from './CommentTooltip';
import type { DocumentComment } from './CommentThread';
import type { Color } from '@/lib/commentColors';

// Dynamic import to avoid SSR issues with @uiw/react-md-editor
const MDEditor = dynamic(
  () => import('@uiw/react-md-editor').then((mod) => mod.default),
  { ssr: false }
);

interface DocumentEditorProps {
  initialContent: string;
  onContentChange: (content: string) => void;
  readOnly?: boolean;
  height?: string;
  // Highlight props (only used in edit mode)
  comments?: DocumentComment[];
  colorMap?: Map<string, Color>;
  hoveredCommentId?: string | null;
  onCommentHover?: (commentId: string | null) => void;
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
 * Reconstructs a Range object from absolute character offsets
 * relative to root.textContent.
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

export function DocumentEditor({
  initialContent,
  onContentChange,
  readOnly = false,
  height = '600px',
  comments = [],
  colorMap = new Map(),
  hoveredCommentId = null,
  onCommentHover,
}: DocumentEditorProps) {
  const [content, setContent] = useState(initialContent);
  const [colorMode, setColorMode] = useState<'light' | 'dark'>('light');
  const editorContainerRef = useRef<HTMLDivElement>(null);

  // Tooltip state
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const [tooltipComments, setTooltipComments] = useState<DocumentComment[]>([]);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const tooltipTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Sync external changes (e.g., draft restoration)
  useEffect(() => {
    setContent(initialContent);
  }, [initialContent]);

  // Sync color mode with app theme
  useEffect(() => {
    const updateColorMode = () => {
      const theme = document.documentElement.getAttribute('data-theme');
      setColorMode(theme === 'dark' ? 'dark' : 'light');
    };

    updateColorMode();

    // Watch for theme changes
    const observer = new MutationObserver(updateColorMode);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => observer.disconnect();
  }, []);

  // Handle mouse move over preview panel to show comment tooltip
  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (comments.length === 0) return;

      const container = editorContainerRef.current;
      if (!container) return;

      const previewPanel = container.querySelector<HTMLElement>(
        '.w-md-editor-preview, .wmde-markdown'
      );
      if (!previewPanel) return;

      // Check if mouse is over the preview panel
      if (!previewPanel.contains(e.target as Node)) {
        // Mouse left the preview panel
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
      const offset = getAbsoluteOffset(previewPanel, range.startContainer, range.startOffset);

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
    const container = editorContainerRef.current;
    if (!container || comments.length === 0) return;

    container.addEventListener('mousemove', handleMouseMove);

    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      if (tooltipTimeoutRef.current) {
        clearTimeout(tooltipTimeoutRef.current);
      }
    };
  }, [handleMouseMove, comments.length]);

  // Apply comment highlights to preview panel
  useEffect(() => {
    if (!editorContainerRef.current || comments.length === 0) return;

    const container = editorContainerRef.current;

    // Wait for MDEditor to render
    const timeoutId = setTimeout(() => {
      // Find the preview panel
      const previewPanel = container.querySelector<HTMLElement>(
        '.w-md-editor-preview, .wmde-markdown'
      );

      if (!previewPanel) {
        console.warn('[DocumentEditor] Preview panel not found for highlighting');
        return;
      }

      if (!previewPanel.textContent || previewPanel.textContent.length === 0) {
        console.warn('[DocumentEditor] Preview panel has no text content yet');
        return;
      }

      const supportsAPI = supportsHighlightAPI();
      if (!supportsAPI) {
        console.info('[DocumentEditor] CSS Custom Highlight API not supported');
        return;
      }

      console.log('[DocumentEditor] Applying highlights:', {
        commentsCount: comments.length,
        highlightableCount: comments.filter(c => c.text_selection).length,
        colorMapSize: colorMap.size,
        hoveredCommentId,
        textContent: previewPanel.textContent.length,
      });

      // Clear existing highlights
      if (CSS.highlights) {
        CSS.highlights.clear();
      }

      // Filter comments with valid text selections
      const highlightableComments = comments.filter(
        c => c.text_selection !== null && c.text_selection !== undefined
      );

      // Create and register highlights for each comment
      for (const comment of highlightableComments) {
        if (!comment.text_selection) continue;

        const { start_offset, end_offset } = comment.text_selection;

        const range = createRangeFromOffsets(previewPanel, start_offset, end_offset);

        if (!range) {
          console.warn(`[DocumentEditor] Failed to create range for comment ${comment.id}`);
          continue;
        }

        const color = colorMap.get(comment.user_id);
        if (!color) {
          console.warn(`[DocumentEditor] No color assigned for user ${comment.user_id}`);
          continue;
        }

        // Determine if this comment is emphasized
        const isEmphasized = hoveredCommentId === comment.id;
        const highlightName = `comment-${comment.id}`;

        // Create Highlight object with the range
        const highlight = new Highlight(range);

        // Register the highlight
        CSS.highlights.set(highlightName, highlight);

        // Inject dynamic CSS for this highlight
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
    }, 150); // Slightly longer delay for MDEditor to render

    // Cleanup function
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
  }, [content, comments, colorMap, hoveredCommentId, readOnly]);

  const handleChange = (value?: string) => {
    const newContent = value || '';
    setContent(newContent);
    onContentChange(newContent);
  };

  return (
    <>
      <div
        ref={editorContainerRef}
        data-color-mode={colorMode}
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '8px',
          overflow: 'hidden',
        }}
      >
        <MDEditor
          value={content}
          onChange={handleChange}
          height={height}
          preview={readOnly ? 'preview' : 'live'}
          hideToolbar={readOnly}
          enableScroll={true}
          visibleDragbar={false}
          previewOptions={{
            rehypePlugins: [[rehypeSanitize]],
          }}
          textareaProps={{
            readOnly,
            placeholder: 'Start writing your document in Markdown...',
          }}
        />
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
