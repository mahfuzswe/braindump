import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Layer boundaries (see CLAUDE.md). Dependency arrows only point inward:
 *   ui -> application -> domain <- infrastructure (via application ports)
 * A boundary that is only a convention is not a boundary, so these are errors.
 */
const forbid = (message, patterns) => ({
  'no-restricted-imports': ['error', { patterns: patterns.map((p) => ({ ...p, message })) }],
});

// Matches any bare/package specifier (react, dexie, @scope/x, node:fs); relative paths pass.
const anyPackage = { regex: '^[^./]' };
// Case-sensitive on purpose: the `app` layer must not match `ui/App.tsx`.
const layer = (name) => ({ regex: `(^|/)${name}(/|$)`, caseSensitive: true });

const boundaries = [
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: forbid('domain/ is pure TypeScript: it imports only other domain files.', [
      anyPackage,
      layer('application'),
      layer('infrastructure'),
      layer('ui'),
      layer('app'),
    ]),
  },
  {
    files: ['src/application/**/*.{ts,tsx}'],
    rules: forbid('application/ may import domain only. Depend on ports, not adapters.', [
      { regex: '^(react|react-dom|dexie)(/|$)' },
      layer('infrastructure'),
      layer('ui'),
      layer('app'),
    ]),
  },
  {
    files: ['src/infrastructure/**/*.{ts,tsx}'],
    rules: forbid('infrastructure/ implements ports; it must not reach into ui or app.', [
      layer('ui'),
      layer('app'),
    ]),
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: forbid('ui/ goes through use cases (via hooks), never storage, adapters or the root.', [
      { regex: '^dexie(/|$)' },
      layer('infrastructure'),
      layer('app'),
    ]),
  },
];

// domain/ and application/ never read the wall clock or randomness: `now` is an argument
// (domain) or comes from the Clock port (application).
const purity = {
  files: ['src/domain/**/*.{ts,tsx}', 'src/application/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-properties': [
      'error',
      { object: 'Date', property: 'now', message: 'Take `now` as an argument.' },
      { object: 'Math', property: 'random', message: 'Pass ids and randomness in.' },
      { object: 'crypto', message: 'Pass ids and randomness in.' },
    ],
    'no-restricted-syntax': [
      'error',
      {
        selector: "NewExpression[callee.name='Date'][arguments.length=0]",
        message: '`new Date()` reads the wall clock. Take `now` as an argument.',
      },
    ],
  },
};
boundaries.push(purity);

// Tests may use the test runner in any layer, but the layer rules above still apply.
const testOverrides = [
  {
    files: ['src/domain/**/__tests__/**', 'src/domain/**/*.test.ts'],
    rules: forbid('Domain tests may import vitest and domain files only.', [
      { regex: '^(?!vitest$)[^./]' },
      layer('application'),
      layer('infrastructure'),
      layer('ui'),
      layer('app'),
    ]),
  },
  {
    files: ['**/__tests__/**', '**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
];

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  ...boundaries,
  ...testOverrides,
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
);
