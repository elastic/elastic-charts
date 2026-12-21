/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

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
import type { Point } from '../../../utils/point';
import { wrapText } from '../../../utils/text/wrap';
import type { BackgroundStyle } from '../../../utils/themes/theme';
import type { FlowLabelStyle, FlowNodeStyle, FunnelRatioStyle } from '../theme';
import type { FlowLabels, FlowLayout, FlowNodeGeometry, FlowText } from '../types';

const LEADING = 0.3;
const MAX_LINES = 2;
const MIN_CHARS = 2;
const ROW_GAP = 8;
const INSET = 2;
const SEPARATOR = { stroke: 1, vertical: 4, horizontal: 6 };

/** @internal */
export interface FunnelLabelInput {
  layout: FlowLayout<FunnelNode>;
  area: Dimensions;
  orientation: LayoutDirection;
  align: FunnelAlign;
  label: FlowLabelStyle;
  ratio: FunnelRatioStyle;
  format: {
    value: ValueFormatter;
    ratio: ValueFormatter;
  };
  styles: Map<string, FlowNodeStyle>;
  background: BackgroundStyle;
  locale: string;
  measure: TextMeasure;
}

interface Frame {
  area: Dimensions;
  orientation: LayoutDirection;
  align: FunnelAlign;
  padding: { step: number; stack: number };
}

interface OffBand {
  retained?: string;
  dropped?: { value: string; ratio: string; rect: Rectangle };
}

type TextPiece = Pick<FlowText, 'text' | 'font'> & { width: number };
type Anchor = Pick<FlowText, 'x' | 'y' | 'align'>;

/** Pieces are relative to the top left of the measured label. */
interface Label extends Size {
  pieces: (TextPiece & Point)[];
}

interface Composition {
  retained: Label;
  dropped: { label: Label; node: Rectangle } | null;
  refit: (room: number) => Label | null;
}

interface Span {
  start: number;
  end: number;
}

/** Positions along the value axis: y for stacked labels, x for inline labels. */
interface Placement {
  labels: { label: Label; at: number }[];
  line?: number;
}

interface Typesetter {
  size: number;
  advance: number;
  nameFont: Font;
  valueFont: Font;
  width(text: string, font: Font): number;
  fit(text: string, width: number, font: Font): TextPiece;
  wrap(text: string, width: number, limit: number): TextPiece[];
  height(lines: number): number;
  capacity(room: number): number;
}

/**
 * The labels of a funnel, as positioned texts and separator lines the renderer paints.
 *
 * A horizontal funnel stacks the name and value after each step. A vertical funnel puts them
 * in a row above it. A ratio that exceeds its band thickness moves into these gaps on its own.
 * A short node only affects its own ratio, which can move past the outer edge or be omitted.
 * @internal
 */
export function funnelLabels({
  layout,
  area,
  orientation,
  align,
  label,
  ratio,
  format,
  styles,
  background,
  locale,
  measure,
}: FunnelLabelInput): FlowLabels {
  const type = typesetter(label, locale, measure);
  const padding = typeof label.padding === 'number' ? { step: label.padding, stack: label.padding } : label.padding;
  const frame: Frame = { area, orientation, align, padding };

  const entries = ratio.visible ? collectRatios(layout.nodes, ratio.reference, format.ratio) : [];
  const horizontal = orientation === LayoutDirection.Horizontal;
  const fits = ({ x0, y0, x1, y1, text }: (typeof entries)[number]) =>
    horizontal ? type.width(text, type.nameFont) + 2 * INSET <= x1 - x0 : type.size + 2 * INSET <= y1 - y0;
  // a ratio stays on its band when it fits the band thickness, otherwise its step label carries it
  const onBand = entries.filter(fits);
  const offBand = entries.filter((entry) => !fits(entry));

  const steps = stepLabels(layout.nodes, offBand, frame, type, format.value);
  const ratios = bandRatios(onBand, frame, type, ratio, styles, background);

  return { texts: [...steps.texts, ...ratios], lines: steps.lines };
}

function typesetter(label: FlowLabelStyle, locale: string, measure: TextMeasure): Typesetter {
  const { fontSize: size, fontFamily, fontStyle, fontVariant, fontWeight, textColor } = label;
  const nameFont: Font = { fontFamily, fontStyle, fontVariant, fontWeight, textColor };
  const valueFont: Font = { ...nameFont, ...label.valueFont };
  const advance = Math.round(size * (1 + LEADING));
  const width = (text: string, font: Font) => measure(text, font, size).width;
  return {
    size,
    advance,
    nameFont,
    valueFont,
    width,
    fit: (text, max, font) => ({ ...fitText(measure, text, max, size, font), font }),
    wrap: (text, max, limit) =>
      wrapText(text, nameFont, size, max, limit, measure, locale, 'word', 'end', undefined, false)
        .filter(Boolean)
        .map((line) => ({ text: line, font: nameFont, width: width(line, nameFont) })),
    height: (lines) => (lines <= 0 ? 0 : (lines - 1) * advance + size),
    capacity: (room) => Math.max(0, Math.floor((room - size) / advance) + 1),
  };
}

