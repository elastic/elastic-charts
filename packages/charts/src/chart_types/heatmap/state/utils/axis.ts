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
import type { LabelSpan } from '../../../../solvers/label_overlaps';
import { hasOverlappingLabels } from '../../../../solvers/label_overlaps';
import { screenspaceMarkerScaleCompressor } from '../../../../solvers/screenspace_marker_scale_compressor';
import type { TextMeasure } from '../../../../utils/bbox/canvas_text_bbox_calculator';
import { isFiniteNumber, degToRad } from '../../../../utils/common';
import type { Size } from '../../../../utils/dimensions';
import { horizontalPad, innerPad, outerPad, pad, verticalPad } from '../../../../utils/dimensions';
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
export type MeasuredLabel = Size & { position: number; align: TextAlign };

/** @internal */
export type CompressedScale = Size & {
  left: number;
  right: number;
  overflow: { left: boolean; right: boolean };
  /** the horizontal space occupied by each label, padding included, on the compressed scale */
  labelSpans: LabelSpan[];
};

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

/**
 * Returns how many Y rows sit between two visible labels.
 * The labels are identical and evenly spaced, so the cadence is the label height divided by the row height.
 * @internal
 */
export function getYAxisTickCadence(
  style: HeatmapStyle['yAxisLabel'],
  panelHeight: number,
  valuesCount: number,
): number {
  const rowHeight = panelHeight / valuesCount;
  if (!isFiniteNumber(rowHeight) || rowHeight <= 0) {
    return 1;
  }
  const labelHeight = style.fontSize + verticalPad(style.padding);
  return Math.min(valuesCount, Math.max(1, Math.ceil(labelHeight / rowHeight)));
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
  xScale: ResolvedHeatmapScale,
  style: HeatmapStyle['xAxisLabel'],
  formatter: HeatmapSpec['xAxisLabelFormatter'],
  ticks: Tick[],
  textMeasure: TextMeasure,
  containerWidth: number,
  surroundingSpace: [left: number, right: number],
  showOverlappingLabels: boolean,
  maxHeight = Infinity,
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

  const measuredLabels: MeasuredLabel[] = ticks.map((tick) => ({
    ...textMeasure(formatter(tick.value), style, style.fontSize),
    position: tick.position,
    align: getXLabelAlign(tick, style.rotation),
  }));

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
    const minRotation = isRotated ? Math.max(optimalRotation, rotationRad) : 0;
    const dimension =
      minRotation === rotationRad
        ? compressedScale
        : computeCompressedScale(style, measuredLabels, containerWidth, surroundingSpace, minRotation);

    // The flag only applies to categorical scales: rotated raster labels are never thinned.
    if (!isFiniteNumber(dimension.width) || !isCategoricalScale || showOverlappingLabels) {
      return axisSizeFromCompression(dimension, 1, minRotation, containerWidth, surroundingSpace);
    }

    // refit with only the labels kept at each cadence, so a hidden label no longer sets the width or insets.
    // a label that sets the right edge is already inside the fitted bound
    let thinnedAxis: ReturnType<typeof axisSizeFromCompression> | undefined;
    const getThinnedAxis = () => {
      if (thinnedAxis) return thinnedAxis;
      const fitted = fitCompressedScaleByCadence({
        style,
        labels: measuredLabels,
        containerWidth,
        surroundingSpace,
        rotation: minRotation,
        dimension,
        hideRightOverflow: false,
        skipLastPairOverlap: false,
      });
      thinnedAxis = axisSizeFromCompression(
        fitted.dimension,
        fitted.tickCadence,
        minRotation,
        containerWidth,
        surroundingSpace,
      );
      return thinnedAxis;
    };
    // The thinned labels keep the first one and can be steeper, so they don't always take less height
    const leavesRoomForCells = (allLabels: CompressedScale) =>
      allLabels.height < maxHeight || allLabels.height <= getThinnedAxis().height;

    // A slanted label's horizontal box overlaps its neighbor before the text does, so rotated labels
    // stay visible if a higher rotation clears their rotated boxes on the rendered panel.
    if (isRotated) {
      const compress = (rotation: Radian) =>
        rotation === minRotation
          ? dimension
          : computeCompressedScale(style, measuredLabels, containerWidth, surroundingSpace, rotation);
      const panelStep = (containerWidth - surroundingSpace[0] - surroundingSpace[1]) / ticks.length;
      const clearingRotation = getClearingRotation(measuredLabels, panelStep, rotationRad);
      if (clearingRotation !== undefined) {
        const clearing = compress(clearingRotation);
        if (isFiniteNumber(clearing.width)) {
          // The panel is shifted right by the axis left offset but keeps its width, so a label protruding past
          // the surrounding space pushes the last cells off the container.
          if (clearing.left <= surroundingSpace[0] && leavesRoomForCells(clearing)) {
            return axisSizeFromCompression(clearing, 1, clearingRotation, containerWidth, surroundingSpace);
          }
          // A steeper rotation protrudes less: keep every label at the smallest rotation that clears them
          // without shifting the panel further than the thinned labels would.
          const thinned = getThinnedAxis();
          const fittingRotation = getFittingRotation(compress, clearingRotation, thinned.left);
          const rotation =
            fittingRotation === undefined ? undefined : getClearingRotation(measuredLabels, panelStep, fittingRotation);
          const fitting = rotation === undefined ? undefined : compress(rotation);
          if (rotation !== undefined && fitting && fitsWithin(fitting, thinned.left) && leavesRoomForCells(fitting)) {
            return axisSizeFromCompression(fitting, 1, rotation, containerWidth, surroundingSpace);
          }
          return thinned;
        }
      }
    }

    return getThinnedAxis();
  }

  const compressedScale = computeCompressedScale(style, measuredLabels, containerWidth, surroundingSpace, rotationRad);
  // a raster label that sets the right edge still draws past the container
  const fitted = fitCompressedScaleByCadence({
    style,
    labels: measuredLabels,
    containerWidth,
    surroundingSpace,
    rotation: rotationRad,
    dimension: compressedScale,
    hideRightOverflow: true,
    // the domain end label of a linear scale is on the right edge and must not overlap
    skipLastPairOverlap: ticks.at(-1)?.position !== 1,
  });

  return axisSizeFromCompression(fitted.dimension, fitted.tickCadence, rotationRad, containerWidth, surroundingSpace);
}

