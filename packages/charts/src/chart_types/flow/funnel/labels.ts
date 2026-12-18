/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelLayoutOptions } from './layout';
import type { FunnelNode } from './types';
import { FunnelAlign, FunnelStatus } from './types';
import { fillTextColor } from '../../../common/fill_text_color';
import type { Rectangle } from '../../../common/geometry';
import type { Font } from '../../../common/text_utils';
import { fitText } from '../../../common/text_utils';
import type { TextMeasure } from '../../../utils/bbox/canvas_text_bbox_calculator';
import type { ValueFormatter } from '../../../utils/common';
import { ColorVariant, LayoutDirection } from '../../../utils/common';
import type { Dimensions, Size } from '../../../utils/dimensions';
import { wrapText } from '../../../utils/text/wrap';
import type { BackgroundStyle } from '../../../utils/themes/theme';
import type { FlowLabelStyle, FlowNodeStyle, FunnelRatioStyle } from '../theme';
import type { FlowLabels, FlowLayout, FlowNodeGeometry, FlowText } from '../types';

const LINE_SPACING = 0.3;
const MIN_LABEL_WIDTH_RATIO = 4;
const ROW_GAP = 8;
const RATIO_PADDING = 2;

/** @internal */
export interface FunnelLabelDeps {
  valueFormatter: ValueFormatter;
  ratioFormatter: ValueFormatter;
  nodeStyles: Map<string, FlowNodeStyle>;
  background: BackgroundStyle;
  locale: string;
}

type TextLine = Pick<FlowText, 'text' | 'font'>;
/** Where a text is anchored: the point, and which side of the text sits on it */
type Anchor = Pick<FlowText, 'x' | 'y' | 'align'>;

/** Sets text in the label style: the fonts, their size, and how text is measured to fit a width */
interface Typesetter {
  fontSize: number;
  lineAdvance: number;
  nameFont: Font;
  valueFont: Font;
  width(text: string, font: Font): number;
  /** The text, truncated to `width`, with the width it ends up taking */
  fit(text: string, width: number, font: Font): TextLine & { width: number };
  wrap(text: string, width: number, maxLines: number): TextLine[];
}

/**
 * The labels of a funnel, as positioned texts the renderer paints.
 *
 * Each step is labeled in the gap next to it, and its ratios sit on its nodes.
 * Text never rotates: it truncates with an ellipsis, or disappears when it cannot fit.
 * @internal
 */
export function funnelLabels(
  layout: FlowLayout<FunnelNode>,
  area: Dimensions,
  { orientation, align }: FunnelLayoutOptions,
  { valueFormatter, ratioFormatter, nodeStyles, background, locale }: FunnelLabelDeps,
  label: FlowLabelStyle,
  ratio: FunnelRatioStyle,
  measure: TextMeasure,
): FlowLabels {
  const type = typesetter(label, measure, locale);
  const padding = typeof label.padding === 'number' ? { step: label.padding, stack: label.padding } : label.padding;
  const retained = layout.nodes.filter(({ node }) => node.status === FunnelStatus.Retained);

  const names = retained.flatMap(({ node, ...rect }, index) => {
    const gapRect = gap(rect, retained[index - 1], retained[index + 1], area, orientation, padding);
    // too narrow for a few characters
    if (gapRect.x1 - gapRect.x0 < type.fontSize * MIN_LABEL_WIDTH_RATIO) return [];
    const value = valueFormatter(node.value);
    return orientation === LayoutDirection.Horizontal
      ? stacked(node.label, value, gapRect, align, type)
      : inline(node.label, value, gapRect, align, type);
  });

  const placed = ratio.visible
    ? placeRatios({
        nodes: layout.nodes,
        reference: ratio.reference,
        ratioFormatter,
        area,
        orientation,
        align,
        padding: padding.stack,
        type,
      })
    : [];
  const ratios = placed.map(({ node, text, anchor, inside }): FlowText => {
    // `Adaptive` reads against the node the text sits on, or the background off it
    const color =
      ratio.textColor === ColorVariant.Adaptive
        ? fillTextColor(
            background.fallbackColor,
            inside ? nodeStyles.get(node.id)?.fill ?? null : null,
            background.color,
          ).color.keyword
        : ratio.textColor;
    return { text, ...anchor, font: { ...type.nameFont, textColor: color }, fontSize: type.fontSize };
  });

  return { texts: [...names, ...ratios] };
}

