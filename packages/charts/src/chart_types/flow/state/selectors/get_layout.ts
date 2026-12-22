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
import { getChartRotationSelector } from '../../../../state/selectors/get_chart_rotation';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';
import { LayoutDirection } from '../../../../utils/common';
import type { Dimensions } from '../../../../utils/dimensions';
import { layoutFunnel } from '../../funnel/layout';
import type { FunnelNode } from '../../funnel/types';
import type { FlowChartLayout } from '../../types';

const getParentDimensions = (state: GlobalChartState) => state.parentDimensions;

/** @internal */
export const getLayout = createCustomCachedSelector(
  [getGraph, getParentDimensions, getChartRotationSelector, getFunnelSpec, getChartThemeSelector],
  (graph, { width, height }, rotation, spec, { chartMargins, flow }): FlowChartLayout<FunnelNode> => {
    // the steps keep their reading order, so a rotation of 180 draws as 0 and -90 as 90; the spec `align` moves
    // the straight side to the opposite edge
    const orientation = rotation === 0 || rotation === 180 ? LayoutDirection.Horizontal : LayoutDirection.Vertical;
    const { left, right, top, bottom } = chartMargins;
    const area: Dimensions = {
      left,
      top,
      width: Math.max(0, width - left - right),
      height: Math.max(0, height - top - bottom),
    };
    if (!spec) return { nodes: [], links: [], orientation, area };

    // the labels need one more gap, on the side where `funnelLabels` writes them: a horizontal label
    // follows its depth, a vertical one heads it
    const labelGapSide = orientation === LayoutDirection.Horizontal ? 'trailing' : 'leading';
    const extraGap = flow.label.visible ? labelGapSide : undefined;
    const style = {
      depthPadding: flow.stepPadding,
      depthBandwidth: flow.stepBandwidth,
      nodeGap: flow.nodeGap,
      linkGap: flow.linkGap,
      linkBorderRadius: flow.link.borderRadius,
    };
    return { ...layoutFunnel(graph, area, { orientation, align: spec.align, extraGap }, style), orientation, area };
  },
);
