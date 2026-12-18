/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { asPercentage } from './format';
import type { FunnelLabelDeps } from './labels';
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
  fontWeight: 700,
  textColor: '#000',
  padding: 5,
  valueFont: { fontWeight: 400 },
};
const ratioStyleDefault: FunnelRatioStyle = { visible: true, reference: 'first', textColor: '#fff' };
// fontSize 10 and padding 5: lines advance by 13 and start 5 from the edges. in the row of a vertical
// label the name sits 8 before the value, and the row keeps the padding off the sides of the area.

const deps: FunnelLabelDeps = {
  valueFormatter: String,
  ratioFormatter: asPercentage,
  nodeStyles: new Map(),
  background: { color: '#fff', fallbackColor: '#fff' },
  locale: 'en-US',
};
const filled = (fill: string) => ({ fill, stroke: '#fff', strokeWidth: 0, borderRadius: 0 });

const layoutStyle = { depthPadding: { inner: 0.5, outer: 0 }, nodeGap: 0, linkGap: 0 };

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
    layout = layoutStyle,
    labelStyle = style,
    ratioStyle = ratioStyleDefault,
    labelDeps = deps,
  }: {
    counts?: number[];
    data?: { step: string; count: number }[];
    area?: Partial<Dimensions>;
    layout?: FlowLayoutStyle;
    labelStyle?: FlowLabelStyle;
    ratioStyle?: FunnelRatioStyle;
    labelDeps?: FunnelLabelDeps;
  } = {},
): FlowLabels => {
  const horizontal = orientation === Horizontal;
  const fullArea: Dimensions = {
    left: 0,
    top: 0,
    width: horizontal ? 400 : 100,
    height: horizontal ? 100 : 400,
    ...area,
  };
  const extraGap = horizontal ? 'trailing' : 'leading';
  const graph = funnelTransform({ data, ...accessors });
  const flowLayout = layoutFunnel(graph, fullArea, { orientation, align, extraGap }, layout);
  return funnelLabels(flowLayout, fullArea, { orientation, align }, labelDeps, labelStyle, ratioStyle, measure);
};

const textOf = ({ texts }: FlowLabels, text: string): FlowText | undefined => texts.find((t) => t.text === text);

