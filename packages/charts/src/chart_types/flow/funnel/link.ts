/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Point } from '../../../utils/point';
import type { FlowLinkGeometry } from '../types';

const lineTo = (to: Point): string => `L${to.x},${to.y}`;

const arcCorner = (from: Point, vertex: Point, to: Point, r: number): string => {
  if (r <= 0) return '';
  const sweep = (vertex.x - from.x) * (to.y - vertex.y) - (vertex.y - from.y) * (to.x - vertex.x) > 0 ? 1 : 0;
  return `A${r},${r} 0 0 ${sweep} ${to.x},${to.y}`;
};

/**
 * The outline of a funnel link, as SVG path data, from the segment on its source node to the segment on its target
 * node. (The two edges are offset from each other across the flow axis, not across the curve, so the width can change
 * from one end to the other, that is, the link 'funnels'.)
 * @internal
 */
export function linkPath(
  { source: [s0, s1], target: [t0, t1] }: Pick<FlowLinkGeometry, 'source' | 'target'>,
  horizontal: boolean,
  borderRadius = 0,
): string {
  // flow-relative coordinates: `along` follows the flow axis, `across` is perpendicular to it
  const along = (p: Point) => (horizontal ? p.x : p.y);
  const across = (p: Point) => (horizontal ? p.y : p.x);
  const toPoint = (alongValue: number, acrossValue: number): Point =>
    horizontal ? { x: alongValue, y: acrossValue } : { x: acrossValue, y: alongValue };

  const curveTo = (from: Point, to: Point) => {
    const mid = (along(from) + along(to)) / 2;
    const c1 = toPoint(mid, across(from));
    const c2 = toPoint(mid, across(to));
    return `C${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`;
  };

  const span = Math.abs(along(t0) - along(s0));
  const clampRadius = (size: number) => Math.max(0, Math.min(borderRadius, size / 2, span / 2));
  const rs = clampRadius(Math.abs(across(s1) - across(s0)));
  const rt = clampRadius(Math.abs(across(t1) - across(t0)));

  if (rs === 0 && rt === 0) {
    return `M${s0.x},${s0.y}${curveTo(s0, t0)}${lineTo(t1)}${curveTo(t1, s1)}Z`;
  }

  // A corner is rounded `r` from its vertex on both sides
  const round = (vertex: Point, sibling: Point, opposite: Point, r: number) => ({
    along: toPoint(along(vertex) + Math.sign(along(opposite) - along(vertex)) * r, across(vertex)),
    across: toPoint(along(vertex), across(vertex) + Math.sign(across(sibling) - across(vertex)) * r),
  });

  const S0 = round(s0, s1, t0, rs);
  const S1 = round(s1, s0, t1, rs);
  const T0 = round(t0, t1, s0, rt);
  const T1 = round(t1, t0, s1, rt);

  return [
    `M${S0.along.x},${S0.along.y}`,
    curveTo(S0.along, T0.along),
    arcCorner(T0.along, t0, T0.across, rt),
    lineTo(T1.across),
    arcCorner(T1.across, t1, T1.along, rt),
    curveTo(T1.along, S1.along),
    arcCorner(S1.along, s1, S1.across, rs),
    lineTo(S0.across),
    arcCorner(S0.across, s0, S0.along, rs),
    'Z',
  ].join('');
}
