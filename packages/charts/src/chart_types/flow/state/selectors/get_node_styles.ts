/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './get_funnel_spec';
import { getGraph } from './get_graph';
import { Colors } from '../../../../common/colors';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';
import { funnelNodeStyles } from '../../funnel/styles';
import type { FlowNodeStyle } from '../../theme';

const NO_PAINT: FlowNodeStyle = {
  fill: Colors.Transparent.keyword,
  stroke: Colors.Transparent.keyword,
  strokeWidth: 0,
  borderRadius: 0,
};

/** @internal */
export const styleOf = (nodeStyles: Map<string, FlowNodeStyle>, id: string): FlowNodeStyle =>
  nodeStyles.get(id) ?? NO_PAINT;

/** @internal */
export const getNodeStyles = createCustomCachedSelector(
  [getGraph, getFunnelSpec, getChartThemeSelector],
  ({ nodes }, spec, { flow }): Map<string, FlowNodeStyle> =>
    funnelNodeStyles(nodes, flow.node, flow.funnel, spec?.color),
);
