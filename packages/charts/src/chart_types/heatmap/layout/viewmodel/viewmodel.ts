/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { scaleBand, scaleQuantize } from 'd3-scale';

import { colorToRgba } from '../../../../common/color_library_wrappers';
import type { ColorScale } from '../../../../common/colors';
import { fillTextColor } from '../../../../common/fill_text_color';
import type { Pixels } from '../../../../common/geometry';
import type { SmallMultipleScales, SmallMultiplesDatum, SmallMultiplesGroupBy } from '../../../../common/panel_utils';
import {
  getPanelSize,
  getPanelTitle,
  getPerPanelMap,
  hasSMDomain,
  isPointerOverPanelFn,
} from '../../../../common/panel_utils';
import type { Font } from '../../../../common/text_utils';
import { maximiseFontSize } from '../../../../common/text_utils';
import { wrapLines } from '../../../../renderers/canvas/primitives/text';
import { ScaleType } from '../../../../scales/constants';
import type { BaseDatum } from '../../../../specs';
import type { TextMeasure } from '../../../../utils/bbox/canvas_text_bbox_calculator';
import { roundDateToESInterval } from '../../../../utils/chrono/elasticsearch';
import type { Datum } from '../../../../utils/common';
import { clamp, isFiniteNumber, isNil } from '../../../../utils/common';
import type { ChartDimensions } from '../../../../utils/dimensions';
import { horizontalPad, innerPad, pad } from '../../../../utils/dimensions';
import { Logger } from '../../../../utils/logger';
import type { Point } from '../../../../utils/point';
import type { HeatmapStyle, Theme, Visible } from '../../../../utils/themes/theme';
import type { PrimitiveValue } from '../../../partition_chart/layout/utils/group_by_rollup';
import type { HeatmapSpec } from '../../specs';
import type { ChartElementSizes } from '../../state/selectors/compute_chart_element_sizes';
import type { HeatmapScales } from '../../state/selectors/get_heatmap_scales';
import type { HeatmapTable } from '../../state/selectors/get_heatmap_table';
import type { Tick } from '../../state/utils/axis';
import { getXLabelAlign, getYLabelBaseline } from '../../state/utils/axis';
import type { RasterScale } from '../../state/utils/raster';
import { addRasterInterval, findLinearBinIndex, isRasterScale } from '../../state/utils/raster';
import type {
  Cell,
  GridCell,
  HeatmapTitleConfig,
  PickCursorBand,
  PickDragFunction,
  PickDragShapeFunction,
  PickHighlightedArea,
  ShapeViewModel,
  TextBox,
  YAxisLabel,
} from '../types/viewmodel_types';

/** @public */
export interface HeatmapCellDatum extends SmallMultiplesDatum {
  x: NonNullable<PrimitiveValue>;
  y: NonNullable<PrimitiveValue>;
  value: number;
  originalIndex: number;
}

type CellMap = Map<string, Cell>;
type PanelCellMap = Map<string, CellMap>;

function getValuesInRange(
  values: NonNullable<PrimitiveValue>[],
  startValue: NonNullable<PrimitiveValue>,
  endValue: NonNullable<PrimitiveValue>,
) {
  const startIndex = values.indexOf(startValue);
  const endIndex = Math.min(values.indexOf(endValue) + 1, values.length);
  return values.slice(startIndex, endIndex);
}

/** Returns the raster bins overlapping the `[start, end)` range */
function getRasterValuesInRange(
  scale: RasterScale,
  values: NonNullable<PrimitiveValue>[],
  range: Array<NonNullable<PrimitiveValue>>,
  timeZone: string,
) {
  const [min, max] = [range[0], range.at(-1)];
  // a single value or non numeric bounds are matched as bins
  if (range.length < 2 || typeof min !== 'number' || typeof max !== 'number') {
    return values.filter((value) => range.includes(value));
  }

  return values.filter(
    (bin) => isFiniteNumber(bin) && bin < max && (bin >= min || addRasterInterval(scale, bin, timeZone) > min),
  );
}

function clampWithOffset(value: number, lowerBound: number, upperBound: number, offset: number): number {
  return clamp(value, lowerBound + offset, upperBound + offset) - offset;
}

