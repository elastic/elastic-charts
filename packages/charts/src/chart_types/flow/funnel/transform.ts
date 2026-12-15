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

/**
 * Builds the flow graph of a funnel from its rows, one row per depth, in the order given.
 *
 * Each row gives a `retained` node. From the second row on, a `dropped` node holds what was lost
 * since the previous row; it is left out when nothing was lost, which includes an increase.
 * One link joins each pair of adjacent `retained` nodes and carries what passed from one to the other.
 *
 * No row is skipped, so the depth of a node is the index of its row in `data`.
 * A value that is not a positive finite number counts as 0.
 * @internal
 */
export function funnelTransform<D extends BaseDatum>(
  data: D[],
  labelAccessor: Accessor<D> | AccessorFn<D>,
  valueAccessor: Accessor<D> | AccessorFn<D>,
): FlowGraph<FunnelNode> {
  const nodes: FunnelNode[] = [];
  const links: FlowLink[] = [];
  const values = data.map((datum) => toValue(getAccessorValue(datum, valueAccessor)));
  const first = values[0] ?? 0;

  data.forEach((datum, depth) => {
    const label = String(getAccessorValue(datum, labelAccessor) ?? '');
    const value = values[depth] ?? 0;
    const prev = values[depth - 1] ?? value;
    const share = (v: number): FunnelShare => ({ prev: ratio(v, prev), first: ratio(v, first) });

    // the retained node comes first: it is the one at the baseline of the stack
    const id = funnelNodeId(depth, FunnelCategory.Retained);
    nodes.push({ id, depth, label, value, category: FunnelCategory.Retained, share: share(value) });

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
