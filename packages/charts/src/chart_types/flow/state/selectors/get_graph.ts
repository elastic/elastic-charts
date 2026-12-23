/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './get_funnel_spec';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { funnelTransform } from '../../funnel/transform';
import type { FunnelNode } from '../../funnel/types';
import type { FlowGraph } from '../../types';

const EMPTY_GRAPH: FlowGraph<FunnelNode> = { nodes: [], links: [] };

/** @internal */
export const getGraph = createCustomCachedSelector(
  [getFunnelSpec, getSettingsSpecSelector],
  (spec, { locale }): FlowGraph<FunnelNode> => (spec ? funnelTransform(spec, locale) : EMPTY_GRAPH),
);

/** @internal */
export const getNodesByDepth = createCustomCachedSelector([getGraph], ({ nodes }): FunnelNode[][] => {
  const depths: FunnelNode[][] = [];
  for (const node of nodes) {
    (depths[node.depth] ??= []).push(node);
  }
  return depths;
});
