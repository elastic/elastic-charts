/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getLayout } from './get_layout';
import type { Rectangle } from '../../../../common/geometry';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getActivePointerPosition } from '../../../../state/selectors/get_active_pointer_position';
import type { Point } from '../../../../utils/point';
import type { FunnelNode } from '../../funnel/types';
import type { FlowNodeGeometry } from '../../types';

const PICK_BUFFER = 12;

function rectDistance({ x0, y0, x1, y1 }: Rectangle, { x, y }: Point): number {
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
}

/** @internal */
export const getPickedNode = createCustomCachedSelector(
  [getLayout, getActivePointerPosition],
  ({ nodes }, point): FlowNodeGeometry<FunnelNode> | null => {
    if (point.x < 0 || point.y < 0) return null;
    const hit = nodes.find(({ x0, y0, x1, y1 }) => x0 <= point.x && point.x < x1 && y0 <= point.y && point.y < y1);
    if (hit) return hit;
    const candidates = nodes
      .map((target) => ({ target, distance: rectDistance(target, point) }))
      .filter(({ distance }) => distance <= PICK_BUFFER);
    if (candidates.length === 0) return null;
    return candidates.reduce((best, candidate) => (candidate.distance < best.distance ? candidate : best)).target;
  },
);
