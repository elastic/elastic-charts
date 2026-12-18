/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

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
 *
 * - A band scale divides the depth axis into equal steps, one per depth. `style.depthPadding` is the empty
 *   part of the axis, and the nodes of a depth take the rest of its step.
 * - One value scale is shared by all depths, sized so that the depth that needs the most room, its gaps included,
 *   fills the value axis.
 * - `align` names the screen edge the straight side sits on: `start` is the top of a horizontal funnel
 *   and the left of a vertical one. The nodes of a depth stack away from it, in the order the graph lists them.
 * - `extraGap` reserves one more inner gap, before the first depth or after the last, sized like the others.
 * - `style.depthBandwidth` fixes the band of a depth in pixels; the gaps absorb the rest of the area, and
 *   `depthPadding.inner` is ignored.
 * - `style.nodeGap` keeps the nodes of a depth apart. It takes room from the value axis, never from a node,
 *   so every node stays proportional to its value.
 * - A link joins the facing sides of its two nodes, inset along the depth axis by `style.linkGap`,
 *   and spans the full extent of each.
 * @internal
 */
export function layoutFunnel<N extends FlowNode>(
  { nodes, links }: FlowGraph<N>,
  area: Dimensions,
  { orientation, align, extraGap }: FunnelLayoutOptions,
  { depthPadding, depthBandwidth, nodeGap, linkGap }: FlowLayoutStyle,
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

  const depthCount = Math.max(-1, ...nodes.map(({ depth }) => depth)) + 1;
  const stacks = Array.from({ length: depthCount }, (_, depth) =>
    nodes.filter((node) => node.depth === depth).map(({ value }) => value),
  );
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
    return [
      {
        link,
        source: [toScreen(sourceD, source.v0), toScreen(sourceD, source.v1)],
        target: [toScreen(targetD, target.v0), toScreen(targetD, target.v1)],
      },
    ];
  });

  return { nodes: nodeGeometries, links: linkGeometries };
}
