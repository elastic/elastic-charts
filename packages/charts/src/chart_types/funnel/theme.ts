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
import type { FontWeight } from '../../common/text_utils';
import {
  DARK_BORDER_COLORS,
  DARK_TEXT_COLORS,
  LIGHT_BORDER_COLORS,
  LIGHT_TEXT_COLORS,
  SEMANTIC_COLORS,
} from '../../utils/themes/base_colors';
import type { LinearGradient } from '../../utils/themes/theme';

/**
 * Theme styles for funnel charts
 * @alpha
 */
export interface FunnelStyle {
  fontFamily: string;
  /** of the names of the steps */
  titleFontSize: Pixels;
  titleWeight: FontWeight;
  /** of the counts and of their change from the previous step */
  fontSize: Pixels;
  /** the share of the first step, written on the flow, takes the largest size between these two that fits */
  minValueFontSize: Pixels;
  maxValueFontSize: Pixels;
  /** the names and the shares take whichever of these two contrasts most with what is behind them */
  textDarkColor: Color;
  textLightColor: Color;
  /** of the counts */
  subduedTextColor: Color;
  /** the share of its column that the bar of a step takes */
  barSize: Ratio;
  /** opacity of the fill of the path from a bar to the next one, under its opaque edges */
  fillOpacity: Ratio;
  /**
   * fills the paths with a gradient instead, whose stops give their own opacity; its coordinates are relative to the
   * whole flow, `x` along the steps and `y` across them, and `ColorVariant.Series` is the color of the step
   */
  gradient?: LinearGradient;
  /** of the edges of the paths */
  strokeWidth: Pixels;
  /** of the lines between the steps, and of the pill of an increase */
  border: Color;
  /** of the band that shows what was lost since the previous step, and of the pill of the decrease under it */
  dropoffColor: Color;
  /** opacity of the band of what was lost */
  dropoffOpacity: Ratio;
}

/** @internal */
export const LIGHT_THEME_FUNNEL_STYLE: FunnelStyle = {
  fontFamily: DEFAULT_FONT_FAMILY,
  titleFontSize: 14,
  titleWeight: 400,
  fontSize: 14,
  minValueFontSize: 14,
  maxValueFontSize: 28,
  barSize: 0.45,
  fillOpacity: 0.3,
  strokeWidth: 2,
  textDarkColor: LIGHT_TEXT_COLORS.textHeading,
  textLightColor: DARK_TEXT_COLORS.textHeading,
  subduedTextColor: LIGHT_TEXT_COLORS.textParagraph,
  border: LIGHT_BORDER_COLORS.borderBaseSubdued,
  dropoffColor: SEMANTIC_COLORS.danger90,
  dropoffOpacity: 0.25,
};

/** @internal */
export const DARK_THEME_FUNNEL_STYLE: FunnelStyle = {
  ...LIGHT_THEME_FUNNEL_STYLE,
  subduedTextColor: DARK_TEXT_COLORS.textParagraph,
  border: DARK_BORDER_COLORS.borderBaseSubdued,
  dropoffColor: SEMANTIC_COLORS.danger50,
  dropoffOpacity: 0.35,
};
