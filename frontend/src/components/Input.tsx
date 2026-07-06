import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className = '', ...props }: InputProps) {
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={props.id}
          className="block text-sm font-medium mb-2"
          style={{ color: 'var(--text-secondary)' }}
        >
          {label}
        </label>
      )}
      <input
        className={`w-full px-4 py-2 border transition-colors ${className}`}
        style={{
          background: 'var(--surface)',
          borderColor: error ? 'var(--diff-remove)' : 'var(--border)',
          color: 'var(--text-primary)',
          borderRadius: 'var(--radius-sm)',
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = '2px solid var(--focus-ring)';
          e.currentTarget.style.outlineOffset = '2px';
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = 'none';
        }}
        {...props}
      />
      {error && (
        <p className="text-sm mt-1" style={{ color: 'var(--diff-remove)' }}>
          {error}
        </p>
      )}
    </div>
  );
}