function typesetter(label: FlowLabelStyle, measure: TextMeasure, locale: string): Typesetter {
  const { fontSize, fontFamily, fontStyle, fontVariant, fontWeight, textColor } = label;
  const nameFont: Font = { fontFamily, fontStyle, fontVariant, fontWeight, textColor };
  return {
    fontSize,
    lineAdvance: Math.round(fontSize * (1 + LINE_SPACING)),
    nameFont,
    valueFont: { ...nameFont, ...label.valueFont },
    width: (text, font) => measure(text, font, fontSize).width,
    fit: (text, width, font) => ({ ...fitText(measure, text, width, fontSize, font), font }),
    wrap: (text, width, maxLines) =>
      wrapText(text, nameFont, fontSize, width, maxLines, measure, locale).map((line) => ({
        text: line,
        font: nameFont,
      })),
  };
}

/**
 * The gap between a node and its neighbor along the flow, across the whole area, inset by `padding.step`
 * along the flow and by `padding.stack` across it
 */
function gap(
  node: Rectangle,
  prev: Rectangle | undefined,
  next: Rectangle | undefined,
  area: Dimensions,
  orientation: LayoutDirection,
  { step, stack }: { step: number; stack: number },
): Rectangle {
  const right = area.left + area.width;
  const bottom = area.top + area.height;
  return orientation === LayoutDirection.Horizontal
    ? { x0: node.x1 + step, x1: (next?.x0 ?? right) - step, y0: area.top + stack, y1: bottom - stack }
    : { x0: area.left + stack, x1: right - stack, y0: (prev?.y1 ?? area.top) + step, y1: node.y0 - step };
}

/** The start of a block of `size` placed at the start or at the end of a span */
function offset(start: number, end: number, size: number, align: FunnelAlign): number {
  return align === FunnelAlign.Start ? start : end - size;
}

/** The name, wrapped over the lines the rect can spare, above the value, at its top or bottom */
function stacked(name: string, value: string, rect: Rectangle, align: FunnelAlign, type: Typesetter): FlowText[] {
  const { fontSize, lineAdvance } = type;
  const width = rect.x1 - rect.x0;
  const room = rect.y1 - rect.y0;
  if (room < lineAdvance + fontSize) return [];

  const lines = [
    ...type.wrap(name, width, Math.floor((room - fontSize) / lineAdvance)),
    type.fit(value, width, type.valueFont),
  ];
  const y = offset(rect.y0, rect.y1, (lines.length - 1) * lineAdvance + fontSize, align);
  // one under the other: an empty line keeps its place but is left out
  return lines
    .map((line, index): FlowText => ({ ...line, x: rect.x0, y: y + index * lineAdvance, align: 'left', fontSize }))
    .filter(({ text }) => text.length > 0);
}

/** The name then the value on the bottom line of the rect, at its start or end. The value keeps its room first. */
function inline(name: string, value: string, rect: Rectangle, align: FunnelAlign, type: Typesetter): FlowText[] {
  const { fontSize } = type;
  const width = rect.x1 - rect.x0;
  if (rect.y1 - rect.y0 < fontSize) return [];

  const fittedValue = type.fit(value, width, type.valueFont);
  const fittedName = type.fit(name, width - fittedValue.width - ROW_GAP, type.nameFont);
  const nameAdvance = fittedName.text.length > 0 ? fittedName.width + ROW_GAP : 0;
  const x = offset(rect.x0, rect.x1, nameAdvance + fittedValue.width, align);
  // the name, then the value after it, leaving out what was truncated away
  return [
    { ...fittedName, x },
    { ...fittedValue, x: x + nameAdvance },
  ]
    .filter(({ text }) => text.length > 0)
    .map(
      ({ text, font, x: left }): FlowText => ({ text, font, x: left, y: rect.y1 - fontSize, align: 'left', fontSize }),
    );
}

