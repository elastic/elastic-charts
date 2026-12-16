/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getLayout } from './get_layout';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getActivePointerPosition } from '../../../../state/selectors/get_active_pointer_position';
import type { FunnelNode } from '../../funnel/types';
import type { FlowNodeGeometry } from '../../types';

/** @internal */
export const getPickedNode = createCustomCachedSelector(
  [getLayout, getActivePointerPosition],
  ({ nodes }, { x, y }): FlowNodeGeometry<FunnelNode> | null =>
    nodes.find(({ x0, y0, x1, y1 }) => x0 <= x && x < x1 && y0 <= y && y < y1) ?? null,
);
