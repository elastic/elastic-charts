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
import type { Range } from '../../../utils/domain';
import type { Point } from '../../../utils/point';
import { wrapText } from '../../../utils/text/wrap';
import type { BackgroundStyle, Truncate } from '../../../utils/themes/theme';
import type { FlowLabelStyle, FlowNodeStyle, FunnelRatioStyle } from '../theme';
import type { FlowLabels, FlowLayout, FlowNodeGeometry, FlowText } from '../types';

const LEADING = 0.3;
const MIN_CHARS = 2;
const ROW_GAP = 8;
const BAND_PADDING = { across: 1, along: 2 };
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

type NodeGeometry = FlowNodeGeometry<FunnelNode>;

/** A formatted value, and the ratio of its node when it's worth showing */
interface Metric {
  value: string;
  ratio?: string;
}

type StepNode = NodeGeometry & { metric: Metric };

/** The nodes of a step: always a retained one, and a dropped one when the step lost something */
interface Step {
  retained: StepNode;
  dropped?: StepNode;
}

type TextSegment = Pick<FlowText, 'text' | 'font'> & { width: number };
type Anchor = Pick<FlowText, 'x' | 'y' | 'align'>;

/** Segments are relative to the top left of the measured label. */
interface Label extends Size {
  segments: (TextSegment & Point)[];
}

interface Composition {
  retained: Label;
  dropped: Label | null;
  refit: (room: number) => Label | null;
}
/**
 * The labels of a funnel, as positioned texts and separator lines the renderer paints.
 *
 * There are two kinds of labels, drawn independently:
 * - on-band labels: the ratio of a node, drawn inside it (`onBandLabels`)
 * - off-band labels: one step label per step, in the gap after it (`offBandLabels`)
 *
 * With wide bands, ratios stay on their nodes and the step label shows the name, the retained value, and the
 * drop-off value aligned with its node:
 *
 *   ┌────────┐          ┌────────┐
 *   │        │ Visits   │  40%   │ Cart
 *   │        │ 100      │        │ 40
 *   │        │          ├────────┤
 *   │        │          │  60%   │ 60
 *   └────────┘          └────────┘
 *
 * When any ratio is wider than its band, the step labels carry them all alongside the values:
 *
 *   ┌──┐          ┌──┐
 *   │  │ Visits   │  │ Cart
 *   │  │ 100      │  │ 40 (40%)
 *   │  │          ├──┤ 60 (60%)
 *   │  │          │  │
 *   └──┘          └──┘
 *
 * If the drop-off label can't line up with its node without overlapping, a separator follows the step label,
 * and the name gives up lines to make room. If even that doesn't fit, the drop-off label is omitted:
 *
 *   ┌──┐          ┌──┐ Cart
 *   │  │ Visits   ├──┤ 15 (15%)
 *   │  │ 100      │  │ ────────
 *   │  │          │  │ 85 (85%)
 *   └──┘          └──┘
 *
 * A vertical funnel puts the same pieces in one row above each step, separated by a vertical tick.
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

  const horizontal = orientation === LayoutDirection.Horizontal;
  const nodes = layout.nodes.map(
    (geom): StepNode => ({
      ...geom,
      metric: { value: format.value(geom.node.value), ratio: formatRatio(geom.node, ratio, format.ratio) },
    }),
  );

  // ratios stay on their bands only when all of them fit, otherwise the step labels carry them all
  const onBandRatios = nodes.every(
    ({ metric, x0, y0, x1, y1 }) =>
      !metric.ratio ||
      (horizontal
        ? type.width(metric.ratio, type.nameFont) + 2 * BAND_PADDING.across <= x1 - x0
        : type.size + 2 * BAND_PADDING.across <= y1 - y0),
  );

  const steps = groupSteps(nodes);
  const offBand = offBandLabels(steps, onBandRatios, frame, type);
  const onBand = onBandRatios ? onBandLabels(steps, frame, type, ratio, styles, background) : [];

  return { texts: [...offBand.texts, ...onBand], lines: offBand.lines };
}

function typesetter(label: FlowLabelStyle, locale: string, measure: TextMeasure) {
  const { fontSize: size, fontFamily, fontStyle, fontVariant, fontWeight, textColor, truncate } = label;
  const nameFont: Font = { fontFamily, fontStyle, fontVariant, fontWeight, textColor };
  const valueFont: Font = { ...nameFont, ...label.valueFont };
  const lineHeight = Math.round(size * (1 + LEADING));
  const wrapLines = Math.floor(label.wrapLines);
  const width = (text: string, font: Font) => measure(text, font, size).width;
  const fit = (text: string, max: number, font: Font, side: Truncate = 'end'): TextSegment => ({
    ...fitText(measure, text, max, size, font, side),
    font,
  });
  return {
    size,
    lineHeight,
    wrapLines: wrapLines >= 1 ? wrapLines : 1,
    truncate,
    nameFont,
    valueFont,
    width,
    fit,
    wrap: (text: string, max: number, limit: number) => {
      if (limit <= 1) {
        const segment = fit(text, max, nameFont, truncate);
        return segment.text ? [segment] : [];
      }
      return wrapText(text, nameFont, size, max, limit, measure, locale, 'word', truncate)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => ({ text: line, font: nameFont, width: width(line, nameFont) }));
    },
    // the last line only needs the font size, every line above it a full line height
    height: (lines: number) => (lines <= 0 ? 0 : (lines - 1) * lineHeight + size),
    lines: (height: number) => (height < size ? 0 : Math.floor((height - size) / lineHeight) + 1),
  };
}

type Typesetter = ReturnType<typeof typesetter>;

function formatMetric({ value, ratio }: Metric): string {
  return ratio ? `${value} (${ratio})` : value;
}

/** Formats a metric inline when it fits in `width`, or stacked across two lines otherwise */
function stackedMetric(metric: Metric, width: number, type: Typesetter): TextSegment[] {
  const { value, ratio } = metric;
  const combined = formatMetric(metric);
  if (!ratio || type.width(combined, type.valueFont) <= width) {
    const segment = type.fit(combined, width, type.valueFont);
    return segment.text ? [segment] : [];
  }
  return [type.fit(value, width, type.valueFont), type.fit(`(${ratio})`, width, type.valueFont)].filter(
    ({ text }) => text.length > 0,
  );
}

