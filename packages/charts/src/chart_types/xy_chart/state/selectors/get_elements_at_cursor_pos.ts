/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { computeChartLayoutSelector } from './compute_chart_layout';
import { getComputedScalesSelector } from './get_computed_scales';
import { getGeometriesIndexSelector } from './get_geometries_index';
import { getGeometriesIndexKeysSelector } from './get_geometries_index_keys';
import { getOrientedProjectedPointerPositionSelector } from './get_oriented_projected_pointer_position';
import type { PointerPosition } from './get_projected_pointer_position';
import type { PointerEvent, SettingsSpec } from '../../../../specs';
import type { GlobalChartState } from '../../../../state/chart_state';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { isNil } from '../../../../utils/common';
import type { Dimensions } from '../../../../utils/dimensions';
import { isValidPointerOverEvent } from '../../../../utils/events';
import type { IndexedGeometry } from '../../../../utils/geometry';
import type { IndexedGeometryMap } from '../../utils/indexed_geometry_map';
import { sortClosestToPoint } from '../utils/common';
import type { ComputedScales } from '../utils/types';

const getExternalPointerEventStateSelector = (state: GlobalChartState) => state.externalEvents.pointer;

/** @internal */
export interface CursorGeometries {
  elements: IndexedGeometry[];
  snappedX: number | string | null;
}

const EMPTY: CursorGeometries = { elements: [], snappedX: null };

/** @internal */
export const getCursorGeometriesSelector = createCustomCachedSelector(
  [
    getOrientedProjectedPointerPositionSelector,
    getComputedScalesSelector,
    getGeometriesIndexKeysSelector,
    getGeometriesIndexSelector,
    getExternalPointerEventStateSelector,
    computeChartLayoutSelector,
    getSettingsSpecSelector,
  ],
  getElementAtCursorPosition,
);

/** @internal */
export const getElementAtCursorPositionSelector = createCustomCachedSelector(
  [getCursorGeometriesSelector],
  ({ elements }) => elements,
);

function getElementAtCursorPosition(
  orientedProjectedPointerPosition: PointerPosition,
  scales: ComputedScales,
  geometriesIndexKeys: (string | number)[],
  geometriesIndex: IndexedGeometryMap,
  externalPointerEvent: PointerEvent | null,
  { dimensions: { chartDimensions } }: { dimensions: { chartDimensions: Dimensions } },
  { pointBuffer }: SettingsSpec,
): CursorGeometries {
  if (isValidPointerOverEvent(scales.xScale, externalPointerEvent)) {
    if (isNil(externalPointerEvent.x)) return EMPTY;

    const x = scales.xScale.pureScale(externalPointerEvent.x);

    if (Number.isNaN(x) || x > chartDimensions.width + chartDimensions.left || x < 0) {
      return EMPTY;
    }
    // Synced cursors use the shared domain X. Spatial picking needs a local pointer position.
    return { elements: geometriesIndex.find(externalPointerEvent.x, pointBuffer), snappedX: externalPointerEvent.x };
  }
  const xValue = scales.xScale.invertWithStep(
    orientedProjectedPointerPosition.x,
    geometriesIndexKeys as number[],
  ).value;
  const snappedX = isNil(xValue) || Number.isNaN(xValue) ? null : xValue;
  const elements = geometriesIndex
    .find(
      snappedX,
      pointBuffer,
      orientedProjectedPointerPosition,
      orientedProjectedPointerPosition.horizontalPanelValue,
      orientedProjectedPointerPosition.verticalPanelValue,
    )
    .sort(sortClosestToPoint(orientedProjectedPointerPosition));
  return { elements, snappedX: geometriesIndex.hasLinearGeometries() ? snappedX : null };
}
