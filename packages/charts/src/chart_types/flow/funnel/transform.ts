/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelNode, FunnelShare } from './types';
import { FunnelCategory } from './types';
import type { Accessor, AccessorFn } from '../../../utils/accessor';
import { getAccessorValue } from '../../../utils/accessor';
import { isFiniteNumber } from '../../../utils/common';
import type { BaseDatum } from '../../specs';
import type { FlowGraph, FlowLink } from '../types';

/** @internal */
export function funnelNodeId(depth: number, category: FunnelCategory): string {
  return `${category}:${depth}`;
}

/** The rows in stage order, each with its index in `data`: a stable ascending sort by the accessor key */
function orderRows<D extends BaseDatum>(
  data: D[],
  depthAccessor?: Accessor<D> | AccessorFn<D>,
): { datum: D; row: number }[] {
  const rows = data.map((datum, row) => ({ datum, row }));
  if (depthAccessor === undefined) return rows;
  return (
    rows
      // keys of mixed types do not compare under `<`: they read as equal and keep their input order
      .map(({ datum, row }) => ({ datum, row, key: getAccessorValue(datum, depthAccessor) as number | string }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  );
}

/**
 * Builds the flow graph of a funnel from its rows, one per depth, sorted into stage order by
 * `depthAccessor` (ascending, stable) or taken as given.
 *
 * Each row gives a `retained` node. From the second row on, a `dropped` node holds what was lost —
 * left out when nothing was, as in an increase — and a link carries what passed to the next `retained`
 * node. A node leads back to its row through `datum` and `row`, whatever the stage order.
 * A value that is not a positive finite number counts as 0.
 * @internal
 */
export function funnelTransform<D extends BaseDatum>(
  data: D[],
  labelAccessor: Accessor<D> | AccessorFn<D>,
  valueAccessor: Accessor<D> | AccessorFn<D>,
  depthAccessor?: Accessor<D> | AccessorFn<D>,
): FlowGraph<FunnelNode> {
  const nodes: FunnelNode[] = [];
  const links: FlowLink[] = [];
  const ordered = orderRows(data, depthAccessor);
  const values = ordered.map(({ datum }) => toValue(getAccessorValue(datum, valueAccessor)));
  const first = values[0] ?? 0;

  ordered.forEach(({ datum, row }, depth) => {
    const label = String(getAccessorValue(datum, labelAccessor) ?? '');
    const value = values[depth] ?? 0;
    const prev = values[depth - 1] ?? value;
    const share = (v: number): FunnelShare => ({ prev: ratio(v, prev), first: ratio(v, first) });

    // the retained node comes first: it is the one at the baseline of the stack
    const id = funnelNodeId(depth, FunnelCategory.Retained);
    nodes.push({ id, depth, label, value, category: FunnelCategory.Retained, share: share(value), datum, row });

    if (depth === 0) return;

    const dropped = prev - value;
    if (dropped > 0) {
      nodes.push({
        id: funnelNodeId(depth, FunnelCategory.Dropped),
        depth,
        label,
        value: dropped,
        category: FunnelCategory.Dropped,
        share: share(dropped),
        datum,
        row,
      });
    }

    links.push({
      source: funnelNodeId(depth - 1, FunnelCategory.Retained),
      target: id,
      value: Math.min(prev, value),
    });
  });

  return { nodes, links };
}

function toValue(value: unknown): number {
  return isFiniteNumber(value) && value > 0 ? value : 0;
}

function ratio(value: number, reference: number): number {
  return reference > 0 ? value / reference : NaN;
}
