/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ColorOverrides } from './color_overrides';
import type { InteractionsState } from './interactions_state';
import type { ChartType } from '../chart_types';
import type { RendererType } from '../renderers/painter';
import type { PointerEvent } from '../specs';
import type { SpecList } from '../specs/spec_type'; // kept as long-winded import on separate line otherwise import circularity emerges
import type { Dimensions } from '../utils/dimensions';

interface ExternalEventsState {
  pointer: PointerEvent | null;
}

type ChartId = string;

/** @internal */
export interface ChartSliceState {
  /**
   * the ID the chart was given, which several charts on a page may share
   */
  chartId: ChartId;
  /**
   * Tells this chart instance from every other, even one with the same chart ID. The selectors keep their
   * memos under it weakly, which requires a type `object`: the memos go once no state of the chart is left.
   */
  uniqueChartKey: object;
  /**
   * Chart title
   */
  title?: string;
  /**
   * Chart description
   */
  description?: string;
  /**
   * The Z-Index of the chart component
   */
  zIndex: number;
  /**
   * true when all all the specs are parsed ad stored into the specs object
   */
  specsInitialized: boolean;
  specParsing: boolean;
  /**
   * true if the chart is rendered on dom
   */
  chartRendered: boolean;
  /**
   * incremental count of the chart rendering
   */
  chartRenderedCount: number;
  /**
   * the map of parsed specs
   */
  specs: SpecList;
  /**
   * the chart type depending on the used specs
   */
  chartType: ChartType | null;
  /**
   * the dimensions of the parent container, including the legend
   */
  parentDimensions: Dimensions;
  /**
   * the current device pixel ratio, updated when the browser zoom level changes
   */
  devicePixelRatio: number;
  /**
   * the color space of the canvas stage: that of the display the window is on, updated when the window
   * moves to another display
   */
  canvasColorSpace: PredefinedColorSpace;
  /**
   * the drawing backend of the chart stage
   */
  renderer: RendererType;
  /**
   * the state of the interactions
   */
  interactions: InteractionsState;
  /**
   * external event state
   */
  externalEvents: ExternalEventsState;
  /**
   * Color map used to persist color picker changes
   */
  colors: ColorOverrides;
}
