/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { linkPath } from './link';
import { FunnelAlign } from './types';
import { LayoutDirection } from '../../../utils/common';
import type { Dimensions } from '../../../utils/dimensions';
import type { Point } from '../../../utils/point';
import { depthScale } from '../layout/depth_scale';
import { stackScale } from '../layout/stack_scale';
import type { FlowGraph, FlowLayout, FlowLayoutStyle, FlowLinkGeometry, FlowNode, FlowNodeGeometry } from '../types';

/** The extent of a node along the depth axis (`d0` to `d1`) and along the value axis (`v0` to `v1`) */
interface Box {
  d0: number;
  d1: number;
  v0: number;
  v1: number;
}

/** The settings of a funnel layout that come from its spec and theme @internal */
export interface FunnelLayoutOptions {
  orientation: LayoutDirection;
  align: FunnelAlign;
  /** Reserves one more inner gap, before the first depth (`leading`) or after the last (`trailing`) */
  extraGap?: 'leading' | 'trailing';
}

/**
 * Positions the nodes and links of a funnel graph within `area`.
 *
 * The flow runs along the depth axis, and values are measured along the value axis.
 * A horizontal funnel flows left to right, and its value axis runs from the bottom of the area to the top.
 * A vertical funnel flows top to bottom, and its value axis runs from the left of the area to the right.
 * @internal
 */
export function layoutFunnel<N extends FlowNode>(
  { nodes, links }: FlowGraph<N>,
  area: Dimensions,
  { orientation, align, extraGap }: FunnelLayoutOptions,
  { depthPadding, depthBandwidth, nodeGap, linkGap, linkBorderRadius }: FlowLayoutStyle,
): FlowLayout<N> {
  const horizontal = orientation === LayoutDirection.Horizontal;
  const depthStart = horizontal ? area.left : area.top;
  const depthExtent = horizontal ? area.width : area.height;
  const valueExtent = horizontal ? area.height : area.width;
  const toScreen = (d: number, v: number): Point =>
    horizontal ? { x: d, y: area.top + area.height - v } : { x: area.left + v, y: d };
  // `start` is the top of a horizontal funnel — the end of its bottom-to-top value axis — and the left
  // of a vertical one, the start of its left-to-right one
  const alignedToAxisStart = horizontal ? align === FunnelAlign.End : align === FunnelAlign.Start;
  /** a position measured from the aligned edge, as a position on the value axis */
  const fromEdge = (v: number) => (alignedToAxisStart ? v : valueExtent - v);

  const depthCount = nodes.reduce((max, { depth }) => Math.max(max, depth), -1) + 1;
  const stacks: number[][] = Array.from({ length: depthCount }, () => []);
  for (const { depth, value } of nodes) stacks[depth]?.push(value);
  const depths = depthScale(
    stacks.map((_, depth) => depth),
    [depthStart, depthStart + depthExtent],
    depthBandwidth,
    depthPadding,
    extraGap,
  );
  const values = stackScale(stacks, [0, valueExtent], nodeGap);

  const boxes = new Map<string, Box>();
  const stacked = new Map<number, number>();
  const placed = new Map<number, number>();
  const nodeGeometries = nodes.map((node): FlowNodeGeometry<N> => {
    const d0 = depths(node.depth) ?? 0;
    const d1 = d0 + depths.bandwidth();
    const index = placed.get(node.depth) ?? 0;

    if (node.value > 0) placed.set(node.depth, index + 1);

    const offset = stacked.get(node.depth) ?? 0;
    const length = values.scale(node.value);

    stacked.set(node.depth, offset + length);

    const s0 = offset + index * values.padding;
    const v0 = fromEdge(s0);
    const v1 = fromEdge(s0 + length);

    boxes.set(node.id, { d0, d1, v0, v1 });

    const start = toScreen(d0, v0);
    const end = toScreen(d1, v1);

    return {
      node,
      x0: Math.min(start.x, end.x),
      y0: Math.min(start.y, end.y),
      x1: Math.max(start.x, end.x),
      y1: Math.max(start.y, end.y),
    };
  });

  const inset = Math.max(0, linkGap);
  const linkGeometries = links.flatMap((link): FlowLinkGeometry[] => {
    const source = boxes.get(link.source);
    const target = boxes.get(link.target);

    if (!source || !target || link.value <= 0) return [];

    const sourceD = source.d1 + inset;
    const targetD = target.d0 - inset;

    if (sourceD >= targetD) return [];

    const sourceSegment: [Point, Point] = [toScreen(sourceD, source.v0), toScreen(sourceD, source.v1)];
    const targetSegment: [Point, Point] = [toScreen(targetD, target.v0), toScreen(targetD, target.v1)];

    return [
      {
        link,
        source: sourceSegment,
        target: targetSegment,
        path: linkPath({ source: sourceSegment, target: targetSegment }, horizontal, linkBorderRadius),
      },
    ];
  });

  return { nodes: nodeGeometries, links: linkGeometries };
}
