/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './selectors/get_funnel_spec';
import { getGraph } from './selectors/get_graph';
import { createChartSelectorsFactory } from '../../../state/chart_selectors';
import type { GlobalChartState } from '../../../state/chart_state';
import { InitStatus } from '../../../state/selectors/get_internal_is_intialized';

/** @internal */
export const chartSelectorsFactory = createChartSelectorsFactory({
  isInitialized: (state: GlobalChartState) =>
    getFunnelSpec(state) !== null ? InitStatus.Initialized : InitStatus.ChartNotInitialized,
  isChartEmpty: (state: GlobalChartState) => getGraph(state).nodes.length === 0,
  getChartTypeDescription: () => 'Funnel chart',
});
