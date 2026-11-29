/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { bindActionCreators, createAction, createReducer, createStore } from './store';

interface Counter {
  count: number;
  log: { steps: number[] };
}

const added = createAction<number>('ADDED');
const reset = createAction('RESET');
const addedTwice = createAction('ADDED_TWICE', (step: number) => ({ payload: { step, times: 2 } }));
const unheardOf = createAction('UNHEARD_OF');

const counterStore = (initialState: Counter = { count: 0, log: { steps: [] } }) =>
  createStore(
    createReducer(initialState, (builder) => {
      builder
        .addCase(added, (draft, { payload }) => {
          draft.count += payload;
          draft.log.steps.push(payload);
        })
        .addCase(addedTwice, (draft, { payload }) => {
          draft.count += payload.step * payload.times;
        })
        .addCase(reset, (draft) => {
          // nothing is written when there is nothing to reset
          if (draft.count !== 0) draft.count = 0;
        });
    }),
  );

describe('the store of a chart', () => {
  it('makes actions of a type, with the argument or what is prepared of the arguments as the payload', () => {
    expect(added(3)).toEqual({ type: 'ADDED', payload: 3 });
    expect(reset()).toEqual({ type: 'RESET', payload: undefined });
    expect(addedTwice(3)).toEqual({ type: 'ADDED_TWICE', payload: { step: 3, times: 2 } });
    expect(added.type).toBe('ADDED');
    expect([added.match(added(1)), added.match(reset())]).toEqual([true, false]);
  });

  it('gives an action to the case of its type, which writes to a draft: the state before stays as it was', () => {
    const store = counterStore();
    const before = store.getState();
    expect(store.dispatch(added(2))).toEqual(added(2));
    store.dispatch(addedTwice(5));
    expect(store.getState()).toEqual({ count: 12, log: { steps: [2] } });
    expect(before).toEqual({ count: 0, log: { steps: [] } });
  });

  it('takes nothing that a case returns: a case may be a single expression that writes to the draft', () => {
    const noted = createAction<number>('NOTED');
    const store = createStore(
      createReducer({ steps: [1] }, (builder) =>
        builder.addCase(noted, (draft, { payload }) => draft.steps.push(payload)),
      ),
    );
    store.dispatch(noted(2));
    expect(store.getState()).toEqual({ steps: [1, 2] });
  });

  it('keeps the state when no case is for the action, or the case writes nothing', () => {
    const store = counterStore();
    const before = store.getState();
    store.dispatch(unheardOf());
    store.dispatch(reset());
    expect(store.getState()).toBe(before);
  });

  it('freezes every state all the way down, the first one too', () => {
    const store = counterStore();
    const first = store.getState();
    store.dispatch(added(1));
    const second = store.getState();
    expect([first, first.log, first.log.steps, second, second.log, second.log.steps].map(Object.isFrozen)).toEqual(
      Array.from({ length: 6 }, () => true),
    );
  });

  it('calls a listener after each action, changed state or not, until it unsubscribes', () => {
    const store = counterStore();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);
    store.dispatch(added(1));
    store.dispatch(unheardOf());
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    store.dispatch(added(1));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('calls the listeners there were when the action came, even one that another of them unsubscribes', () => {
    const store = counterStore();
    const second = jest.fn();
    let unsubscribeSecond = () => {};
    store.subscribe(() => unsubscribeSecond());
    unsubscribeSecond = store.subscribe(second);
    store.dispatch(added(1));
    store.dispatch(added(1));
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('leaves a listener that subscribes while the listeners are called for the next action', () => {
    const store = counterStore();
    const late = jest.fn();
    let subscribed = false;
    store.subscribe(() => {
      if (!subscribed) store.subscribe(late);
      subscribed = true;
    });
    store.dispatch(added(1));
    expect(late).not.toHaveBeenCalled();
    store.dispatch(added(1));
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('counts a listener that subscribed twice as two: each has its own way out', () => {
    const store = counterStore();
    const listener = jest.fn();
    const unsubscribeFirst = store.subscribe(listener);
    store.subscribe(listener);
    store.dispatch(added(1));
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribeFirst();
    unsubscribeFirst();
    store.dispatch(added(1));
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('refuses a second case for a type of action, and an action dispatched by a case', () => {
    expect(() =>
      createReducer({ count: 0 }, (builder) => builder.addCase(added, () => {}).addCase(added, () => {})),
    ).toThrow('Two reducers for the action type ADDED');
    const store: ReturnType<typeof counterStore> = createStore(
      createReducer<Counter>({ count: 0, log: { steps: [] } }, (builder) => {
        builder.addCase(added, () => {
          store.dispatch(reset());
        });
      }),
    );
    expect(() => store.dispatch(added(1))).toThrow('A reducer may not dispatch an action');
    // and is not left unable to take the next action
    expect(() => store.dispatch(reset())).not.toThrow();
  });

  it('binds action creators to dispatch the actions they make', () => {
    const store = counterStore();
    const bound = bindActionCreators({ added, addedTwice }, store.dispatch);
    expect(bound.added(4)).toEqual(added(4));
    bound.addedTwice(1);
    expect(store.getState().count).toBe(6);
  });
});
