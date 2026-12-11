/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { shapeViewModel } from './viewmodel';
import type { ColorScale } from '../../../../common/colors';
import type { SmallMultipleScales, SmallMultiplesGroupBy } from '../../../../common/panel_utils';
import { withTextMeasure } from '../../../../utils/bbox/canvas_text_bbox_calculator';
import type { ChartDimensions } from '../../../../utils/dimensions';
import type { Theme } from '../../../../utils/themes/theme';
import type { HeatmapSpec } from '../../specs';
import type { ChartElementSizes } from '../../state/selectors/compute_chart_element_sizes';
import type { HeatmapScales } from '../../state/selectors/get_heatmap_scales';
import type { HeatmapTable } from '../../state/selectors/get_heatmap_table';
import type { ShapeViewModel } from '../types/viewmodel_types';

/** @internal */
export function computeScenegraph(
  spec: HeatmapSpec,
  chartDimensions: ChartDimensions,
  elementSizes: ChartElementSizes,
  smScales: SmallMultipleScales,
  groupBySpec: SmallMultiplesGroupBy,
  heatmapTable: HeatmapTable,
  scales: HeatmapScales,
  colorScale: ColorScale,
  bandsToHide: Array<[number, number]>,
  theme: Theme,
): ShapeViewModel {
  return withTextMeasure((measureText) => {
    return shapeViewModel(
      measureText,
      spec,
      theme,
      chartDimensions,
      elementSizes,
      heatmapTable,
      scales,
      colorScale,
      smScales,
      groupBySpec,
      bandsToHide,
    );
  });
}