/** @internal */
export function shapeViewModel<D extends BaseDatum = Datum>(
  textMeasure: TextMeasure,
  spec: HeatmapSpec<D>,
  { heatmap: heatmapTheme, axes: { axisTitle, axisPanelTitle }, background, chartMargins, chartPaddings }: Theme,
  { chartDimensions }: ChartDimensions,
  elementSizes: ChartElementSizes,
  heatmapTable: HeatmapTable,
  scales: HeatmapScales,
  colorScale: ColorScale,
  smScales: SmallMultipleScales,
  groupBySpec: SmallMultiplesGroupBy,
  bandsToHide: Array<[number, number]>,
): ShapeViewModel {
  const { table, xValues, xTicks } = heatmapTable;
  const isYRaster = isRasterScale(scales.y);
  const gridStrokeWidth = heatmapTheme.grid.stroke.width;
  const isPointerOverPanel = isPointerOverPanelFn(smScales, chartDimensions, gridStrokeWidth);

  const panelSize = getPanelSize(smScales);

  // raster bins ascend upwards
  const yValues = isYRaster ? [...heatmapTable.yValues].reverse() : heatmapTable.yValues;

  // compute the scale for the rows positions
  const yScale = scaleBand<NonNullable<PrimitiveValue>>().domain(yValues).range([0, panelSize.height]);

  const yInvertedScale = scaleQuantize<NonNullable<PrimitiveValue>>().domain([0, panelSize.height]).range(yValues);

  // compute the scale for the columns positions
  const xScale = scaleBand<NonNullable<PrimitiveValue>>().domain(xValues).range([0, panelSize.width]);
  const xInvertedScale = scaleQuantize<NonNullable<PrimitiveValue>>().domain([0, panelSize.width]).range(xValues);

  // compute the cell width, can be smaller then the available size depending on config
  const cellWidth =
    heatmapTheme.cell.maxWidth !== 'fill' && xScale.bandwidth() > heatmapTheme.cell.maxWidth
      ? heatmapTheme.cell.maxWidth
      : xScale.bandwidth();
  // center the drawn cell in its scale bucket; a maxWidth wider than the bucket contributes no offset
  const cellCenteringOffset = (xScale.bandwidth() - cellWidth) / 2;

  // compute the cell height, we already computed the max size for that
  const cellHeight = yScale.bandwidth();

  // compute the position of each column label
  const textXValues = getXTickLabels(
    spec,
    heatmapTheme.xAxisLabel,
    xTicks,
    panelSize.width,
    panelSize.height + gridStrokeWidth / 2 + chartPaddings.bottom,
    elementSizes.xAxisTickCadence,
  );

  const { yAxisLabel } = heatmapTheme;
  const { fontSize } = yAxisLabel;
  const labelWidth = Math.max(elementSizes.yAxis.width - horizontalPad(yAxisLabel.padding), 0);
  const textYValues = getYTickLabels(
    spec,
    yAxisLabel,
    heatmapTable.yTicks,
    panelSize.height,
    chartPaddings,
    isYRaster,
    elementSizes.yAxisTickCadence,
  ).map<YAxisLabel>((label) => ({
    ...label,
    displayText:
      yAxisLabel.visible && label.visible
        ? wrapLines(textMeasure, label.text, yAxisLabel, fontSize, labelWidth, fontSize, {
            shouldAddEllipsis: true,
            wrapAtWord: false,
          }).lines[0] ?? ''
        : '',
  }));

  const cellWidthInner = cellWidth - gridStrokeWidth;
  const cellHeightInner = cellHeight - gridStrokeWidth;

  if (colorToRgba(background.color)[3] < 1) {
    // TODO: centralize this check and bg color fallback across all chart types
    Logger.expected(
      'Text contrast requires a opaque background color, using fallbackColor',
      'an opaque color',
      background.color,
    );
  }

  let tableMinFontSize = Infinity;

  // compute each available cell position, color and value
  const panelCellMap = table.reduce<PanelCellMap>((acc, d) => {
    const x = xScale(String(d.x));
    const y = yScale(String(d.y));
    const yIndex = yValues.indexOf(d.y);

    if (!isFiniteNumber(x) || !isFiniteNumber(y) || yIndex === -1) {
      return acc;
    }
    const cellBackgroundColor = colorScale(d.value);
    const panelKey = getPanelKey(d.smHorizontalAccessorValue, d.smVerticalAccessorValue);
    const cellKey = getCellKey(d.x, d.y);

    const formattedValue = spec.valueFormatter(d.value);

    const fontSize = maximiseFontSize(
      textMeasure,
      formattedValue,
      heatmapTheme.cell.label,
      heatmapTheme.cell.label.minFontSize,
      heatmapTheme.cell.label.maxFontSize,
      // adding 3px padding per side to avoid that text touches the edges
      cellWidthInner - 6,
      cellHeightInner - 6,
    );
    tableMinFontSize = Math.min(tableMinFontSize, fontSize);

    const cellMap = acc.get(panelKey) ?? new Map<string, Cell>();

    if (!acc.has(panelKey)) acc.set(panelKey, cellMap);

    cellMap.set(cellKey, {
      x: x + cellCenteringOffset + gridStrokeWidth / 2,
      y: y + gridStrokeWidth / 2,
      yIndex,
      width: cellWidthInner,
      height: cellHeightInner,
      datum: d,
      fill: {
        color: colorToRgba(cellBackgroundColor),
      },
      stroke: {
        color: colorToRgba(heatmapTheme.cell.border.stroke),
        width: heatmapTheme.cell.border.strokeWidth,
      },
      value: d.value,
      visible: !isValueInRanges(d.value, bandsToHide),
      formatted: formattedValue,
      fontSize,
      textColor: fillTextColor(background.fallbackColor, cellBackgroundColor, background.color).color.keyword,
    });
    return acc;
  }, new Map());

  const getScaledSMValue = (value: number | string, scale: 'horizontal' | 'vertical') => {
    return hasSMDomain(smScales[scale]) ? smScales[scale].scale(value) : 0;
  };

  const getPanelOffset = (value: string | number | null | undefined, scale: 'horizontal' | 'vertical') =>
    isNil(value) ? 0 : getScaledSMValue(value, scale);

  // A panel value that is missing or not on this chart cannot be placed. Callers fall back to the full grid.
  const panelOffsetInDomain = (value: string | number | undefined, axis: 'horizontal' | 'vertical') => {
    const scale = smScales[axis];
    if (isNil(value) || !hasSMDomain(scale)) return;
    const offset = scale.scale(value);
    return isFiniteNumber(offset) ? offset : undefined;
  };

  const getPanelPointCoordinate = (value: Pixels, scale: 'horizontal' | 'vertical') => {
    const category = smScales[scale].invert(value) ?? '';
    const panelOffset = getScaledSMValue(category, scale);
    const invertedScale = scale === 'horizontal' ? xInvertedScale : yInvertedScale;

    return {
      category,
      panelOffset,
      panelPixelValue: value - panelOffset,
      panelValue: invertedScale(value - panelOffset),
    };
  };

  const getPanelPointCoordinates = (x: Pixels, y: Pixels) => {
    const {
      category: v,
      panelValue: panelY,
      panelOffset: panelOffsetY,
    } = getPanelPointCoordinate(y - chartDimensions.top, 'vertical');
    const {
      category: h,
      panelValue: panelX,
      panelOffset: panelOffsetX,
    } = getPanelPointCoordinate(x - chartDimensions.left, 'horizontal');

    return {
      x: panelX,
      y: panelY,
      v,
      h,
      panelOffsetY,
      panelOffsetX,
    };
  };

  // TODO: Make this method more precise to avoid Y title
  const isPointWithinYLabelArea = (x: Pixels, y: Pixels) =>
    x > chartMargins.left &&
    x < chartDimensions.left - chartPaddings.left &&
    y > chartDimensions.top &&
    y < chartDimensions.top + chartDimensions.height;

  /**
   * Returns the corresponding x & y values of grid cell from the x & y positions,
   * resolved inside the small-multiple panel under the pointer.
   * @param x
   * @param y
   */
  const pickGridCell = (x: Pixels, y: Pixels): GridCell | undefined => {
    if (!isPointerOverPanel({ x, y })) return undefined;

    const { x: panelX, y: panelY, h, v } = getPanelPointCoordinates(x, y);
    if (panelX === undefined || panelY === undefined) return undefined;

    return {
      x: panelX,
      y: panelY,
      ...(hasSMDomain(smScales.horizontal) ? { smHorizontalAccessorValue: h } : {}),
      ...(hasSMDomain(smScales.vertical) ? { smVerticalAccessorValue: v } : {}),
    };
  };

  /**
   * Returns selected elements based on coordinates.
   * @param x
   * @param y
   */
  const pickQuads = (x: Pixels, y: Pixels): Array<Cell> | YAxisLabel => {
    if (isPointWithinYLabelArea(x, y)) {
      // look up for a Y axis elements
      const { y: yLabelKey } = getPanelPointCoordinates(x, y);
      const yLabelValue = textYValues.find((v) => v.value === yLabelKey);
      if (yLabelValue) {
        return yLabelValue;
      }
    }

    if (!isPointerOverPanel({ x, y })) {
      return [];
    }

    const { x: panelXValue, y: panelYValue, h, v } = getPanelPointCoordinates(x, y);

    if (panelXValue === undefined || panelYValue === undefined) {
      return [];
    }

    const panelKey = getPanelKey(h, v);
    const cellKey = getCellKey(panelXValue, panelYValue);
    const cell = panelCellMap.get(panelKey)?.get(cellKey);

    if (cell) return [cell];
    return [];
  };

  /**
   * Return the X,Y values and ranges covered by the drag selection, confined to the start panel.
   */
  const getDragBounds = (bound: [start: Point, end: Point]) => {
    const [start, end] = bound;

    const { left, top } = chartDimensions;
    const topLeft: [number, number] = [Math.min(start.x, end.x) - left, Math.min(start.y, end.y) - top];
    const bottomRight: [number, number] = [Math.max(start.x, end.x) - left, Math.max(start.y, end.y) - top];

    // Find panel based on start pointer
    const { category: smHorizontalAccessorValue, panelOffset: horizontalPanelOffset } = getPanelPointCoordinate(
      start.x - chartDimensions.left,
      'horizontal',
    );
    const { category: smVerticalAccessorValue, panelOffset: verticalPanelOffset } = getPanelPointCoordinate(
      start.y - chartDimensions.top,
      'vertical',
    );

    // confine selection to start panel
    const panelStartX = clampWithOffset(topLeft[0], 0, panelSize.width, horizontalPanelOffset);
    const panelStartY = clampWithOffset(topLeft[1], 0, panelSize.height, verticalPanelOffset);
    const panelEndX = clampWithOffset(bottomRight[0], 0, panelSize.width, horizontalPanelOffset);
    const panelEndY = clampWithOffset(bottomRight[1], 0, panelSize.height, verticalPanelOffset);

    const startX = xInvertedScale(panelStartX);
    const startY = yInvertedScale(panelStartY);
    const endX = xInvertedScale(panelEndX);
    const endY = yInvertedScale(panelEndY);

    const allXValuesInRange: Array<NonNullable<PrimitiveValue>> = getValuesInRange(xValues, startX, endX);
    const allYValuesInRange: Array<NonNullable<PrimitiveValue>> = getValuesInRange(yValues, startY, endY);
    const invertedXValues: Array<NonNullable<PrimitiveValue>> =
      isRasterScale(scales.x) && typeof endX === 'number'
        ? [startX, addRasterInterval(scales.x, endX, spec.timeZone)]
        : [...allXValuesInRange];
    const invertedYValues: Array<NonNullable<PrimitiveValue>> =
      isRasterScale(scales.y) && typeof startY === 'number'
        ? [endY, addRasterInterval(scales.y, startY, spec.timeZone)]
        : [...allYValuesInRange];

    return {
      allXValuesInRange,
      allYValuesInRange,
      x: invertedXValues,
      y: invertedYValues,
      smHorizontalAccessorValue,
      smVerticalAccessorValue,
    };
  };

  /**
   * Return selected cells and X,Y ranges based on the drag selection.
   */
  const pickDragArea: PickDragFunction = (bound) => {
    const { allXValuesInRange, allYValuesInRange, x, y, smHorizontalAccessorValue, smVerticalAccessorValue } =
      getDragBounds(bound);
    const panelCells = panelCellMap.get(getPanelKey(smHorizontalAccessorValue, smVerticalAccessorValue));
    const cells: Cell[] = [];

    allXValuesInRange.forEach((xValue) => {
      allYValuesInRange.forEach((yValue) => {
        const cellValue = panelCells?.get(getCellKey(xValue, yValue));
        if (cellValue) cells.push(cellValue);
      });
    });

    return {
      cells,
      x,
      y,
      smHorizontalAccessorValue,
      smVerticalAccessorValue,
    };
  };

  /**
   * Resolves rect area based on provided X and Y ranges
   * @param x
   * @param y
   */
  const pickHighlightedArea: PickHighlightedArea = (
    x: Array<NonNullable<PrimitiveValue>>,
    y: Array<NonNullable<PrimitiveValue>>,
    smHorizontalAccessorValue?: string | number,
    smVerticalAccessorValue?: string | number,
  ) => {
    const highlightedXValues = isRasterScale(scales.x)
      ? getRasterValuesInRange(scales.x, xValues, x, spec.timeZone)
      : x;
    if (highlightedXValues.length === 0) return null;

    const startValue = highlightedXValues[0];
    const endValue = highlightedXValues.at(-1);

    const leftIndex = xValues.indexOf(startValue ?? NaN);
    const rightIndex = xValues.indexOf(endValue ?? NaN) + 1;

    const isRightOutOfRange = rightIndex > xValues.length - 1 || rightIndex < 0;
    const isLeftOutOfRange = leftIndex > xValues.length - 1 || leftIndex < 0;

    const startFromScale = xScale((isLeftOutOfRange ? xValues[0] : xValues[leftIndex]) ?? NaN);
    const endFromScale = xScale((isRightOutOfRange ? xValues.at(-1) : xValues[rightIndex]) ?? NaN);

    if (startFromScale === undefined || endFromScale === undefined) {
      return null;
    }

    const panelXOffset = getPanelOffset(smHorizontalAccessorValue, 'horizontal');
    const panelYOffset = getPanelOffset(smVerticalAccessorValue, 'vertical');

    const xStart = chartDimensions.left + startFromScale + panelXOffset;

    // extend the range in case the right boundary has been selected
    const width = endFromScale - startFromScale + (isRightOutOfRange || isLeftOutOfRange ? cellWidth : 0);

    const highlightedYValues = isRasterScale(scales.y)
      ? getRasterValuesInRange(scales.y, yValues, y, spec.timeZone)
      : y.filter((v) => yValues.includes(v));

    // resolve Y coordinated making sure the order is correct
    const { y: yStart, totalHeight } = highlightedYValues.reduce(
      (acc, current, i) => {
        if (i === 0) {
          acc.y = (yScale(current) || 0) + panelYOffset;
        }
        acc.totalHeight += cellHeight;
        return acc;
      },
      { y: 0, totalHeight: 0 },
    );
    return {
      x: xStart,
      y: yStart + chartDimensions.top,
      width,
      height: totalHeight,
    };
  };

  /**
   * Resolves coordinates and metrics of the selected rect area.
   */
  const pickDragShape: PickDragShapeFunction = (bound) => {
    const { x, y, smHorizontalAccessorValue, smVerticalAccessorValue } = getDragBounds(bound);
    return pickHighlightedArea(x, y, smHorizontalAccessorValue, smVerticalAccessorValue);
  };

  const getXValueIndex = (x: NonNullable<PrimitiveValue>) => {
    if (!isFiniteNumber(x)) return xValues.indexOf(x);
    if (scales.x.type === ScaleType.Time) {
      return xValues.indexOf(roundDateToESInterval(x, scales.x.interval, 'start', spec.timeZone));
    }
    if (scales.x.type === ScaleType.Linear) return findLinearBinIndex(scales.x, xValues as number[], x);
    return xValues.indexOf(x);
  };

  const pickCursorBand: PickCursorBand = ({ x, smHorizontalAccessorValue, smVerticalAccessorValue }) => {
    const index = getXValueIndex(x);
    if (index < 0) return undefined;

    const bucketX = xScale(xValues[index] ?? NaN) ?? NaN;
    const horizontalOffset = panelOffsetInDomain(smHorizontalAccessorValue, 'horizontal') ?? 0;
    const verticalOffset = panelOffsetInDomain(smVerticalAccessorValue, 'vertical');
    // a resolved vertical panel is one row of panels; a missing or unknown one spans the full chart height.
    // a missing or unknown horizontal panel falls back to the first panel column.
    const vertical =
      verticalOffset === undefined
        ? { offset: 0, height: chartDimensions.height }
        : { offset: verticalOffset, height: panelSize.height };

    return {
      width: cellWidth,
      x: chartDimensions.left + bucketX + cellCenteringOffset + horizontalOffset,
      y: chartDimensions.top + vertical.offset,
      height: vertical.height,
    };
  };

  // ordered left-right vertical lines
  const xLines = Array.from({ length: xValues.length + 1 }, (d, i) => {
    const xAxisExtension = i % elementSizes.xAxisTickCadence === 0 ? 5 : 0;
    return {
      x1: i * cellWidth,
      x2: i * cellWidth,
      y1: 0,
      y2: panelSize.height + xAxisExtension,
    };
  });

  // horizontal lines
  const yLines = Array.from({ length: yValues.length + 1 }, (d, i) => ({
    x1: 0,
    x2: panelSize.width,
    y1: i * cellHeight,
    y2: i * cellHeight,
  }));

  // TODO introduce missing styles into axes.axisTitle
  const axisTitleFont: Visible & Font & { fontSize: Pixels } = {
    visible: axisTitle.visible,
    fontFamily: axisTitle.fontFamily,
    fontStyle: axisTitle.fontStyle ?? 'normal',
    fontVariant: 'normal',
    fontWeight: 'bold',
    textColor: axisTitle.fill,
    fontSize: axisTitle.fontSize,
  };

  const axisPanelTitleFont: Visible & Font & { fontSize: Pixels } = {
    visible: axisPanelTitle.visible,
    fontFamily: axisPanelTitle.fontFamily,
    fontStyle: axisPanelTitle.fontStyle ?? 'normal',
    fontVariant: 'normal',
    fontWeight: 'bold',
    textColor: axisPanelTitle.fill,
    fontSize: axisPanelTitle.fontSize,
  };

  return {
    theme: heatmapTheme,
    heatmapViewModels: getPerPanelMap(smScales, (anchor, h, v) => {
      const primaryColumn = smScales.vertical.domain[0] === v;
      const primaryRow = smScales.horizontal.domain[0] === h;
      const lastColumn = smScales.vertical.domain.at(-1) === v;

      const titles: HeatmapTitleConfig[] = [];
      // TODO this should be filtered by the pageSize AND the pageNumber
      const cells = [...(panelCellMap.get(getPanelKey(h, v))?.values() ?? [])];

      if (primaryColumn && primaryRow) {
        if (spec.xAxisTitle) {
          const axisPanelTitleHeight =
            groupBySpec.horizontal && axisPanelTitle.visible
              ? axisPanelTitle.fontSize + innerPad(axisPanelTitle.padding) / 2
              : 0;

          titles.push({
            origin: {
              x: chartDimensions.width / 2,
              y:
                chartDimensions.height +
                elementSizes.xAxis.height +
                axisPanelTitleHeight +
                innerPad(axisTitle.padding) / 2 +
                axisTitle.fontSize / 2 +
                chartPaddings.bottom,
            },
            ...axisTitleFont,
            text: spec.xAxisTitle,
            rotation: 0,
          });
        }

        if (spec.yAxisTitle) {
          titles.push({
            origin: {
              x: -chartDimensions.left + axisTitle.fontSize / 2 + chartMargins.left,
              y: chartDimensions.height / 2,
            },
            ...axisTitleFont,
            text: spec.yAxisTitle,
            rotation: -90,
          });
        }
      }

      if (primaryColumn && groupBySpec.horizontal) {
        titles.push({
          origin: {
            x: panelSize.width / 2,
            y:
              chartDimensions.height +
              elementSizes.xAxis.height +
              innerPad(axisPanelTitle.padding) +
              axisPanelTitle.fontSize / 2 +
              chartPaddings.bottom,
          },
          ...axisPanelTitleFont,
          text: getPanelTitle(false, v, h, groupBySpec),
          rotation: 0,
        });
      }

      if (primaryRow && groupBySpec.vertical) {
        const axisTitleWidth = axisTitle.visible ? axisTitle.fontSize + innerPad(axisTitle.padding) : 0;
        titles.push({
          origin: {
            x: -chartDimensions.left + axisTitleWidth + axisPanelTitle.fontSize / 2 + chartMargins.left,
            y: panelSize.height / 2,
          },
          ...axisPanelTitleFont,
          text: getPanelTitle(true, v, h, groupBySpec),
          rotation: -90,
        });
      }

      return {
        anchor,
        panelSize,
        gridOrigin: {
          x: anchor.x + chartDimensions.left,
          y: anchor.y + chartDimensions.top,
        },
        gridLines: {
          x: xLines,
          y: yLines,
          stroke: {
            color: colorToRgba(heatmapTheme.grid.stroke.color),
            width: gridStrokeWidth,
          },
        },
        cells,
        cellFontSize: (cell: Cell) => (heatmapTheme.cell.label.useGlobalMinFontSize ? tableMinFontSize : cell.fontSize),
        xValues: lastColumn ? textXValues : [],
        yValues: primaryRow ? textYValues : [],
        titles,
      };
    }),
    pickGridCell,
    pickQuads,
    pickDragArea,
    pickDragShape,
    pickHighlightedArea,
    pickCursorBand,
  };
}

