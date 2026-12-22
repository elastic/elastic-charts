/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { asPercentage } from './format';
import type { FunnelLabelInput } from './labels';
import { funnelLabels } from './labels';
import { layoutFunnel } from './layout';
import { funnelTransform } from './transform';
import { FunnelAlign } from './types';
import type { TextMeasure } from '../../../utils/bbox/canvas_text_bbox_calculator';
import { ColorVariant, LayoutDirection } from '../../../utils/common';
import type { Dimensions } from '../../../utils/dimensions';
import type { FlowLabelStyle, FunnelRatioStyle } from '../theme';
import type { FlowLabels, FlowLayoutStyle, FlowText } from '../types';

const { Horizontal, Vertical } = LayoutDirection;
const { Start, End } = FunnelAlign;

/** every character is a square of the font size */
const measure: TextMeasure = (text, _font, fontSize) => ({ width: text.length * fontSize, height: fontSize });

const style: FlowLabelStyle = {
  visible: true,
  fontSize: 10,
  fontFamily: 'Inter',
  fontStyle: 'normal',
  fontVariant: 'normal',
  fontWeight: 600,
  textColor: '#000',
  padding: 5,
  wrapLines: 2,
  truncate: 'end',
  valueFont: { fontWeight: 400 },
};
const ratioDefault: FunnelRatioStyle = { visible: true, reference: 'first', textColor: '#fff' };
// fontSize 10 and padding 5: lines advance by 13 and start 5 from the edges. in the row of a vertical
// label the name sits 8 before the value, and the row keeps the padding off the sides of the area.

const formatDefault: FunnelLabelInput['format'] = { value: String, ratio: asPercentage };
const backgroundDefault: FunnelLabelInput['background'] = { color: '#fff', fallbackColor: '#fff' };
const filled = (fill: string) => ({ fill, stroke: '#fff', strokeWidth: 0, borderRadius: 0 });
const layoutDefault = { depthPadding: { inner: 0.5, outer: 0 }, nodeGap: 0, linkGap: 0, linkBorderRadius: 0 };

const rows = (...counts: number[]) =>
  counts.map((count, i) => ({ step: String.fromCharCode(65 + i), count })) as { step: string; count: number }[];
const accessors = { stepAccessor: 'step', valueAccessor: 'count' } as const;

/**
 * Steps A, B, ... with the extra label gap. On a 400px depth axis with two steps the horizontal bands
 * are 0-100 and 200-300, each followed by a 100px gap; the vertical bands are 100-200 and 300-400,
 * each preceded by one.
 */
const labels = (
  orientation: LayoutDirection,
  align: FunnelAlign,
  {
    counts = [100, 40],
    data = rows(...counts),
    area,
    layout = layoutDefault,
    label = style,
    ratio = ratioDefault,
    format,
    styles = new Map(),
    background = backgroundDefault,
  }: {
    counts?: number[];
    data?: { step: string; count: number }[];
    area?: Partial<Dimensions>;
    layout?: FlowLayoutStyle;
    label?: FlowLabelStyle;
    ratio?: FunnelRatioStyle;
    format?: Partial<FunnelLabelInput['format']>;
    styles?: FunnelLabelInput['styles'];
    background?: FunnelLabelInput['background'];
  } = {},
): FlowLabels => {
  const horizontal = orientation === Horizontal;
  const full: Dimensions = {
    left: 0,
    top: 0,
    width: horizontal ? 400 : 100,
    height: horizontal ? 100 : 400,
    ...area,
  };
  const extraGap = horizontal ? 'trailing' : 'leading';
  const graph = funnelTransform({ data, ...accessors });
  const placed = layoutFunnel(graph, full, { orientation, align, extraGap }, layout);
  return funnelLabels({
    layout: placed,
    area: full,
    orientation,
    align,
    label,
    ratio,
    format: { ...formatDefault, ...format },
    styles,
    background,
    locale: 'en',
    measure,
  });
};

