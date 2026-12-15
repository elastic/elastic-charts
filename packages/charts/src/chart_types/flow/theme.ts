/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelCategory } from './funnel/types';
import type { Color } from '../../common/colors';
import type { Pixels, Ratio } from '../../common/geometry';
import type { RelativeBandsPadding } from '../../specs';
import { ColorVariant } from '../../utils/common';
import { DARK_BACKGROUND_COLORS, LIGHT_BACKGROUND_COLORS } from '../../utils/themes/base_colors';
import { BOREALIS_DARK_DEFAULT_VIS_COLOR, BOREALIS_LIGHT_DEFAULT_VIS_COLOR } from '../../utils/themes/borealis_colors';

/**
 * How a node of a flow chart is painted, given its color. `ColorVariant.Series` stands for the color of the node.
 * @alpha
 */
export interface FlowNodeStyle {
  fill: Color | ColorVariant;
  stroke: Color | ColorVariant;
  strokeWidth: number;
}

/**
 * How a link of a flow chart is painted. `ColorVariant.Series` stands for a gradient from the color of the source
 * node of the link to the color of its target node. The opacity applies to the whole link, stroke included.
 * @alpha
 */
export interface FlowLinkStyle {
  opacity: Ratio;
  fill: Color | ColorVariant;
  stroke: Color | ColorVariant;
  strokeWidth: number;
}

/**
 * Theme styles for flow chart types
 * @alpha
 */
export interface FlowStyle {
  /**
   * The padding between the nodes of a depth (`inner`), and before the first depth and after the last (`outer`),
   * as a ratio of the band of a depth
   */
  depthPadding: RelativeBandsPadding;
  /**
   * The gap between the nodes of a depth, in pixel. It is centered on their shared edge, so each of the two nodes
   * gives up half of it. A node thinner than its share of the gap collapses.
   */
  nodeGap: Pixels;
  /**
   * The default color of a node, by its category. The `color` of the spec takes precedence.
   */
  nodeColors: Record<FunnelCategory, Color>;
  /**
   * How a node is painted
   */
  node: FlowNodeStyle;
  /**
   * How a link is painted
   */
  link: FlowLinkStyle;
}

/** @internal */
export const LIGHT_THEME_FLOW_STYLE: FlowStyle = {
  depthPadding: { inner: 0.8, outer: 0.25 },
  nodeGap: 2,
  nodeColors: {
    retained: BOREALIS_LIGHT_DEFAULT_VIS_COLOR,
    dropped: LIGHT_BACKGROUND_COLORS.backgroundBaseDisabled,
  },
  node: {
    fill: ColorVariant.Series,
    stroke: LIGHT_BACKGROUND_COLORS.backgroundBasePlain,
    strokeWidth: 0,
  },
  link: {
    opacity: 0.2,
    fill: ColorVariant.Series,
    stroke: ColorVariant.Series,
    strokeWidth: 0,
  },
};

/** @internal */
export const DARK_THEME_FLOW_STYLE: FlowStyle = {
  depthPadding: { inner: 0.8, outer: 0.25 },
  nodeGap: 2,
  nodeColors: {
    retained: BOREALIS_DARK_DEFAULT_VIS_COLOR,
    dropped: DARK_BACKGROUND_COLORS.backgroundBaseDisabled,
  },
  node: {
    fill: ColorVariant.Series,
    stroke: DARK_BACKGROUND_COLORS.backgroundBasePlain,
    strokeWidth: 0,
  },
  link: {
    opacity: 0.2,
    fill: ColorVariant.Series,
    stroke: ColorVariant.Series,
    strokeWidth: 0,
  },
};
