/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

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
import type { Truncate } from '../../utils/themes/theme';

/**
 * How a node of a flow chart is painted.
 * @alpha
 */
export interface FlowNodeStyle {
  fill: Color;
  stroke: Color;
  strokeWidth: number;
  borderRadius: Pixels;
}

/**
 * How a link of a flow chart is painted. `ColorVariant.Series` stands for a gradient from the color of the source
 * node of the link to the color of its target node. The opacity applies to the whole link, stroke included.
 * @alpha
 */
export interface FlowLinkStyle {
  opacity: Ratio;
  fill: Color | typeof ColorVariant.Series;
  stroke: Color | typeof ColorVariant.Series;
  strokeWidth: number;
  borderRadius: Pixels;
}

/**
 * The ratios a funnel step wears on its nodes: what it kept on the `retained` node, what it lost on
 * the `dropped` one.
 * @alpha
 */
export interface FunnelRatioStyle {
  /** Whether the ratios are drawn. Hiding the labels (`label.visible`) hides the ratios too */
  visible: boolean;
  /** What a ratio is relative to: the first step, so they add up along the funnel, or the previous one */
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
   * What a `dropped` node changes about `theme.flow.node`, which is how a `retained` node is painted.
   * By default, its fill.
   */
  dropped: Partial<FlowNodeStyle>;
  /**
   * The ratios on the nodes, from the second step on
   */
  ratio: FunnelRatioStyle;
}

/**
 * How the labels of a flow chart are drawn. The base font is the one of the name, semibold by default;
 * the value merges `valueFont` over it. Where a label sits is for each chart kind to say.
 * @alpha
 */
export interface FlowLabelStyle extends Font {
  visible: boolean;
  fontSize: Pixels;
  /**
   * The room a label keeps around it: along the flow, off the steps before and after it (`step`),
   * and across it, off the edges of the chart (`stack`). A single value applies to both.
   */
  padding: Pixels | { step: Pixels; stack: Pixels };
  /** Max number of lines a horizontal step name can wrap across. Set to `1` to disable wrapping */
  wrapLines: number;
  /** Where a step name is truncated when it exceeds the available space */
  truncate: Truncate;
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
   * absorb what the bands do not take, and `stepPadding.inner` is ignored. A width that would leave no inner gap
   * is capped.
   */
  stepBandwidth?: Pixels;
  /**
   * The gap between the nodes of a step, in pixels.
   */
  nodeGap: Pixels;
  /**
   * The gap between a link and the nodes it joins, in pixels.
   */
  linkGap: Pixels;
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

function createFlowStyle(colors: { fill: Color; stroke: Color; textColor: Color; droppedFill: Color }): FlowStyle {
  return {
    stepPadding: { inner: 0.75, outer: 0.25 },
    nodeGap: 2,
    linkGap: 2,
    node: { fill: colors.fill, stroke: colors.stroke, strokeWidth: 0, borderRadius: 2 },
    link: {
      opacity: 0.2,
      fill: ColorVariant.Series,
      stroke: ColorVariant.Series,
      strokeWidth: 0,
      borderRadius: 2,
    },
    label: {
      visible: true,
      fontSize: 11,
      fontFamily: DEFAULT_FONT_FAMILY,
      fontStyle: 'normal',
      fontVariant: 'normal',
      fontWeight: 600,
      textColor: colors.textColor,
      padding: { step: 8, stack: 8 },
      wrapLines: 2,
      truncate: 'end',
      valueFont: { fontWeight: 400 },
    },
    funnel: {
      dropped: { fill: colors.droppedFill },
      ratio: {
        visible: true,
        reference: 'first',
        textColor: ColorVariant.Adaptive,
      },
    },
  };
}

/** @internal */
export const LIGHT_THEME_FLOW_STYLE: FlowStyle = createFlowStyle({
  fill: BOREALIS_LIGHT_DEFAULT_VIS_COLOR,
  stroke: LIGHT_BACKGROUND_COLORS.backgroundBasePlain,
  textColor: LIGHT_TEXT_COLORS.textHeading,
  droppedFill: LIGHT_BACKGROUND_COLORS.backgroundBaseDisabled,
});

/** @internal */
export const DARK_THEME_FLOW_STYLE: FlowStyle = createFlowStyle({
  fill: BOREALIS_DARK_DEFAULT_VIS_COLOR,
  stroke: DARK_BACKGROUND_COLORS.backgroundBasePlain,
  textColor: DARK_TEXT_COLORS.textHeading,
  droppedFill: DARK_BACKGROUND_COLORS.backgroundBaseDisabled,
});
