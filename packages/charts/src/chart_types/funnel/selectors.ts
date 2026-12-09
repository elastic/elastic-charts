/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { CSSProperties } from 'react';

import type { FunnelHighlight, FunnelStep, FunnelTarget } from './layout';
import { funnelLayout } from './layout';
import type { FunnelSpec } from './spec';
import { FunnelOrientation } from './spec';
import { ChartType } from '..';
import { DEFAULT_CSS_CURSOR } from '../../common/constants';
import type { AnchorPosition } from '../../components/portal/types';
import { Placement } from '../../components/portal/types';
import type { TooltipInfo } from '../../components/tooltip/types';
import type { FunnelElementEvent, TooltipValue } from '../../specs';
import { TooltipType } from '../../specs/constants';
import { SpecType } from '../../specs/spec_type'; // kept as long-winded import on separate line otherwise import circularity emerges
import { EMPTY_TOOLTIP } from '../../state/chart_selectors';
import type { GlobalChartState } from '../../state/chart_state';
import { createCustomCachedSelector } from '../../state/create_selector';
import { getActivePointerPosition } from '../../state/selectors/get_active_pointer_position';
import { getChartThemeSelector } from '../../state/selectors/get_chart_theme';
import { getResolvedBackgroundColorSelector } from '../../state/selectors/get_resolved_background_color';
import { getSettingsSpecSelector } from '../../state/selectors/get_settings_spec';
import { getTooltipSpecSelector } from '../../state/selectors/get_tooltip_spec';
import type { TooltipVisibility } from '../../state/tooltip_visibility';
import { getSpecFromStore } from '../../state/utils/get_spec_from_store';
import { withTextMeasure } from '../../utils/bbox/canvas_text_bbox_calculator';

const NO_STEPS: FunnelStep[] = [];

const getParentDimensions = (state: GlobalChartState) => state.parentDimensions;
const getLocale = (state: GlobalChartState) => getSettingsSpecSelector(state).locale;

/** @internal */
export const getFunnelSpec = (state: GlobalChartState): FunnelSpec | null =>
  getSpecFromStore<FunnelSpec, false>(state.specs, ChartType.Funnel, SpecType.Series, false);

/** @internal */
export const getFunnelSteps = createCustomCachedSelector(
  [getFunnelSpec, getChartThemeSelector, getResolvedBackgroundColorSelector, getLocale, getParentDimensions],
  (spec, theme, background, locale, size): FunnelStep[] =>
    spec && spec.data.length > 0
      ? withTextMeasure((measure) =>
          funnelLayout({
            spec,
            style: theme.funnel,
            palette: theme.colors.vizColors,
            background,
            locale,
            size,
            measure,
          }),
        )
      : NO_STEPS,
);

const getPicked = createCustomCachedSelector(
  [getFunnelSteps, getActivePointerPosition],
  (steps, pointer): { step: FunnelStep; target: FunnelTarget } | null => {
    for (const step of steps) {
      const target = step.pick(pointer);
      if (target) return { step, target };
    }
    return null;
  },
);

// one value each, so that what depends on them is kept while the pointer moves on the same element
const getPickedStep = createCustomCachedSelector([getPicked], (picked) => picked?.step ?? null);
const getPickedTarget = createCustomCachedSelector([getPicked], (picked) => picked?.target ?? null);

/** @internal */
export const getPickedEvent = createCustomCachedSelector(
  [getPickedStep, getPickedTarget],
  (step, target): FunnelElementEvent | null =>
    step && target
      ? { type: 'funnelElementEvent', index: step.index, part: target === 'dropoff' ? 'dropoff' : 'step' }
      : null,
);

/** @internal */
export const getHighlight = createCustomCachedSelector(
  [getPickedStep, getPickedTarget],
  (step, target): FunnelHighlight | null => (step && target ? { index: step.index, target } : null),
);

/** @internal */
export const getTooltipInfo = createCustomCachedSelector(
  [getFunnelSpec, getPickedStep, getPickedTarget, getChartThemeSelector],
  (spec, step, target, { funnel }): TooltipInfo => {
    if (!spec || !step) return EMPTY_TOOLTIP;
    const { labels } = spec;
    const { color, formatted } = step;
    const rows: Array<Pick<TooltipValue, 'label' | 'color' | 'value' | 'formattedValue'>> = [
      { label: step.datum.label, color, value: step.value, formattedValue: formatted.value },
      { label: labels.ofFirst, color, value: step.ofFirst, formattedValue: formatted.ofFirst },
    ];
    if (step.index > 0) {
      rows.push(
        { label: labels.ofPrevious, color, value: step.ofPrevious, formattedValue: formatted.ofPrevious },
        {
          label: labels.dropoff,
          color: funnel.dropoffColor,
          value: step.dropoff,
          formattedValue: `${formatted.dropoff} (${formatted.dropoffRatio})`,
        },
      );
    }
    return {
      header: null,
      values: rows.map((row, i) => ({
        ...row,
        // the value of the step, or the dropoff, last
        isHighlighted: target === 'dropoff' ? i === rows.length - 1 : i === 0,
        isVisible: true,
        seriesIdentifier: { specId: spec.id, key: `${spec.id}-${step.index}-${i}` },
        datum: step.datum,
      })),
    };
  },
);

/** @internal */
export const isTooltipVisible = createCustomCachedSelector(
  [getTooltipSpecSelector, getPickedStep],
  ({ type }, step): TooltipVisibility => ({
    visible: type !== TooltipType.None && step !== null,
    isExternal: false,
    displayOnly: false,
    isPinnable: false,
  }),
);

/** @internal */
export const getTooltipAnchor = createCustomCachedSelector(
  [getFunnelSpec, getPickedStep],
  (spec, step): AnchorPosition | null => {
    if (!spec || !step) return null;
    return {
      ...step.anchor,
      placement: spec.orientation === FunnelOrientation.vertical ? Placement.BottomEnd : Placement.Top,
    };
  },
);

/** @internal */
export const getPointerCursor = createCustomCachedSelector(
  [getPickedStep, getSettingsSpecSelector],
  (step, { onElementClick }): CSSProperties['cursor'] => (step && onElementClick ? 'pointer' : DEFAULT_CSS_CURSOR),
);
