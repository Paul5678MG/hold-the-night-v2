import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const domGlobals = Object.keys(globals.browser).filter((name) => !(name in globals.es2021));

export default tseslint.config(
  { ignores: ['node_modules', 'dist', 'dist-pages', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['**/*.ts'],
    languageOptions: {
      globals: { ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['*.config.js', '*.config.ts'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    files: ['src/simulation/**/*.ts'],
    ignores: ['src/simulation/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...domGlobals.map((name) => ({
          name,
          message: 'src/simulation must stay deterministic: no DOM, clock or browser globals.',
        })),
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use a seeded PRNG inside src/simulation.',
        },
        { object: 'Date', property: 'now', message: 'The simulation has no clock.' },
        { object: 'performance', property: 'now', message: 'The simulation has no clock.' },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date']", message: 'The simulation has no clock.' },
        {
          selector: "MemberExpression[object.name='Date']",
          message: 'The simulation has no clock.',
        },
        {
          selector: "MemberExpression[object.name='performance']",
          message: 'The simulation has no clock.',
        },
        {
          selector: "MemberExpression[object.name='Math'][property.name='random']",
          message: 'Use a seeded PRNG inside src/simulation.',
        },
      ],
    },
  },
  prettier,
);
