/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Draft } from 'immer';
import { produce } from 'immer';

/**
 * The store of a chart: it holds a state and gives each action to one reducer, which makes the next state.
 * The reducer is made of cases, one for each type of action, and a case writes to an immer draft of the state.
 * This is the part of redux and its toolkit that a chart uses, with their names. There is no middleware.
 */

/** @internal */
export type { Draft } from 'immer';

/** @internal */
export { isDraft, original } from 'immer';

/**
 * What a store is told has happened
 * @internal
 */
export type Action = { type: string };

type PayloadAction<Payload> = { type: string; payload: Payload };

/** @internal */
export type Dispatch = <A extends Action>(action: A) => A;

/** @internal */
export type Unsubscribe = () => void;

/** @internal */
export type Selector<State, Result> = (state: State) => Result;

/** @internal */
export type Reducer<State> = (state: State | undefined, action: Action) => State;

/** @internal */
export interface Store<State> {
  getState: () => State;
  dispatch: Dispatch;
  /** the listener is called after each action, whether or not the state changed */
  subscribe: (listener: () => void) => Unsubscribe;
}

/**
 * Makes actions of one type from its arguments
 * @internal
 */
export interface ActionCreator<Args extends unknown[], Payload> {
  (...args: Args): PayloadAction<Payload>;
  type: string;
  match: (action: Action) => action is PayloadAction<Payload>;
}

type AnyActionCreator = ((...args: any[]) => Action) & { type: string };

/**
 * Takes the cases of a reducer
 * @internal
 */
export interface CaseBuilder<State> {
  addCase: <Creator extends AnyActionCreator>(
    actionCreator: Creator,
    reducer: (draft: Draft<State>, action: ReturnType<Creator>) => void,
  ) => CaseBuilder<State>;
}

/**
 * The maker of the actions of a type. Its argument is the payload, unless `prepare` makes the payload of the
 * arguments.
 * @internal
 */
export function createAction(type: string): ActionCreator<[], undefined>;
/** @internal */
export function createAction<Payload>(type: string): ActionCreator<[payload: Payload], Payload>;
/** @internal */
export function createAction<Args extends unknown[], Payload>(
  type: string,
  prepare: (...args: Args) => { payload: Payload },
): ActionCreator<Args, Payload>;
/** @internal */
export function createAction(type: string, prepare?: (...args: unknown[]) => { payload: unknown }) {
  const actionCreator = (...args: unknown[]) => ({ type, payload: prepare ? prepare(...args).payload : args[0] });
  actionCreator.type = type;
  actionCreator.match = (action: Action) => action.type === type;
  actionCreator.toString = () => type;
  return actionCreator;
}

/**
 * A reducer of the cases that are added for types of action. A case writes to a draft of the state; an action
 * of another type leaves the state as it is.
 * @internal
 */
export function createReducer<State>(
  initialState: State,
  addCases: (builder: CaseBuilder<State>) => void,
): Reducer<State> {
  const cases = new Map<string, (draft: Draft<State>, action: any) => void>();
  const builder: CaseBuilder<State> = {
    addCase(actionCreator, reducer) {
      if (cases.has(actionCreator.type)) throw new Error(`Two reducers for the action type ${actionCreator.type}`);
      cases.set(actionCreator.type, reducer);
      return builder;
    },
  };
  addCases(builder);
  // as every later state, the first one is frozen
  const frozenInitialState = produce(initialState, () => {});
  return (given, action) => {
    const state = given ?? frozenInitialState;
    const caseReducer = cases.get(action.type);
    if (!caseReducer) return state;
    // the braces matter: a case that is one expression returns its value, which immer would take for a new state
    return produce(state, (draft) => {
      caseReducer(draft, action);
    });
  };
}

/** @internal */
export function createStore<State>(reducer: Reducer<State>): Store<State> {
  let state = reducer(undefined, { type: '@@INIT' });
  let reducing = false;
  // never written to: subscribing and unsubscribing make a new list, so one that is being gone through stays whole
  let subscriptions: ReadonlyArray<{ listener: () => void }> = [];
  return {
    getState: () => state,
    dispatch(action) {
      if (reducing) throw new Error('A reducer may not dispatch an action');
      reducing = true;
      try {
        state = reducer(state, action);
      } finally {
        reducing = false;
      }
      // those that were subscribed when the action came, even if one of them subscribes or unsubscribes another
      for (const { listener } of subscriptions) listener();
      return action;
    },
    subscribe(listener) {
      const subscription = { listener };
      subscriptions = [...subscriptions, subscription];
      return () => {
        subscriptions = subscriptions.filter((other) => other !== subscription);
      };
    },
  };
}

/**
 * The action creators, each made to dispatch the action it creates
 * @internal
 */
export function bindActionCreators<Creators extends Record<string, (...args: any[]) => Action>>(
  actionCreators: Creators,
  dispatch: Dispatch,
): Creators {
  const bound: Record<string, (...args: unknown[]) => Action> = {};
  for (const [name, actionCreator] of Object.entries(actionCreators)) {
    bound[name] = (...args) => dispatch(actionCreator(...args));
  }
  return bound as Creators;
}
