/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { DEFAULT_FUNNEL_LABELS } from './format';
import type { FunnelSpec } from './spec';
import type { FunnelNode } from './types';
import { FunnelStatus } from './types';
import { mergePartial } from '../../../utils/common';

/** @internal */
export function funnelScreenReaderTable(
  nodes: FunnelNode[],
  spec: Pick<FunnelSpec, 'labels' | 'valueFormatter' | 'ratioFormatter'>,
) {
  const labels = mergePartial(DEFAULT_FUNNEL_LABELS, spec.labels);
  const steps: FunnelNode[][] = [];
  for (const node of nodes) {
    (steps[node.depth] ??= []).push(node);
  }
  const statuses = Object.values(FunnelStatus).filter((s) =>
    steps.some((step) => step.some((node) => node.status === s)),
  );
  const references: Array<'prev' | 'first'> = [
    ...(steps.length >= 2 ? (['prev'] as const) : []),
    ...(steps.length >= 3 ? (['first'] as const) : []),
  ];

  const columns = statuses.flatMap((s) => [labels[s], ...references.map((ref) => `${labels[s]} (${labels[ref]})`)]);

  const rows = steps.map((step, depth) => ({
    id: step[0]?.id ?? '',
    label: step[0]?.label ?? '',
    cells: statuses.flatMap((s) => {
      const node = step.find((n) => n.status === s);
      if (!node) return new Array<string | undefined>(1 + references.length).fill(undefined);
      return [
        spec.valueFormatter(node.value),
        ...references.map((ref) => {
          const ratio = node.ratio[ref];
          return depth > 0 && Number.isFinite(ratio) ? spec.ratioFormatter(ratio) : undefined;
        }),
      ];
    }),
  }));

  return { header: labels.step, columns, rows };
}
