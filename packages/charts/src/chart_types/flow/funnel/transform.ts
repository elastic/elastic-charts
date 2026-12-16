/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelSpec } from './spec';
import type { FunnelNode, FunnelPercentage } from './types';
import { FunnelSeries } from './types';
import { getPredicateFn, Predicate } from '../../../common/predicate';
import type { Accessor, AccessorFn } from '../../../utils/accessor';
import { getAccessorValue } from '../../../utils/accessor';
import { isFiniteNumber } from '../../../utils/common';
import type { BaseDatum } from '../../specs';
import type { FlowGraph, FlowLink } from '../types';

/** @internal */
export function funnelNodeId(depth: number, series: FunnelSeries): string {
  return `${series}:${depth}`;
}

/**
 * The rows by their key, each with its index in `data`. A list keeps only the rows whose key it has, in its order.
 */
function sort<D extends BaseDatum>(
  data: D[],
  accessor: Accessor<D> | AccessorFn<D>,
  order: Predicate | Array<string | number>,
  locale: string,
): { datum: D; index: number; key: string | number }[] {
  const rows = data.map((datum, index) => ({ datum, index, key: getAccessorValue(datum, accessor) }));
  if (!Array.isArray(order)) return rows.sort(getPredicateFn(order, locale, 'key'));

  const ranks = new Map<unknown, number>(order.map((key, rank) => [key, rank]));
  return rows.filter(({ key }) => ranks.has(key)).sort((a, b) => (ranks.get(a.key) ?? 0) - (ranks.get(b.key) ?? 0));
}

/**
 * Builds the flow graph of a funnel from its rows, one per step.
 *
 * Each row gives a `retained` node. From the second row on, a `dropped` node holds what was lost —
 * left out when nothing was, as in an increase — and a link carries what passed to the next `retained`
 * node. A node leads back to its row through `datum` and `index`, whatever the step order.
 * The label of a step is its key, unless `stepLabel` gives it another.
 * A value that is not a positive finite number counts as 0.
 * @internal
 */
export function funnelTransform<D extends BaseDatum>(
  {
    data,
    stepAccessor,
    valueAccessor,
    stepLabel,
    stepOrder = Predicate.DataIndex,
  }: Pick<FunnelSpec<D>, 'data' | 'stepAccessor' | 'valueAccessor' | 'stepLabel' | 'stepOrder'>,
  locale = 'en-US',
): FlowGraph<FunnelNode> {
  const nodes: FunnelNode[] = [];
  const links: FlowLink[] = [];
  const ordered = sort(data, stepAccessor, stepOrder, locale);
  const values = ordered.map(({ datum }) => toValue(getAccessorValue(datum, valueAccessor)));
  const first = values[0] ?? 0;

  ordered.forEach(({ datum, index, key }, depth) => {
    const label = stepLabel?.(key, datum) ?? String(key ?? '');
    const value = values[depth] ?? 0;
    const prev = values[depth - 1] ?? value;
    const percentage = (v: number): FunnelPercentage => ({ prev: ratio(v, prev), first: ratio(v, first) });

    // the retained node comes first: it is the one at the baseline of the stack
    const id = funnelNodeId(depth, FunnelSeries.Retained);

    nodes.push({
      id,
      depth,
      label,
      value,
      series: FunnelSeries.Retained,
      percentage: percentage(value),
      datum,
      index,
    });

    if (depth === 0) return;

    const dropped = prev - value;
    if (dropped > 0) {
      nodes.push({
        id: funnelNodeId(depth, FunnelSeries.Dropped),
        depth,
        label,
        value: dropped,
        series: FunnelSeries.Dropped,
        percentage: percentage(dropped),
        datum,
        index,
      });
    }

    links.push({
      source: funnelNodeId(depth - 1, FunnelSeries.Retained),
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
