/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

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
 * Normalizes a heatmap axis scale, rendering linear scales without a valid interval as ordinal.
 * @internal
 */
export function resolveHeatmapScale(
  scale: HeatmapSpec['xScale'] | NonNullable<HeatmapSpec['yScale']>,
  fallbackSort: Predicate,
  axis: 'x' | 'y',
): ResolvedHeatmapScale {
  switch (scale.type) {
    case ScaleType.Time:
      return scale;
    case ScaleType.Linear:
      if (!('interval' in scale)) return { type: ScaleType.Ordinal, sort: Predicate.DataIndex };
      if (isFiniteNumber(scale.interval) && scale.interval > 0) return scale;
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
