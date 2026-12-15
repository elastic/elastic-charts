/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { $Values } from 'utility-types';

import type { FlowNode } from '../types';

/**
 * What a funnel node counts: the quantity that reached a depth, or the quantity lost on the way to it.
 * @alpha
 */
export const FunnelCategory = Object.freeze({
  Retained: 'retained' as const,
  Dropped: 'dropped' as const,
});
/**
 * The category of a funnel node
 * @alpha
 */
export type FunnelCategory = $Values<typeof FunnelCategory>;

/**
 * Where the nodes of each depth sit along the value axis: from its start (the bottom of a horizontal funnel,
 * the left of a vertical one), or from its end.
 *
 * There is no `center` yet. A useful `center` would center the `retained` node and split the `dropped` node
 * in two halves, one on each side of it.
 * @alpha
 */
export const FunnelAlign = Object.freeze({
  Start: 'start' as const,
  End: 'end' as const,
});
/**
 * The alignment of the nodes of a funnel
 * @alpha
 */
export type FunnelAlign = $Values<typeof FunnelAlign>;

/**
 * The value of a funnel node as a ratio of a reference value. It is `NaN` when the reference is zero.
 * @alpha
 */
export interface FunnelShare {
  prev: number;
  first: number;
}

/**
 * A node of a funnel. Both nodes of a depth carry the label of their row.
 * @alpha
 */
export interface FunnelNode extends FlowNode {
  category: FunnelCategory;
  share: FunnelShare;
}