function formatMetric(value: string, ratio?: string): string {
  return ratio ? `${value} (${ratio})` : value;
}

/** Formats a metric inline when it fits in `width`, or stacked across two lines otherwise */
function stackedMetric(value: string, ratio: string | undefined, width: number, type: Typesetter): TextPiece[] {
  const combined = formatMetric(value, ratio);
  if (!ratio || type.width(combined, type.valueFont) <= width) {
    const piece = type.fit(combined, width, type.valueFont);
    return piece.text ? [piece] : [];
  }
  return [type.fit(value, width, type.valueFont), type.fit(`(${ratio})`, width, type.valueFont)].filter(
    ({ text }) => text.length > 0,
  );
}

/**
 * The gap between a node and its neighbor along the flow, across the whole area, inset by `padding.step`
 * along the flow and by `padding.stack` across it
 */
function gap(node: Rectangle, { area, orientation, padding }: Frame, prev?: Rectangle, next?: Rectangle): Rectangle {
  const right = area.left + area.width;
  return orientation === LayoutDirection.Horizontal
    ? {
        x0: node.x1 + padding.step,
        x1: (next?.x0 ?? right) - padding.step,
        y0: area.top + padding.stack,
        y1: area.top + area.height - padding.stack,
      }
    : {
        x0: area.left + padding.stack,
        x1: right - padding.stack,
        y0: (prev?.y1 ?? area.top) + padding.step,
        y1: node.y0 - padding.step,
      };
}

function group(entries: ReturnType<typeof collectRatios>, format: ValueFormatter) {
  const metrics = new Map<number, OffBand>();
  for (const entry of entries) {
    const { depth, status, value } = entry.node;
    const step: OffBand = metrics.get(depth) ?? {};
    if (status === FunnelStatus.Retained) {
      step.retained = entry.text;
    } else {
      step.dropped = { value: format(value), ratio: entry.text, rect: entry };
    }
    metrics.set(depth, step);
  }
  return metrics;
}

function stepLabels(
  nodes: FlowNodeGeometry<FunnelNode>[],
  offBand: ReturnType<typeof collectRatios>,
  frame: Frame,
  type: Typesetter,
  format: ValueFormatter,
): FlowLabels {
  const metrics = group(offBand, format);
  const horizontal = frame.orientation === LayoutDirection.Horizontal;
  const compose = horizontal ? stacked : inline;
  // one label per step, so only the retained nodes and the gaps between them matter
  const retained = nodes.filter(({ node }) => node.status === FunnelStatus.Retained);

  const outputs = retained.flatMap(({ node, ...rect }, index) => {
    const box = gap(rect, frame, retained[index - 1], retained[index + 1]);
    const size = { width: box.x1 - box.x0, height: box.y1 - box.y0 };

    if (size.width < type.size * MIN_CHARS) return [];

    // measure what fits, then decide where it goes, then translate to chart coordinates
    const labels = compose(node.label, format(node.value), size, type, metrics.get(node.depth));
    if (!labels) return [];
    const placement = place(labels, box, frame);
    return [position(placement, box, horizontal, type.size)];
  });

  return {
    texts: outputs.flatMap(({ texts }) => texts),
    lines: outputs.flatMap(({ lines }) => lines),
  };
}

/** Reserve a line for the name. Once the metric is set, only the name can lose lines. */
function stacked(
  name: string,
  value: string,
  { width, height }: Size,
  type: Typesetter,
  metrics?: OffBand,
): Composition | null {
  // at least a name line and a value line
  if (height < type.height(2)) return null;

  const values = stackedMetric(value, metrics?.retained, width, type).slice(0, type.capacity(height) - 1);

  const stack = (rows: TextPiece[]): Label => ({
    width: Math.max(...rows.map((row) => row.width)),
    height: type.height(rows.length),
    pieces: rows.map((piece, index) => ({ ...piece, x: 0, y: index * type.advance })),
  });

  // the name wraps over the lines left after the metric, up to MAX_LINES
  const fit = (room: number): Label | null => {
    const limit = Math.min(MAX_LINES, type.capacity(room) - values.length);
    if (limit < 1) return null;
    const rows = [...type.wrap(name, width, limit), ...values];
    return rows.length ? stack(rows) : null;
  };

  const retained = fit(height);
  if (!retained) return null;

  const drop = metrics?.dropped;
  const rows = drop ? stackedMetric(drop.value, drop.ratio, width, type) : [];
  return {
    retained,
    dropped: drop && rows.length ? { label: stack(rows), node: drop.rect } : null,
    // keep the label as is when it already fits, or give up name lines
    refit: (room) => (retained.height <= room ? retained : fit(room)),
  };
}

