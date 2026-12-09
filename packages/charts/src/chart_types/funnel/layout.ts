/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import chroma from 'chroma-js';

import type { FunnelDatum, FunnelSpec } from './spec';
import type { FunnelStyle } from './theme';
import { colorToRgba, overrideOpacity } from '../../common/color_library_wrappers';
import type { Color } from '../../common/colors';
import { fillTextColor } from '../../common/fill_text_color';
import type { Pixels } from '../../common/geometry';
import type { FontWeight } from '../../common/text_utils';
import { fitText, maximiseFontSize } from '../../common/text_utils';
import type { Fill, Rect } from '../../geoms/types';
import type { FillBoundingBox } from '../../renderers/canvas/primitives/fill';
import { resolveLinearGradient } from '../../renderers/canvas/primitives/fill';
import type { TextFont } from '../../renderers/canvas/primitives/text';
import type { TextMeasure } from '../../utils/bbox/canvas_text_bbox_calculator';
import type { Size } from '../../utils/dimensions';
import type { Point } from '../../utils/point';
import { wrapText } from '../../utils/text/wrap';

const PADDING = 8;
const LINE_HEIGHT = 1.4;
const MAX_TITLE_LINES = 2;
/** between the text of a pill and its ends */
const PILL_PADDING = 6;
/** the most of the width that the names, and the counts, take when the steps go down */
const MAX_SIDE_SHARE = 0.3;
/** the most of the thickness of the flow that the share of the first step takes when the steps go right */
const MAX_VALUE_SHARE = 0.4;
/** WCAG 1.4.11, for the graphics needed to understand the chart */
const MIN_GRAPHIC_CONTRAST = 3;

/**
 * What the pointer is on: the name or the count of a step, which stand for its whole column, the step itself (the
 * flow in its column) or its dropoff
 * @internal
 */
export type FunnelTarget = 'column' | 'step' | 'dropoff';

/** @internal */
export interface FunnelHighlight {
  index: number;
  target: FunnelTarget;
}

interface FunnelText {
  text: string;
  x: number;
  /** of the middle of the text */
  y: number;
  font: TextFont;
  /** the rounded background of the text, if any */
  pill?: { rect: Rect; color: Color };
}

/** @internal */
export interface FunnelStep {
  index: number;
  datum: FunnelDatum;
  /** the datum value, non-negative and finite */
  value: number;
  color: Color;
  /** of the path to the next step: the color of the step made transparent, or the gradient */
  fill: Fill;
  /** the box of the whole flow, which the coordinates of a gradient are relative to */
  fillBox: FillBoundingBox;
  /** of the edges of the path: the color of the step, or a shade of it that stands out from the background */
  stroke: Color;
  /** around the bar, when its color is too close to the background */
  barOutline: Color | null;
  /** what was lost since the previous step, 0 for the first one */
  dropoff: number;
  ofFirst: number;
  ofPrevious: number;
  dropoffRatio: number;
  formatted: { value: string; ofFirst: string; ofPrevious: string; dropoff: string; dropoffRatio: string };
  /** at the start of the column, in the color of the step */
  bar: Rect;
  /** svg path of the path from the bar to the next one, null for the last step */
  path: string | null;
  /** svg path of the free edges of the path, left open */
  edges: string;
  /** svg path of what this step lost: on the free sides of its bar, up to where the previous step was */
  dropoffFlow: string | null;
  /** the bar with what it lost, which the tooltip goes next to */
  anchor: Rect;
  /** the line before the column, null for the first one */
  separator: Rect | null;
  /** what of this step is under a point, if anything */
  pick: (point: Point) => FunnelTarget | null;
  texts: FunnelText[];
}

