/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ComponentType, ReactNode } from 'react';
import { Provider as ReactReduxProvider } from 'react-redux';

import type { Store } from '../state/store';

/**
 * The `Provider` of react-redux, for the store of a chart. All it does with a store is read its state,
 * subscribe to it and dispatch to it, which that store offers; its types ask for all of a redux store.
 * @internal
 */
export const Provider = ReactReduxProvider as unknown as ComponentType<{ store: Store<any>; children?: ReactNode }>;
