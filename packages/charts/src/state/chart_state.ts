/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ActionReducerMapBuilder } from '@reduxjs/toolkit';
import { configureStore, createSlice } from '@reduxjs/toolkit';

import { onChartRendered } from './actions/chart';
import {
  updateParentDimensions,
  updateChartTitles,
  updateDevicePixelRatio,
  updateRenderer,
} from './actions/chart_settings';
import { clearTemporaryColors, setTemporaryColor, setPersistedColor } from './actions/colors';
import { onExternalPointerEvent } from './actions/events';
import { upsertSpec, upsertSpecs, removeSpec, specParsed, specUnmounted } from './actions/specs';
import { onComputedZIndex } from './actions/z_index';
import type { ChartSliceState } from './chart_slice_state';
import { chartTypeFromSpecs } from './chart_type_from_specs';
import { getInitialState } from './get_initial_state';
import {
  handleKeyActions,
  handleMouseActions,
  handleLegendActions,
  handleDOMElementActions,
  handleTooltipActions,
} from './reducers/interactions';
import { getInitialPointerState } from './utils/get_initial_pointer_state';
import { getInitialTooltipState } from './utils/get_initial_tooltip_state';
import type { Color } from '../common/colors';
import type { RendererType } from '../renderers/painter';
import { DEFAULT_SETTINGS_SPEC } from '../specs/default_settings_spec';
import type { Spec } from '../specs/spec_type';
import { deepEqual } from '../utils/fast_deep_equal';

/**
 * What a connected component gets when it is given no action creators: the dispatch of the store of its chart
 * @internal
 */
export interface DispatchProps {
  dispatch: ChartDispatch;
}

export type { TooltipInteractionState } from './interactions_state';
export type { TooltipVisibility } from './tooltip_visibility';

/**
 * Immer auto-freezes produced state, including every row in `spec.data`.
 * A frozen array short-circuits that walk so upserting large series stays O(1)
 * in the freezer, not O(rows). In-place mutation of `data` already cannot
 * update the chart (React only sees a new array reference).
 */
function skipImmerWalkOfSpecData(spec: Spec) {
  if (!('data' in spec)) {
    return;
  }
  const { data } = spec;
  if (Array.isArray(data) && !Object.isFrozen(data)) {
    Object.freeze(data);
  }
}

const handleChartActions = (builder: ActionReducerMapBuilder<ChartSliceState>) => {
  builder.addCase(onChartRendered, (state) => {
    const chartRenderedCount = state.chartRendered ? state.chartRenderedCount : state.chartRenderedCount + 1;
    state.chartRendered = true;
    state.chartRenderedCount = chartRenderedCount;
  });
};

const handleChartSettingsActions = (builder: ActionReducerMapBuilder<ChartSliceState>) => {
  builder
    .addCase(updateParentDimensions, (state, action) => {
      if (deepEqual(action.payload, state.parentDimensions)) {
        return;
      }
      state.interactions.prevDrilldown = state.interactions.drilldown;
      state.interactions.tooltip = getInitialTooltipState();
      state.interactions.pointer.pinned = null;
      state.parentDimensions = action.payload;
      state.chartRendered = false;
    })
    .addCase(updateChartTitles, (state, action) => {
      state.title = action.payload.title;
      state.description = action.payload.description;
    })
    .addCase(updateDevicePixelRatio, (state, action) => {
      state.devicePixelRatio = action.payload;
    })
    .addCase(updateRenderer, (state, action) => {
      state.renderer = action.payload;
    });
};

const handleColorsActions = (builder: ActionReducerMapBuilder<ChartSliceState>) => {
  builder
    .addCase(clearTemporaryColors, (state) => {
      state.colors.temporary = {};
    })
    .addCase(setTemporaryColor, (state, action) => {
      state.colors.temporary = {
        ...state.colors.temporary,
        ...action.payload.keys.reduce<Record<string, Color | null>>((acc, curr) => {
          acc[curr] = action.payload.color;
          return acc;
        }, {}),
      };
    })
    .addCase(setPersistedColor, (state, action) => {
      state.colors.persisted = action.payload.keys.reduce<Record<string, Color>>((acc, curr) => {
        if (action.payload.color) {
          acc[curr] = action.payload.color;
        } else {
          delete acc[curr];
        }
        return acc;
      }, state.colors.persisted);
    });
};

