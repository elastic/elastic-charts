/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelLabels } from './types';
import { FunnelStatus } from './types';

/** @internal */
export const DEFAULT_FUNNEL_LABELS: FunnelLabels = {
  step: 'Step',
  status: 'Status',
  value: 'Value',
  [FunnelStatus.Retained]: 'Retained',
  [FunnelStatus.Dropped]: 'Dropped',
  prev: 'Step %',
  first: 'Overall %',
};

/** @internal */
export const formatPercentage = (ratio: number): string => `${Math.round(ratio * 100)}%`;
