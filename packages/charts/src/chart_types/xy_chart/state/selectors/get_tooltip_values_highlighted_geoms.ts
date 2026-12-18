/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ComponentType } from 'react';

import { getComputedScalesSelector } from './get_computed_scales';
import type { CursorGeometries } from './get_elements_at_cursor_pos';
import { getCursorGeometriesSelector } from './get_elements_at_cursor_pos';
import { getOrientedProjectedPointerPositionSelector } from './get_oriented_projected_pointer_position';
import { getProjectedPointerPositionSelector } from './get_projected_pointer_position';
import { getSiDataSeriesMapSelector } from './get_si_dataseries_map';
import { getSeriesSpecsSelector, getAxisSpecsSelector } from './get_specs';
import { hasSingleSeriesSelector } from './has_single_series';
import type { CustomSeriesTooltipProps, SeriesTooltipInfo, TooltipInfo } from '../../../../components/tooltip/types';
import type { PointerEvent, TooltipValue, SettingsSpec, TooltipSpec } from '../../../../specs';
import { isPointerOutEvent, isFollowTooltipType, getTooltipType } from '../../../../specs';
import { TooltipType } from '../../../../specs/constants';
import type { GlobalChartState } from '../../../../state/chart_state';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getChartRotationSelector } from '../../../../state/selectors/get_chart_rotation';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { getTooltipInteractionState } from '../../../../state/selectors/get_tooltip_interaction_state';
import { getTooltipSpecSelector } from '../../../../state/selectors/get_tooltip_spec';
import type { PointerValue } from '../../../../state/types';
import type { Rotation } from '../../../../utils/common';
import { isNil } from '../../../../utils/common';
import { isValidPointerOverEvent } from '../../../../utils/events';
import { isPointGeometry, type IndexedGeometry, type PointGeometry } from '../../../../utils/geometry';
import type { Point } from '../../../../utils/point';
import type { SeriesCompareFn } from '../../../../utils/series_sort';
import { isLineAreaPointWithinPanel, isPointOnGeometry } from '../../rendering/utils';
import { formatTooltipHeader, formatTooltipValue } from '../../tooltip/tooltip';
import { defaultXYLegendSeriesSort } from '../../utils/default_series_sort_fn';
import type { DataSeries } from '../../utils/series';
import { isBandedSpec } from '../../utils/series';
import type { BasicSeriesSpec, AxisSpec } from '../../utils/specs';
import { isBubbleSeriesSpec, SeriesType } from '../../utils/specs';
import { getAxesSpecForSpecId, getSpecDomainGroupId, getSpecsById } from '../utils/spec';
import type { ComputedScales } from '../utils/types';

const EMPTY_VALUES = Object.freeze({
  tooltip: {
    header: null,
    values: [],
  },
  highlightedGeometries: [],
  highlightedPoints: [],
});

/** @internal */
export interface TooltipAndHighlightedGeoms {
  tooltip: TooltipInfo;
  highlightedGeometries: IndexedGeometry[];
  highlightedPoints: PointGeometry[];
}

const getExternalPointerEventStateSelector = (state: GlobalChartState) => state.externalEvents.pointer;

/** @internal */
export const getTooltipInfoAndGeomsSelector = createCustomCachedSelector(
  [
    getSeriesSpecsSelector,
    getAxisSpecsSelector,
    getSettingsSpecSelector,
    getProjectedPointerPositionSelector,
    getOrientedProjectedPointerPositionSelector,
    getChartRotationSelector,
    hasSingleSeriesSelector,
    getComputedScalesSelector,
    getCursorGeometriesSelector,
    getSiDataSeriesMapSelector,
    getExternalPointerEventStateSelector,
    getTooltipSpecSelector,
  ],
  getTooltipAndHighlightFromValue,
);