describe('funnelLabels', () => {
  it('should place gap labels and percentages for a horizontal funnel aligned to the start', () => {
    const result = labels(Horizontal, Start);

    expect(result.texts).toMatchObject([
      { text: 'A', x: 105, y: 5, align: 'left', fontSize: 10, font: { fontWeight: 700, textColor: '#000' } },
      { text: '100', x: 105, y: 18, align: 'left', font: { fontWeight: 400, textColor: '#000' } },
      { text: 'B', x: 305, y: 5, align: 'left', fontSize: 10 },
      { text: '40', x: 305, y: 18, align: 'left' },
      // no percentage on the first depth; B's retained (0-40) and dropped (40-100) nodes are centered on its band
      { text: '40%', x: 250, y: 5, align: 'center', fontSize: 10, font: { fontWeight: 700, textColor: '#fff' } },
      { text: '60%', x: 250, y: 45, align: 'center', fontSize: 10 },
    ]);
  });

  it('should pin labels and percentages to the bottom of a horizontal funnel aligned to the end', () => {
    const result = labels(Horizontal, End);

    expect(textOf(result, 'A')).toMatchObject({ x: 105, y: 72 });
    expect(textOf(result, '100')).toMatchObject({ x: 105, y: 85 });
    expect(textOf(result, '40%')).toMatchObject({ x: 250, y: 85, align: 'center' });
    expect(textOf(result, '60%')).toMatchObject({ x: 250, y: 45, align: 'center' });
  });

  it('should head each depth of a vertical funnel with one row in the gap above it, padded from the left with start', () => {
    const result = labels(Vertical, Start);

    expect(textOf(result, 'A')).toMatchObject({ x: 5, y: 85, align: 'left' });
    expect(textOf(result, '100')).toMatchObject({ x: 23, y: 85, align: 'left' });
    expect(textOf(result, 'B')).toMatchObject({ x: 5, y: 285, align: 'left' });
    expect(textOf(result, '40')).toMatchObject({ x: 23, y: 285, align: 'left' });
  });

  it('should pin the rows of a vertical funnel at the padding from the right edge with end, keeping their reading order', () => {
    const result = labels(Vertical, End);

    // the row of A is 48 wide (name, 8, value) and ends 5 from the right edge of the 100px area
    expect(textOf(result, 'A')).toMatchObject({ x: 47, y: 85, align: 'left' });
    expect(textOf(result, '100')).toMatchObject({ x: 65, y: 85, align: 'left' });
    expect(textOf(result, 'B')).toMatchObject({ x: 57, y: 285, align: 'left' });
    expect(textOf(result, '40')).toMatchObject({ x: 75, y: 285, align: 'left' });
  });

  it('should give the value of a vertical row priority over the name', () => {
    // the 90px value fills the padded row, leaving no room for the name next to it
    const labelDeps = { ...deps, valueFormatter: (value: number) => `${value} users!` };
    const result = labels(Vertical, Start, { labelDeps });

    expect(textOf(result, '40 users!')).toMatchObject({ x: 5, y: 285 });
    expect(textOf(result, 'B')).toBeUndefined();
  });

  it('should show ratios relative to the previous depth with reference prev', () => {
    const ratioStyle = { ...ratioStyleDefault, reference: 'prev' as const };
    const result = labels(Horizontal, Start, { counts: [100, 40, 30], ratioStyle });

    // the retained bar of C keeps 75% of B, and its dropped bar holds the 25% that left
    expect(textOf(result, '75%')).toBeDefined();
    expect(textOf(result, '25%')).toBeDefined();
  });

  it('should adapt ratio colors to the node when inside, and to the background when outside', () => {
    const ratioStyle = { ...ratioStyleDefault, textColor: ColorVariant.Adaptive };
    const labelDeps = {
      ...deps,
      nodeStyles: new Map([
        ['retained:1', filled('#000')],
        ['dropped:2', filled('#000')],
      ]),
    };
    const result = labels(Horizontal, Start, { counts: [100, 40, 38], ratioStyle, labelDeps });

    // 40% sits inside the dark retained node (light text); 2% overflows the dark dropped node onto the white background (dark text)
    expect(textOf(result, '40%')!.font.textColor).toBe('rgba(255, 255, 255, 1)');
    expect(textOf(result, '2%')!.font.textColor).toBe('rgba(0, 0, 0, 1)');
  });

  it('should use the background fallbackColor for adaptive ratios on a transparent background', () => {
    const ratioStyle = { ...ratioStyleDefault, textColor: ColorVariant.Adaptive };
    const labelDeps = {
      ...deps,
      background: { color: 'transparent', fallbackColor: '#fff' },
      nodeStyles: new Map([['dropped:2', filled('#000')]]),
    };
    const result = labels(Horizontal, Start, { counts: [100, 40, 38], ratioStyle, labelDeps });

    // 2% sits outside the node on a transparent background with a white fallback (dark text)
    expect(textOf(result, '2%')!.font.textColor).toBe('rgba(0, 0, 0, 1)');
  });

  it('should hide only the percentage of a node too short for it, with a node stacked past it', () => {
    // the retained node of B is 5px thin, under the 17px the padded percentage needs, and its drop-off
    // sits where the percentage would move to
    const result = labels(Horizontal, Start, { counts: [100, 5] });

    expect(textOf(result, '5%')).toBeUndefined();
    expect(textOf(result, '95%')).toBeDefined();
  });

  it('should hide every percentage once one is wider than its band', () => {
    // three steps on 180px make 30px bands, under the 34px the padded 40% needs; the 4% would fit, but not alone
    const result = labels(Horizontal, Start, { counts: [100, 40, 36], area: { width: 180 } });

    expect(result.texts.filter(({ text }) => text.endsWith('%'))).toEqual([]);
  });

  it('should move a drop-off that does not fit its node just past its outer edge', () => {
    // the dropped node of C spans 38-40 of the value axis: 2px cannot hold the percentage, so it goes 2 past it
    const horizontal = labels(Horizontal, Start, { counts: [100, 40, 38], area: { width: 600 } });
    expect(textOf(horizontal, '2%')).toMatchObject({ x: 450, y: 42, align: 'center', fontSize: 10 });

    const vertical = labels(Vertical, Start, { counts: [100, 40, 38], area: { height: 600 } });
    expect(textOf(vertical, '2%')).toMatchObject({ x: 42, y: 545, align: 'left', fontSize: 10 });
  });

  it('should hide only a drop-off that fits neither inside nor past its node', () => {
    // the dropped node of B spans 95-100, flush with the far edge: no room inside it, none under it
    const result = labels(Horizontal, Start, { counts: [100, 95] });

    expect(textOf(result, '5%')).toBeUndefined();
    expect(textOf(result, '95%')).toBeDefined();
  });

  it('should wrap a long horizontal name and truncate it to keep room for the value', () => {
    const result = labels(Horizontal, Start, {
      data: [
        { step: 'ABCDEFGHIJKLMNOPQR', count: 100 },
        { step: 'B', count: 40 },
      ],
      area: { width: 300, height: 50 },
    });

    // each 75px gap leaves 65px (6 chars) wide and 40px tall: two name lines above the value
    expect(textOf(result, 'ABCDEF')).toMatchObject({ x: 80, y: 5 });
    expect(textOf(result, 'GHIJK…')).toMatchObject({ x: 80, y: 18 });
    expect(textOf(result, '100')).toMatchObject({ x: 80, y: 31 });
  });

  it('should drop the gap label of a depth whose gap is too shallow, but keep the percentage, in a vertical funnel', () => {
    const result = labels(Vertical, Start, {
      area: { height: 200 },
      layout: { ...layoutStyle, depthPadding: { inner: 0.1, outer: 0 } },
    });

    // the gaps are 10px tall and the padded row needs 20: only the in-node percentages survive
    expect(result.texts.map(({ text }) => text)).toEqual(['40%', '60%']);
  });

  it('should not attempt a label in a gap narrower than a few characters, but keep the percentages', () => {
    // six depths on 500px make 31.67px wide gaps, under the 40px (four font sizes) a readable label needs
    const result = labels(Horizontal, Start, { counts: [100, 60, 50, 40, 30, 20], area: { width: 500 } });

    expect(textOf(result, 'A')).toBeUndefined();
    expect(textOf(result, '100')).toBeUndefined();
    expect(textOf(result, '60%')).toBeDefined();
  });

  it('should not compare against a reference of 0', () => {
    const result = labels(Horizontal, Start, { counts: [0, 5] });

    expect(result.texts.map(({ text }) => text)).toEqual(['A', '0', 'B', '5']);
  });

  it('should format node ratios with ratioFormatter and hide values that format as zero', () => {
    const ratioFormatter = (ratio: number) => `${(ratio * 100).toFixed(1)}%`;
    const labelDeps = { ...deps, ratioFormatter };
    // C drops 0.4% (formats to "0.4%", overflows below y=50); D drops 0.04% (formats to "0.0%", hidden)
    const result = labels(Horizontal, Start, { counts: [10000, 5000, 4960, 4956], area: { width: 1200 }, labelDeps });

    expect(textOf(result, '50.0%')).toBeDefined();
    expect(textOf(result, '0.4%')).toBeDefined();
    expect(textOf(result, '0.0%')).toBeUndefined();
  });
});
