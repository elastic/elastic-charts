/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { FunnelAlign } from './types';
import { ScaleBand } from '../../../scales/scale_band';
import { LayoutDirection, clamp } from '../../../utils/common';
import type { Dimensions } from '../../../utils/dimensions';
import type { Point } from '../../../utils/point';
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
 * - One value scale is shared by all depths: the depth with the largest total fills the value axis.
 * - `align` names the screen edge the straight side sits on: `start` is the top of a horizontal funnel
 *   and the left of a vertical one. The nodes of a depth stack away from it, in the order the graph lists them.
 * - `extraGap` reserves one more inner gap, before the first depth or after the last, sized like the others.
 * - `style.depthBandwidth` fixes the band of a depth in pixels; the gaps absorb the rest of the area, and
 *   `depthPadding.inner` is ignored.
 * - `style.nodeGap` keeps the nodes of a depth apart: it is centered on the edge two nodes share, and each gives up
 *   half of it. The outer edges of a stack stay where the values put them. A node thinner than its share of the
 *   gap collapses to nothing, within its own extent.
 * - A link joins the facing sides of its two nodes and spans the full extent of each, gap included.
 * @internal
 */
export function layoutFunnel<N extends FlowNode>(
  { nodes, links }: FlowGraph<N>,
  area: Dimensions,
  { orientation, align, extraGap }: FunnelLayoutOptions,
  { depthPadding, depthBandwidth, nodeGap }: FlowLayoutStyle,
): FlowLayout<N> {
  const horizontal = orientation === LayoutDirection.Horizontal;
  const depthExtent = horizontal ? area.width : area.height;
  const valueExtent = horizontal ? area.height : area.width;
  const toScreen = (d: number, v: number): Point =>
    horizontal ? { x: area.left + d, y: area.top + area.height - v } : { x: area.left + v, y: area.top + d };
  // `start` is the top of a horizontal funnel — the end of its bottom-to-top value axis — and the left
  // of a vertical one, the start of its left-to-right one
  const alignedToAxisStart = horizontal ? align === FunnelAlign.End : align === FunnelAlign.Start;
  /** a position measured from the aligned edge, as a position on the value axis */
  const fromEdge = (v: number) => (alignedToAxisStart ? v : valueExtent - v);

  const totals = new Map<number, number>();
  const counts = new Map<number, number>();
  for (const { depth, value } of nodes) {
    totals.set(depth, (totals.get(depth) ?? 0) + value);
    counts.set(depth, (counts.get(depth) ?? 0) + 1);
  }
  const depthCount = Math.max(-1, ...totals.keys()) + 1;
  const maxTotal = Math.max(0, ...totals.values());

  const depths = Array.from({ length: depthCount }, (_, depth) => depth);
  const { inner: themeInner, outer } = depthPadding;

  const inner =
    depthBandwidth === undefined
      ? themeInner
      : clamp(
          extraGap
            ? 1 - (depthBandwidth * (depthCount + 2 * outer)) / depthExtent
            : (depthExtent - depthBandwidth * (depthCount + 2 * outer)) / Math.max(1, depthExtent - depthBandwidth),
          0,
          1,
        );

  const bandSteps = Math.max(1, depthCount - inner + 2 * outer);
  const step = depthExtent / (extraGap ? bandSteps + inner : bandSteps);
  const bandsOffset = extraGap === 'leading' ? step * inner : 0;
  const depthScale = new ScaleBand(depths, [0, step * bandSteps], depthBandwidth, { inner, outer });
  const valueScale = maxTotal > 0 ? valueExtent / maxTotal : 0;
  const halfGap = Math.max(0, nodeGap) / 2;

  const boxes = new Map<string, Box>();
  const stacked = new Map<number, number>();
  const placed = new Map<number, number>();
  const nodeGeometries = nodes.map((node): FlowNodeGeometry<N> => {
    const d0 = depthScale.scale(node.depth) + bandsOffset;
    const d1 = d0 + depthScale.bandwidth;
    const s0 = stacked.get(node.depth) ?? 0;
    const s1 = s0 + node.value * valueScale;
    stacked.set(node.depth, s1);
    // half the gap on each side the node shares with another node of its depth
    const index = placed.get(node.depth) ?? 0;
    placed.set(node.depth, index + 1);
    const g0 = Math.min(s0 + (index > 0 ? halfGap : 0), s1);
    const g1 = Math.max(s1 - (index < (counts.get(node.depth) ?? 1) - 1 ? halfGap : 0), g0);
    const v0 = fromEdge(g0);
    const v1 = fromEdge(g1);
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

  const linkGeometries = links.flatMap((link): FlowLinkGeometry[] => {
    const source = boxes.get(link.source);
    const target = boxes.get(link.target);
    if (!source || !target) return [];
    return [
      {
        link,
        source: [toScreen(source.d1, source.v0), toScreen(source.d1, source.v1)],
        target: [toScreen(target.d0, target.v0), toScreen(target.d0, target.v1)],
      },
    ];
  });

  return { nodes: nodeGeometries, links: linkGeometries };
}