function getTooltipAndHighlightFromValue(
  seriesSpecs: BasicSeriesSpec[],
  axesSpecs: AxisSpec[],
  settings: SettingsSpec,
  projectedPointerPosition: Point,
  orientedProjectedPointerPosition: Point,
  chartRotation: Rotation,
  hasSingleSeries: boolean,
  scales: ComputedScales,
  { elements: matchingGeoms, snappedX }: CursorGeometries,
  seriesIdentifierDataSeriesMap: Record<string, DataSeries>,
  externalPointerEvent: PointerEvent | null,
  tooltip: TooltipSpec,
): TooltipAndHighlightedGeoms {
  if (!scales.xScale || !scales.yScales) {
    return EMPTY_VALUES;
  }

  let { x, y } = orientedProjectedPointerPosition;
  let tooltipType = getTooltipType(tooltip, settings);
  if (isValidPointerOverEvent(scales.xScale, externalPointerEvent)) {
    tooltipType = getTooltipType(tooltip, settings, true);
    if (isNil(externalPointerEvent.x)) {
      return EMPTY_VALUES;
    }
    const scaledX = scales.xScale.pureScale(externalPointerEvent.x);

    if (Number.isNaN(scaledX)) {
      return EMPTY_VALUES;
    }

    x = scaledX;
    y = 0;
  } else if (projectedPointerPosition.x === -1 || projectedPointerPosition.y === -1) {
    return EMPTY_VALUES;
  }

  if (tooltipType === TooltipType.None && !externalPointerEvent) {
    return EMPTY_VALUES;
  }

  if (matchingGeoms.length === 0) {
    return EMPTY_VALUES;
  }

  const legendSeriesSortFn: SeriesCompareFn = (a, b) => {
    const aDs = seriesIdentifierDataSeriesMap[a.key];
    const bDs = seriesIdentifierDataSeriesMap[b.key];
    return defaultXYLegendSeriesSort(aDs, bDs);
  };

  // build the tooltip value list
  let header: PointerValue | null = null;
  let isBubbleHeader = false;
  const highlightedGeometries: IndexedGeometry[] = [];
  const highlightedPoints: PointGeometry[] = [];
  const seriesTooltips = new Map<IndexedGeometry, SeriesTooltipInfo>();
  const xValues = new Set<any>();
  const hideNullValues = !tooltip.showNullValues;
  const values = matchingGeoms
    .slice()
    .sort((a, b) => {
      // pre-sort matchingGeoms to group by series and sortingOrder then y value to prevent flipping
      const seriesSort = legendSeriesSortFn(a.seriesIdentifier, b.seriesIdentifier);
      if (seriesSort !== 0) return seriesSort;
      // Within same series, sort by y value (for stability)
      return b.value.y - a.value.y;
    })
    .reduce<TooltipValue[]>((acc, indexedGeometry) => {
      if (hideNullValues && indexedGeometry.value.y === null) {
        return acc;
      }
      const {
        seriesIdentifier: { specId },
      } = indexedGeometry;
      const spec = getSpecsById<BasicSeriesSpec>(seriesSpecs, specId);

      // safe guard check
      if (!spec) {
        return acc;
      }
      const { xAxis, yAxis } = getAxesSpecForSpecId(axesSpecs, spec.groupId, chartRotation);

      // yScales is ensured by the enclosing if
      const yScale = scales.yScales.get(getSpecDomainGroupId(spec));
      if (!yScale) {
        return acc;
      }

      // highlight all geometries if pointer is on them and all the line/area points of the hovered bucket (avoid checking if using external pointer event)
      const shouldCheckHighlighting = !externalPointerEvent || isPointerOutEvent(externalPointerEvent);
      let isTooltipHighlighted = false;

      if (shouldCheckHighlighting) {
        const isGeometryHovered = isPointOnGeometry(x, y, indexedGeometry, settings.pointBuffer);
        const isLineAreaPoint = isLineAreaPointWithinPanel(spec, indexedGeometry);

        if (isGeometryHovered) {
          isTooltipHighlighted = true;
          highlightedGeometries.push(indexedGeometry);
        }
        if (isLineAreaPoint) {
          // Geometry is area/line point -> bucket highlight
          highlightedPoints.push(indexedGeometry as PointGeometry);
        }
      }

      // format the tooltip values
      const formattedTooltip = formatTooltipValue(
        indexedGeometry,
        spec,
        isTooltipHighlighted,
        hasSingleSeries,
        isBandedSpec(spec),
        yAxis,
      );

      if (isTooltipHighlighted && spec.customTooltip) {
        seriesTooltips.set(indexedGeometry, {
          // safe: TooltipInfo types its values with the generic SeriesIdentifier, but they are all built from XY geometries
          component: spec.customTooltip as ComponentType<CustomSeriesTooltipProps>,
          hoveredValue: formattedTooltip,
        });
      }

      // format only one time the x value, which is the x the pointer snapped to: the bubbles next to other series are
      // found by their position and are at an x of their own
      const isBubble = isBubbleSeriesSpec(spec);
      if (!header || (isBubbleHeader && !isBubble)) {
        isBubbleHeader = isBubble;
        // if we have a tooltipHeaderFormatter, then don't pass in the xAxis as the user will define a formatter
        const formatterAxis = tooltip.headerFormatter ? undefined : xAxis;
        header = formatTooltipHeader(snappedX ?? indexedGeometry.value.x, spec, formatterAxis);
      }

      xValues.add(indexedGeometry.value.x);

      acc.push(formattedTooltip);
      return acc;
    }, []);

  if (snappedX === null && isBubbleHeader && values.length > 1 && xValues.size === values.length) {
    // TODO: remove after tooltip redesign
    header = null;
  }

  const tooltipSortFn = tooltip.sort ?? settings.legendSort ?? legendSeriesSortFn;
  const sortedTooltipValues = values.sort((a, b) => {
    return tooltipSortFn(a.seriesIdentifier, b.seriesIdentifier);
  });

  const topHighlightedGeometries = topPoints(highlightedGeometries, seriesIdentifierDataSeriesMap, true);
  // picked from the geometries onElementClick receives, as topPoints can drop an overlapped series
  const seriesTooltipGeometry = topHighlightedGeometries.find((geom) => seriesTooltips.has(geom));
  const seriesTooltip = seriesTooltipGeometry && seriesTooltips.get(seriesTooltipGeometry);

  return {
    tooltip: {
      header,
      values: sortedTooltipValues,
      ...(seriesTooltip && { seriesTooltip }),
    },
    // a series tooltip shows a single value, so no other value is highlighted or clicked
    highlightedGeometries: seriesTooltipGeometry ? [seriesTooltipGeometry] : topHighlightedGeometries,
    highlightedPoints: seriesTooltipGeometry
      ? highlightedPoints.filter((point) => point === seriesTooltipGeometry)
      : highlightedPoints,
  };
}

