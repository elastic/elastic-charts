/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { $Values } from 'utility-types';

import type { Datum } from '../../../utils/common';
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
 * The screen edge the straight side of the funnel sits on: `start` is the top of a horizontal funnel
 * and the left of a vertical one. The nodes of each depth stack away from that edge. No `center` yet.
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
 * A node of a funnel. Both nodes of a depth come from the same row and carry its label, the row itself
 * (`datum`) and its index in the spec `data` (`row`), which the stage order can differ from.
 * @alpha
 */
export interface FunnelNode extends FlowNode {
  category: FunnelCategory;
  share: FunnelShare;
  /** The row of the spec `data` the node comes from */
  datum: Datum;
  /** The index of `datum` in the spec `data` */
  row: number;
}
