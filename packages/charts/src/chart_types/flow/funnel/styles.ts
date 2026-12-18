/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelColorAccessor } from './spec';
import type { FunnelNode } from './types';
import { FunnelStatus } from './types';
import { mergePartial } from '../../../utils/common';
import type { FlowNodeStyle, FunnelStyle } from '../theme';

/**
 * The style of each node, by node id: `nodeStyle`, with what the funnel style changes on a dropped node, and the
 * fill the spec `color` gives, if any.
 * @internal
 */
export function funnelNodeStyles(
  nodes: FunnelNode[],
  nodeStyle: FlowNodeStyle,
  { dropped }: FunnelStyle,
  color?: FunnelColorAccessor,
): Map<string, FlowNodeStyle> {
  const droppedStyle = mergePartial(nodeStyle, dropped);
  return new Map(
    nodes.map((node) => {
      const style = node.status === FunnelStatus.Dropped || node.value <= 0 ? droppedStyle : nodeStyle;
      return [node.id, { ...style, fill: color?.(node, node.datum) ?? style.fill }];
    }),
  );
}
