/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { KnipConfig } from 'knip';

/**
 * Report of unused files, exports and dependencies of `packages/charts`. It is a report only: nothing in CI or in a
 * git hook runs it. See the `unused:*` scripts of the root `package.json`.
 *
 * `UNUSED_SCOPE=shipped` (default): only the two public entry points keep code alive, so the report also lists what
 * only tests, mocks and stories use.
 * `UNUSED_SCOPE=repo`: tests, mocks, data samples, stories and the playground keep code alive too, so the report lists
 * what nothing uses at all.
 *
 * `UNUSED_EXPORTS=needless` (default): an export that only its own file uses is reported, as it needs no `export`.
 * `UNUSED_EXPORTS=dead`: such an export is not reported, so the report lists only what no file uses.
 *
 * The `--production` mode of knip is of no use here: it skips every export tagged `@internal`, which in this
 * codebase is every export that is not public API.
 */

const repoScope = process.env.UNUSED_SCOPE === 'repo';
const onlyDeadExports = process.env.UNUSED_EXPORTS === 'dead';

const testFiles = ['src/**/*.test.*', 'src/**/__mocks__/**', 'src/mocks/**', 'src/utils/data_samples/**'];

const config: KnipConfig = {
  workspaces: {
    '.': {
      // the jest plugin fails on loading jest.tz.config.js, which requires a time zone
      jest: false,
      // not a workspace, yet it imports charts sources
      entry: repoScope ? ['playground/**/*.{ts,tsx}'] : [],
      project: [],
      paths: {
        '@elastic/charts': ['packages/charts/src/index.ts'],
        '@elastic/charts/src/*': ['packages/charts/src/*'],
      },
    },
    storybook: {
      // every file is an entry: stories import charts sources, and nothing of storybook itself is to be reported
      entry: repoScope ? ['**/*.{ts,tsx}'] : [],
      project: [],
      // the `exports` of the charts package do not list its sources, so these imports need a path
      paths: {
        '@elastic/charts': ['../packages/charts/src/index.ts'],
        '@elastic/charts/src/*': ['../packages/charts/src/*'],
      },
      ignoreDependencies: ['.*'],
      storybook: false,
    },
    'packages/charts': {
      entry: ['src/index.ts', 'src/headless/index.ts', ...(repoScope ? testFiles : [])],
      project: ['src/**/*.{ts,tsx}', ...(repoScope ? [] : testFiles.map((pattern) => `!${pattern}`))],
      ignoreExportsUsedInFile: onlyDeadExports,
      // no source imports immer: the entry pins the version that @reduxjs/toolkit runs on
      ignoreDependencies: ['immer'],
      // the rslib config lists every source file as an entry, which would hide unused files
      rslib: false,
      jest: false,
    },
  },
};

export default config;
