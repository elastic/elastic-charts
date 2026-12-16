/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './get_funnel_spec';
import { getGraph } from './get_graph';
import { getLayout } from './get_layout';
import { getNodeStyles, styleOf } from './get_node_styles';
import { getPickedNode } from './get_picked_node';
import type { AnchorPosition } from '../../../../components/portal/types';
import type { TooltipInfo } from '../../../../components/tooltip/types';
import { TooltipType } from '../../../../specs/constants';
import { EMPTY_TOOLTIP } from '../../../../state/chart_selectors';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getActivePointerPosition } from '../../../../state/selectors/get_active_pointer_position';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';
import { getTooltipSpecSelector } from '../../../../state/selectors/get_tooltip_spec';
import type { TooltipVisibility } from '../../../../state/tooltip_visibility';
import { LayoutDirection } from '../../../../utils/common';
import { funnelRow } from '../../funnel/format';

/** @internal */
export const getTooltipInfo = createCustomCachedSelector(
  [getPickedNode, getGraph, getFunnelSpec, getNodeStyles, getChartThemeSelector],
  (picked, { nodes }, spec, nodeStyles, { flow }): TooltipInfo => {
    if (!picked || !spec) return EMPTY_TOOLTIP;
    const { id, depth, label } = picked.node;
    return {
      header: { value: label, formattedValue: label },
      values: nodes
        .filter((node) => node.depth === depth)
        .map((node) => ({
          ...funnelRow(node, spec, flow.funnel.percentage.reference),
          color: styleOf(nodeStyles, node.id).fill,
          value: node.value,
          isHighlighted: node.id === id,
          isVisible: true,
          seriesIdentifier: { specId: spec.id, key: node.id },
          datum: node.datum,
        })),
    };
  },
);

/** @internal */
export const isTooltipVisible = createCustomCachedSelector(
  [getTooltipSpecSelector, getPickedNode],
  ({ type }, picked): TooltipVisibility => ({
    visible: type !== TooltipType.None && picked !== null,
    isExternal: false,
    displayOnly: false,
    isPinnable: false,
  }),
);

/** @internal */
export const getTooltipAnchor = createCustomCachedSelector(
  [getPickedNode, getActivePointerPosition, getLayout],
  (picked, { x, y }, { orientation }): AnchorPosition | null => {
    if (!picked) return null;
    return orientation === LayoutDirection.Horizontal
      ? { x: picked.x0, y, width: picked.x1 - picked.x0, height: 0 }
      : { x, y: picked.y0, width: 0, height: picked.y1 - picked.y0 };
  },
);
