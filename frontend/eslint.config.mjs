import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';

export default [
  {
    files: ['src/**/*'],
    rules: {},
  },
  {
    files: [
      'src/components/orchestration/charts/**/*',
      'src/hooks/useMetrics.ts',
      'src/app/orchestration/metrics/page.tsx',
      'src/setupTests.ts',
    ],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...tsPlugin.configs.recommended.rules,
      'no-undef': 'off',
    },
  },
  {
    ignores: ['.next/**', 'node_modules/**', '*.js', '*.mjs'],
  },
];
