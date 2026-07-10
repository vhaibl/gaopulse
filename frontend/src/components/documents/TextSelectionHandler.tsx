'use client';

import React, { useCallback, useRef, useState } from 'react';

export interface SelectionOffsets {
  start_offset: number;
  end_offset: number;
  selected_text: string;
}

export interface TextSelectionHandlerProps {
  /** Rendered markdown preview (or any content) to observe selections in. */
  children: React.ReactNode;
  /**
   * Called when the user confirms commenting on a selection.
   * Offsets are absolute character positions within the wrapper's
   * textContent (document-order traversal of text nodes).
   */
  onCreateComment: (selection: SelectionOffsets) => void;
  /** Disable the floating button (e.g. while the editor is in edit mode). */
  disabled?: boolean;
  className?: string;
}

interface FloatingButtonState {
  top: number;
  left: number;
  selection: SelectionOffsets;
}

/**
 * Compute the absolute character offset of a (node, offset) DOM boundary
 * relative to `root.textContent`.
 *
 * Builds a Range spanning from the start of `root` to the boundary and
 * measures its text length — Range.toString() concatenates text nodes in
 * document order, matching a textContent traversal exactly.
 */
function getAbsoluteOffset(root: Node, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
}

/**
 * Wraps rendered markdown preview content and surfaces an "Add comment"
 * floating button when the user selects text inside it. On confirm, calls
 * `onCreateComment` with absolute character offsets of the selection
 * relative to the wrapper's textContent.
 */
export function TextSelectionHandler({
  children,
  onCreateComment,
  disabled = false,
  className = '',
}: TextSelectionHandlerProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [button, setButton] = useState<FloatingButtonState | null>(null);

  const handleMouseUp = useCallback(() => {
    if (disabled) return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    // Defer so the browser finalizes the selection before we read it.
    window.setTimeout(() => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        setButton(null);
        return;
      }

      const range = selection.getRangeAt(0);
      const selectedText = selection.toString();
      if (!selectedText.trim()) {
        setButton(null);
        return;
      }

      // Selection must be fully within the wrapper.
      if (
        !wrapper.contains(range.startContainer) ||
        !wrapper.contains(range.endContainer)
      ) {
        setButton(null);
        return;
      }

      const startOffset = getAbsoluteOffset(
        wrapper,
        range.startContainer,
        range.startOffset
      );
      const endOffset = getAbsoluteOffset(
        wrapper,
        range.endContainer,
        range.endOffset
      );
      if (endOffset <= startOffset) {
        setButton(null);
        return;
      }

      const rangeRect = range.getBoundingClientRect();
      const wrapperRect = wrapper.getBoundingClientRect();

      setButton({
        top: rangeRect.bottom - wrapperRect.top + 6,
        left: Math.max(
          0,
          rangeRect.left - wrapperRect.left + rangeRect.width / 2
        ),
        selection: {
          start_offset: startOffset,
          end_offset: endOffset,
          selected_text: selectedText,
        },
      });
    }, 0);
  }, [disabled]);

  const handleConfirm = useCallback(() => {
    if (!button) return;
    onCreateComment(button.selection);
    setButton(null);
    window.getSelection()?.removeAllRanges();
  }, [button, onCreateComment]);

  return (
    <div
      ref={wrapperRef}
      className={`relative ${className}`}
      onMouseUp={handleMouseUp}
      onMouseDown={() => setButton(null)}
    >
      {children}

      {button && !disabled && (
        <button
          type="button"
          onMouseDown={(e) => {
            // Prevent the wrapper's mousedown from clearing the button and
            // the browser from collapsing the selection before click fires.
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={handleConfirm}
          className="absolute z-10 px-3 py-1.5 text-xs font-bold"
          style={{
            top: button.top,
            left: button.left,
            transform: 'translateX(-50%)',
            background: 'var(--signal)',
            color: '#05130F',
            border: 'none',
            borderRadius: 'var(--radius-full)',
            boxShadow: 'var(--shadow)',
            cursor: 'pointer',
            fontFamily: 'var(--font-display)',
            whiteSpace: 'nowrap',
            transition: 'background 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--signal-strong)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'var(--signal)';
          }}
        >
          Add comment
        </button>
      )}
    </div>
  );
}
