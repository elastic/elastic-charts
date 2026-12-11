/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { scaleBand } from 'd3-scale';

import { addLinearInterval, isRasterScale } from './raster';
import type { ResolvedHeatmapScale } from './scales';
import type { Radian } from '../../../../common/geometry';
import { extent } from '../../../../common/math';
import type { TextAlign, TextBaseline } from '../../../../common/text_utils';
import type { Vec2 } from '../../../../common/vectors';
import { rotate2, sub2 } from '../../../../common/vectors';
import { ScaleType } from '../../../../scales/constants';
import { screenspaceMarkerScaleCompressor } from '../../../../solvers/screenspace_marker_scale_compressor';
import type { TextMeasure } from '../../../../utils/bbox/canvas_text_bbox_calculator';
import { isFiniteNumber, degToRad } from '../../../../utils/common';
import type { Size } from '../../../../utils/dimensions';
import { horizontalPad, innerPad, outerPad, pad } from '../../../../utils/dimensions';
import type { HeatmapStyle, AxisStyle } from '../../../../utils/themes/theme';
import type { HeatmapSpec } from '../../specs';

/**
 * @internal
 */
export interface Tick {
  value: string | number;
  /** normalized position along the axis, from 0 at the top (y) or left (x) edge to 1 */
  position: number;
  align: 'start' | 'center' | 'end';
}

/**
 * @internal
 */
export function getTicks(scale: ResolvedHeatmapScale, values: Array<string | number>, reversed = false): Tick[] {
  const orient = (position: number) => (reversed ? 1 - position : position);
  const align = reversed ? 'end' : 'start';

  if (scale.type === ScaleType.Ordinal) {
    const band = scaleBand<string | number>().domain(values).range([0, 1]);
    return values.map((value) => ({
      value,
      position: orient((band(value) ?? 0) + band.bandwidth() / 2),
      align: 'center',
    }));
  }

  const ticks = values.map<Tick>((value, i) => ({ value, position: orient(i / values.length), align }));
  const last = values.at(-1);

  // the domain end tick is centered on the grid edge
  if (scale.type === ScaleType.Linear && isFiniteNumber(last)) {
    ticks.push({ value: addLinearInterval(scale, last), position: orient(1), align: 'center' });
  }

  return ticks;
}

/** @internal */
export function getXLabelAlign({ align }: Tick, rotation: number): TextAlign {
  if (rotation !== 0) return 'right';
  return align === 'start' ? 'left' : align === 'end' ? 'right' : 'center';
}

/** @internal */
export function getYLabelBaseline({ align }: Tick): TextBaseline {
  return align === 'start' ? 'top' : align === 'end' ? 'bottom' : 'middle';
}

/** @internal */
export function getYAxisHorizontalUsedSpace(
  yTicks: Tick[],
  style: HeatmapStyle['yAxisLabel'],
  formatter: HeatmapSpec['yAxisLabelFormatter'],
  textMeasure: TextMeasure,
): number {
  if (!style.visible) {
    return 0;
  }
  if (typeof style.width === 'number' && isFiniteNumber(style.width)) {
    return style.width;
  }
  // account for the space required to show the longest Y axis label
  const longestLabelWidth = yTicks.reduce<number>((acc, { value }) => {
    const { width } = textMeasure(formatter(value), style, style.fontSize);
    return Math.max(width + horizontalPad(style.padding), acc);
  }, 0);

  return style.width === 'auto' ? longestLabelWidth : Math.min(longestLabelWidth, style.width.max);
}

/** @internal */
export function getTextSizeDimension(
  text: string,
  style: AxisStyle['axisTitle'],
  textMeasure: TextMeasure,
  param: 'height' | 'width',
  hidden = false,
): number {
  if (!style.visible || text === '' || hidden) {
    return 0;
  }
  const textPadding = innerPad(style.padding) + outerPad(style.padding);
  if (param === 'height') {
    return style.fontSize + textPadding;
  }

  const textBox = textMeasure(
    text,
    {
      fontFamily: style.fontFamily,
      fontVariant: 'normal',
      fontWeight: 'bold',
      fontStyle: style.fontStyle ?? 'normal',
    },
    style.fontSize,
  );
  return textBox.width + textPadding;
}

