/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './get_funnel_spec';
import { getGraph } from './get_graph';
import type { Color } from '../../../../common/colors';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';

/**
 * The color of each node, by node id: the one the spec gives it, or else the one the theme gives its category
 * @internal
 */
export const getNodeColors = createCustomCachedSelector(
  [getGraph, getFunnelSpec, getChartThemeSelector],
  ({ nodes }, spec, { flow }): Map<string, Color> =>
    new Map(
      nodes.map((node) => [node.id, spec?.color?.(node, spec.data[node.depth]) ?? flow.nodeColors[node.category]]),
    ),
);
