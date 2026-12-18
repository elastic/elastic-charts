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
    if (orientation === LayoutDirection.Horizontal) {
      const x0 = Math.min(picked.x0, x);
      const x1 = Math.max(picked.x1, x);
      return { x: x0, y, width: x1 - x0, height: 0 };
    }
    const y0 = Math.min(picked.y0, y);
    const y1 = Math.max(picked.y1, y);
    return { x, y: y0, width: 0, height: y1 - y0 };
  },
);
