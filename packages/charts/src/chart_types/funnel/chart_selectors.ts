/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import {
  getFunnelSpec,
  getPickedEvent,
  getPointerCursor,
  getTooltipAnchor,
  getTooltipInfo,
  isTooltipVisible,
} from './selectors';
import type { FunnelElementEvent } from '../../specs';
import { createChartSelectorsFactory } from '../../state/chart_selectors';
import type { GlobalChartState } from '../../state/chart_state';
import { createCustomCachedSelector } from '../../state/create_selector';
import type { PointerState } from '../../state/pointer_states';
import { InitStatus } from '../../state/selectors/get_internal_is_intialized';
import { getLastClickSelector } from '../../state/selectors/get_last_click';
import { getSettingsSpecSelector } from '../../state/selectors/get_settings_spec';
import { isClicking } from '../../state/utils/is_clicking';

const isSameEvent = (a: FunnelElementEvent | null, b: FunnelElementEvent | null) =>
  a?.index === b?.index && a?.part === b?.part;

/** calls `onElementClick` with the step or dropoff under the pointer, once for each click */
const createOnElementClickCaller = () => {
  let prevClick: PointerState | null = null;
  return createCustomCachedSelector(
    [getLastClickSelector, getPickedEvent, getSettingsSpecSelector],
    (lastClick, event, { onElementClick }) => {
      if (event && onElementClick && isClicking(prevClick, lastClick)) onElementClick([event]);
      prevClick = lastClick;
    },
  );
};

/** calls `onElementOver` when the pointer gets on another step or dropoff */
const createOnElementOverCaller = () => {
  let prev: FunnelElementEvent | null = null;
  return createCustomCachedSelector([getPickedEvent, getSettingsSpecSelector], (event, { onElementOver }) => {
    if (event && onElementOver && !isSameEvent(prev, event)) onElementOver([event]);
    prev = event;
  });
};

/** calls `onElementOut` when the pointer leaves the steps */
const createOnElementOutCaller = () => {
  let prev: FunnelElementEvent | null = null;
  return createCustomCachedSelector([getPickedEvent, getSettingsSpecSelector], (event, { onElementOut }) => {
    if (prev && !event) onElementOut?.();
    prev = event;
  });
};

/** @internal */
export const chartSelectorsFactory = createChartSelectorsFactory(
  {
    isInitialized: (state: GlobalChartState) =>
      getFunnelSpec(state) ? InitStatus.Initialized : InitStatus.ChartNotInitialized,
    isChartEmpty: (state: GlobalChartState) => !getFunnelSpec(state)?.data.length,
    isTooltipVisible,
    getTooltipInfo,
    getTooltipAnchor,
    getPointerCursor,
    getChartTypeDescription: () => 'Funnel chart',
  },
  [createOnElementClickCaller, createOnElementOverCaller, createOnElementOutCaller],
);
