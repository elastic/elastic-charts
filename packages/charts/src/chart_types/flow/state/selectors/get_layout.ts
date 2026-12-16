/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './get_funnel_spec';
import { getGraph } from './get_graph';
import type { GlobalChartState } from '../../../../state/chart_state';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';
import { LayoutDirection } from '../../../../utils/common';
import type { Dimensions } from '../../../../utils/dimensions';
import { layoutFunnel } from '../../funnel/layout';
import type { FunnelNode } from '../../funnel/types';
import { FunnelAlign } from '../../funnel/types';
import type { FlowLayout } from '../../types';

const getParentDimensions = (state: GlobalChartState) => state.parentDimensions;

/** @internal */
export const getOrientation = createCustomCachedSelector(
  [getFunnelSpec],
  (spec): LayoutDirection => spec?.orientation ?? LayoutDirection.Horizontal,
);

/** The part of the chart the nodes and links are drawn in: the chart without its margins @internal */
export const getFlowArea = createCustomCachedSelector(
  [getParentDimensions, getChartThemeSelector],
  ({ width, height }, { chartMargins: { left, right, top, bottom } }): Dimensions => ({
    left,
    top,
    width: Math.max(0, width - left - right),
    height: Math.max(0, height - top - bottom),
  }),
);

/** @internal */
export const getLayout = createCustomCachedSelector(
  [getGraph, getFlowArea, getOrientation, getFunnelSpec, getChartThemeSelector],
  (graph, area, orientation, spec, { flow }): FlowLayout<FunnelNode> => {
    // the labels need one more gap, on the side where `funnelLabels` writes them: a horizontal label
    // follows its depth, a vertical one heads it
    const labelGapSide = orientation === LayoutDirection.Horizontal ? 'trailing' : 'leading';
    const extraGap = flow.label.visible ? labelGapSide : undefined;
    const style = { depthPadding: flow.stepPadding, depthBandwidth: flow.stepBandwidth, nodeGap: flow.nodeGap };
    return layoutFunnel(graph, area, { orientation, align: spec?.align ?? FunnelAlign.Start, extraGap }, style);
  },
);