const textOf = ({ texts }: FlowLabels, text: string): FlowText | undefined => texts.find((t) => t.text === text);
const textsOf = ({ texts }: FlowLabels): string[] => texts.map(({ text }) => text);

describe('funnelLabels', () => {
  it('should place gap labels and on-band ratios in a horizontal funnel', () => {
    const start = labels(Horizontal, Start);
    expect(start.texts).toMatchObject([
      { text: 'A', x: 105, y: 5, align: 'left', fontSize: 10, font: { fontWeight: 600, textColor: '#000' } },
      { text: '100', x: 105, y: 18, align: 'left', fontSize: 10, font: { fontWeight: 400, textColor: '#000' } },
      { text: 'B', x: 305, y: 5, align: 'left', fontSize: 10 },
      { text: '40', x: 305, y: 18, align: 'left' },
      { text: '60', x: 305, y: 45, align: 'left', fontSize: 10, font: { fontWeight: 400, textColor: '#000' } },
      // no ratio on the first step; B's retained (0-40) and dropped (40-100) nodes are centered on its band
      { text: '40%', x: 250, y: 5, align: 'center', fontSize: 10, font: { fontWeight: 600, textColor: '#fff' } },
      { text: '60%', x: 250, y: 45, align: 'center', fontSize: 10 },
    ]);
    expect(start.lines).toEqual([]);

    const end = labels(Horizontal, End);
    expect(textOf(end, 'A')).toMatchObject({ x: 105, y: 72 });
    expect(textOf(end, '100')).toMatchObject({ x: 105, y: 85 });
    expect(textOf(end, '60')).toMatchObject({ x: 305, y: 45 });
    expect(textOf(end, '40%')).toMatchObject({ x: 250, y: 85, align: 'center' });
    expect(textOf(end, '60%')).toMatchObject({ x: 250, y: 45, align: 'center' });
  });

  it('should place one-row gap labels in a vertical funnel, prioritizing value over name', () => {
    const start = labels(Vertical, Start);
    expect(textOf(start, 'A')).toMatchObject({ x: 5, y: 85, align: 'left' });
    expect(textOf(start, '100')).toMatchObject({ x: 23, y: 85, align: 'left' });
    expect(textOf(start, 'B')).toMatchObject({ x: 5, y: 285, align: 'left' });
    expect(textOf(start, '40')).toMatchObject({ x: 23, y: 285, align: 'left' });
    expect(textOf(start, '60')).toMatchObject({ x: 56, y: 285, align: 'left' });

    // end pins the row off the right edge while keeping name-then-value reading order
    const end = labels(Vertical, End);
    expect(textOf(end, 'A')).toMatchObject({ x: 47, y: 85, align: 'left' });
    expect(textOf(end, '100')).toMatchObject({ x: 65, y: 85, align: 'left' });
    expect(textOf(end, 'B')).toMatchObject({ x: 57, y: 285, align: 'left' });
    expect(textOf(end, '40')).toMatchObject({ x: 75, y: 285, align: 'left' });
    expect(textOf(end, '60')).toMatchObject({ x: 24, y: 285, align: 'left' });

    // a 90px value fills the padded row, dropping the name
    const tight = labels(Vertical, Start, { format: { value: (value: number) => `${value} users!` } });
    expect(textOf(tight, '40 users!')).toMatchObject({ x: 5, y: 285 });
    expect(textOf(tight, 'B')).toBeUndefined();
    expect(textOf(tight, '60 users!')).toBeUndefined();
  });

  it('should keep the step label of a single-step funnel', () => {
    expect(textsOf(labels(Horizontal, Start, { counts: [100] }))).toEqual(['A', '100']);
    expect(textsOf(labels(Vertical, Start, { counts: [100] }))).toEqual(['A', '100']);
  });

  it('should apply wrapLines and truncate to step names, with the value below the last name line', () => {
    // each 75px gap leaves 65px, too narrow for the name on one line
    const data = [
      { step: 'Added cart item', count: 100 },
      { step: 'B', count: 40 },
    ];
    const area = { width: 300, height: 150 };
    expect(textOf(labels(Horizontal, Start, { data, area }), '100')).toMatchObject({ x: 80, y: 31 });

    const oneLine = labels(Horizontal, Start, { data, area, label: { ...style, wrapLines: 1, truncate: 'middle' } });
    expect(textOf(oneLine, 'Add…em')).toBeDefined();
    expect(textOf(oneLine, '100')).toMatchObject({ x: 80, y: 18 });
  });

  it('should drop gap labels when the gap is too tight while keeping ratios', () => {
    // vertical: 10px tall gaps cannot fit the padded row
    const shallow = labels(Vertical, Start, {
      area: { height: 200 },
      layout: { ...layoutDefault, depthPadding: { inner: 0.1, outer: 0 } },
    });
    expect(textsOf(shallow)).toEqual(['40%', '60%']);

    // horizontal: 18px padded gaps are under MIN_CHARS (20px) while 42px bands still fit ratios
    const narrow = labels(Horizontal, Start, {
      counts: [100, 60, 50, 40, 30, 20],
      area: { width: 420 },
      layout: { ...layoutDefault, depthPadding: { inner: 0.4, outer: 0 } },
    });
    expect(textOf(narrow, 'A')).toBeUndefined();
    expect(textOf(narrow, '100')).toBeUndefined();
    expect(textOf(narrow, '60%')).toBeDefined();
  });

  it('should overflow short drop-off ratios past their node and hide ratios that cannot fit', () => {
    // C's 2px drop-off cannot hold "2%", so it moves `padding.stack` (5px) past the node's outer edge
    const horizontal = labels(Horizontal, Start, { counts: [100, 40, 38], area: { width: 600 } });
    expect(textOf(horizontal, '2%')).toMatchObject({ x: 450, y: 45, align: 'center', fontSize: 10 });

    const vertical = labels(Vertical, Start, { counts: [100, 40, 38], area: { height: 600 } });
    expect(textOf(vertical, '2%')).toMatchObject({ x: 45, y: 545, align: 'left', fontSize: 10 });

    const horizontalEnd = labels(Horizontal, End, { counts: [100, 40, 38], area: { width: 600 } });
    expect(textOf(horizontalEnd, '2%')).toMatchObject({ x: 450, y: 45, align: 'center' });

    const verticalEnd = labels(Vertical, End, { counts: [100, 40, 38], area: { height: 600 } });
    expect(textOf(verticalEnd, '2%')).toMatchObject({ x: 55, y: 545, align: 'right' });

    // retained node too short with a drop-off stacked past it -> hidden
    const shortRetained = labels(Horizontal, Start, { counts: [100, 5] });
    expect(textOf(shortRetained, '5%')).toBeUndefined();
    expect(textOf(shortRetained, '95%')).toBeDefined();

    // drop-off too short and flush with the area edge -> hidden
    const edgeDropOff = labels(Horizontal, Start, { counts: [100, 95] });
    expect(textOf(edgeDropOff, '5%')).toBeUndefined();
    expect(textOf(edgeDropOff, '95%')).toBeDefined();
  });

  it('should format ratios by reference, suppress zero values, and respect ratio visibility', () => {
    const prev = labels(Horizontal, Start, { counts: [100, 40, 30], ratio: { ...ratioDefault, reference: 'prev' } });
    expect(textOf(prev, '75%')).toBeDefined();
    expect(textOf(prev, '25%')).toBeDefined();

    const formatted = labels(Horizontal, Start, {
      counts: [10000, 5000, 4960, 4956],
      area: { width: 1200 },
      format: { ratio: (value: number) => `${(value * 100).toFixed(1)}%` },
    });
    expect(textOf(formatted, '50.0%')).toBeDefined();
    expect(textOf(formatted, '0.4%')).toBeDefined();
    expect(textOf(formatted, '0.0%')).toBeUndefined();

    // no ratios when the reference is 0 or ratios are hidden
    expect(textsOf(labels(Horizontal, Start, { counts: [0, 5] }))).toEqual(['A', '0', 'B', '5']);
    expect(textsOf(labels(Horizontal, Start, { ratio: { ...ratioDefault, visible: false } }))).toEqual([
      'A',
      '100',
      'B',
      '40',
      '60',
    ]);
  });

  it('should adapt ratio colors to the node when inside and to the background when outside', () => {
    const ratio = { ...ratioDefault, textColor: ColorVariant.Adaptive };
    const styles = new Map([
      ['retained:1', filled('#000')],
      ['dropped:2', filled('#000')],
    ]);

    const opaque = labels(Horizontal, Start, { counts: [100, 40, 38], ratio, styles });
    expect(textOf(opaque, '40%')!.font.textColor).toBe('rgba(255, 255, 255, 1)');
    expect(textOf(opaque, '2%')!.font.textColor).toBe('rgba(0, 0, 0, 1)');

    const transparent = labels(Horizontal, Start, {
      counts: [100, 40, 38],
      ratio,
      styles,
      background: { color: 'transparent', fallbackColor: '#fff' },
    });
    expect(textOf(transparent, '2%')!.font.textColor).toBe('rgba(0, 0, 0, 1)');
  });

  describe('ratios in step labels', () => {
    // 20px bands are under the 32px that 3-char horizontal ratios need; 10px bands are under 12px for vertical
    const narrow = { ...layoutDefault, depthBandwidth: 20 };
    const thin = { ...layoutDefault, depthBandwidth: 10 };

    it('should move every ratio to the step labels when any of them does not fit its band', () => {
      // 40px bands fit "50%" and "45%" (32px), but not "5.00%" (52px)
      const result = labels(Horizontal, Start, {
        counts: [100, 50, 5],
        area: { width: 600 },
        layout: { ...layoutDefault, depthBandwidth: 40 },
        format: { ratio: (value: number) => (value === 0.05 ? '5.00%' : asPercentage(value)) },
      });
      expect(textOf(result, '45%')).toBeUndefined();
      expect(textOf(result, '50%')).toBeUndefined();
      expect(textOf(result, '50 (50%)')).toBeDefined();
      expect(textOf(result, '5 (5.00%)')).toBeDefined();
    });

    it('should show ratios in horizontal gaps, wrapping below the value when inline does not fit', () => {
      // offset area and distinct paddings: the origin and stack inset apply once
      const start = labels(Horizontal, Start, {
        counts: [100, 50],
        area: { left: 17, top: 23, width: 300, height: 100 },
        label: { ...style, padding: { step: 5, stack: 9 } },
        layout: narrow,
      });
      expect(textOf(start, '50%')).toBeUndefined();
      expect(textOf(start, 'B')).toMatchObject({ x: 192, y: 32 });
      expect(start.texts.filter(({ text }) => text === '50 (50%)')).toMatchObject([
        { x: 192, y: 45, align: 'left', fontSize: 10, font: { fontWeight: 400, textColor: '#000' } },
        { x: 192, y: 82, align: 'left', fontSize: 10, font: { fontWeight: 400, textColor: '#000' } },
      ]);
      expect(start.lines).toEqual([]);

      // 60px gaps cannot fit "50 (50%)" (80px) inline
      const wrapped = labels(Horizontal, Start, {
        counts: [100, 50],
        area: { width: 180, height: 100 },
        layout: narrow,
      });
      expect(wrapped.texts.filter(({ text }) => text === '50')).toMatchObject([
        { x: 115, y: 18 },
        { x: 115, y: 55 },
      ]);
      expect(wrapped.texts.filter(({ text }) => text === '(50%)')).toMatchObject([
        { x: 115, y: 31 },
        { x: 115, y: 68 },
      ]);
      expect(wrapped.lines).toEqual([]);
    });

    it('should separate overlapping horizontal drop-offs and trim or omit when height is tight', () => {
      const end = labels(Horizontal, End, { counts: [100, 15], area: { width: 300, height: 100 }, layout: narrow });
      expect(textOf(end, '15 (15%)')).toMatchObject({ x: 175, y: 85 });
      expect(textOf(end, '85 (85%)')).toMatchObject({ x: 175, y: 53 });
      expect(end.lines).toEqual([{ x1: 175, y1: 67.5, x2: 255, y2: 67.5 }]);

      // height 55 fits 1 name line + value + separator + drop-off
      const trimmed = labels(Horizontal, Start, {
        data: [
          { step: 'A', count: 100 },
          { step: 'Entered shipping address', count: 15 },
        ],
        area: { width: 300, height: 55 },
        layout: narrow,
      });
      expect(textOf(trimmed, '15 (15%)')).toMatchObject({ x: 175, y: 18 });
      expect(textOf(trimmed, '85 (85%)')).toMatchObject({ x: 175, y: 37 });
      expect(trimmed.lines).toHaveLength(1);

      // height 40 fits name + value only, omitting the drop-off
      const tight = labels(Horizontal, Start, { counts: [100, 15], area: { width: 300, height: 40 }, layout: narrow });
      expect(textOf(tight, '15 (15%)')).toBeDefined();
      expect(textOf(tight, '85 (85%)')).toBeUndefined();
      expect(tight.lines).toEqual([]);
    });

    it('should show ratios in vertical gaps and separate overlapping drop-offs', () => {
      const start = labels(Vertical, Start, { counts: [100, 60], area: { width: 300, height: 120 }, layout: thin });
      const row = textOf(start, '60 (60%)')!;
      expect(textOf(start, '60%')).toBeUndefined();
      expect(row).toMatchObject({ x: 23, align: 'left', fontSize: 10 });
      expect(textOf(start, '40 (40%)')).toMatchObject({ x: 180, y: row.y });
      expect(start.lines).toEqual([]);

      // overlapping drop-offs get a vertical separator
      const sepEnd = labels(Vertical, End, { counts: [100, 20], area: { width: 300, height: 120 }, layout: thin });
      const drop = textOf(sepEnd, '80 (80%)')!;
      expect(drop).toMatchObject({ x: 104 });
      expect(textOf(sepEnd, 'B')).toMatchObject({ x: 197, y: drop.y });
      expect(sepEnd.lines).toEqual([{ x1: 190.5, y1: drop.y, x2: 190.5, y2: drop.y + 10 }]);
    });

    it('should ellipsize a vertical step name for a separated drop-off, or omit the drop-off if the name would vanish', () => {
      const fitted = labels(Vertical, Start, {
        data: [
          { step: 'A', count: 100 },
          { step: 'Very long step name', count: 20 },
        ],
        area: { width: 250, height: 120 },
        layout: thin,
      });
      const name = fitted.texts.find(({ text }) => text.startsWith('Very'))!;
      expect(name).toMatchObject({ x: 5 });
      expect(name.text).not.toBe('Very long step name');
      expect(textOf(fitted, '20 (20%)')).toMatchObject({ x: 63, y: name.y });
      expect(textOf(fitted, '80 (80%)')).toMatchObject({ x: 156, y: name.y });
      expect(fitted.lines).toHaveLength(1);

      const tight = labels(Vertical, Start, {
        data: [
          { step: 'A', count: 100 },
          { step: 'Checkout', count: 20 },
        ],
        area: { width: 190, height: 120 },
        layout: thin,
      });
      expect(textOf(tight, 'Checkout')).toBeDefined();
      expect(textOf(tight, '20 (20%)')).toBeDefined();
      expect(textOf(tight, '80 (80%)')).toBeUndefined();
      expect(tight.lines).toEqual([]);
    });
  });
});
