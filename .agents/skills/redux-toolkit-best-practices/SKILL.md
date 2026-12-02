---
name: redux-toolkit-best-practices
description: "Apply and review Redux Toolkit best practices in elastic-charts"
disable-model-invocation: true
---

# Redux Toolkit best practices (elastic-charts)

Apply version-compatible Redux Toolkit guidance when implementing, debugging, or reviewing chart state code in `packages/charts/src/state` and the components that connect to it.

## Start every invocation with version detection

Read `packages/charts/package.json` and identify the exact versions of:

- `@reduxjs/toolkit`
- `react-redux`
- `immer`

`redux` and `reselect` are not direct dependencies; Redux is transitive through RTK and selectors are custom (see below). Treat the installed `@reduxjs/toolkit` version as the feature ceiling and do not recommend APIs from newer releases.

The baseline in `references/best_practices.md` targets Redux Toolkit 2.12.0, React-Redux 9.2.0 and Immer 11.1.8. If the installed versions differ, verify behavior against official documentation (`references/sources.md`) before applying it.

## How elastic-charts uses Redux

Inspect the code before recommending anything; preserve this pattern unless there is a concrete correctness, maintainability or performance problem.

- One store per chart instance, made by `createChartStore` in `state/chart_state.ts` with `configureStore`.
- One slice with only `extraReducers`, written as builder callbacks (`addCase`) grouped by concern (`handleSpecsActions`, `handleMouseActions`, ...).
- `serializableCheck` and `immutableCheck` are off on purpose: specs hold large raw series arrays and walking them dominates updates. Spec data skips the Immer walk through `skipImmerWalkOfSpecData`.
- Selectors are not Reselect. They use `createCustomCachedSelector` (`state/create_selector.ts`): one memo per selector per chart, keyed weakly by `uniqueChartKey`. Call selectors with the state, never with a reducer draft.
- Components connect through `react-redux` (`connect`, hooks). Async work lives in components and effects; there are no thunks, listeners or RTK Query, so do not introduce them without a demonstrated need.
- State internals are `@internal`. They must not leak into `packages/charts/src/index.ts` or `packages/charts/api/charts.api.md`.
- Redux DevTools are enabled only with `ELASTIC_CHARTS_DEV_MODE`.

## Select a mode

State the selected mode before proceeding:

- **Implement**: create or modify state code.
- **Review**: inspect code or a diff and report concrete findings by severity.
- **Debug**: trace correctness, memoization, typing or rendering behavior.
- **Design**: recommend state ownership and the appropriate mechanism without editing files.

For implementation and review, read `references/best_practices.md`. For claims needing citations or version checks, also read `references/sources.md` and prefer official Redux sources.

## Implementation rules

- Add cases with `builder.addCase(actionCreator, (state, action) => ...)`; narrow unknown actions with `.match()`.
- In one case reducer, either mutate the draft or return replacement state, never both. Reassigning the draft parameter alone (`state = next`) is lost; mutate the draft or return the value.
- Keep canonical state minimal; derive values with selectors.
- Prefer meaningful event actions over setters and sequential dispatches that expose invalid intermediate state.
- Keep `uniqueChartKey`-scoped memoization intact: a new selector uses `createCustomCachedSelector` with simple, reference-stable input selectors and the transformation in the combiner.
- Do not store functions, DOM nodes or class instances in state unless the existing code already does so for a documented reason.
- Add or update focused Jest tests when behavior changes; use `MockStore` for state tests.

## Automated checks

`elastic-charts/no-rtk-draft-reassignment` warns on standalone draft-parameter reassignment in inline `addCase` / `addMatcher` reducers that return no value. It is deliberately narrow (nested functions excluded). Run it directly to see warnings that `--quiet` hides:

```bash
NODE_ENV=production npx eslint --ext .ts path/to/file.ts
```

The rule has its own test: `pnpm --filter eslint-plugin-elastic-charts test`.

## Review output

Report only actionable findings. For each include:

- severity: `blocker`, `high`, `medium` or `low`
- file and line
- violated rule or concrete failure mode
- smallest safe correction

Do not report stylistic preferences without a correctness, maintainability, typing, memoization or rendering consequence. If there are no findings, say so and list unverified risks or test gaps. Also apply `.libra/instructions.md` for PR-level review.

Use the checklist in `references/best_practices.md`.