/** @internal */
export const getHighlightedTooltipTooltipValuesSelector = createCustomCachedSelector(
  [getTooltipInteractionState, getTooltipInfoAndGeomsSelector, getTooltipSpecSelector, getSettingsSpecSelector],
  ({ pinned }, values, tooltip, settings): TooltipAndHighlightedGeoms => {
    const tooltipType = getTooltipType(tooltip, settings);
    const highlightedValues = values.tooltip.values.filter((v) => v.isHighlighted);
    const hasTooltipContent = values.tooltip.values.length > tooltip.maxTooltipItems && highlightedValues.length > 0;

    if (!pinned && !tooltip.customTooltip && (isFollowTooltipType(tooltipType) || hasTooltipContent)) {
      return {
        ...values,
        tooltip: {
          ...values.tooltip,
          values: highlightedValues,
        },
      };
    }
    return values;
  },
);

/** @internal */
export const getTooltipInfoSelector = createCustomCachedSelector(
  [getHighlightedTooltipTooltipValuesSelector],
  ({ tooltip }): TooltipInfo => tooltip,
);

/** @internal */
export const getHighlightedGeomsSelector = createCustomCachedSelector(
  [getHighlightedTooltipTooltipValuesSelector],
  ({ highlightedGeometries }): IndexedGeometry[] => highlightedGeometries,
);

// Overlapping line and area points use the highest series sorting order. Bubble callbacks
// retain every hit datum, while the highlighter needs only the top marker at each position.
function topPoints(geometries: IndexedGeometry[], series: Record<string, DataSeries>, keepBubbleData: boolean) {
  if (geometries.length < 2) return geometries;
  const result: IndexedGeometry[] = [];
  const pointIndices = new Map<string, number>();
  for (const geom of geometries) {
    if (!isPointGeometry(geom) || (keepBubbleData && geom.seriesType === SeriesType.Bubble)) {
      result.push(geom);
      continue;
    }
    const key = `${geom.x + geom.transform.x}_${geom.y + geom.transform.y}_${geom.radius}`;
    const index = pointIndices.get(key);
    if (index === undefined) {
      pointIndices.set(key, result.length);
      result.push(geom);
    } else {
      const current = series[geom.seriesIdentifier.key];
      const previous = series[result[index]!.seriesIdentifier.key];
      if (current && previous && current.sortOrder > previous.sortOrder) result[index] = geom;
    }
  }
  return result;
}

/** @internal */
export const getHighlightMarkersSelector = createCustomCachedSelector(
  [getHighlightedGeomsSelector, getSiDataSeriesMapSelector],
  (geometries, series) => topPoints(geometries, series, false),
);

/** @internal */
export const getHighlightedPointsSelector = createCustomCachedSelector(
  [getHighlightedTooltipTooltipValuesSelector],
  ({ highlightedPoints }): PointGeometry[] => highlightedPoints,
);