/** Fit the metric first. A separator may shorten a visible name, but never remove it. */
function inline(
  name: string,
  value: string,
  { width, height }: Size,
  type: Typesetter,
  metrics?: OffBand,
): Composition | null {
  if (height < type.size) return null;
  // the metric fits first, and the name gets the rest of the row
  const metric = type.fit(formatMetric(value, metrics?.retained), width, type.valueFont);
  const reserve = metric.text ? metric.width + ROW_GAP : 0;

  const row = (...items: TextPiece[]): Label => {
    const pieces: Label['pieces'] = [];
    let end = 0;
    for (const item of items) {
      if (!item.text) continue;
      const x = pieces.length ? end + ROW_GAP : 0;
      pieces.push({ ...item, x, y: 0 });
      end = x + item.width;
    }
    return { width: end, height: type.size, pieces };
  };

  const title = type.fit(name, width - reserve, type.nameFont);
  if (!title.text && !metric.text) return null;
  const retained = row(title, metric);

  const drop = metrics?.dropped;
  let dropped: Composition['dropped'] = null;
  if (drop) {
    const text = formatMetric(drop.value, drop.ratio);
    const piece = { text, font: type.valueFont, width: type.width(text, type.valueFont) };
    if (piece.width <= width) dropped = { label: row(piece), node: drop.rect };
  }

  return {
    retained,
    dropped,
    refit(room) {
      // the metric itself is never trimmed to make room
      if (!metric.text || metric.width > room) return null;
      if (retained.width <= room) return retained;
      // shorten the name, but don't let it vanish
      const trimmed = type.fit(name, room - reserve, type.nameFont);
      return trimmed.text ? row(trimmed, metric) : null;
    },
  };
}

function anchor({ start, end }: Span, size: number, align: FunnelAlign): number {
  return align === FunnelAlign.Start ? start : end - size;
}

/** Align with the node, clamping to the gap only if the label stays inside the node. */
function beside(
  bounds: Span,
  node: Span,
  size: number,
  align: FunnelAlign,
  { inset, clearance }: { inset: number; clearance: number },
): number | null {
  const start = align === FunnelAlign.Start;
  // inset from the node's aligned edge, clamped so it doesn't overflow
  const at = start ? Math.min(node.start + inset, bounds.end - size) : Math.max(node.end - inset - size, bounds.start);
  const inside = at >= node.start && at + size <= node.end;

  // the retained label occupies the first `clearance` pixels from the aligned edge
  const clear = start ? at >= bounds.start + clearance : at + size <= bounds.end - clearance;
  return inside && clear ? at : null;
}

function place(
  { retained, dropped, refit }: Composition,
  box: Rectangle,
  { orientation, align, padding }: Frame,
): Placement {
  const horizontal = orientation === LayoutDirection.Horizontal;
  const span = ({ x0, x1, y0, y1 }: Rectangle): Span => (horizontal ? { start: y0, end: y1 } : { start: x0, end: x1 });
  const extent = horizontal ? 'height' : 'width';
  const bounds = span(box);

  // the retained label sits at the aligned edge of the gap
  const first = { label: retained, at: anchor(bounds, retained[extent], align) };
  if (!dropped) return { labels: [first] };

  const { label, node } = dropped;
  const size = label[extent];

  // prefer aligning the dropped label up with its node
  const aligned = beside(bounds, span(node), size, align, {
    inset: horizontal ? padding.stack : 0,
    clearance: retained[extent] + (horizontal ? SEPARATOR.vertical : ROW_GAP),
  });

  if (aligned !== null) {
    return { labels: [first, { label, at: aligned }] };
  }

  // otherwise, reserve a gap, the separator, another gap, and the dropped label
  const spacing = horizontal ? SEPARATOR.vertical : SEPARATOR.horizontal;
  const distance = 2 * spacing + SEPARATOR.stroke;
  const reserve = distance + size;

  // trim the retained label to the remaining room, or skip the dropped label if it can't be trimmed
  const kept = refit(bounds.end - bounds.start - reserve);
  if (!kept) return { labels: [first] };

  const at = anchor(bounds, kept[extent], align);
  const start = align === FunnelAlign.Start;

  // the far side of the retained label, where the separator and dropped label follow
  const edge = start ? at + kept[extent] : at;

  return {
    labels: [
      { label: kept, at },
      { label, at: start ? edge + distance : edge - reserve },
    ],
    line: start ? edge + distance / 2 : edge - distance / 2,
  };
}

