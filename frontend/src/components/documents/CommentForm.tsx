'use client';

import React, { useState } from 'react';

export interface CommentFormProps {
  /** Called with the trimmed comment text. May be async; the form disables while pending. */
  onSubmit: (content: string) => Promise<void> | void;
  /** Pre-filled text (used when editing an existing comment). */
  initialValue?: string;
  placeholder?: string;
  submitLabel?: string;
  /** When provided, a Cancel button is rendered next to Submit. */
  onCancel?: () => void;
  autoFocus?: boolean;
  disabled?: boolean;
}

/**
 * Textarea + submit button for creating or editing a comment.
 * Used for both text-selection comments and general document comments.
 */
export function CommentForm({
  onSubmit,
  initialValue = '',
  placeholder = 'Write a comment...',
  submitLabel = 'Comment',
  onCancel,
  autoFocus = false,
  disabled = false,
}: CommentFormProps) {
  const [content, setContent] = useState(initialValue);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDisabled = disabled || isSubmitting;
  const canSubmit = content.trim().length > 0 && !isDisabled;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || isDisabled) return;

    setIsSubmitting(true);
    setError(null);
    try {
      await onSubmit(trimmed);
      setContent('');
    } catch (err: any) {
      setError(err?.message || 'Failed to submit comment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={placeholder}
        rows={3}
        autoFocus={autoFocus}
        disabled={isDisabled}
        className="w-full resize-y px-3 py-2 text-sm"
        style={{
          background: 'var(--surface)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)',
          fontFamily: 'var(--font-display)',
          opacity: isDisabled ? 0.6 : 1,
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = '2px solid var(--focus-ring)';
          e.currentTarget.style.outlineOffset = '1px';
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = 'none';
        }}
      />

      {error && (
        <p style={{ color: 'var(--diff-remove)', fontSize: '0.8125rem' }}>
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={!canSubmit}
          className="px-3 py-1.5 text-sm font-bold"
          style={{
            background: 'var(--signal)',
            color: '#05130F',
            border: 'none',
            borderRadius: 'var(--radius-sm)',
            fontFamily: 'var(--font-display)',
            cursor: canSubmit ? 'pointer' : 'not-allowed',
            opacity: canSubmit ? 1 : 0.5,
            transition: 'background 0.2s',
          }}
          onMouseEnter={(e) => {
            if (canSubmit)
              e.currentTarget.style.background = 'var(--signal-strong)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'var(--signal)';
          }}
        >
          {isSubmitting ? 'Saving...' : submitLabel}
        </button>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-3 py-1.5 text-sm font-medium"
            style={{
              background: 'var(--surface-2)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              fontFamily: 'var(--font-display)',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
            }}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
