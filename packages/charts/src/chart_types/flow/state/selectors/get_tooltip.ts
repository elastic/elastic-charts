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
import type { TooltipTableColumn } from '../../../../components/tooltip/components/types';
import type { TooltipInfo } from '../../../../components/tooltip/types';
import { TooltipType } from '../../../../specs/constants';
import { EMPTY_TOOLTIP } from '../../../../state/chart_selectors';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getActivePointerPosition } from '../../../../state/selectors/get_active_pointer_position';
import { getTooltipSpecSelector } from '../../../../state/selectors/get_tooltip_spec';
import type { TooltipVisibility } from '../../../../state/tooltip_visibility';
import { LayoutDirection, mergePartial } from '../../../../utils/common';
import { DEFAULT_FUNNEL_LABELS, formatPercentage } from '../../funnel/format';

const MISSING = '—';

const formatRatio = (ratio: number | undefined): string =>
  ratio !== undefined && Number.isFinite(ratio) ? formatPercentage(ratio) : MISSING;

/** @internal */
export const getTooltipInfo = createCustomCachedSelector(
  [getPickedNode, getGraph, getFunnelSpec, getNodeStyles],
  (picked, { nodes }, spec, nodeStyles): TooltipInfo => {
    if (!picked || !spec) return EMPTY_TOOLTIP;
    const { id, depth, label } = picked.node;
    const labels = mergePartial(DEFAULT_FUNNEL_LABELS, spec.labels);
    const stepNodes = nodes.filter((node) => node.depth === depth);
    const byId = new Map(stepNodes.map((node) => [node.id, node]));
    const columns: TooltipTableColumn[] = [
      { id: 'color', type: 'color' },
      {
        id: 'label',
        type: 'text',
        header: labels.status,
        truncate: true,
        style: { textAlign: 'left' },
        cell: ({ label: name }) => name,
      },
      {
        id: 'value',
        type: 'number',
        header: labels.value,
        style: { textAlign: 'right' },
        cell: ({ formattedValue }) => formattedValue,
      },
      {
        id: 'prev',
        type: 'number',
        header: labels.prev,
        hidden: depth < 1,
        style: { textAlign: 'right' },
        cell: ({ seriesIdentifier }) => formatRatio(byId.get(seriesIdentifier.key)?.percentage.prev),
      },
      {
        id: 'first',
        type: 'number',
        header: labels.first,
        hidden: depth < 2,
        style: { textAlign: 'right' },
        cell: ({ seriesIdentifier }) => formatRatio(byId.get(seriesIdentifier.key)?.percentage.first),
      },
    ];
    return {
      header: { value: label, formattedValue: label },
      columns,
      values: stepNodes.map((node) => ({
        label: labels[node.status],
        color: styleOf(nodeStyles, node.id).fill,
        value: node.value,
        formattedValue: spec.valueFormatter(node.value),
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