/**
 * The gap between two consecutive nodes along the flow, or between a node and the area edge when the other is missing,
 * across the whole area. Inset by `padding.step` along the flow and by `padding.stack` across it
 */
function gapBox(
  before: Rectangle | undefined,
  after: Rectangle | undefined,
  { area, orientation, padding }: Frame,
): Rectangle {
  return orientation === LayoutDirection.Horizontal
    ? {
        x0: (before?.x1 ?? area.left) + padding.step,
        x1: (after?.x0 ?? area.left + area.width) - padding.step,
        y0: area.top + padding.stack,
        y1: area.top + area.height - padding.stack,
      }
    : {
        x0: area.left + padding.stack,
        x1: area.left + area.width - padding.stack,
        y0: (before?.y1 ?? area.top) + padding.step,
        y1: (after?.y0 ?? area.top + area.height) - padding.step,
      };
}

function groupSteps(nodes: StepNode[]): Step[] {
  const dropped = new Map<number, StepNode>();
  for (const item of nodes) {
    if (item.node.status === FunnelStatus.Dropped) dropped.set(item.node.depth, item);
  }
  return nodes
    .filter(({ node }) => node.status === FunnelStatus.Retained)
    .map((retained) => ({ retained, dropped: dropped.get(retained.node.depth) }));
}