/** @internal */
export interface FunnelLayoutInput {
  spec: FunnelSpec;
  style: FunnelStyle;
  palette: Color[];
  background: Color;
  locale: string;
  size: Size;
  measure: TextMeasure;
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

const textFont = (
  { fontFamily }: FunnelStyle,
  fontSize: Pixels,
  fontWeight: FontWeight,
  textColor: Color,
  align: TextFont['align'],
): TextFont => ({
  fontFamily,
  fontStyle: 'normal',
  fontVariant: 'normal',
  fontWeight,
  textColor,
  fontSize,
  align,
  baseline: 'middle',
});

/** the color, or a shade of it, that stands out from the background as a graphic of its own */
function contrastingShade(color: Color, background: Color): Color {
  if (chroma.contrast(color, background) >= MIN_GRAPHIC_CONTRAST) return color;
  const darken = chroma(background).luminance() > 0.5;
  let shade = chroma(color);
  for (let i = 0; i < 10 && chroma.contrast(shade, background) < MIN_GRAPHIC_CONTRAST; i++) {
    shade = darken ? shade.darken(0.5) : shade.brighten(0.5);
  }
  return shade.hex();
}

/**
 * Lays out the steps in columns of equal size, with the name of each step, then a bar whose thickness is its value,
 * then its count. A path joins each bar to the next one, and what a step lost since the previous one is drawn on
 * the free side of its bar. The bars sit on the side of the names, in the middle or on the side of the counts. The
 * geometry is computed along the steps (`f`, for flow) and across them (`v`), then turned into x and y by the
 * orientation.
 * @internal
 */
export function funnelLayout({ spec, style, palette, background, locale, size, measure }: FunnelLayoutInput) {
  const { data, valueFormatter, percentFormatter, orientation, alignment } = spec;
  const vertical = orientation === 'vertical';
  const toPoint = (f: number, v: number) => (vertical ? { x: v, y: f } : { x: f, y: v });
  const toPath = (f: number, v: number) => (vertical ? `${v} ${f}` : `${f} ${v}`);

  const contrastOptions = {
    darkColor: colorToRgba(style.textDarkColor),
    lightColor: colorToRgba(style.textLightColor),
  };
  const textOver = (fill: Color | null) => fillTextColor(background, fill, background, contrastOptions).color.keyword;
  const onBackground = textOver(null);

  const values = data.map(({ value }) => (Number.isFinite(value) ? Math.max(0, value) : 0));
  const maxValue = Math.max(0, ...values);
  const steps = data.map((datum, index) => {
    const value = values[index] ?? 0;
    const previous = values[index - 1] ?? value;
    const dropoff = Math.max(0, previous - value);
    const ofFirst = ratio(value, values[0] ?? 0);
    const ofPrevious = ratio(value, previous);
    const dropoffRatio = ratio(dropoff, previous);
    const formatted = {
      value: valueFormatter(value),
      ofFirst: percentFormatter(ofFirst),
      ofPrevious: percentFormatter(ofPrevious),
      dropoff: valueFormatter(dropoff),
      dropoffRatio: percentFormatter(dropoffRatio),
    };
    return { index, datum, value, dropoff, ofFirst, ofPrevious, dropoffRatio, formatted };
  });

  const lineHeight = style.fontSize * LINE_HEIGHT;
  const titleLineHeight = style.titleFontSize * LINE_HEIGHT;
  const titleFont = textFont(style, style.titleFontSize, style.titleWeight, onBackground, 'left');
  const countFont = textFont(style, style.fontSize, 400, style.subduedTextColor, 'left');
  const pillText = (text: string, pill: Color) => ({
    text,
    font: textFont(style, style.fontSize, 500, textOver(pill), 'left'),
    pill,
  });
  // the count of each step, and how it changed from the previous one, in a pill
  const footers = steps.map(({ index, dropoff, ofPrevious, formatted }) => [
    { text: formatted.value, font: countFont, pill: null },
    ...(index === 0
      ? []
      : [
          dropoff > 0
            ? pillText(`-${formatted.dropoffRatio}`, style.dropoffColor)
            : pillText(`+${percentFormatter(ofPrevious - 1)}`, style.border),
        ]),
  ]);
  const gap = style.fontSize / 2;
  const pieceWidth = ({ text, font, pill }: { text: string; font: TextFont; pill: Color | null }) =>
    measure(text, font, font.fontSize).width + (pill ? 2 * PILL_PADDING : 0);
  const footerWidths = footers.map(
    (pieces) => pieces.reduce((sum, piece) => sum + pieceWidth(piece), 0) + gap * (pieces.length - 1),
  );

  const flowLength = vertical ? size.height : size.width;
  const valueLength = vertical ? size.width : size.height;
  const slotSize = flowLength / data.length;
  const sideMax = valueLength * MAX_SIDE_SHARE;
  const titleWidth = vertical
    ? Math.min(
        sideMax,
        Math.max(0, ...steps.map(({ datum }) => measure(datum.label, titleFont, style.titleFontSize).width)),
      )
    : slotSize - 2 * PADDING;
  const titleLines = steps.map(({ datum }) =>
    wrapText(datum.label, titleFont, style.titleFontSize, titleWidth, MAX_TITLE_LINES, measure, locale),
  );
  const maxTitleLines = Math.max(1, ...titleLines.map((lines) => lines.length));
  const valueStart = (vertical ? titleWidth : maxTitleLines * titleLineHeight) + 2 * PADDING;
  const valueEnd =
    valueLength - (vertical ? Math.min(sideMax, Math.max(0, ...footerWidths)) : lineHeight) - 2 * PADDING;
  // the share of the first step: one size for all steps, the largest that fits in every column
  const valueBox = vertical
    ? { width: valueEnd - valueStart - 2 * PADDING, height: slotSize - 2 * PADDING }
    : { width: slotSize - 2 * PADDING, height: (valueEnd - valueStart) * MAX_VALUE_SHARE };
  const valueFont = textFont(style, style.maxValueFontSize, 700, onBackground, 'center');
  const valueFontSize = Math.min(
    ...steps.map(({ formatted }) => {
      const fontSize = maximiseFontSize(
        measure,
        formatted.ofFirst,
        valueFont,
        style.minValueFontSize,
        style.maxValueFontSize,
        valueBox.width,
        valueBox.height,
      );
      return Number.isFinite(fontSize) ? fontSize : style.minValueFontSize;
    }),
  );

  // room past the bars for the shares that do not fit in them
  const valueAcross = vertical
    ? Math.max(0, ...steps.map(({ formatted }) => measure(formatted.ofFirst, valueFont, valueFontSize).width))
    : valueFontSize;
  const labelRoom = valueAcross + PADDING;
  const [first, last] = [valueStart + PADDING, valueEnd - PADDING];
  const maxThickness = Math.max(0, last - first - labelRoom);
  const thicknesses = steps.map(({ value }) => ratio(value, maxValue) * maxThickness);
  const thickness = (i: number) => thicknesses[i] ?? 0;
  // the line the bars sit on, and the share of their thickness before that line
  const [anchor, before] =
    alignment === 'top' ? [first, 0] : alignment === 'bottom' ? [last, 1] : [(first + labelRoom + last) / 2, 0.5];
  /** the edge before (`side` -1) or after (1) the anchor of a flow `t` thick */
  const edge = (side: number, t: number) => (side < 0 ? anchor - before * t : anchor + (1 - before) * t);
  const contains = (v: number, t: number) => v >= edge(-1, t) && v < edge(1, t);
  /** the sides whose edge moves with the thickness: not the one on the anchor */
  const freeSides = [-1, 1].filter((side) => (side < 0 ? before > 0 : before < 1));

  const start = (i: number) => i * slotSize;
  const barLength = Math.max(0, (slotSize - 2 * PADDING) * style.barSize);
  const barStart = (i: number) => start(i) + PADDING;
  const toRect = (f: number, df: number, v: number, dv: number): Rect =>
    vertical ? { x: v, y: f, width: dv, height: df } : { x: f, y: v, width: df, height: dv };
  /** an edge from `f0`, at the thickness `t0`, curving to `t1` at `f1` */
  const edgePath = (side: number, f0: number, f1: number, t0: number, t1: number) => {
    // control points at a third and two thirds of the way, flat at both ends
    const c1 = f0 + (f1 - f0) / 3;
    const c2 = f0 + ((f1 - f0) * 2) / 3;
    const at = (f: number, t: number) => toPath(f, edge(side, t));
    return `M${at(f0, t0)}C${at(c1, t0)} ${at(c2, t1)} ${at(f1, t1)}`;
  };
  const afterEdge = (f: number, t: number) => toPath(f, edge(1, t));
  /** the path between its two edges: along the one before the anchor, then back along the one after it */
  const pathBetween = (f0: number, f1: number, t0: number, t1: number) => {
    const c1 = f0 + (f1 - f0) / 3;
    const c2 = f0 + ((f1 - f0) * 2) / 3;
    return (
      `${edgePath(-1, f0, f1, t0, t1)}` +
      `L${afterEdge(f1, t1)}C${afterEdge(c2, t1)} ${afterEdge(c1, t0)} ${afterEdge(f0, t0)}Z`
    );
  };
  const fillBox: FillBoundingBox = vertical
    ? { x0: edge(-1, maxThickness), y0: 0, x1: edge(1, maxThickness), y1: flowLength }
    : { x0: 0, y0: edge(-1, maxThickness), x1: flowLength, y1: edge(1, maxThickness) };
  /** the gradient of the theme, with `x` along the steps and `y` across them */
  const gradientFor = (color: Color) => {
    const gradient = style.gradient && resolveLinearGradient(style.gradient, color, 1);
    return gradient && vertical
      ? { ...gradient, x0: gradient.y0, y0: gradient.x0, x1: gradient.y1, y1: gradient.x1 }
      : gradient;
  };
  /** the strips on the free sides of the bar of step `i`, from its thickness to the one of the previous step */
  const dropoffPath = (i: number) => {
    const [f0, f1] = [barStart(i), barStart(i) + barLength];
    const strip = (side: number) => {
      const [v0, v1] = [edge(side, thickness(i)), edge(side, thickness(i - 1))];
      return `M${toPath(f0, v0)}L${toPath(f1, v0)}L${toPath(f1, v1)}L${toPath(f0, v1)}Z`;
    };
    return freeSides.map(strip).join('');
  };

  return steps.map((step, index): FunnelStep => {
    const color = step.datum.color ?? palette[0] ?? onBackground;
    const fill: Fill = {
      color: overrideOpacity(colorToRgba(color), (opacity) => opacity * style.fillOpacity),
      gradient: gradientFor(color),
    };
    const s = start(index);
    const e = s + slotSize;
    const [b0, b1] = [barStart(index), barStart(index) + barLength];
    const barMiddle = (b0 + b1) / 2;
    const t = thickness(index);
    // the bar with what it lost: as thick as the previous step
    const ghost = index > 0 ? Math.max(t, thickness(index - 1)) : t;

    const lines = titleLines[index] ?? [];
    const firstTitleY = vertical
      ? barMiddle - ((lines.length - 1) * titleLineHeight) / 2
      : PADDING + titleLineHeight / 2;
    const texts: FunnelText[] = lines.map((text, k) => ({
      text,
      x: vertical ? PADDING : b0,
      y: firstTitleY + k * titleLineHeight,
      font: titleFont,
    }));
    const value = fitText(measure, step.formatted.ofFirst, valueBox.width, valueFontSize, valueFont);
    // on a centered bar when it fits in it, else past what the bar lost: after it on top, before it otherwise
    const across = vertical ? value.width : valueFontSize;
    const along = vertical ? valueFontSize : value.width;
    const inside = before === 0.5 && t >= across + PADDING && barLength >= along + PADDING;
    const outside = across / 2 + PADDING / 2;
    const valueV = inside ? anchor : before === 0 ? edge(1, ghost) + outside : edge(-1, ghost) - outside;
    texts.push({
      text: value.text,
      ...toPoint(barMiddle, valueV),
      font: { ...valueFont, fontSize: valueFontSize, textColor: inside ? textOver(color) : onBackground },
    });
    const footer = footers[index] ?? [];
    let x = vertical ? valueEnd + PADDING : b0;
    const footerY = vertical ? barMiddle : valueEnd + PADDING + lineHeight / 2;
    for (const piece of footer) {
      const width = pieceWidth(piece);
      const { text, font, pill } = piece;
      texts.push(
        pill
          ? {
              text,
              x: x + PILL_PADDING,
              y: footerY,
              font,
              pill: { rect: { x, y: footerY - lineHeight / 2, width, height: lineHeight }, color: pill },
            }
          : { text, x, y: footerY, font },
      );
      x += width + gap;
    }

    const pick = (point: Point): FunnelTarget | null => {
      const [f, v] = vertical ? [point.y, point.x] : [point.x, point.y];
      if (f < s || f >= e || v < 0 || v >= valueLength) return null;
      if (v < valueStart || v >= valueEnd) return 'column';
      const onBar = f >= b0 && f < b1;
      // the rest of the column is the step: its bar and the path to the next one
      return step.dropoff > 0 && onBar && contains(v, ghost) && !contains(v, t) ? 'dropoff' : 'step';
    };

    const stroke = contrastingShade(color, background);
    return {
      ...step,
      color,
      fill,
      fillBox,
      stroke,
      barOutline: stroke === color ? null : stroke,
      bar: toRect(b0, barLength, edge(-1, t), t),
      ...(index + 1 < data.length
        ? {
            path: pathBetween(b1, barStart(index + 1), t, thickness(index + 1)),
            edges: freeSides.map((side) => edgePath(side, b1, barStart(index + 1), t, thickness(index + 1))).join(''),
          }
        : { path: null, edges: '' }),
      dropoffFlow: step.dropoff > 0 ? dropoffPath(index) : null,
      anchor: toRect(b0, barLength, edge(-1, ghost), ghost),
      separator:
        index === 0
          ? null
          : vertical
            ? { x: 0, y: s - 0.5, width: valueLength, height: 1 }
            : { x: s - 0.5, y: 0, width: 1, height: valueLength },
      pick,
      texts,
    };
  });
}