/** @internal */
export function getXAxisSize(
  xScale: HeatmapSpec['xScale'],
  style: HeatmapStyle['xAxisLabel'],
  formatter: HeatmapSpec['xAxisLabelFormatter'],
  ticks: Tick[],
  textMeasure: TextMeasure,
  containerWidth: number,
  surroundingSpace: [left: number, right: number],
): Size & { right: number; left: number; tickCadence: number; minRotation: Radian } {
  if (!style.visible) {
    return {
      height: 0,
      width: Math.max(containerWidth - surroundingSpace[0] - surroundingSpace[1], 0),
      left: surroundingSpace[0],
      right: surroundingSpace[1],
      tickCadence: NaN,
      minRotation: 0,
    };
  }
  const isCategoricalScale = !isRasterScale(xScale);
  const isRotated = style.rotation !== 0;

  // use positive angle from 0 to 90 only
  const rotationRad = degToRad(style.rotation);

  const measuredLabels = ticks.map((tick) => ({
    ...textMeasure(formatter(tick.value), style, style.fontSize),
    position: tick.position,
    align: getXLabelAlign(tick, style.rotation),
  }));

  // don't filter ticks if categorical scale or with rotated labels
  if (isCategoricalScale || isRotated) {
    const maxLabelBBox = measuredLabels.reduce(
      (acc, curr) => {
        return {
          height: Math.max(acc.height, curr.height),
          width: Math.max(acc.width, curr.width),
        };
      },
      { height: 0, width: 0 },
    );
    const compressedScale = computeCompressedScale(
      style,
      measuredLabels,
      containerWidth,
      surroundingSpace,
      rotationRad,
    );
    const scaleStep = compressedScale.width / ticks.length;
    // this optimal rotation is computed on a suboptimal compressed scale, it can be further enhanced with a monotonic hill climber
    const optimalRotation =
      scaleStep > maxLabelBBox.width ? 0 : Math.asin(Math.min(maxLabelBBox.height / scaleStep, 1));
    // if the current requested rotation is not at least bigger then the optimal one, recalculate the compression
    // using the optimal one forcing the rotation to be without overlaps
    const { width, height, left, right, minRotation } = {
      ...(rotationRad !== 0 && optimalRotation > rotationRad
        ? computeCompressedScale(style, measuredLabels, containerWidth, surroundingSpace, optimalRotation)
        : compressedScale),
      minRotation: isRotated ? Math.max(optimalRotation, rotationRad) : 0,
    };

    const validCompression = isFiniteNumber(width);
    return {
      height: validCompression ? height : 0,
      width: validCompression ? width : Math.max(containerWidth - surroundingSpace[0] - surroundingSpace[1], 0),
      left: validCompression ? left : surroundingSpace[0],
      right: validCompression ? right : surroundingSpace[1],
      tickCadence: validCompression ? 1 : NaN,
      minRotation,
    };
  }

  // TODO refactor and move to monotonic hill climber and no mutations
  // reduce the tick cadence on time scale to avoid overlaps and overflows
  let tickCadence = 1;
  let dimension = computeCompressedScale(style, measuredLabels, containerWidth, surroundingSpace, rotationRad);

  for (let i = 1; i < measuredLabels.length; i++) {
    if ((!dimension.overlaps && !dimension.overflow.right) || !isFiniteNumber(dimension.width)) {
      break;
    }
    dimension = computeCompressedScale(
      style,
      measuredLabels.filter((_, index) => index % (i + 1) === 0),
      containerWidth,
      surroundingSpace,
      rotationRad,
    );
    tickCadence++;
  }

  // hide the axis because there is no space for labels
  if (!isFiniteNumber(dimension.width)) {
    return {
      // hide the whole axis
      height: 0,
      width: Math.max(containerWidth - surroundingSpace[0] - surroundingSpace[1], 0),
      left: surroundingSpace[0],
      right: surroundingSpace[1],
      // hide all ticks
      tickCadence: NaN,
      minRotation: rotationRad,
    };
  }

  return {
    ...dimension,
    tickCadence,
    minRotation: rotationRad,
  };
}

