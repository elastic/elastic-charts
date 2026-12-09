# Legacy and current patterns in elastic-charts

Counts below were taken from `packages/charts/src` (non-test files) and go stale. Re-run the commands before quoting them. A pattern being common here says nothing about whether it is recommended.

Status values: **current**, **intentional exception**, **legacy** (do not copy; migrate when substantially touching the file), **re-evaluate** (do not extend before checking).

## Legacy

### 1. `connect` + `mapStateToProps` / `mapDispatchToProps` + `bindActionCreators`

- Status: legacy. React-Redux documents hooks as the default API; `connect` still works in 9.x but is not the recommended style for new code.
- Where: `grep -rln "connect(" packages/charts/src` (28 files), `grep -rln mapDispatchToProps packages/charts/src` (4 files), 21 class components. Nothing calls `bindActionCreators`. The specs parser, the tooltip, the legend and the annotations give `connect` an object of action creators, because they hand the callbacks on and `connect` binds each once for the connected instance; the other connected components dispatch through the `dispatch` prop that `connect` passes when it is given no action creators.
- Why it matters: class + `connect` prop plumbing hides which state a component reads, needs hand-written prop types, and blocks function-component features.
- Migrate to: a function component using pre-typed hooks.
  - Class components cannot call hooks. Convert the component, or add a thin function wrapper that reads with hooks and passes props down, then remove `connect`.
  - Convert one component per change and keep render output identical; VRT covers the result.
- Do not: add new `connect` calls, new `mapDispatchToProps`, or new class components for Redux access.

### 2. Untyped hooks with inline state annotations

- Status: legacy. Examples: `useSelector((state: GlobalChartState) => ...)` in `components/chart_dpr_observer.tsx` and `chart_types/metric/renderer/dom/secondary_metric.tsx`; plain `useDispatch()` in `state/spec_factory.ts`.
- Migrate to: define once next to `GlobalChartState` and import everywhere:

```ts
export const useAppSelector = useSelector.withTypes<GlobalChartState>();
export const useAppDispatch = useDispatch.withTypes<ChartDispatch>();
```

  `withTypes` exists since React-Redux 9.1 and is present in the installed 9.2.0.
- Note: `GlobalChartState` is already inferred from the store (`ReturnType<typeof store.getState>`); that part is current.

### 3. Action and slice layout

- Status: legacy. 27 standalone `createAction('ON_MOUSE_DOWN')` creators with SCREAMING_SNAKE types, and `createChartSlice` calls `createSlice` with `reducers: {}` and only `extraReducers`, so the slice is a wrapper around a reducer.
- Why it matters: types lack a domain prefix, so collisions are possible; actions are decoupled from the reducers that own them.
- Migrate to: for new behavior, define the action in a slice's `reducers` (generated type `chart/pointerMoved`) or, if actions must stay shared across reducer files, use `createReducer` instead of an empty slice. Do not rename existing action types in an unrelated PR; the strings may be visible in DevTools and tests.

### 4. Setter-style actions

- Status: legacy. Examples: `UPDATE_PARENT_DIMENSIONS`, `UPDATE_CHART_TITLES`, `UPDATE_DEVICE_PIXEL_RATIO`, `UPDATE_RENDERER`, `SET_TEMPORARY_COLOR`, `SET_PERSISTED_COLOR`, `SET_SELECTED_TOOLTIP_ITEMS`.
- Why it matters: callers dictate state changes; reducers cannot decide, and one conceptual event may need several dispatches.
- Migrate to: event names that say what happened (`chartResized`, `devicePixelRatioChanged`); let reducers decide the state change. Several reducers may handle the same event.
- Some of these are legitimately commands from the `Chart` props sync (`updateParentDimensions`). Judge each; the point is not to add new setters by default.

### 5. Serializability switched off

- Status: legacy debt. `serializableCheck: false` in `createChartStore` carries `TODO https://github.com/elastic/elastic-charts/issues/2078`.
- Why it matters: functions, class instances and other non-serializable values in state or actions break replay, persistence and DevTools, and hide mistakes the check would catch.
- Do not: add new non-serializable values to state or actions, or add further check exemptions.
- Direction: reduce what is non-serializable until the check can be re-enabled (or scoped with `ignoredPaths` for known exceptions) and close the TODO.

### 6. Root `@types/react-redux`

- Status: legacy. Root `package.json` has `"@types/react-redux": "^7.1.20"` while `react-redux` is 9.x, which ships its own types.
- Action: verify (typecheck without it) and remove. Do not assume; confirm nothing imports from the old types.

## Re-evaluate before extending

### 7. Raw series data in the store

- Status: re-evaluate. Specs, including large `data` arrays, live in Redux state, and `skipImmerWalkOfSpecData` freezes the array so Immer does not walk every row.
- The workaround is a symptom: Redux is holding bulk data it does not need to track. It is also the reason `immutableCheck` is off.
- Do not extend the workaround to new spec fields without checking whether the data can stay outside draftable state (held by reference, or in a separate non-Redux structure) with only a stable identifier or version in the store.

### 8. `createCustomCachedSelector`

- Status: re-evaluate. 161 selector files use it. It keeps one memo per selector per chart in a module-level `WeakMap` keyed by `uniqueChartKey`, with a draft guard.
- Likely rationale: module-level selectors are shared by many chart stores, which defeats Reselect's single-entry cache.
- Why re-evaluate: RTK 2.12 exports `createSelector` from Reselect 5, which defaults to `weakMapMemoize` and may cover this without bespoke code. Not verified here; measure before deciding.
- Rules until decided: do not add features to the memo registry; do not copy it into other modules; keep calling selectors with the state, never a draft.

## Intentional exceptions (keep)

- `immutableCheck: false`: walking large state after every dispatch dominates update cost. This stays until item 7 is resolved.
- One store per chart instance, created in `createChartStore`.
- `GlobalChartState` inferred from the store.
- State internals marked `@internal`, never exported from `packages/charts/src/index.ts` or the API report.
- `ELASTIC_CHARTS_DEV_MODE` only sets the DevTools instance name (`@elastic/charts - <chartId>`). It does not gate DevTools: with the flag unset, `devTools` is `undefined` and RTK's default (`true`) still enables them. Do not rely on the flag to disable the integration.

## How to use this list

- Writing new code: apply the "use instead" column; do not mirror nearby legacy code.
- Reviewing: new use of a legacy pattern is a finding; existing use in an untouched area is a note, not a request to widen the PR.
- Migrating: one pattern per PR, behavior unchanged, tests and VRT green. Update the counts and statuses in this file in the same PR.
