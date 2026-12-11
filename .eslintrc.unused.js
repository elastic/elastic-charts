/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

/**
 * Report of code inside a file that has no effect: unused parameters, conditions that the types rule out,
 * unreachable statements, needless type assertions, `let` that can be `const`.
 * It is a report only: nothing in CI or in a git hook runs it. See the `unused:code` script of the root `package.json`,
 * which runs it without the main config and without the inline `eslint-disable` comments.
 */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: './tsconfig.lint.json',
    tsconfigRootDir: __dirname,
  },
  plugins: ['@typescript-eslint', 'unicorn'],
  rules: {
    // bindings
    'prefer-const': ['error', { destructuring: 'all' }],
    'no-var': 'error',
    '@typescript-eslint/no-unused-vars': [
      'error',
      { vars: 'all', args: 'all', argsIgnorePattern: '^_', caughtErrors: 'all', ignoreRestSiblings: true },
    ],
    'no-unused-private-class-members': 'error',
    'no-unused-labels': 'error',
    'no-self-assign': 'error',
    'unicorn/no-unused-properties': 'error',

    // branches and statements
    '@typescript-eslint/no-unnecessary-condition': 'error',
    '@typescript-eslint/no-unnecessary-boolean-literal-compare': 'error',
    'no-constant-condition': 'error',
    'no-dupe-else-if': 'error',
    'no-unreachable': 'error',
    'no-unreachable-loop': 'error',
    'no-useless-return': 'error',
    'no-useless-catch': 'error',
    'no-lone-blocks': 'error',
    'no-empty': 'error',
    '@typescript-eslint/no-useless-constructor': 'error',

    // types
    '@typescript-eslint/no-unnecessary-type-assertion': 'error',
    '@typescript-eslint/no-unnecessary-type-arguments': 'error',
    '@typescript-eslint/no-unnecessary-type-constraint': 'error',
    '@typescript-eslint/no-redundant-type-constituents': 'error',
    '@typescript-eslint/no-useless-empty-export': 'error',
  },
};