/** The step labels in the gaps between the bands, carrying the ratios when they're not on the bands */
function offBandLabels(steps: Step[], onBandRatios: boolean, frame: Frame, type: Typesetter): FlowLabels {
  const horizontal = frame.orientation === LayoutDirection.Horizontal;
  const compose = horizontal ? stacked : inline;
  const first = steps[0]?.retained;
  const second = steps[1]?.retained;
  if (!first) return { texts: [], lines: [] };

  const gap = horizontal || second ? gapBox(first, second, frame) : gapBox(undefined, first, frame);
  const origin = horizontal ? first.x1 : (second ?? first).y0;

  const outputs = steps.flatMap(({ retained, dropped }) => {
    // the first gap, moved along the flow to this node
    const offset = (horizontal ? retained.x1 : retained.y0) - origin;
    const box = horizontal
      ? { ...gap, x0: gap.x0 + offset, x1: gap.x1 + offset }
      : { ...gap, y0: gap.y0 + offset, y1: gap.y1 + offset };
    const size = { width: box.x1 - box.x0, height: box.y1 - box.y0 };

    if (size.width < type.size * MIN_CHARS) return [];

    const metricOf = (node: StepNode): Metric => (onBandRatios ? { value: node.metric.value } : node.metric);
    const dropOff = dropped ? metricOf(dropped) : undefined;

    // measure what fits, then decide where it goes, then translate to chart coordinates
    const labels = compose(retained.node.label, metricOf(retained), dropOff, size, type);
    if (!labels) return [];
    return [layoutStepLabel(labels, dropped, box, frame, type.size)];
  });

  return {
    texts: outputs.flatMap(({ texts }) => texts),
    lines: outputs.flatMap(({ lines }) => lines),
  };
}

function stacked(
  name: string,
  metric: Metric,
  dropOff: Metric | undefined,
  { width, height }: Size,
  type: Typesetter,
): Composition | null {
  // at least a name line and a value line
  if (height < type.height(2)) return null;

  const values = stackedMetric(metric, width, type).slice(0, type.lines(height) - 1);

  const stack = (rows: TextSegment[]): Label => ({
    width: Math.max(...rows.map((row) => row.width)),
    height: type.height(rows.length),
    segments: rows.map((segment, index) => ({ ...segment, x: 0, y: index * type.lineHeight })),
  });

  const fit = (room: number): Label | null => {
    const limit = Math.min(type.wrapLines, type.lines(room) - values.length);
    if (limit < 1) return null;
    const rows = [...type.wrap(name, width, limit), ...values];
    return rows.length ? stack(rows) : null;
  };

  const retained = fit(height);
  if (!retained) return null;

  const rows = dropOff ? stackedMetric(dropOff, width, type) : [];
  return {
    retained,
    dropped: rows.length ? stack(rows) : null,
    // keep the label as is when it already fits, or give up name lines
    refit: (room) => (retained.height <= room ? retained : fit(room)),
  };
}

function inline(
  name: string,
  metric: Metric,
  dropOff: Metric | undefined,
  { width, height }: Size,
  type: Typesetter,
): Composition | null {
  if (height < type.size) return null;
  // the metric fits first, and the name gets the rest of the row. The ratio is dropped rather than truncated
  const combined = formatMetric(metric);
  const fitted = type.width(combined, type.valueFont) <= width ? combined : metric.value;
  const valueSegment = type.fit(fitted, width, type.valueFont);
  const reserve = valueSegment.text ? valueSegment.width + ROW_GAP : 0;

  // a row with nothing to show, or wider than the gap, is left out
  const row = (...items: TextSegment[]): Label | null => {
    const segments: Label['segments'] = [];
    let end = 0;
    for (const item of items) {
      if (!item.text) continue;
      const x = segments.length ? end + ROW_GAP : 0;
      segments.push({ ...item, x, y: 0 });
      end = x + item.width;
    }
    return segments.length && end <= width ? { width: end, height: type.size, segments } : null;
  };

  const nameSegment = type.fit(name, width - reserve, type.nameFont, type.truncate);
  const retained = row(nameSegment, valueSegment);
  if (!retained) return null;

  // the drop-off metric is never truncated, it's either whole or left out
  const dropText = dropOff && formatMetric(dropOff);

  return {
    retained,
    dropped: dropText
      ? row({ text: dropText, font: type.valueFont, width: type.width(dropText, type.valueFont) })
      : null,
    refit(room) {
      // the metric itself is never trimmed to make room
      if (!valueSegment.text || valueSegment.width > room) return null;
      if (retained.width <= room) return retained;
      // shorten the name, but don't let it vanish
      const trimmed = type.fit(name, room - reserve, type.nameFont, type.truncate);
      return trimmed.text ? row(trimmed, valueSegment) : null;
    },
  };
}

