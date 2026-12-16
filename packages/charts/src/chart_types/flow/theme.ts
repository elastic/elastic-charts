/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelCategory } from './funnel/types';
import type { Color } from '../../common/colors';
import { DEFAULT_FONT_FAMILY } from '../../common/default_theme_attributes';
import type { Pixels, Ratio } from '../../common/geometry';
import type { Font, PartialFont } from '../../common/text_utils';
import type { RelativeBandsPadding } from '../../specs';
import { ColorVariant } from '../../utils/common';
import {
  DARK_BACKGROUND_COLORS,
  DARK_TEXT_COLORS,
  LIGHT_BACKGROUND_COLORS,
  LIGHT_TEXT_COLORS,
} from '../../utils/themes/base_colors';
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
 * The percentages a funnel step wears on its nodes: what it kept on the `retained` node, what it lost on
 * the `dropped` one.
 * @alpha
 */
export interface FunnelPercentageStyle {
  /** Whether the percentages are drawn. Hiding the labels (`label.visible`) hides the percentages too */
  visible: boolean;
  /** What a percentage is relative to: the first step, so they add up along the funnel, or the previous one */
  reference: 'first' | 'prev';
  /** `ColorVariant.Adaptive` picks a readable color against whatever the text sits on */
  textColor: Color | typeof ColorVariant.Adaptive;
}

/**
 * The parts of the flow style only a funnel reads.
 * @alpha
 */
export interface FunnelStyle {
  /**
   * The default color of a node, by its category. The `color` of the spec takes precedence.
   */
  nodeColors: Record<FunnelCategory, Color>;
  /**
   * The percentages on the nodes, from the second step on
   */
  percentage: FunnelPercentageStyle;
}

/**
 * How the labels of a flow chart are drawn. The base font is the one of the name, bold by default;
 * the value merges `valueFont` over it. Where a label sits is for each chart kind to say.
 * @alpha
 */
export interface FlowLabelStyle extends Font {
  visible: boolean;
  fontSize: Pixels;
  padding: Pixels;
  /** What the value line changes about the base font */
  valueFont: PartialFont;
}

/**
 * Theme styles for flow chart types
 * @alpha
 */
export interface FlowStyle {
  /**
   * The padding between two steps (`inner`), and before the first step and after the last (`outer`),
   * as a ratio of the band of a step
   */
  stepPadding: RelativeBandsPadding;
  /**
   * A fixed width for the band of a step, in pixels. The chart still fills the area: the inner gaps
   * absorb what the bands do not take, and `stepPadding.inner` is ignored.
   */
  stepBandwidth?: Pixels;
  /**
   * The gap between the nodes of a step, in pixel. It is centered on their shared edge, so each of the two nodes
   * gives up half of it. A node thinner than its share of the gap collapses.
   */
  nodeGap: Pixels;
  /**
   * How a node is painted
   */
  node: FlowNodeStyle;
  /**
   * How a link is painted
   */
  link: FlowLinkStyle;
  /**
   * How the label of a step is drawn
   */
  label: FlowLabelStyle;
  /**
   * The parts of the style only a funnel reads
   */
  funnel: FunnelStyle;
}

/** @internal */
export const LIGHT_THEME_FLOW_STYLE: FlowStyle = {
  stepPadding: { inner: 0.75, outer: 0.25 },
  nodeGap: 2,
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
  label: {
    visible: true,
    fontSize: 11,
    fontFamily: DEFAULT_FONT_FAMILY,
    fontStyle: 'normal',
    fontVariant: 'normal',
    fontWeight: 700,
    textColor: LIGHT_TEXT_COLORS.textParagraph,
    padding: 8,
    valueFont: { fontWeight: 400 },
  },
  funnel: {
    nodeColors: {
      retained: BOREALIS_LIGHT_DEFAULT_VIS_COLOR,
      dropped: LIGHT_BACKGROUND_COLORS.backgroundBaseDisabled,
    },
    percentage: {
      visible: true,
      reference: 'first',
      textColor: ColorVariant.Adaptive,
    },
  },
};

/** @internal */
export const DARK_THEME_FLOW_STYLE: FlowStyle = {
  stepPadding: { inner: 0.75, outer: 0.25 },
  nodeGap: 2,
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
  label: {
    visible: true,
    fontSize: 11,
    fontFamily: DEFAULT_FONT_FAMILY,
    fontStyle: 'normal',
    fontVariant: 'normal',
    fontWeight: 700,
    textColor: DARK_TEXT_COLORS.textParagraph,
    padding: 8,
    valueFont: { fontWeight: 400 },
  },
  funnel: {
    nodeColors: {
      retained: BOREALIS_DARK_DEFAULT_VIS_COLOR,
      dropped: DARK_BACKGROUND_COLORS.backgroundBaseDisabled,
    },
    percentage: {
      visible: true,
      reference: 'first',
      textColor: ColorVariant.Adaptive,
    },
  },
};
