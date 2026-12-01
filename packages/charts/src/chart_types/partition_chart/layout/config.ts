/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ShapeTreeNode } from './types/viewmodel_types';
import { AGGREGATE_KEY, STATISTICS_KEY } from './utils/group_by_rollup';

function significantDigitCount(d: number): number {
  let n = Math.abs(parseFloat(String(d).replace('.', '')));
  if (n === 0) {
    return 0;
  }
  while (n !== 0 && n % 10 === 0) {
    n /= 10;
  }
  return Math.floor(Math.log10(n)) + 1;
}

/*
 * It's an unfortunate accident that 'parent' is used both
 *   - for linking an ArrayNode to a QuadViewModel, and
 *   - for recursively linking the parent ArrayNode to an ArrayNode (child) in the tree
 *
 * By extracting out the 'MODEL_KEY', we make the distinction clear, while the API, which depends on this, doesn't
 * change. This makes an eventual API change a single-line change, assuming `[MODEL_KEY]` is used where needed, and just there
 *
 *  Todo:
 *   - replace users' use of `s.parent` with `s[MODEL_KEY]` for the ShapeTreeNode -> ArrayNode access
 *   - change MODEL_KEY to something other than 'parent' when it's done (might still be breaking change)
 */
/** @public */
export const MODEL_KEY = 'parent';

/** @public */
export function percentValueGetter(node: {
  [AGGREGATE_KEY]: number;
  [MODEL_KEY]: {
    [STATISTICS_KEY]: {
      globalAggregate: number;
    };
  };
}): number {
  return (100 * node[AGGREGATE_KEY]) / node[MODEL_KEY][STATISTICS_KEY].globalAggregate;
}

/** @public */
export function ratioValueGetter(node: ShapeTreeNode): number {
  return node[AGGREGATE_KEY] / node[MODEL_KEY][STATISTICS_KEY].globalAggregate;
}

/** @public */
export const VALUE_GETTERS = Object.freeze({ percent: percentValueGetter, ratio: ratioValueGetter } as const);

/** @public */
export type ValueGetterName = keyof typeof VALUE_GETTERS;

/** @public */
export function defaultPartitionValueFormatter(d: number): string {
  return Math.abs(d) >= 10000000 || Math.abs(d) < 0.001
    ? d.toExponential(Math.min(2, Math.max(0, significantDigitCount(d) - 1)))
    : d.toLocaleString(undefined, {
        maximumSignificantDigits: 4,
        maximumFractionDigits: 3,
        useGrouping: true,
      });
}

/** @internal */
export function percentFormatter(d: number): string {
  return `${Math.round(d)}%`;
}
