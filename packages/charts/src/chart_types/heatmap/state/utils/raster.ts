/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ResolvedHeatmapScale } from './scales';
import { ScaleType } from '../../../../scales/constants';
import { addIntervalToTime, roundDateToESInterval } from '../../../../utils/chrono/elasticsearch';
import { isFiniteNumber } from '../../../../utils/common';
import type { RasterDomain, RasterLinearScale, RasterTimeScale } from '../../specs/heatmap';

/** @internal */
export type RasterScale = RasterTimeScale | RasterLinearScale;

/** @internal */
export function isRasterScale(scale: ResolvedHeatmapScale): scale is RasterScale {
  return scale.type !== ScaleType.Ordinal;
}

/** @internal */
export function addRasterInterval(scale: RasterScale, value: number, timeZone: string): number {
  return scale.type === ScaleType.Time
    ? addIntervalToTime(value, scale.interval, timeZone)
    : addLinearInterval(scale, value);
}

/** @internal */
export function addLinearInterval(scale: RasterLinearScale, value: number): number {
  return roundFloatError(value + scale.interval);
}

/**
 * @internal
 */
export function findLinearBinIndex(scale: RasterLinearScale, bins: number[], value: number): number {
  const [first] = bins;
  if (first === undefined) return -1;
  const index = roundToLinearInterval(value, first, scale.interval, 'start');
  return index >= 0 && index < bins.length ? index : -1;
}

/**
 * Replaces each linear value with its bin to drop floating point errors, e.g. 0.30000000000000004 with 0.3,
 * since the viewmodel matches cells to bins by exact value.
 * @internal
 */
export function snapLinearRasterBins<T extends { x: string | number; y: string | number }>(
  table: T[],
  scales: { x: ResolvedHeatmapScale; y: ResolvedHeatmapScale },
  xBins: Array<string | number>,
  yBins: Array<string | number>,
): T[] {
  const snap = (scale: ResolvedHeatmapScale, bins: Array<string | number>, value: string | number) => {
    if (scale.type !== ScaleType.Linear) return value;
    const [first] = bins;
    if (!isFiniteNumber(first) || !isFiniteNumber(value)) return undefined;
    return bins[roundToLinearInterval(value, first, scale.interval, 'nearest')];
  };
  return table.flatMap((cell) => {
    const x = snap(scales.x, xBins, cell.x);
    const y = snap(scales.y, yBins, cell.y);
    return x === undefined || y === undefined ? [] : [{ ...cell, x, y }];
  });
}

/** @internal */
export function hasRasterDomain(scale: ResolvedHeatmapScale): scale is RasterScale & { domain: RasterDomain } {
  return isRasterScale(scale) && !!scale.domain;
}

/**
 * Matches the bins overlapping the custom domain, the unbounded (`NaN`) sides are open.
 * @internal
 */
export function getRasterDomainFilter(
  scale: RasterScale & { domain: RasterDomain },
  timeZone: string,
): (value: string | number) => boolean {
  const { min, max } = scale.domain;
  const lower = isFiniteNumber(min) ? min : -Infinity;
  const upper = isFiniteNumber(max) ? max : Infinity;
  if (upper <= lower) return () => false;
  if (scale.type === ScaleType.Time) {
    // snapping the bound once avoids adding a calendar interval to every datum
    const timeLower = isFiniteNumber(min) ? roundDateToESInterval(min, scale.interval, 'start', timeZone) : -Infinity;
    return (value) => isFiniteNumber(value) && value >= timeLower && value < upper;
  }
  return (value) => isFiniteNumber(value) && addRasterInterval(scale, value, timeZone) > lower && value < upper;
}

/**
 * Generates the bins `anchor + k * interval` overlapping `[min, max)`.
 * @internal
 */
export function linearRange(min: number, max: number, interval: number, anchor: number): number[] {
  const first = roundToLinearInterval(min, anchor, interval, 'start');
  const end = roundToLinearInterval(max, anchor, interval, 'end');
  return Array.from({ length: Math.max(end - first, 0) }, (_, i) => roundFloatError(anchor + (first + i) * interval));
}

const BIN_EDGE_TOLERANCE = 1e-9;

/** Returns the number of intervals from origin to the snapped edge of the value's interval */
function roundToLinearInterval(
  value: number,
  origin: number,
  interval: number,
  snapTo: 'start' | 'end' | 'nearest',
): number {
  const offset = (value - origin) / interval;
  if (snapTo === 'nearest') return Math.round(offset);
  return snapTo === 'start' ? Math.floor(offset + BIN_EDGE_TOLERANCE) : Math.ceil(offset - BIN_EDGE_TOLERANCE);
}

/** keeps the bin values readable, avoiding floating point errors, e.g. 0.1 + 2 * 0.1 = 0.30000000000000004 */
function roundFloatError(value: number): number {
  return Number(value.toPrecision(15));
}
