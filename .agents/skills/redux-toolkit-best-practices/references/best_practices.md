# Redux Toolkit 2.12 best practices for elastic-charts

Baseline: Redux Toolkit 2.12.0, React-Redux 9.2.0, Immer 11.1.8. Confirm `packages/charts/package.json` before use.

## Store setup and TypeScript

- Use `configureStore`, not legacy `createStore`.
- Infer `GlobalChartState` from the store; keep one store per chart instance.
- Keep default middleware unless replacement is justified. Charts turns off `immutableCheck` for a documented performance reason and `serializableCheck` as legacy debt (#2078); do not add exemptions. See `legacy_in_this_repo.md`.
- Export pre-typed `useAppSelector` / `useAppDispatch` (`useSelector.withTypes<GlobalChartState>()`) instead of annotating state inline in each component.
- Treat middleware actions as `unknown` and narrow with `isAction` or an action creator's `.match()`.
- Do not rely on RTK 2.13+ behavior while pinned to 2.12.0.

## State design

- Only chart-scoped, shared or cross-component values belong in the store; transient component state stays local.
- Keep canonical state minimal and derive the rest with selectors.
- Model lifecycle explicitly (for example init status) instead of independent booleans.
- Reducers own and validate state shape; avoid blind payload merges.
- Keep state serializable and small. Bulk data in the store (and the `skipImmerWalkOfSpecData` workaround) is a re-evaluate item, not a pattern to extend; see `legacy_in_this_repo.md`.

## Reducers and actions

- Use builder callbacks for `extraReducers` and `createReducer`; the object form was removed in RTK 2.
- Mutate the draft or return replacement state, never both. Reassigning the draft parameter alone does nothing.
- Never mutate selected state or action payloads outside a reducer.
- Prefer event names (`orderSubmitted`) over setters, and one action per conceptual transaction. Existing `UPDATE_*` / `SET_*` actions are legacy, not a template.
- Prefer slice-owned actions (`createSlice` `reducers`, generated `domain/event` types) over standalone `createAction` with an empty slice.
- Use `prepare` callbacks for IDs, metadata or payload normalization.
- Action types must be strings; `AnyAction` is deprecated in favor of `UnknownAction`.

## Selectors and rendering

- Existing selectors use the bespoke `createCustomCachedSelector`. It is a re-evaluate item (Reselect 5 `createSelector` with `weakMapMemoize` may cover it); do not extend it or copy it elsewhere. See `legacy_in_this_repo.md`.
- Input selectors extract stable values; put `map`, `filter`, sorting and object construction in the combiner.
- Never call a selector with a reducer draft: it logs an error and falls back to the original state. In an RTK case reducer the `state` argument *is* the draft, so unwrap it first: `const current = isDraft(state) ? original(state) ?? state : state` (as `interactions()` in `state/reducers/interactions.ts` does), then pass `current`. `isDraft` and `original` must come from the toolkit.
- Read state in components with pre-typed hooks in function components; `connect`, `mapStateToProps` and `bindActionCreators` are legacy here.
- Do not return fresh objects or arrays from an un-memoized `useSelector` callback; prefer several focused subscriptions.
- Do not memoize trivial direct lookups.

## Async logic and side effects

- Async work belongs in components and effects, which dispatch synchronous actions. No thunks, listener middleware or RTK Query exist in the library today.
- Introduce one of them only for a demonstrated requirement, and keep reducers pure and side-effect free.
- Handle stale responses and cancellation if async results can overwrite newer state.

## React 18

- React-Redux 9 subscribes through `useSyncExternalStore`; the store must return a stable snapshot between changes. Immer provides this by returning the same reference when a reducer writes nothing.
- Subscribe and unsubscribe must be safe under StrictMode double effects.

## Public contract

- State internals are `@internal` and must not be exported from `packages/charts/src/index.ts` or appear in `packages/charts/api/charts.api.md`.

## RTK 2.12 compatibility

- `createSlice.extraReducers` and `createReducer` require builder callbacks.
- `configureStore.middleware` and `enhancers` require callback forms.
- `configureStore` includes `autoBatchEnhancer` by default.
- Minimum documented TypeScript version is 5.4.

## Anti-pattern review table

| Anti-pattern | Failure mode | Correction |
|---|---|---|
| Mutating selected state in components | State corruption | Dispatch an action |
| Reassigning the draft parameter alone | Update silently lost | Mutate the draft or return a value |
| Mutating the draft and returning a value | Immer error | Choose one update style |
| Derived values stored in state | Synchronization bugs | Derive with a selector |
| Inline `filter` or `map` in `useSelector` | Rerenders after unrelated actions | Use a memoized selector |
| Input selector creates arrays or objects | Memoization always misses | Extract stable inputs |
| Selector called with a reducer draft | Memo eviction, logged error | Unwrap with `isDraft` / `original`, pass the original state |
| Many setter actions for one event | Invalid intermediate states | One event action |
| Replacing default middleware accidentally | Loses thunk and dev checks | Extend defaults |
| Introducing thunks or RTK Query without need | Parallel pattern, bundle cost | Dispatch from components |
| Exporting store internals publicly | API surface and api-extractor drift | Keep `@internal` |
| Whole-slice subscriptions everywhere | Excess rerenders | Granular selectors |
| New `connect` / `mapDispatchToProps` / `bindActionCreators` | Legacy prop plumbing, class components | Pre-typed hooks in function components |
| Inline `(state: GlobalChartState)` hook annotations | Repeated, easy to get wrong | `useSelector.withTypes` once |
| Non-serializable values in state or actions | Breaks checks, replay, DevTools | Serializable representation |
| Copying a nearby legacy pattern as precedent | Legacy spreads | Apply this skill's current practice |

## Review checklist

- [ ] Package versions were checked before applying guidance.
- [ ] Each pattern touched was classified against `legacy_in_this_repo.md`; no new legacy pattern was introduced.
- [ ] State ownership is justified; local state was considered.
- [ ] Reducers do not combine draft mutation with returns and do not reassign the draft parameter.
- [ ] Actions describe meaningful events.
- [ ] Selectors have stable inputs and are never called with a draft; the bespoke memo registry was not extended.
- [ ] Components read state through pre-typed hooks, not new `connect` wrappers.
- [ ] Component subscriptions are appropriately granular.
- [ ] No async mechanism was added without a demonstrated need.
- [ ] No API newer than the pinned RTK version is used.
- [ ] Nothing internal leaks into the public exports or API report.
- [ ] Behavior changes have focused tests.
