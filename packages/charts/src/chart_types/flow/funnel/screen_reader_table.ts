/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelRow } from './format';
import { funnelRow, seriesLabel } from './format';
import type { FunnelSpec } from './spec';
import type { FunnelNode } from './types';
import { FunnelSeries } from './types';
import type { FunnelPercentageStyle } from '../theme';

const REFERENCE_TEXT = {
  first: '% of first step',
  prev: '% of previous step',
};

/** @internal */
export function funnelScreenReaderTable(
  nodes: FunnelNode[],
  spec: Pick<FunnelSpec, 'seriesLabels' | 'valueFormatter'>,
  reference: FunnelPercentageStyle['reference'],
) {
  const steps: FunnelRow[][] = [];
  for (const node of nodes) {
    (steps[node.depth] ??= []).push(funnelRow(node, spec, reference));
  }
  const series = Object.values(FunnelSeries).filter((s) => steps.some((rows) => rows.some((r) => r.node.series === s)));
  return {
    columns: series.map((s) => `${seriesLabel(s, spec.seriesLabels)} (${REFERENCE_TEXT[reference]})`),
    rows: steps.map((rows) => ({
      id: rows[0]?.node.id ?? '',
      label: rows[0]?.node.label ?? '',
      cells: series.map((s) => rows.find(({ node }) => node.series === s)?.formattedValue),
    })),
  };
}

/** @internal */
export type FunnelScreenReaderTable = ReturnType<typeof funnelScreenReaderTable>;
