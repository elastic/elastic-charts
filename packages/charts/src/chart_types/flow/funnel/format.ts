/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelSpec } from './spec';
import type { FunnelNode } from './types';
import { FunnelSeries } from './types';
import type { ValueFormatter } from '../../../utils/common';
import type { FunnelPercentageStyle } from '../theme';

const SERIES_LABELS: Record<FunnelSeries, string> = {
  [FunnelSeries.Retained]: 'Retained',
  [FunnelSeries.Dropped]: 'Dropped',
};

/** @internal */
export const seriesLabel = (series: FunnelSeries, labels?: FunnelSpec['seriesLabels']): string =>
  labels?.[series] ?? SERIES_LABELS[series];

/** @internal */
export const formatPercentage = (ratio: number): string => `${Math.round(ratio * 100)}%`;

/** @internal */
export function formatNode(
  { value, percentage }: FunnelNode,
  valueFormatter: ValueFormatter,
  reference: FunnelPercentageStyle['reference'],
): string {
  const ratio = percentage[reference];
  return Number.isFinite(ratio) ? `${valueFormatter(value)} (${formatPercentage(ratio)})` : valueFormatter(value);
}

/** @internal */
export const funnelRow = (
  node: FunnelNode,
  { seriesLabels, valueFormatter }: Pick<FunnelSpec, 'seriesLabels' | 'valueFormatter'>,
  reference: FunnelPercentageStyle['reference'],
) => ({
  node,
  label: seriesLabel(node.series, seriesLabels),
  formattedValue: formatNode(node, valueFormatter, reference),
});

/** @internal */
export type FunnelRow = ReturnType<typeof funnelRow>;