/** absorbs the rounding of `step * sin(asin(height / step))`, which can land just under `height` */
const ROTATED_LABEL_CLEARANCE_EPSILON = 1e-6;

/**
 * True if two right aligned label boxes, rotated by `rotation` and `step` pixels apart horizontally, don't intersect.
 * The boxes clear each other when the step projected on the label direction exceeds the width of the next label,
 * that extends backward from its anchor, or the step projected on the label normal exceeds their average height.
 */
function rotatedLabelsClear(step: number, rotation: Radian, previous: Size, next: Size): boolean {
  return (
    step * Math.sin(rotation) + ROTATED_LABEL_CLEARANCE_EPSILON >= (previous.height + next.height) / 2 ||
    step * Math.cos(rotation) + ROTATED_LABEL_CLEARANCE_EPSILON >= next.width
  );
}

/**
 * Returns the smallest rotation, from `rotation` up to 90°, that clears every pair of neighboring labels
 * placed `step` pixels apart, or `undefined` if they collide even when vertical.
 * Raising the rotation only helps through the label normal, so the candidates are the requested rotation
 * and the angles where the step projected on the normal reaches the height of a pair.
 */
function getClearingRotation(labels: Size[], step: number, rotation: Radian): Radian | undefined {
  if (!isFiniteNumber(step) || step <= 0) return undefined;
  const candidates = new Set<Radian>([rotation]);
  for (let i = 1; i < labels.length; i++) {
    const previous = labels[i - 1];
    const next = labels[i];
    if (!previous || !next) continue;
    const angle = Math.asin(Math.min((previous.height + next.height) / 2 / step, 1));
    if (angle > rotation) candidates.add(angle);
  }
  return [...candidates]
    .sort((a, b) => a - b)
    .find((candidate) =>
      labels.every((label, i) => {
        const previous = labels[i - 1];
        return !previous || rotatedLabelsClear(step, candidate, previous, label);
      }),
    );
}

const FITTING_ROTATION_BISECTION_STEPS = 16;

function fitsWithin(dimension: CompressedScale, maxLeft: number): boolean {
  return isFiniteNumber(dimension.width) && dimension.left <= maxLeft;
}

/**
 * Returns the smallest rotation, from `rotation` up to 90°, whose compressed scale doesn't start after `maxLeft`,
 * or `undefined` if not even vertical labels fit. Steeper labels protrude less, so it is found by bisection.
 */
function getFittingRotation(
  compress: (angle: Radian) => CompressedScale,
  rotation: Radian,
  maxLeft: number,
): Radian | undefined {
  if (fitsWithin(compress(rotation), maxLeft)) return rotation;
  if (!fitsWithin(compress(Math.PI / 2), maxLeft)) return undefined;
  let low = rotation;
  let high = Math.PI / 2;
  for (let i = 0; i < FITTING_ROTATION_BISECTION_STEPS; i++) {
    const middle = (low + high) / 2;
    if (fitsWithin(compress(middle), maxLeft)) high = middle;
    else low = middle;
  }
  return high;
}

