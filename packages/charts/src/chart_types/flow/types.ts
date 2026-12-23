/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FlowStyle } from './theme';
import type { Rectangle } from '../../common/geometry';
import type { Font } from '../../common/text_utils';
import type { Line } from '../../geoms/types';
import type { Datum, LayoutDirection } from '../../utils/common';
import type { Dimensions } from '../../utils/dimensions';
import type { Point } from '../../utils/point';

/**
 * A quantity at one position along the flow.
 * @alpha
 */
export interface FlowNode {
  id: string;
  depth: number;
  value: number;
  label: string;
  datum: Datum;
}

/**
 * A quantity that moves from one node to another.
 * @internal
 */
export interface FlowLink {
  source: string;
  target: string;
  value: number;
}

/**
 * Nodes and the links between them. Nodes that share a depth are listed in stacking order.
 * @internal
 */
export interface FlowGraph<N extends FlowNode = FlowNode> {
  nodes: N[];
  links: FlowLink[];
}

/**
 * The part of the flow theme a layout reads.
 * @internal
 */
export interface FlowLayoutStyle extends Pick<FlowStyle, 'nodeGap' | 'linkGap'> {
  depthPadding: FlowStyle['stepPadding'];
  depthBandwidth?: FlowStyle['stepBandwidth'];
  linkBorderRadius: FlowStyle['link']['borderRadius'];
}

/**
 * A node and the rectangle it covers, in screen coordinates.
 * @internal
 */
export interface FlowNodeGeometry<N extends FlowNode = FlowNode> extends Rectangle {
  node: N;
}

/**
 * A link, the two segments it joins, and its resolved SVG path outline, in screen coordinates: `source` is where it
 * leaves its source node and `target` is where it enters its target node.
 *
 * @internal
 */
export interface FlowLinkGeometry {
  link: FlowLink;
  source: [Point, Point];
  target: [Point, Point];
  path: string;
}

/**
 * A graph with a position for each of its nodes and links.
 * @internal
 */
export interface FlowLayout<N extends FlowNode = FlowNode> {
  nodes: FlowNodeGeometry<N>[];
  links: FlowLinkGeometry[];
}

/** @internal */
export interface FlowChartLayout<N extends FlowNode = FlowNode> extends FlowLayout<N> {
  orientation: LayoutDirection;
  area: Dimensions;
}

/**
 * A piece of text, resolved to where and how it is drawn: `x` is its left, right or center by `align`,
 * `y` is its top, and the font says everything else. The renderer paints it as given.
 * @internal
 */
export interface FlowText {
  text: string;
  x: number;
  y: number;
  align: 'left' | 'right' | 'center';
  font: Font;
  fontSize: number;
}

/**
 * Everything the chart writes, already positioned and fit to the room it has.
 * @internal
 */
export interface FlowLabels {
  texts: FlowText[];
  lines: Line[];
}
