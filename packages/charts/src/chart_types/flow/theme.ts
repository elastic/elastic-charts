/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelCategory } from './funnel/types';
import type { Color } from '../../common/colors';
import type { Ratio } from '../../common/geometry';
import type { RelativeBandsPadding } from '../../specs';
import { DARK_BACKGROUND_COLORS, LIGHT_BACKGROUND_COLORS } from '../../utils/themes/base_colors';
import { BOREALIS_DARK_DEFAULT_VIS_COLOR, BOREALIS_LIGHT_DEFAULT_VIS_COLOR } from '../../utils/themes/borealis_colors';

/**
 * Theme styles for flow chart types
 * @alpha
 */
export interface FlowStyle {
  /**
   * The empty part of the depth axis, as a ratio of the step each depth gets: `inner` is the space between
   * two depths, which is where the links go, and `outer` is the space before the first depth and after the last.
   */
  depthPadding: RelativeBandsPadding;
  /**
   * The color of a node, by its category
   */
  nodeColors: Record<FunnelCategory, Color>;
  /**
   * The opacity of a link. A link is filled with the colors of the two nodes it joins.
   */
  linkOpacity: Ratio;
}

/** @internal */
export const LIGHT_THEME_FLOW_STYLE: FlowStyle = {
  depthPadding: { inner: 0.5, outer: 0.25 },
  nodeColors: {
    retained: BOREALIS_LIGHT_DEFAULT_VIS_COLOR,
    dropped: LIGHT_BACKGROUND_COLORS.backgroundBaseDisabled,
  },
  linkOpacity: 0.3,
};

/** @internal */
export const DARK_THEME_FLOW_STYLE: FlowStyle = {
  depthPadding: { inner: 0.5, outer: 0.25 },
  nodeColors: {
    retained: BOREALIS_DARK_DEFAULT_VIS_COLOR,
    dropped: DARK_BACKGROUND_COLORS.backgroundBaseDisabled,
  },
  linkOpacity: 0.3,
};