interface FitCompressedScaleArgs {
  style: HeatmapStyle['xAxisLabel'];
  labels: MeasuredLabel[];
  containerWidth: number;
  surroundingSpace: [number, number];
  rotation: Radian;
  dimension: CompressedScale;
  /**
   * Raster axes only. A label that sets the right edge still draws past the container.
   * Categorical axes already treat that edge as the fitted bound.
   */
  hideRightOverflow: boolean;
  /**
   * Raster axes only. The overlap check leaves out the last two visible labels, as it did before
   * categorical axes shared this fit, so existing time heatmaps keep their ticks.
   * Not applied when the last label is the domain end of a linear scale, on the right edge.
   */
  skipLastPairOverlap: boolean;
}

/**
 * Increases the tick cadence until the visible labels fit in the container.
 * Each attempt compresses the scale with only the labels that stay visible,
 * so hidden labels stop taking width and insets.
 */
function fitCompressedScaleByCadence({
  style,
  labels,
  containerWidth,
  surroundingSpace,
  rotation,
  dimension,
  hideRightOverflow,
  skipLastPairOverlap,
}: FitCompressedScaleArgs): { dimension: CompressedScale; tickCadence: number } {
  let tickCadence = 1;
  let fitted = dimension;

  // TODO refactor and move to monotonic hill climber and no mutations
  for (let i = 1; i < labels.length; i++) {
    // overflow.right names the label that set the compressed right edge. On a time axis that
    // label still sticks past the container, so the cadence has to rise. On a categorical axis
    // the edge is already the fitted bound, and a label that sets it without overlapping stays visible.
    const exceedsRightBound = hideRightOverflow && fitted.overflow.right;
    const checkedSpans = skipLastPairOverlap ? fitted.labelSpans.slice(0, -1) : fitted.labelSpans;
    if ((!hasOverlappingLabels(checkedSpans) && !exceedsRightBound) || !isFiniteNumber(fitted.width)) {
      break;
    }
    fitted = computeCompressedScale(
      style,
      labels.filter((_, index) => index % (i + 1) === 0),
      containerWidth,
      surroundingSpace,
      rotation,
    );
    tickCadence++;
  }

  return { dimension: fitted, tickCadence };
}

function axisSizeFromCompression(
  dimension: CompressedScale,
  tickCadence: number,
  minRotation: Radian,
  containerWidth: number,
  surroundingSpace: [number, number],
): Size & { right: number; left: number; tickCadence: number; minRotation: Radian } {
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
      minRotation,
    };
  }

  return {
    height: dimension.height,
    width: dimension.width,
    left: dimension.left,
    right: dimension.right,
    tickCadence,
    minRotation,
  };
}

function computeCompressedScale(
  style: HeatmapStyle['xAxisLabel'],
  labels: MeasuredLabel[],
  containerWidth: number,
  surroundingSpace: [number, number],
  rotation: Radian,
): CompressedScale {
  const { itemsPerSideSize, domainPositions, hMax } = labels.reduce<{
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
      acc.hMax = Math.max(acc.hMax, Math.abs(y[1] - y[0]));

      // describe the item width as the left and right vector size from the rotation origin
      acc.itemsPerSideSize.push([Math.abs(x[0]), Math.abs(x[1])]);

      acc.domainPositions.push(position);
      return acc;
    },
    { hMax: -Infinity, itemsPerSideSize: [], domainPositions: [] },
  );

  // account for the left and right space (Y axes, overflows etc)
  const globalDomainPositions = [0, ...domainPositions, 1];
  const globalItemWidth: [number, number][] = [[surroundingSpace[0], 0], ...itemsPerSideSize, [0, surroundingSpace[1]]];

  const { scaleMultiplier, bounds } = screenspaceMarkerScaleCompressor(
    globalDomainPositions,
    globalItemWidth,
    containerWidth,
  );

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

  const labelSpans = itemsPerSideSize.map<LabelSpan>(([leftSide, rightSide], i) => ({
    position: (domainPositions[i] ?? 0) * scaleMultiplier,
    before: leftSide + pad(style.padding, 'left'),
    after: rightSide + pad(style.padding, 'right'),
  }));

  return {
    // the horizontal space
    width: scaleMultiplier,
    right: maxRightExtent - scaleMultiplier,
    left: leftMargin,
    // the height represent the height of the max rotated bbox plus the padding and the vertical position of the rotation origin
    height: hMax + pad(style.padding, 'top') + style.fontSize / 2,
    labelSpans,
    overflow: {
      // true if a label exist protrude to the left making the scale shrink from the left
      // the current check is based on the way we construct globalItemWidth and globalDomainPositions
      left: bounds[0] !== 0,
      // true if a label protrudes past the items placed on the right edge making the scale shrink from the right
      right: rightExtent(bounds[1] ?? lastIndex) > maxRightExtent,
    },
  };
}
