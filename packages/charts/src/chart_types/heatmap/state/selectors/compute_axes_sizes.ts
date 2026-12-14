/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getHeatmapSpecSelector } from './get_heatmap_spec';
import { getHeatmapTableSelector } from './get_heatmap_table';
import type { GlobalChartState } from '../../../../state/chart_state';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';
import { getInternalSmallMultiplesDomains } from '../../../../state/selectors/get_internal_sm_domains';
import { getLegendSizeSelector } from '../../../../state/selectors/get_legend_size';
import { getSmallMultiplesSpec } from '../../../../state/selectors/get_small_multiples_spec';
import { getSmallMultiplesScale } from '../../../../state/utils/get_small_multiples_scale';
import { withTextMeasure } from '../../../../utils/bbox/canvas_text_bbox_calculator';
import { isHorizontalLegend } from '../../../../utils/legend';
import { isRasterTimeScale } from '../../layout/viewmodel/viewmodel';
import { getTextSizeDimension, getYAxisHorizontalUsedSpace, getXAxisSize } from '../utils/axis';

const getParentDimension = (state: GlobalChartState) => state.parentDimensions;

/**
 * Returns grid and axes sizes and positions.
 * @internal
 */
export const computeAxesSizesSelector = createCustomCachedSelector(
  [
    getParentDimension,
    getLegendSizeSelector,
    getHeatmapTableSelector,
    getChartThemeSelector,
    getHeatmapSpecSelector,
    getSmallMultiplesSpec,
    getInternalSmallMultiplesDomains,
    (state: GlobalChartState) => state.fontMetricsRevision,
  ],
  (
    container,
    legendSize,
    { yValues, xValues },
    { heatmap, axes: { axisTitle: axisTitleStyle, axisPanelTitle: axisPanelTitleStyle }, chartMargins, chartPaddings },
    { xAxisTitle, yAxisTitle, xAxisLabelFormatter, yAxisLabelFormatter, xScale, xAxisShowOverlappingLabels },
    smSpec,
    { smHDomain },
  ) => {
    const isCategoricalScale = !isRasterTimeScale(xScale);
    // Left padding and margin are applied again as a chart translation. Axes that skip
    // overlapping labels fit against that narrower width, so the skipped labels match the
    // rendered panel: categorical axes with the flag off, and horizontal time axes.
    // The other axes keep the full fit width so their labels stay put.
    const skipsOverlappingLabels = isCategoricalScale ? !xAxisShowOverlappingLabels : heatmap.xAxisLabel.rotation === 0;
    // the inset is removed once from the chart, before it is split into panels
    const leftInset = skipsOverlappingLabels ? chartPaddings.left + chartMargins.left : 0;
    const panelWidth = getSmallMultiplesScale(
      smHDomain,
      // a negative range would be reversed by the band scale, keeping a positive bandwidth
      Math.max(container.width - leftInset, 0),
      smSpec?.style?.horizontalPanelPadding,
    ).bandwidth;

    return withTextMeasure((textMeasure) => {
      const isLegendHorizontal = isHorizontalLegend(legendSize.position);
      const legendWidth = !isLegendHorizontal ? legendSize.width + legendSize.margin * 2 : 0;
      const legendHeight = isLegendHorizontal
        ? heatmap.maxLegendHeight ?? legendSize.height + legendSize.margin * 2
        : 0;

      const yAxisTitleHorizontalSize = getTextSizeDimension(yAxisTitle, axisTitleStyle, textMeasure, 'height');
      const yAxisPanelTitleHorizontalSize = getTextSizeDimension(
        yAxisTitle,
        axisPanelTitleStyle,
        textMeasure,
        'height',
        !smSpec?.splitVertically,
      );
      const yAxis = {
        width: getYAxisHorizontalUsedSpace(yValues, heatmap.yAxisLabel, yAxisLabelFormatter, textMeasure),
      };

      const xAxisTitleVerticalSize = getTextSizeDimension(xAxisTitle, axisTitleStyle, textMeasure, 'height');
      const xAxisPanelTitleVerticalSize = getTextSizeDimension(
        xAxisTitle,
        axisPanelTitleStyle,
        textMeasure,
        'height',
        !smSpec?.splitHorizontally,
      );
      // the axis must stay shorter than this to leave room for the cells
      const plotHeight =
        container.height -
        xAxisTitleVerticalSize -
        xAxisPanelTitleVerticalSize -
        legendHeight -
        heatmap.grid.stroke.width / 2 -
        chartPaddings.top -
        chartPaddings.bottom -
        chartMargins.top -
        chartMargins.bottom;
      const xAxis = getXAxisSize(
        isCategoricalScale,
        heatmap.xAxisLabel,
        xAxisLabelFormatter,
        xValues,
        textMeasure,
        panelWidth - legendWidth - heatmap.grid.stroke.width / 2 - chartPaddings.right - chartMargins.right,
        [
          yAxisTitleHorizontalSize + yAxisPanelTitleHorizontalSize + yAxis.width,
          0, // this can be used if we have a right Y axis
        ],
        xAxisShowOverlappingLabels,
        plotHeight,
      );

      return {
        yAxis,
        xAxis,
        legendHeight,
        legendWidth,
        xAxisTitleVerticalSize,
        xAxisPanelTitleVerticalSize,
        yAxisTitleHorizontalSize,
        yAxisPanelTitleHorizontalSize,
      };
    });
  },
);
