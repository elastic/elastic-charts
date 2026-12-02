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

## Existing code is not precedent

This skill exists to improve elastic-charts over time. The code uses some patterns because they were current when written, not because they are still recommended. Never justify new code by pointing at an existing usage.

Classify every pattern you touch using `references/legacy_in_this_repo.md`:

- **current**: apply it everywhere.
- **intentional exception**: keep it; the reason is documented there.
- **legacy**: do not copy it into new code; migrate when you are already substantially changing that file.
- **re-evaluate**: bespoke or workaround code; do not extend it before checking whether a standard mechanism now covers it.

Summary of what is legacy today (details, counts and migration recipes in the reference):

| Pattern in the repo | Status | Use instead |
|---|---|---|
| `connect(mapStateToProps, mapDispatchToProps)` with `bindActionCreators`, mostly on class components | legacy | function components with pre-typed `useAppSelector` / `useAppDispatch` |
| Untyped `useSelector((state: GlobalChartState) => ...)` with inline annotations | legacy | hooks pre-typed once with `.withTypes<GlobalChartState>()` |
| Standalone `createAction('SCREAMING_SNAKE')` plus a `createSlice` with `reducers: {}` used only as a wrapper | legacy | slice-owned actions in `reducers`, or `createReducer`; `domain/event` type names |
| Setter-style actions (`UPDATE_*`, `SET_*`) | legacy | event-style actions that describe what happened |
| `serializableCheck: false` (TODO #2078) and functions/class instances in state | legacy debt | keep state and actions serializable; do not add more exceptions |
| Raw series arrays in the store plus `skipImmerWalkOfSpecData` | re-evaluate | do not extend the workaround; see reference |
| Root `@types/react-redux ^7` while react-redux 9 ships its own types | legacy | verify and remove |
| `createCustomCachedSelector` with module-level memo registry | re-evaluate | check `createSelector` (Reselect 5 `weakMapMemoize`) first; keep its draft guard if kept |
| `immutableCheck: false`, one store per chart, inferred `GlobalChartState`, `@internal` state | intentional / current | keep |

Rules when the guidance conflicts with `.libra/instructions.md` ("minimal changeset"): do not widen an unrelated PR to migrate legacy code. Migrate only when the touched component or reducer is already being rewritten, or in a dedicated follow-up PR. In review, flag *new* use of a legacy pattern as a finding; flag *existing* use only as a note.

## Select a mode

State the selected mode before proceeding:

- **Implement**: create or modify state code.
- **Review**: inspect code or a diff and report concrete findings by severity.
- **Debug**: trace correctness, memoization, typing or rendering behavior.
- **Design**: recommend state ownership and the appropriate mechanism without editing files.

For implementation and review, read `references/best_practices.md` and `references/legacy_in_this_repo.md`. For claims needing citations or version checks, also read `references/sources.md` and prefer official Redux sources.

## Implementation rules

- Read components with pre-typed hooks in function components; do not add new `connect` wrappers or class components for Redux access.
- Add cases with `builder.addCase(actionCreator, (state, action) => ...)`; narrow unknown actions with `.match()`.
- Name actions after events (`pointerMoved`), not setters (`setPointer`).
- In one case reducer, either mutate the draft or return replacement state, never both. Reassigning the draft parameter alone (`state = next`) is lost; mutate the draft or return the value.
- Keep canonical state minimal; derive values with selectors.
- Prefer meaningful event actions over setters and sequential dispatches that expose invalid intermediate state.
- For new selectors, use simple reference-stable input selectors and put the transformation in the combiner. Until the selector strategy is re-evaluated (see reference), stay consistent with `createCustomCachedSelector` only inside the existing selector modules; call selectors with the state, never a draft.
- Keep state and actions serializable. Do not store functions, DOM nodes or class instances in state; "the existing code does it" is not a reason.
- Add or update focused Jest tests when behavior changes; use `MockStore` for state tests.

## Automated checks

`elastic-charts/no-rtk-draft-reassignment` warns on standalone draft-parameter reassignment in inline `addCase` / `addMatcher` reducers that return no value. It is deliberately narrow: nested functions are excluded, only writes to the parameter binding count (a shadowing block variable does not), and `return undefined` / `return void 0` count as no value. For the known return-discarding wrapper `interactions(builder).addCase(...)` a returned value does not silence the warning; other builder factories keep normal return handling. Add a wrapper to `RETURN_DISCARDING_WRAPPERS` in the rule if a new one ignores returns. Run it directly to see warnings that `--quiet` hides:

```bash
NODE_ENV=production npx eslint --ext .ts path/to/file.ts
```

The rule's test runs in the root Jest suite (`pnpm test`, also in CI); run it alone with `pnpm --filter eslint-plugin-elastic-charts test`.

## Review output

Report only actionable findings. For each include:

- severity: `blocker`, `high`, `medium` or `low`
- file and line
- violated rule or concrete failure mode
- smallest safe correction

Do not report stylistic preferences without a correctness, maintainability, typing, memoization or rendering consequence. If there are no findings, say so and list unverified risks or test gaps. Also apply `.libra/instructions.md` for PR-level review.

Use the checklist in `references/best_practices.md` and the status list in `references/legacy_in_this_repo.md`.