function anchor([start, end]: Range, size: number, align: FunnelAlign): number {
  return align === FunnelAlign.Start ? start : end - size;
}

/**
 * Positions the step label at the aligned edge of the gap, and the drop-off label when there is room for it,
 * in chart coordinates
 */
function layoutStepLabel(
  { retained, dropped, refit }: Composition,
  droppedNode: Rectangle | undefined,
  box: Rectangle,
  { orientation, align, padding }: Frame,
  fontSize: number,
): FlowLabels {
  const horizontal = orientation === LayoutDirection.Horizontal;
  const start = align === FunnelAlign.Start;

  // positions run along the value axis: y for stacked labels, x for inline labels
  const span = ({ x0, x1, y0, y1 }: Rectangle): Range => (horizontal ? [y0, y1] : [x0, x1]);
  const extent = horizontal ? 'height' : 'width';
  const bounds = span(box);

  const place = (label: Label, at: number): FlowText[] => {
    const left = horizontal ? box.x0 : at;
    const top = horizontal ? at : box.y1 - label.height;
    return label.segments.map(
      ({ text, font, x, y }): FlowText => ({ text, font, fontSize, align: 'left', x: left + x, y: top + y }),
    );
  };

  // the step label at the aligned edge, without a drop-off label
  const withoutDropOff = (label: Label): FlowLabels => ({
    texts: place(label, anchor(bounds, label[extent], align)),
    lines: [],
  });

  if (!dropped || !droppedNode) return withoutDropOff(retained);

  const size = dropped[extent];

  // prefer aligning the dropped label with its node if it doesnt overflow with retained
  const alignedWith = (node: Range): number | null => {
    const inset = horizontal ? padding.stack : 0;
    const minOffset = retained[extent] + (horizontal ? SEPARATOR.vertical : ROW_GAP);
    const at = start ? Math.min(node[0] + inset, bounds[1] - size) : Math.max(node[1] - inset - size, bounds[0]);
    const inside = at >= node[0] && at + size <= node[1];
    const clear = start ? at >= bounds[0] + minOffset : at + size <= bounds[1] - minOffset;
    return inside && clear ? at : null;
  };

  const aligned = alignedWith(span(droppedNode));
  if (aligned !== null) {
    return {
      texts: [...place(retained, anchor(bounds, retained[extent], align)), ...place(dropped, aligned)],
      lines: [],
    };
  }

  // otherwise, reserve a gap, the separator, another gap, and the dropped label
  const spacing = horizontal ? SEPARATOR.vertical : SEPARATOR.horizontal;
  const distance = 2 * spacing + SEPARATOR.stroke;
  const reserve = distance + size;

  // trim the retained label to the remaining room, or skip the dropped label if it can't be trimmed
  const kept = refit(bounds[1] - bounds[0] - reserve);
  if (!kept) return withoutDropOff(retained);

  const at = anchor(bounds, kept[extent], align);
  // the far side of the retained label, where the separator and dropped label follow
  const edge = start ? at + kept[extent] : at;
  const line = start ? edge + distance / 2 : edge - distance / 2;

  // a horizontal rule as wide as the widest label, or a vertical tick as tall as the row
  const separator = horizontal
    ? { x1: box.x0, y1: line, x2: box.x0 + Math.max(kept.width, dropped.width), y2: line }
    : { x1: line, y1: box.y1 - fontSize, x2: line, y2: box.y1 };

  return {
    texts: [...place(kept, at), ...place(dropped, start ? edge + distance : edge - reserve)],
    lines: [separator],
  };
}

