/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { extent } from 'd3-array';

import type { RasterScale } from './raster';
import { Predicate } from '../../../../common/predicate';
import { ScaleType } from '../../../../scales/constants';
import { isFiniteNumber } from '../../../../utils/common';
import { Logger } from '../../../../utils/logger';
import type { HeatmapSpec, OrdinalScale } from '../../specs/heatmap';

/** @internal */
export type ResolvedOrdinalScale = Required<OrdinalScale>;

/** @internal */
export type ResolvedHeatmapScale = RasterScale | ResolvedOrdinalScale;

/**
 * Above this number of bins a linear scale is rendered as ordinal, as filling every bin would freeze the page.
 * https://github.com/elastic/elastic-charts/issues/2987 is the correct solution, but for now, this is a guardrail for extreme cases to avoid freezing the page.
 * @internal
 */
export const MAX_LINEAR_BINS = 10_000;

/**
 * Normalizes a heatmap axis scale, rendering linear scales without a valid interval,
 * or generating more than {@link MAX_LINEAR_BINS} bins, as ordinal.
 * @internal
 */
export function resolveHeatmapScale(
  scale: HeatmapSpec['xScale'] | NonNullable<HeatmapSpec['yScale']>,
  fallbackSort: Predicate,
  axis: 'x' | 'y',
  values: Array<string | number>,
): ResolvedHeatmapScale {
  switch (scale.type) {
    case ScaleType.Time:
      return scale;
    case ScaleType.Linear:
      if (!('interval' in scale)) return { type: ScaleType.Ordinal, sort: Predicate.DataIndex };
      if (isFiniteNumber(scale.interval) && scale.interval > 0) {
        const [dataMin = NaN, dataMax = NaN] = extent(values.filter(isFiniteNumber));
        const min = scale.domain?.min ?? dataMin;
        const max = scale.domain?.max ?? dataMax + scale.interval;

        if (!((max - min) / scale.interval > MAX_LINEAR_BINS)) return scale;

        Logger.warn(
          `Heatmap linear ${axis} scale interval ${scale.interval} generates more than ${MAX_LINEAR_BINS} bins. ` +
            'Falling back to an ordinal scale, the bins without data are collapsed.',
        );

        // keeps the values sorted
        return { type: ScaleType.Ordinal, sort: axis === 'x' ? Predicate.NumAsc : Predicate.NumDesc };
      }
      Logger.warn(
        `Heatmap linear ${axis} scale interval must be a finite number greater than 0. ` +
          `Received ${String(scale.interval)}. Falling back to an ordinal scale.`,
      );
      return { type: ScaleType.Ordinal, sort: Predicate.DataIndex };
    case ScaleType.Ordinal:
    default:
      return { type: ScaleType.Ordinal, sort: scale.sort ?? fallbackSort };
  }
}
