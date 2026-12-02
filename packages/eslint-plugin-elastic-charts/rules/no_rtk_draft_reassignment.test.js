/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

// Runs in the root Jest suite (`pnpm test`, and so in CI), where RuleTester uses Jest's describe/it.
// Also runnable alone, without Jest: `pnpm --filter eslint-plugin-elastic-charts test`.
const { RuleTester } = require('eslint');

const rule = require('./no_rtk_draft_reassignment');

const ruleTester = new RuleTester({ parserOptions: { ecmaVersion: 2022 } });

ruleTester.run('no-rtk-draft-reassignment', rule, {
  valid: [
    { code: 'builder.addCase(done, (state) => { state.count = 1; });' },
    { code: 'builder.addCase(done, (state, action) => { state = action.payload; return state; });' },
    { code: 'builder.addCase(done, (state, action) => action.payload);' },
    { code: 'builder.addCase(done, (state) => { state.items.forEach((item) => { item = 1; }); });' },
    { code: 'builder.addCase(done, (state) => { function other(state) { state = 1; } other({}); });' },
    { code: 'builder.addCase(done, (state) => { const next = state; });' },
    { code: 'store.dispatch(done, (state) => { state = 1; });' },
    { code: 'builder.addCase(done, (state) => { state += 1; return state; });' },
    // a block-local variable that shadows the parameter is not the draft
    { code: 'builder.addCase(done, (state) => { { let state = 1; state = 2; } state.count = 1; });' },
    { code: 'builder.addCase(done, (state) => { const f = 1; { const state = {}; } state.count = f; });' },
    // a wrapper that discards returns is not assumed for a chained builder
    {
      code: 'builder.addCase(a, (state) => { state.x = 1; }).addCase(b, (state, action) => { state = action.payload; return state; });',
    },
    // an unknown builder factory keeps normal return handling: returning the state does replace it
    {
      code: 'const passthrough = (b) => b; passthrough(builder).addCase(done, (state, action) => { state = action.payload; return state; });',
    },
    // mutating a wrapper's draft is fine
    { code: 'interactions(builder).addCase(done, (state) => { state.count = 1; });' },
  ],
  invalid: [
    {
      code: 'builder.addCase(done, (state, action) => { state = action.payload; });',
      errors: [{ messageId: 'reassigned' }],
    },
    {
      code: 'builder.addCase(done, function (state) { state = {}; });',
      errors: [{ messageId: 'reassigned' }],
    },
    {
      code: 'builder.addMatcher(isDone, (draft) => { if (x) { draft = []; } });',
      errors: [{ messageId: 'reassigned' }],
    },
    {
      code: 'builder.addCase(done, (state) => { state = 1; state = 2; });',
      errors: [{ messageId: 'reassigned' }, { messageId: 'reassigned' }],
    },
    {
      // a bare `return;` returns no value, so the reassignment is still lost
      code: 'builder.addCase(done, (state) => { state = 1; return; });',
      errors: [{ messageId: 'reassigned' }],
    },
    {
      code: 'builder.addCase(done, (state) => { state = 1; return undefined; });',
      errors: [{ messageId: 'reassigned' }],
    },
    {
      code: 'builder.addCase(done, (state) => { state = 1; return void 0; });',
      errors: [{ messageId: 'reassigned' }],
    },
    {
      // writes to the parameter are still found next to a shadowing block variable
      code: 'builder.addCase(done, (state) => { { let state = 1; state = 2; } state = {}; });',
      errors: [{ messageId: 'reassigned', line: 1, column: 66 }],
    },
    {
      // the wrapper ignores what a case returns, so returning a value does not fix the reassignment
      code: 'interactions(builder).addCase(done, (state, action) => { state = action.payload; return state; });',
      errors: [{ messageId: 'reassignedInWrapper' }],
    },
    {
      code: 'interactions(builder).addCase(done, (state, action) => { state = action.payload; });',
      errors: [{ messageId: 'reassignedInWrapper' }],
    },
    {
      // an unknown builder factory gets the normal message
      code: 'passthrough(builder).addCase(done, (state, action) => { state = action.payload; });',
      errors: [{ messageId: 'reassigned' }],
    },
    {
      // a chained RTK builder still honours returned values
      code: 'builder.addCase(a, (state) => { state.x = 1; }).addCase(b, (state) => { state = 1; });',
      errors: [{ messageId: 'reassigned' }],
    },
  ],
});
