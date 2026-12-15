/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Rectangle } from '../../common/geometry';
import type { RelativeBandsPadding } from '../../specs';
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
  category: string;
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
 * The style settings a layout reads. They are part of the flow theme.
 * @internal
 */
export interface FlowLayoutStyle {
  /**
   * The empty part of the depth axis, as a ratio of the step each depth gets: `inner` between two depths,
   * which is where the links go, and `outer` before the first depth and after the last.
   */
  depthPadding: RelativeBandsPadding;
}

/**
 * A node and the rectangle it covers, in screen coordinates.
 * @internal
 */
export interface FlowNodeGeometry<N extends FlowNode = FlowNode> extends Rectangle {
  node: N;
}

/**
 * A link and the two node sides it joins, in screen coordinates: the side of the source node it leaves
 * and the side of the target node it enters. Both sides list their two ends in the same order.
 * @internal
 */
export interface FlowLinkGeometry {
  link: FlowLink;
  source: [Point, Point];
  target: [Point, Point];
}

/**
 * A graph with a position for each of its nodes and links.
 * @internal
 */
export interface FlowLayout<N extends FlowNode = FlowNode> {
  nodes: FlowNodeGeometry<N>[];
  links: FlowLinkGeometry[];
}
