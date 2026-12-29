// @ts-check
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['**/dist', '**/.expo', '**/coverage', '**/test-results', '**/playwright-report']),
  js.configs.recommended,
  {
    files: ['**/*.mjs'],
    languageOptions: {
      globals: { URL: 'readonly', document: 'readonly' },
    },
  },
  // Expo loads this file as CommonJS.
  {
    files: ['apps/mobile/store/store.config.js'],
    languageOptions: { globals: { module: 'writable', process: 'readonly' } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Most types here are unions, which `interface` cannot define.
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      // Allows `() => press(key)` and `return press(key)` in void functions.
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true, ignoreVoidReturningFunctions: true },
      ],
      // Allows `name || 'Tape'`, which also replaces an empty string.
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        { ignorePrimitives: { string: true } },
      ],
      // Metro loads images and fonts with `require`.
      '@typescript-eslint/no-require-imports': ['error', { allow: ['\\.(png|ttf)$'] }],
      // Conflicts with noPropertyAccessFromIndexSignature in tsconfig.base.json.
      '@typescript-eslint/dot-notation': 'off',
    },
  },
  {
    // A wrong `!` fails the test anyway.
    files: ['**/test/**/*.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: ['apps/mobile/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
])