/** The ratio of a node when it's worth showing */
function formatRatio(
  node: FunnelNode,
  { visible, reference }: FunnelRatioStyle,
  format: ValueFormatter,
): string | undefined {
  const value = node.ratio[reference];
  // the first step is the reference, so it has no ratio
  if (!visible || node.depth === 0 || !Number.isFinite(value) || value === 0) return undefined;
  const text = format(value);
  // skip ratios that format the same as zero, e.g. 0.1% rounded to "0%"
  return text && text !== format(0) ? text : undefined;
}

/** The ratios drawn on their bands: inside their node, or just past it when it's the outermost one of its step */
function onBandLabels(
  steps: Step[],
  frame: Frame,
  type: Typesetter,
  style: FunnelRatioStyle,
  styles: Map<string, FlowNodeStyle>,
  background: BackgroundStyle,
): FlowText[] {
  const { area, align, padding } = frame;
  const horizontal = frame.orientation === LayoutDirection.Horizontal;
  const start = align === FunnelAlign.Start;

  return steps.flatMap(({ retained, dropped }) => {
    const outermost = dropped ?? retained;
    return [retained, dropped].flatMap((geom): FlowText[] => {
      const text = geom?.metric.ratio;
      if (!geom || !text) return [];

      const box = { width: type.width(text, type.nameFont), height: type.size };
      // along the value axis: `padding.stack` from the aligned edge, a small margin past the text
      const inside = horizontal
        ? geom.y1 - geom.y0 >= padding.stack + box.height + BAND_PADDING.along
        : geom.x1 - geom.x0 >= padding.stack + box.width + BAND_PADDING.along;

      // inside the node, past its outer edge when it's the outermost one, or not at all
      const pos = inside ? anchorInside(geom, box) : geom === outermost ? anchorOutside(geom, box) : null;
      if (!pos) return [];

      // contrast with the node fill when inside, with the background when outside
      const fill = inside ? styles.get(geom.node.id)?.fill ?? null : null;
      const color =
        style.textColor === ColorVariant.Adaptive
          ? fillTextColor(background.fallbackColor, fill, background.color).color.keyword
          : style.textColor;
      return [{ text, ...pos, font: { ...type.nameFont, textColor: color }, fontSize: type.size }];
    });
  });

  function anchorInside({ x0, y0, x1, y1 }: Rectangle, { height }: Size): Anchor {
    if (horizontal) {
      return { x: (x0 + x1) / 2, y: start ? y0 + padding.stack : y1 - padding.stack - height, align: 'center' };
    }
    return {
      x: start ? x0 + padding.stack : x1 - padding.stack,
      y: (y0 + y1) / 2 - height / 2,
      align: start ? 'left' : 'right',
    };
  }

  /** A text just past the outer edge of a node, or null when it would leave the area */
  function anchorOutside({ x0, y0, x1, y1 }: Rectangle, { width, height }: Size): Anchor | null {
    if (horizontal) {
      const y = start ? y1 + padding.stack : y0 - padding.stack - height;
      return y < area.top || y + height > area.top + area.height ? null : { x: (x0 + x1) / 2, y, align: 'center' };
    }
    const x = start ? x1 + padding.stack : x0 - padding.stack;
    const outside = start ? x + width > area.left + area.width : x - width < area.left;
    return outside ? null : { x, y: (y0 + y1) / 2 - height / 2, align: start ? 'left' : 'right' };
  }
}
