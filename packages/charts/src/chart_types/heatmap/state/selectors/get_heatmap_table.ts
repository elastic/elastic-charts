/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { extent } from 'd3-array';

import { getHeatmapScalesSelector } from './get_heatmap_scales';
import { getHeatmapSpecSelector } from './get_heatmap_spec';
import type { SmallMultiplesSeriesDomains } from '../../../../common/panel_utils';
import { getPredicateFn, Predicate } from '../../../../common/predicate';
import { ScaleType } from '../../../../scales/constants';
import type { CustomXDomain } from '../../../../specs';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { getSmallMultiplesIndexOrderSelector } from '../../../../state/selectors/get_small_multiples_index_order';
import { getAccessorValue } from '../../../../utils/accessor';
import { timeRange } from '../../../../utils/chrono/elasticsearch';
import { isFiniteNumber, isNil, isNonNullablePrimitiveValue } from '../../../../utils/common';
import type { HeatmapCellDatum } from '../../layout/viewmodel/viewmodel';
import type { Tick } from '../utils/axis';
import { getTicks } from '../utils/axis';
import { addRasterInterval, getRasterDomainFilter, isRasterScale, linearRange } from '../utils/raster';
import type { ResolvedHeatmapScale } from '../utils/scales';

/**
 * @internal
 */
export interface HeatmapTable extends SmallMultiplesSeriesDomains {
  table: Array<HeatmapCellDatum>;
  yValues: Array<string | number>;
  xValues: Array<string | number>;
  xTicks: Tick[];
  yTicks: Tick[];
  xNumericExtent: [number, number];
  yNumericExtent: [number, number];
  extent: [number, number];
}

/**
 * Extracts axis and cell values from the input data.
 * @internal
 */
export const getHeatmapTableSelector = createCustomCachedSelector(
  [getHeatmapSpecSelector, getHeatmapScalesSelector, getSettingsSpecSelector, getSmallMultiplesIndexOrderSelector],
  (spec, scales, { xDomain, locale }, smallMultiples): HeatmapTable => {
    const { data, valueAccessor, xAccessor, yAccessor, timeZone } = spec;
    const smVValues = new Set<string | number>();
    const smHValues = new Set<string | number>();
    const isInXDomain = getRasterDomainFilter(scales.x, timeZone);
    const isInYDomain = getRasterDomainFilter(scales.y, timeZone);
    const resultData = data.reduce<HeatmapTable>(
      (acc, curr, index) => {
        const x = getAccessorValue(curr, xAccessor);
        const y = getAccessorValue(curr, yAccessor);
        const value = getAccessorValue(curr, valueAccessor);

        if (!isNonNullablePrimitiveValue(x) || !isNonNullablePrimitiveValue(y)) {
          return acc;
        }
        if (!(isInXDomain?.(x) ?? true) || !(isInYDomain?.(y) ?? true)) {
          return acc;
        }
        // add a cell and update extent only if the value is finite
        if (isFiniteNumber(value)) {
          acc.extent = [Math.min(acc.extent[0], value), Math.max(acc.extent[1], value)];

          // extract small multiples aggregation values
          const smH = smallMultiples?.horizontal?.by?.(spec, curr);
          const smV = smallMultiples?.vertical?.by?.(spec, curr);

          if (!isNil(smH)) smHValues.add(smH);
          if (!isNil(smV)) smVValues.add(smV);

          acc.table.push({
            x,
            y,
            value,
            originalIndex: index,
            smVerticalAccessorValue: smV,
            smHorizontalAccessorValue: smH,
          });
        }
        // the x and y values are used for the scale domain, and we want to keep track of every element, even non-finite values
        if (!acc.xValues.includes(x)) {
          acc.xValues.push(x);
        }
        if (!acc.yValues.includes(y)) {
          acc.yValues.push(y);
        }

        return acc;
      },
      {
        table: [],
        xValues: [],
        yValues: [],
        xTicks: [],
        yTicks: [],
        smHDomain: [],
        smVDomain: [],
        extent: [+Infinity, -Infinity],
        xNumericExtent: [+Infinity, -Infinity],
        yNumericExtent: [+Infinity, -Infinity],
      },
    );
    const xAxisDomain = getAxisDomain(resultData.xValues, scales.x, timeZone, locale, xDomain);
    const yAxisDomain = getAxisDomain(resultData.yValues, scales.y, timeZone, locale);

    // sort small multiples values
    const horizontalPredicate = smallMultiples?.horizontal?.sort ?? Predicate.DataIndex;
    const smHDomain = [...smHValues].sort(getPredicateFn(horizontalPredicate, locale));

    const verticalPredicate = smallMultiples?.vertical?.sort ?? Predicate.DataIndex;
    const smVDomain = [...smVValues].sort(getPredicateFn(verticalPredicate, locale));

    return {
      ...resultData,
      xValues: xAxisDomain.values,
      xTicks: getTicks(scales.x, xAxisDomain.values),
      xNumericExtent: xAxisDomain.numericExtent,
      yValues: yAxisDomain.values,
      yTicks: getTicks(scales.y, yAxisDomain.values, isRasterScale(scales.y)),
      yNumericExtent: yAxisDomain.numericExtent,
      smHDomain,
      smVDomain,
    };
  },
);

function getAxisDomain(
  dataValues: Array<string | number>,
  scale: ResolvedHeatmapScale,
  timeZone: string,
  locale: string,
  customDomain?: CustomXDomain,
): { values: Array<string | number>; numericExtent: [number, number] } {
  if (scale.type === ScaleType.Time) {
    const [dataMin = NaN, dataMax = NaN] = extent(dataValues as number[]);
    // the last data value is the start of the last bin
    const dataEnd = isFiniteNumber(dataMax) ? addRasterInterval(scale, dataMax, timeZone) : NaN;
    const [customMin, customMax] = !Array.isArray(customDomain)
      ? [customDomain?.min ?? NaN, customDomain?.max ?? NaN]
      : [NaN, NaN];
    const [min = NaN, max = NaN] = scale.domain
      ? [scale.domain.min ?? dataMin, scale.domain.max ?? dataEnd]
      : extent([dataMin, customMin, customMax, dataEnd]);
    return {
      values:
        isFiniteNumber(min) && isFiniteNumber(max) && min < max ? timeRange(min, max, scale.interval, timeZone) : [],
      numericExtent: [min, max],
    };
  }
  if (scale.type === ScaleType.Linear) {
    const [dataMin = NaN, dataMax = NaN] = extent(dataValues.filter(isFiniteNumber));
    // the last data value is the start of the last bin
    const min = scale.domain?.min ?? dataMin;
    const max = scale.domain?.max ?? dataMax + scale.interval;
    const anchor = isFiniteNumber(dataMin) ? dataMin : 0;
    return {
      values:
        isFiniteNumber(min) && isFiniteNumber(max) && min < max ? linearRange(min, max, scale.interval, anchor) : [],
      numericExtent: [min, max],
    };
  }
  return {
    values: [...dataValues].sort(getPredicateFn(scale.sort, locale)),
    numericExtent: [+Infinity, -Infinity],
  };
}