/**
 * The ratio of each node past the first step and where it is anchored: inside its node, or just past
 * the outer edge of the last node of a step when the node is too short for it. A node too short with no
 * room past it goes without, but none show when one is wider than its band.
 */
function placeRatios({
  nodes,
  reference,
  ratioFormatter,
  area,
  orientation,
  align,
  padding,
  type,
}: {
  nodes: FlowNodeGeometry<FunnelNode>[];
  reference: FunnelRatioStyle['reference'];
  ratioFormatter: ValueFormatter;
  area: Dimensions;
  orientation: LayoutDirection;
  align: FunnelAlign;
  padding: number;
  type: Typesetter;
}) {
  const horizontal = orientation === LayoutDirection.Horizontal;
  const atStart = align === FunnelAlign.Start;
  let zero: string | undefined;
  const ratios = nodes.flatMap(({ node, ...rect }, index) => {
    const ratio = node.ratio[reference];
    if (node.depth === 0 || !Number.isFinite(ratio) || ratio === 0) return [];
    const text = ratioFormatter(ratio);
    if (!text || text === (zero ??= ratioFormatter(0))) return [];
    const size = { width: type.width(text, type.nameFont), height: type.fontSize };
    // nodes are listed in stacking order: nothing is stacked past the last node of a step
    const last = nodes[index + 1]?.node.depth !== node.depth;
    return [{ node, rect, text, size, last }];
  });

  // every node spans its whole band, so a ratio wider than the band fits nowhere, inside or past it
  const fitBand = ratios.every(({ rect: { x0, y0, x1, y1 }, size }) =>
    horizontal ? x1 - x0 >= size.width + 2 * RATIO_PADDING : y1 - y0 >= size.height + 2 * RATIO_PADDING,
  );
  if (!fitBand) return [];

  return ratios.flatMap(({ node, rect, text, size, last }) => {
    const { x0, y0, x1, y1 } = rect;
    // along the value axis: `padding` from the aligned edge, a small margin past the text
    const inside = horizontal
      ? y1 - y0 >= padding + size.height + RATIO_PADDING
      : x1 - x0 >= padding + size.width + RATIO_PADDING;
    // inside: centered on the band, `padding` from the aligned edge
    const insideAnchor: Anchor = horizontal
      ? { x: (x0 + x1) / 2, y: atStart ? y0 + padding : y1 - padding - size.height, align: 'center' }
      : {
          x: atStart ? x0 + padding : x1 - padding,
          y: (y0 + y1) / 2 - size.height / 2,
          align: atStart ? 'left' : 'right',
        };
    const anchor = inside ? insideAnchor : last ? anchorOutside(rect, size, area, orientation, align) : null;
    return anchor ? [{ node, text, anchor, inside }] : [];
  });
}

/** A text just past the outer edge of a node, or null when it would leave the area */
function anchorOutside(
  { x0, y0, x1, y1 }: Rectangle,
  { width, height }: Size,
  area: Dimensions,
  orientation: LayoutDirection,
  align: FunnelAlign,
): Anchor | null {
  const atStart = align === FunnelAlign.Start;
  if (orientation === LayoutDirection.Horizontal) {
    const y = atStart ? y1 + RATIO_PADDING : y0 - RATIO_PADDING - height;
    return y < area.top || y + height > area.top + area.height ? null : { x: (x0 + x1) / 2, y, align: 'center' };
  }
  const x = atStart ? x1 + RATIO_PADDING : x0 - RATIO_PADDING;
  const outside = atStart ? x + width > area.left + area.width : x - width < area.left;
  return outside ? null : { x, y: (y0 + y1) / 2 - height / 2, align: atStart ? 'left' : 'right' };
}
