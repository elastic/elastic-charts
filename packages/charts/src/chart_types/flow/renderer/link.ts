/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Point } from '../../../utils/point';
import type { FlowLinkGeometry } from '../types';

const arcCorner = (from: Point, vertex: Point, to: Point, r: number): string => {
  if (r <= 0) return '';
  const sweep = (vertex.x - from.x) * (to.y - vertex.y) - (vertex.y - from.y) * (to.x - vertex.x) > 0 ? 1 : 0;
  return `A${r},${r} 0 0 ${sweep} ${to.x},${to.y}`;
};

/**
 * The outline of a rounded rectangle as SVG path data, with the radius clamped to half of the shorter side.
 * @internal
 */
export function roundedRect(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.min(Math.max(0, radius), width / 2, height / 2);
  const x1 = x + width;
  const y1 = y + height;
  if (r <= 0) return `M${x},${y}H${x1}V${y1}H${x}Z`;
  return [
    `M${x + r},${y}`,
    `H${x1 - r}A${r},${r} 0 0 1 ${x1},${y + r}`,
    `V${y1 - r}A${r},${r} 0 0 1 ${x1 - r},${y1}`,
    `H${x + r}A${r},${r} 0 0 1 ${x},${y1 - r}`,
    `V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`,
  ].join('');
}

/**
 * The outline of a link, as SVG path data, from the segment on its source node to the segment on its target node.
 * Its two long edges are curves that leave and arrive along the direction of the flow.
 *
 * The two edges are offset from each other across the flow axis, not across the curve, so the width can change
 * from one end to the other (funnel), and a sloped link looks thinner than its ends. A Sankey should offset them
 * perpendicular to the curve instead, so that the width of a link stays constant along it.
 * @internal
 */
export function link(
  { source: [s0, s1], target: [t0, t1] }: FlowLinkGeometry,
  horizontal: boolean,
  borderRadius = 0,
): string {
  const curveTo = (from: Point, to: Point) => {
    const [c1, c2] = horizontal
      ? [
          { x: (from.x + to.x) / 2, y: from.y },
          { x: (from.x + to.x) / 2, y: to.y },
        ]
      : [
          { x: from.x, y: (from.y + to.y) / 2 },
          { x: to.x, y: (from.y + to.y) / 2 },
        ];
    return `C${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`;
  };

  if (borderRadius <= 0) {
    return `M${s0.x},${s0.y}${curveTo(s0, t0)}L${t1.x},${t1.y}${curveTo(t1, s1)}Z`;
  }

  const span = Math.abs(horizontal ? t0.x - s0.x : t0.y - s0.y);
  const sourceSize = Math.abs(horizontal ? s1.y - s0.y : s1.x - s0.x);
  const targetSize = Math.abs(horizontal ? t1.y - t0.y : t1.x - t0.x);
  const rs = Math.min(borderRadius, sourceSize / 2, span / 2);
  const rt = Math.min(borderRadius, targetSize / 2, span / 2);

  if (rs <= 0 && rt <= 0) {
    return `M${s0.x},${s0.y}${curveTo(s0, t0)}L${t1.x},${t1.y}${curveTo(t1, s1)}Z`;
  }

  const flowDir = Math.sign(horizontal ? t0.x - s0.x : t0.y - s0.y);
  const sourceDir = Math.sign(horizontal ? s1.y - s0.y : s1.x - s0.x);
  const targetDir = Math.sign(horizontal ? t1.y - t0.y : t1.x - t0.x);

  const along = (p: Point, d: number): Point => (horizontal ? { x: p.x + d, y: p.y } : { x: p.x, y: p.y + d });
  const across = (p: Point, d: number): Point => (horizontal ? { x: p.x, y: p.y + d } : { x: p.x + d, y: p.y });

  const s0In = across(s0, sourceDir * rs);
  const s0Out = along(s0, flowDir * rs);
  const t0In = along(t0, -flowDir * rt);
  const t0Out = across(t0, targetDir * rt);
  const t1In = across(t1, -targetDir * rt);
  const t1Out = along(t1, -flowDir * rt);
  const s1In = along(s1, flowDir * rs);
  const s1Out = across(s1, -sourceDir * rs);

  const close = rs > 0 ? `L${s0In.x},${s0In.y}${arcCorner(s0In, s0, s0Out, rs)}` : '';
  return [
    `M${s0Out.x},${s0Out.y}`,
    curveTo(s0Out, t0In),
    arcCorner(t0In, t0, t0Out, rt),
    `L${t1In.x},${t1In.y}`,
    arcCorner(t1In, t1, t1Out, rt),
    curveTo(t1Out, s1In),
    arcCorner(s1In, s1, s1Out, rs),
    close,
    'Z',
  ].join('');
}
