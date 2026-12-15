/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Point } from '../../../utils/point';
import type { FlowLinkGeometry } from '../types';

/**
 * The outline of a link, as SVG path data, from the segment on its source node to the segment on its target node.
 * Its two long edges are curves that leave and arrive along the direction of the flow.
 *
 * The two edges are offset from each other across the flow axis, not across the curve, so the width can change
 * from one end to the other (funnel), and a sloped link looks thinner than its ends. A Sankey should use a brush
 * perpendicular to the curve instead, so that the width of a link stays constant along it.
 * @internal
 */
export function brush({ source: [s0, s1], target: [t0, t1] }: FlowLinkGeometry, horizontal: boolean): string {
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
  return `M${s0.x},${s0.y}${curveTo(s0, t0)}L${t1.x},${t1.y}${curveTo(t1, s1)}Z`;
}