function computeCompressedScale(
  style: HeatmapStyle['xAxisLabel'],
  labels: Array<Size & { position: number; align: TextAlign }>,
  containerWidth: number,
  surroundingSpace: [number, number],
  rotation: Radian,
): Size & {
  left: number;
  right: number;
  overlaps: boolean;
  overflow: { left: boolean; right: boolean };
} {
  const { itemsPerSideSize, domainPositions, hMax } = labels.reduce<{
    wMax: number;
    hMax: number;
    itemsPerSideSize: [number, number][];
    domainPositions: number[];
  }>(
    (acc, { width, height, position, align }) => {
      // rotate the label box coordinates
      const labelRect: Vec2[] = [
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
      ];

      const rotationOrigin: Vec2 =
        align === 'right' ? [width, height / 2] : align === 'left' ? [0, height / 2] : [width / 2, height / 2];

      const rotatedVectors = labelRect.map((vector) => rotate2(rotation, sub2(vector, rotationOrigin)));

      // find the rotated bounding box
      const x = extent(rotatedVectors.map((v) => v[0]));
      const y = extent(rotatedVectors.map((v) => v[1]));
      acc.wMax = Math.max(acc.wMax, Math.abs(x[1] - x[0]));
      acc.hMax = Math.max(acc.hMax, Math.abs(y[1] - y[0]));

      // describe the item width as the left and right vector size from the rotation origin
      acc.itemsPerSideSize.push([Math.abs(x[0]), Math.abs(x[1])]);

      acc.domainPositions.push(position);
      return acc;
    },
    { wMax: -Infinity, hMax: -Infinity, itemsPerSideSize: [], domainPositions: [] },
  );

  // account for the left and right space (Y axes, overflows etc)
  const globalDomainPositions = [0, ...domainPositions, 1];
  const globalItemWidth: [number, number][] = [[surroundingSpace[0], 0], ...itemsPerSideSize, [0, surroundingSpace[1]]];

  const { scaleMultiplier, bounds } = screenspaceMarkerScaleCompressor(
    globalDomainPositions,
    globalItemWidth,
    containerWidth,
  );

  // check label overlaps using the computed compressed scale
  // the last pair is skipped, unless the last label is on the right edge, i.e. the domain end of a linear scale
  const checkedPairs = itemsPerSideSize.length - (domainPositions.at(-1) === 1 ? 1 : 2);
  const overlaps = itemsPerSideSize.some(([, rightSide], i) => {
    if (i >= checkedPairs) {
      return false;
    }

    const currentItemRightSide = (domainPositions[i] ?? 0) * scaleMultiplier + rightSide + pad(style.padding, 'right');
    const nextItemLeftSize =
      (domainPositions[i + 1] ?? 0) * scaleMultiplier -
      (itemsPerSideSize[i + 1]?.[0] ?? 0) -
      pad(style.padding, 'left');
    return currentItemRightSide > nextItemLeftSize;
  });

  const leftMargin = isFiniteNumber(bounds[0])
    ? (globalItemWidth[bounds[0]]?.[0] ?? 0) - scaleMultiplier * (globalDomainPositions[bounds[0]] ?? 0)
    : 0;
  const lastIndex = globalDomainPositions.length - 1;
  const rightExtent = (i: number) => (globalDomainPositions[i] ?? 0) * scaleMultiplier + (globalItemWidth[i]?.[1] ?? 0);
  // the surrounding space and a label placed on the right edge, i.e. the domain end of a linear scale, are expected to protrude
  const maxRightExtent = Math.max(
    rightExtent(lastIndex),
    domainPositions.at(-1) === 1 ? rightExtent(lastIndex - 1) : -Infinity,
  );

  return {
    // the horizontal space
    width: scaleMultiplier,
    right: maxRightExtent - scaleMultiplier,
    left: leftMargin,
    // the height represent the height of the max rotated bbox plus the padding and the vertical position of the rotation origin
    height: hMax + pad(style.padding, 'top') + style.fontSize / 2,
    overlaps,
    overflow: {
      // true if a label exist protrude to the left making the scale shrink from the left
      // the current check is based on the way we construct globalItemWidth and globalDomainPositions
      left: bounds[0] !== 0,
      // true if a label protrudes past the items placed on the right edge making the scale shrink from the right
      right: rightExtent(bounds[1] ?? lastIndex) > maxRightExtent,
    },
  };
}
