'use client';

import type { ConnectionStatus } from '@/hooks/useCommentsSubscription';

export interface ConnectionBadgeProps {
  status: ConnectionStatus;
  /**
   * Optional className for additional styling.
   */
  className?: string;
}

/**
 * Visual indicator for realtime connection status.
 *
 * Shows a colored dot + text:
 * - connected: green dot + "Live"
 * - connecting: amber dot + "Connecting..."
 * - disconnected: red dot + "Disconnected"
 *
 * Uses design system CSS variables for theme consistency.
 */
export function ConnectionBadge({ status, className = '' }: ConnectionBadgeProps) {
  const config = {
    connected: {
      label: 'Live',
      dotColor: 'var(--signal)',
      textColor: 'var(--signal-strong)',
      bgColor: 'var(--signal-tint)',
      pulse: true,
    },
    connecting: {
      label: 'Connecting...',
      dotColor: 'var(--accent-amber)',
      textColor: 'var(--accent-amber)',
      bgColor: 'var(--accent-amber-bg)',
      pulse: true,
    },
    disconnected: {
      label: 'Disconnected',
      dotColor: 'var(--diff-remove)',
      textColor: 'var(--diff-remove)',
      bgColor: 'var(--diff-remove-bg)',
      pulse: false,
    },
  } as const;

  const { label, dotColor, textColor, bgColor, pulse } = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full ${className}`}
      style={{
        background: bgColor,
        color: textColor,
        border: `1px solid ${dotColor}`,
      }}
      role="status"
      aria-label={`Realtime connection: ${label}`}
    >
      <span
        className={`inline-block rounded-full ${pulse ? 'animate-pulse' : ''}`}
        style={{
          width: '6px',
          height: '6px',
          background: dotColor,
        }}
      />
      {label}
    </span>
  );
}