function position({ labels, line }: Placement, box: Rectangle, horizontal: boolean, fontSize: number): FlowLabels {
  const texts = labels.flatMap(({ label, at }) => {
    // 'at' runs along the value axis
    const left = horizontal ? box.x0 : at;
    const top = horizontal ? at : box.y1 - label.height;
    return label.pieces.map(
      ({ text, font, x, y }): FlowText => ({
        text,
        font,
        fontSize,
        align: 'left',
        x: left + x,
        y: top + y,
      }),
    );
  });
  if (line === undefined) return { texts, lines: [] };

  // a horizontal rule as wide as the widest label, or a vertical tick as tall as the row
  const separator = horizontal
    ? { x1: box.x0, y1: line, x2: box.x0 + Math.max(...labels.map(({ label }) => label.width)), y2: line }
    : { x1: line, y1: box.y1 - fontSize, x2: line, y2: box.y1 };
  return { texts, lines: [separator] };
}

function collectRatios(
  nodes: FlowNodeGeometry<FunnelNode>[],
  reference: FunnelRatioStyle['reference'],
  format: ValueFormatter,
) {
  let zero: string | undefined;
  return nodes.flatMap((geom, index) => {
    const value = geom.node.ratio[reference];
    // the first step is the reference, so it has no ratio
    if (geom.node.depth === 0 || !Number.isFinite(value) || value === 0) return [];
    const text = format(value);

    // skip ratios that format the same as zero, e.g. 0.1% rounded to "0%"
    if (!text || text === (zero ??= format(0))) return [];

    // the outermost node of the step, the only one that can push its ratio past its edge
    const last = nodes[index + 1]?.node.depth !== geom.node.depth;
    return [{ ...geom, text, last }];
  });
}

function bandRatios(
  entries: ReturnType<typeof collectRatios>,
  frame: Frame,
  type: Typesetter,
  ratio: FunnelRatioStyle,
  styles: Map<string, FlowNodeStyle>,
  background: BackgroundStyle,
): FlowText[] {
  const horizontal = frame.orientation === LayoutDirection.Horizontal;

  return entries.flatMap((entry) => {
    const { node, text, last } = entry;
    const box = { width: type.width(text, type.nameFont), height: type.size };
    // along the value axis: `padding.stack` from the aligned edge, a small margin past the text
    const inside = horizontal
      ? entry.y1 - entry.y0 >= frame.padding.stack + box.height + INSET
      : entry.x1 - entry.x0 >= frame.padding.stack + box.width + INSET;

    // inside the node, past its outer edge when it's the last one, or not at all
    const pos = inside ? anchorInside(entry, box, frame) : last ? anchorOutside(entry, box, frame) : null;
    if (!pos) return [];

    // contrast with the node fill when inside, with the background when outside
    const color =
      ratio.textColor === ColorVariant.Adaptive
        ? fillTextColor(background.fallbackColor, inside ? styles.get(node.id)?.fill ?? null : null, background.color)
            .color.keyword
        : ratio.textColor;
    return [{ text, ...pos, font: { ...type.nameFont, textColor: color }, fontSize: type.size }];
  });
}

function anchorInside({ x0, y0, x1, y1 }: Rectangle, { height }: Size, { orientation, align, padding }: Frame): Anchor {
  const start = align === FunnelAlign.Start;
  if (orientation === LayoutDirection.Horizontal) {
    return { x: (x0 + x1) / 2, y: start ? y0 + padding.stack : y1 - padding.stack - height, align: 'center' };
  }
  return {
    x: start ? x0 + padding.stack : x1 - padding.stack,
    y: (y0 + y1) / 2 - height / 2,
    align: start ? 'left' : 'right',
  };
}

/** A text just past the outer edge of a node, or null when it would leave the area */
function anchorOutside(
  { x0, y0, x1, y1 }: Rectangle,
  { width, height }: Size,
  { area, orientation, align }: Frame,
): Anchor | null {
  const start = align === FunnelAlign.Start;
  if (orientation === LayoutDirection.Horizontal) {
    const y = start ? y1 + INSET : y0 - INSET - height;
    return y < area.top || y + height > area.top + area.height ? null : { x: (x0 + x1) / 2, y, align: 'center' };
  }
  const x = start ? x1 + INSET : x0 - INSET;
  const outside = start ? x + width > area.left + area.width : x - width < area.left;
  return outside ? null : { x, y: (y0 + y1) / 2 - height / 2, align: start ? 'left' : 'right' };
}
