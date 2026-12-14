/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ComponentProps } from 'react';

import { X_SCALE_DEFAULT, Y_SCALE_DEFAULT } from './scale_defaults';
import { ChartType } from '../..';
import type { Color } from '../../../common/colors';
import type { SmallMultiplesDatum } from '../../../common/panel_utils';
import { Predicate } from '../../../common/predicate';
import type { ScaleType } from '../../../scales/constants';
import type { BaseDatum } from '../../../specs';
import type { Spec } from '../../../specs/spec_type';
import { SpecType } from '../../../specs/spec_type'; // kept as long-winded import on separate line otherwise import circularity emerges
import type { SFProps } from '../../../state/spec_factory';
import { buildSFProps, useSpecFactory } from '../../../state/spec_factory';
import type { Accessor, AccessorFn } from '../../../utils/accessor';
import type { ESCalendarInterval, ESFixedInterval } from '../../../utils/chrono/elasticsearch';
import type { Datum, LabelAccessor, ValueFormatter } from '../../../utils/common';
import { stripUndefined } from '../../../utils/common';
import type { DomainRange } from '../../xy_chart/utils/specs';
import type { Cell } from '../layout/types/viewmodel_types';

/** @public */
export type HeatmapScaleType =
  | typeof ScaleType.Linear
  | typeof ScaleType.Quantile
  | typeof ScaleType.Quantize
  | typeof ScaleType.Threshold;

/** @alpha */
export type ColorBand = {
  start: number;
  end: number;
  color: Color;
  label?: string;
};

/** @alpha */
export interface HeatmapBandsColorScale {
  type: 'bands';
  bands: Array<ColorBand>;
  /** called on ColorBands without a provided label */
  labelFormatter?: (start: number, end: number) => string;
}

/** @public */
export type HeatmapBrushEvent = HeatmapHighlightedData & {
  cells: Cell[];
};
/** @public */
export interface TimeScale {
  type: typeof ScaleType.Time;
}

/**
 * Raster domain to be rendered, will match the bins overlapping `[min, max)`, this means a bound
 * inside a bin keeps the whole bin, data outside is excluded. Missing bins are inferred from the data.
 * `min: NaN` or `max: NaN` can be used for either or both extrema, when unbounded.
 * @public
 */
export type RasterDomain = Pick<DomainRange, 'min' | 'max'>;

/** @public */
export interface RasterTimeScale extends TimeScale {
  interval: ESCalendarInterval | ESFixedInterval;
  domain?: RasterDomain;
}

/**
 * Without an `interval`, values are rendered as ordinal bands preserving the data order.
 * Use {@link RasterLinearScale} for numeric bins.
 * @public
 */
export interface LinearScale {
  type: typeof ScaleType.Linear;
}

/**
 * A numeric scale of uniform bins, e.g. the buckets of a histogram aggregation.
 * The data values are expected to be the start of their bin.
 * @public
 */
export interface RasterLinearScale extends LinearScale {
  interval: number;
  domain?: RasterDomain;
}

/** @public */
export interface OrdinalScale {
  type: typeof ScaleType.Ordinal;
  /**
   * The order of the categories. `Predicate.DataIndex` preserves the data order.
   * Falls back to the axis sort predicate of the spec.
   */
  sort?: Predicate;
}

/**
 * The selected values of each axis. On raster axes, `[start, end]` selects the bins in `[start, end)`
 * and a single value selects its bin. On ordinal axes, the array lists the selected values.
 * @public
 */
export interface HeatmapHighlightedData extends SmallMultiplesDatum {
  x: Array<string | number>;
  y: Array<string | number>;
}

/** @alpha */
export interface HeatmapSpec<D extends BaseDatum = Datum> extends Spec {
  specType: typeof SpecType.Series;
  chartType: typeof ChartType.Heatmap;
  data: D[];
  colorScale: HeatmapBandsColorScale;
  xAccessor: Accessor<D> | AccessorFn<D>;
  yAccessor: Accessor<D> | AccessorFn<D>;
  valueAccessor: Accessor<never> | AccessorFn;
  valueFormatter: ValueFormatter;
  /** @deprecated use `xScale.sort` instead */
  xSortPredicate: Predicate;
  /** @deprecated use `yScale.sort` instead */
  ySortPredicate: Predicate;
  xScale: RasterTimeScale | RasterLinearScale | OrdinalScale | LinearScale;
  /**
   * @defaultValue `{ type: ScaleType.Ordinal }`
   */
  yScale?: RasterLinearScale | OrdinalScale;
  highlightedData?: HeatmapHighlightedData;
  name?: string;
  timeZone: string;
  xAxisTitle: string;
  xAxisLabelName: string;
  xAxisLabelFormatter: LabelAccessor<string | number>;
  /**
   * Shows all the X axis labels, also the overlapping ones.
   * When `false`, labels are rendered at a regular interval to avoid overlaps.
   * Rotated labels first get a higher rotation, and are thinned only if they still collide.
   * Not applied to raster scales: horizontal raster labels are thinned when they overlap,
   * rotated raster labels only get a higher rotation.
   * @defaultValue true
   */
  xAxisShowOverlappingLabels: boolean;
  yAxisTitle: string;
  yAxisLabelName: string;
  yAxisLabelFormatter: LabelAccessor<string | number>;
  /**
   * Shows all the Y axis labels, also the overlapping ones.
   * When `false`, labels are rendered at a regular interval to avoid overlaps.
   * @defaultValue true
   */
  yAxisShowOverlappingLabels: boolean;
}

/** @public */
export const heatmapBuildProps = buildSFProps<HeatmapSpec>()(
  {
    chartType: ChartType.Heatmap,
    specType: SpecType.Series,
  },
  {
    data: [],
    valueAccessor: ({ value }) => value,
    xScale: X_SCALE_DEFAULT,
    yScale: Y_SCALE_DEFAULT,
    valueFormatter: (value) => `${value}`,
    xSortPredicate: Predicate.AlphaAsc,
    ySortPredicate: Predicate.AlphaAsc,
    // TODO: make accessors required
    xAccessor: (d) => d?.x,
    yAccessor: (d) => d?.y,
    timeZone: 'UTC',
    xAxisTitle: '',
    yAxisTitle: '',
    xAxisLabelName: 'X Value',
    xAxisLabelFormatter: String,
    xAxisShowOverlappingLabels: true,
    yAxisLabelName: 'Y Value',
    yAxisLabelFormatter: String,
    yAxisShowOverlappingLabels: true,
  },
);

/**
 * Adds heatmap spec to chart specs
 * @alpha
 */
export const Heatmap = function <D extends BaseDatum = Datum>(
  props: SFProps<
    HeatmapSpec<D>,
    keyof (typeof heatmapBuildProps)['overrides'],
    keyof (typeof heatmapBuildProps)['defaults'],
    keyof (typeof heatmapBuildProps)['optionals'],
    keyof (typeof heatmapBuildProps)['requires']
  >,
) {
  const { defaults, overrides } = heatmapBuildProps;
  useSpecFactory<HeatmapSpec<D>>({ ...defaults, ...stripUndefined(props), ...overrides });
  return null;
};

/** @public */
export type HeatmapProps = ComponentProps<typeof Heatmap>;