function getCellKey(x: NonNullable<PrimitiveValue>, y: NonNullable<PrimitiveValue>) {
  return [String(x), String(y)].join('&_&');
}

function getPanelKey(h: NonNullable<PrimitiveValue> = '', v: NonNullable<PrimitiveValue> = '') {
  return [String(h), String(v)].join('&_&');
}

/** @internal */
export function isValueInRanges(value: number, ranges: Array<[number, number]>) {
  return ranges.some(([min, max]) => min <= value && value < max);
}

function getXTickLabels(
  spec: HeatmapSpec,
  style: HeatmapStyle['xAxisLabel'],
  ticks: Tick[],
  width: number,
  top: number,
  cadence: number,
): Array<TextBox> {
  return ticks.map<TextBox>((tick, i) => ({
    text: spec.xAxisLabelFormatter(tick.value),
    value: tick.value,
    isValue: false,
    ...style,
    y: top + style.fontSize / 2 + pad(style.padding, 'top'),
    x: tick.position * width,
    align: getXLabelAlign(tick, style.rotation),
    visible: i % cadence === 0,
  }));
}

/** Returns the row labels ordered from top to bottom. */
function getYTickLabels(
  spec: HeatmapSpec,
  style: HeatmapStyle['yAxisLabel'],
  ticks: Tick[],
  height: number,
  chartPaddings: Theme['chartPaddings'],
  hasEdgeTick: boolean,
  cadence: number,
): Array<TextBox> {
  const edgeTick = hasEdgeTick ? ticks.at(-1) : undefined;
  const hideEdgeTick = !!edgeTick && overlapsYTick(edgeTick, ticks.at(-2), style, height);
  return ticks
    .map<TextBox>((tick, i) => ({
      text: spec.yAxisLabelFormatter(tick.value),
      value: tick.value,
      isValue: false,
      ...style,
      x: -pad(style.padding, 'right') - chartPaddings.left,
      y: tick.position * height,
      align: 'right',
      baseline: getYLabelBaseline(tick),
      visible: i % cadence === 0 && !(hideEdgeTick && tick === edgeTick),
    }))
    .sort((a, b) => a.y - b.y);
}

/** True if the two labels are closer than the label padding. */
function overlapsYTick(a: Tick, b: Tick | undefined, style: HeatmapStyle['yAxisLabel'], height: number): boolean {
  if (!b) return false;
  const extent = (tick: Tick): [number, number] => {
    const y = tick.position * height;
    const baseline = getYLabelBaseline(tick);
    const top = baseline === 'bottom' ? y - style.fontSize : baseline === 'middle' ? y - style.fontSize / 2 : y;
    return [top, top + style.fontSize];
  };
  const [aTop, aBottom] = extent(a);
  const [bTop, bBottom] = extent(b);
  const gap = pad(style.padding, 'top');
  return aBottom + gap > bTop && bBottom + gap > aTop;
}
