/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        border: 'var(--border)',
        'text-primary': 'var(--text-primary)',
        'text-secondary': 'var(--text-secondary)',
        'text-muted': 'var(--text-muted)',
        signal: 'var(--signal)',
        'signal-strong': 'var(--signal-strong)',
        'signal-tint': 'var(--signal-tint)',
        'diff-add': 'var(--diff-add)',
        'diff-add-bg': 'var(--diff-add-bg)',
        'diff-remove': 'var(--diff-remove)',
        'diff-remove-bg': 'var(--diff-remove-bg)',
        'accent-amber': 'var(--accent-amber)',
        'accent-amber-bg': 'var(--accent-amber-bg)',
      },
      fontFamily: {
        display: 'var(--font-display)',
        mono: 'var(--font-mono)',
      },
      borderRadius: {
        'sm': 'var(--radius-sm)',
        'md': 'var(--radius-md)',
        'lg': 'var(--radius-lg)',
        'full': 'var(--radius-full)',
      },
      boxShadow: {
        DEFAULT: 'var(--shadow)',
      },
      spacing: {
        '1': 'var(--space-1)',
        '2': 'var(--space-2)',
        '3': 'var(--space-3)',
        '4': 'var(--space-4)',
        '5': 'var(--space-5)',
        '6': 'var(--space-6)',
        '7': 'var(--space-7)',
      },
    },
  },
  plugins: [],
}
