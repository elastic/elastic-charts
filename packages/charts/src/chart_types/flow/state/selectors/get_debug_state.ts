/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getLayout } from './get_layout';
import { getNodeStyles, styleOf } from './get_node_styles';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import type { DebugState } from '../../../../state/types';

/** @internal */
export const getDebugState = createCustomCachedSelector(
  [getLayout, getNodeStyles],
  ({ nodes }, nodeStyles): DebugState => ({
    flow: {
      nodes: nodes.map(({ node: { id, label, series, depth, value }, x0, y0, x1, y1 }) => ({
        label,
        series,
        depth,
        value,
        color: styleOf(nodeStyles, id).fill,
        x: x0,
        y: y0,
        width: x1 - x0,
        height: y1 - y0,
      })),
    },
  }),
);
