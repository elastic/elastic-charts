/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getPickedNode } from './get_picked_node';
import type { FunnelElementEvent } from '../../../../specs';
import type { GlobalChartState } from '../../../../state/chart_state';
import type { PointerState } from '../../../../state/pointer_states';
import { getKeyPressedSelector } from '../../../../state/selectors/get_key_pressed';
import { getLastClickSelector } from '../../../../state/selectors/get_last_click';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { isClicking } from '../../../../state/utils/is_clicking';
import type { FunnelNode } from '../../funnel/types';

const toEvent = (node: FunnelNode): FunnelElementEvent => ({ type: 'funnelElementEvent', node });

/** @internal */
export function createOnElementClickCaller(): (state: GlobalChartState) => void {
  let prevClick: PointerState | null = null;
  return (state) => {
    const lastClick = getLastClickSelector(state);
    const node = isClicking(prevClick, lastClick) ? getPickedNode(state)?.node : undefined;
    prevClick = lastClick;
    if (node) {
      getSettingsSpecSelector(state).onElementClick?.([toEvent(node)], { keyPressed: getKeyPressedSelector(state) });
    }
  };
}

/** @internal */
export function createOnElementHoverCaller(): (state: GlobalChartState) => void {
  let prevId: string | undefined;
  return (state) => {
    const node = getPickedNode(state)?.node;
    if (node?.id === prevId) return;
    prevId = node?.id;
    const { onElementOver, onElementOut } = getSettingsSpecSelector(state);
    if (node) onElementOver?.([toEvent(node)]);
    else onElementOut?.();
  };
}
