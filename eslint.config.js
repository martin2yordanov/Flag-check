// A deliberately small lint: the rules that catch code that cannot run (a name
// used but never defined or imported, a duplicate key, unreachable code). The
// app is plain JavaScript with no type checker, so `no-undef` is the only thing
// that notices a missing import before a user does. Style is not linted.
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import react from 'eslint-plugin-react'

const correctness = {
  'no-undef': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-const-assign': 'error',
  'no-import-assign': 'error',
  'no-func-assign': 'error',
  'no-obj-calls': 'error',
  'no-unreachable': 'error',
  'no-unsafe-negation': 'error',
  'no-self-assign': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  'for-direction': 'error',
  'getter-return': 'error',
}

export default [
  { ignores: ['dist/**', 'node_modules/**', 'ios/**', 'android/**'] },
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, __APP_VERSION__: 'readonly', __APP_SHA__: 'readonly' },
    },
    plugins: { 'react-hooks': reactHooks, react },
    settings: { react: { version: 'detect' } },
    // A hook called conditionally breaks on the render where the condition flips,
    // which no test of the happy path sees. `no-undef` does not look at JSX tags,
    // so a component used without an import needs its own rule.
    rules: { ...correctness, 'react-hooks/rules-of-hooks': 'error', 'react/jsx-no-undef': 'error' },
  },
  {
    files: ['api/**/*.js', 'scripts/**/*.mjs', '*.js', 'src/__tests__/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: correctness,
  },
]
