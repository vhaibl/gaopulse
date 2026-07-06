import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  children: React.ReactNode;
}

export function Button({
  variant = 'primary',
  children,
  className = '',
  ...props
}: ButtonProps) {
  const baseStyles = {
    borderRadius: 'var(--radius-sm)',
    padding: 'var(--space-2) var(--space-4)',
    fontFamily: 'var(--font-display)',
    fontWeight: 700,
    fontSize: '0.9375rem',
    transition: 'all 0.2s',
    border: 'none',
    cursor: props.disabled ? 'not-allowed' : 'pointer',
    opacity: props.disabled ? 0.5 : 1,
  };

  const primaryStyles = {
    ...baseStyles,
    background: 'var(--signal)',
    color: '#05130F',
  };

  const secondaryStyles = {
    ...baseStyles,
    background: 'var(--surface-2)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border)',
  };

  return (
    <button
      className={`${className}`}
      style={variant === 'primary' ? primaryStyles : secondaryStyles}
      onMouseEnter={(e) => {
        if (!props.disabled) {
          if (variant === 'primary') {
            e.currentTarget.style.background = 'var(--signal-strong)';
          } else {
            e.currentTarget.style.background = 'var(--surface)';
          }
        }
      }}
      onMouseLeave={(e) => {
        if (variant === 'primary') {
          e.currentTarget.style.background = 'var(--signal)';
        } else {
          e.currentTarget.style.background = 'var(--surface-2)';
        }
      }}
      onFocus={(e) => {
        e.currentTarget.style.outline = '2px solid var(--focus-ring)';
        e.currentTarget.style.outlineOffset = '2px';
      }}
      onBlur={(e) => {
        e.currentTarget.style.outline = 'none';
      }}
      {...props}
    >
      {children}
    </button>
  );
}