const handleSpecsActions = (builder: ActionReducerMapBuilder<ChartSliceState>) => {
  builder
    .addCase(upsertSpec, (state, action) => {
      skipImmerWalkOfSpecData(action.payload);
      if (state.specParsing) {
        state.specs[action.payload.id] = action.payload;
      } else {
        state.specs = { [DEFAULT_SETTINGS_SPEC.id]: DEFAULT_SETTINGS_SPEC, [action.payload.id]: action.payload };
      }

      state.specsInitialized = false;
      state.chartRendered = false;
      state.specParsing = true;
    })
    .addCase(upsertSpecs, (state, action) => {
      const specs = { ...(state.specParsing ? state.specs : { [DEFAULT_SETTINGS_SPEC.id]: DEFAULT_SETTINGS_SPEC }) };
      for (const spec of action.payload) {
        skipImmerWalkOfSpecData(spec);
        // Define an own property even for IDs such as "__proto__".
        Object.defineProperty(specs, spec.id, { value: spec, enumerable: true, writable: true, configurable: true });
      }
      state.specs = specs;
      state.specsInitialized = false;
      state.chartRendered = false;
      state.specParsing = true;
    })
    .addCase(removeSpec, (state, action) => {
      const { [action.payload]: specToRemove, ...rest } = state.specs;
      state.specsInitialized = false;
      state.chartRendered = false;
      state.specParsing = false;
      state.specs = rest;
    })
    .addCase(specParsed, (state) => {
      state.specsInitialized = true;
      state.specParsing = false;

      const newChartType = chartTypeFromSpecs(state.specs);
      if (state.chartType === newChartType) return;
      state.chartType = newChartType;
    })
    .addCase(specUnmounted, (state) => {
      state.specsInitialized = false;
      state.chartRendered = false;
    });
};

const handleZIndexActions = (builder: ActionReducerMapBuilder<ChartSliceState>) => {
  builder.addCase(onComputedZIndex, (state, action) => {
    state.zIndex = action.payload;
  });
};

const handleEventsActions = (builder: ActionReducerMapBuilder<ChartSliceState>) => {
  builder.addCase(onExternalPointerEvent, (state, action) => {
    // discard events from self if any
    if (action.payload.chartId === state.chartId) {
      state.externalEvents.pointer = null;
      return;
    }

    state.externalEvents.pointer = action.payload;

    // clear pinned states when syncing external cursors
    state.interactions.pointer = getInitialPointerState();
    state.interactions.tooltip = getInitialTooltipState();
  });
};

const createChartSlice = (initialState: ChartSliceState) =>
  createSlice({
    name: 'chart',
    initialState,
    reducers: {},
    extraReducers: (builder) => {
      handleChartActions(builder);
      handleChartSettingsActions(builder);
      handleColorsActions(builder);
      handleEventsActions(builder);
      handleSpecsActions(builder);
      handleZIndexActions(builder);

      // interactions
      handleKeyActions(builder);
      handleMouseActions(builder);
      handleLegendActions(builder);
      handleDOMElementActions(builder);
      handleTooltipActions(builder);
    },
  });

/** @internal */
export const createChartStore = (chartId: string, title?: string, description?: string, renderer?: RendererType) => {
  const initialState = getInitialState(chartId, title, description, renderer);
  const chartSlice = createChartSlice(initialState);
  return configureStore({
    reducer: chartSlice.reducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        // TODO https://github.com/elastic/elastic-charts/issues/2078
        serializableCheck: false,
        // Specs hold raw series arrays; walking them after every dispatch dominates large-chart updates.
        immutableCheck: false,
      }),
    devTools:
      typeof process === 'object' && process !== null && process.env && process.env.ELASTIC_CHARTS_DEV_MODE
        ? {
            name: `@elastic/charts - ${chartId}`,
          }
        : undefined,
  });
};

/**
 * Infer the `GlobalChartState` from the store itself
 * @internal
 */
export type GlobalChartState = ReturnType<ReturnType<typeof createChartStore>['getState']>;

type ChartDispatch = ReturnType<typeof createChartStore>['dispatch'];
