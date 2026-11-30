// ESLint flat configuration: recommended JavaScript and TypeScript rules.
// Formatting is left to Prettier (npm run format:check).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {ignores: ['dist/', 'dist-fixture/', 'fixture-data/', 'public/', 'raw/', 'playwright-report/', 'test-results/']},
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {globals: {console: 'readonly', process: 'readonly'}},
  },
  {
    rules: {
      // Non-null assertions are used for elements created by the page template itself.
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_', varsIgnorePattern: '^_'}],
    },
  },
);
