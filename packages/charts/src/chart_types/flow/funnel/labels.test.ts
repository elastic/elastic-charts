/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelLabelDeps } from './labels';
import { funnelLabels } from './labels';
import { layoutFunnel } from './layout';
import { funnelTransform } from './transform';
import { FunnelAlign } from './types';
import type { TextMeasure } from '../../../utils/bbox/canvas_text_bbox_calculator';
import { ColorVariant, LayoutDirection } from '../../../utils/common';
import type { FlowLabelStyle, FunnelPercentageStyle } from '../theme';
import type { FlowLabels, FlowText } from '../types';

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
const percentage: FunnelPercentageStyle = { visible: true, reference: 'first', textColor: '#fff' };
// fontSize 10 and padding 5: lines advance by 13 and start 5 from the edges. in the row of a vertical
// label the name sits 8 before the value, and the row keeps the padding off the sides of the area.

const deps: FunnelLabelDeps = { valueFormatter: String, nodeStyles: new Map(), background: '#fff', locale: 'en-US' };
const filled = (fill: string) => ({ fill, stroke: '#fff', strokeWidth: 0 });

const layoutStyle = { depthPadding: { inner: 0.5, outer: 0 }, nodeGap: 0 };

const rows = (...counts: number[]) =>
  counts.map((count, i) => ({ step: String.fromCharCode(65 + i), count })) as { step: string; count: number }[];
const accessors = { stepAccessor: 'step', valueAccessor: 'count' } as const;

/**
 * Steps A, B, ... with the extra label gap. On a 400px depth axis with two steps the horizontal bands
 * are 0-100 and 200-300, each followed by a 100px gap; the vertical bands are 100-200 and 300-400,
 * each preceded by one.
 */
const funnel = (orientation: LayoutDirection, align: FunnelAlign, counts = [100, 40]) => {
  const graph = funnelTransform({ data: rows(...counts), ...accessors });
  const horizontal = orientation === Horizontal;
  const area = { left: 0, top: 0, width: horizontal ? 400 : 100, height: horizontal ? 100 : 400 };
  const extraGap = horizontal ? 'trailing' : 'leading';
  const layout = layoutFunnel(graph, area, { orientation, align, extraGap }, layoutStyle);
  return { layout, area, options: { orientation, align } };
};

const labels = (
  orientation: LayoutDirection,
  align: FunnelAlign,
  {
    counts,
    labelStyle = style,
    percentageStyle = percentage,
    labelDeps = deps,
  }: {
    counts?: number[];
    labelStyle?: FlowLabelStyle;
    percentageStyle?: FunnelPercentageStyle;
    labelDeps?: FunnelLabelDeps;
  } = {},
): FlowLabels => {
  const { layout, area, options } = funnel(orientation, align, counts);
  return funnelLabels(layout, area, options, labelDeps, labelStyle, percentageStyle, measure);
};

const textOf = ({ texts }: FlowLabels, text: string): FlowText | undefined => texts.find((t) => t.text === text);

describe('funnelLabels', () => {
  describe('a horizontal funnel aligned to the start', () => {
    const result = labels(Horizontal, Start);

    it('should name each depth in the gap that follows it, with its value under it', () => {
      expect(textOf(result, 'A')).toMatchObject({ x: 105, y: 5, align: 'left', fontSize: 10 });
      expect(textOf(result, '100')).toMatchObject({ x: 105, y: 18, align: 'left' });
      expect(textOf(result, 'B')).toMatchObject({ x: 305, y: 5, align: 'left' });
      expect(textOf(result, '40')).toMatchObject({ x: 305, y: 18, align: 'left' });
    });

    it('should write the name in the base font and the value with valueFont merged over it', () => {
      expect(textOf(result, 'A')!.font).toMatchObject({ fontWeight: 700, textColor: '#000' });
      expect(textOf(result, '100')!.font).toMatchObject({ fontWeight: 400, textColor: '#000' });
    });

    it('should rail the percentage with the labels, inside the retained node', () => {
      // the retained node of B spans 200-300 by 0-40: the percentage hugs its aligned edge at the label
      // padding, centered on the band, at the label font size
      expect(textOf(result, '40%')).toMatchObject({ x: 250, y: 5, align: 'center', fontSize: 10 });
      // it reads in the base font, so it carries the bold weight of the name
      expect(textOf(result, '40%')!.font).toMatchObject({ fontWeight: 700, textColor: '#fff' });
    });

    it('should start the drop-off where the retained bar ends, inside the dropped node', () => {
      // the dropped node of B spans 200-300 by 40-100: its percentage pins to its top edge, at the label
      // padding, right under the 40% that closes the retained bar above it
      expect(textOf(result, '60%')).toMatchObject({ x: 250, y: 45, align: 'center', fontSize: 10 });
    });

    it('should not compare the first depth to anything', () => {
      expect(textOf(result, '100%')).toBeUndefined();
      // one retained percentage, one drop-off
      expect(result.texts.filter(({ align }) => align === 'center')).toHaveLength(2);
    });
  });

  it('should pin the block to the bottom of a horizontal funnel aligned to the end', () => {
    const result = labels(Horizontal, End);

    expect(textOf(result, 'A')).toMatchObject({ x: 105, y: 72 });
    expect(textOf(result, '100')).toMatchObject({ x: 105, y: 85 });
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

  it('should show percentages relative to the previous depth with reference prev', () => {
    const percentageStyle = { ...percentage, reference: 'prev' as const };
    const result = labels(Horizontal, Start, { counts: [100, 40, 30], percentageStyle });

    // the retained bar of C keeps 75% of B, and its dropped bar holds the 25% that left
    expect(textOf(result, '75%')).toBeDefined();
    expect(textOf(result, '25%')).toBeDefined();
  });

  it('should adapt the percentage color to the node it sits on', () => {
    const percentageStyle = { ...percentage, textColor: ColorVariant.Adaptive };
    const labelDeps = { ...deps, nodeStyles: new Map([['retained:1', filled('#000')]]) };
    const result = labels(Horizontal, Start, { percentageStyle, labelDeps });

    expect(textOf(result, '40%')!.font.textColor).toBe('rgba(255, 255, 255, 1)');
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
    const graph = funnelTransform({ data: rows(100, 40, 36), ...accessors });
    const area = { left: 0, top: 0, width: 180, height: 100 };
    const options = { orientation: Horizontal, align: Start };
    const layout = layoutFunnel(graph, area, { ...options, extraGap: 'trailing' as const }, layoutStyle);

    const result = funnelLabels(layout, area, options, deps, style, percentage, measure);

    expect(result.texts.filter(({ text }) => text.endsWith('%'))).toEqual([]);
  });

  it('should move a drop-off that does not fit its node just past its outer edge', () => {
    // the dropped node of C spans 38-40 of the value axis: 2px cannot hold the percentage, so it goes 2 under
    const graph = funnelTransform({ data: rows(100, 40, 38), ...accessors });
    const area = { left: 0, top: 0, width: 600, height: 100 };
    const options = { orientation: Horizontal, align: Start };
    const layout = layoutFunnel(graph, area, { ...options, extraGap: 'trailing' as const }, layoutStyle);

    const result = funnelLabels(layout, area, options, deps, style, percentage, measure);

    // C lost 2% of the first depth; the third 100px band spans 400-500
    expect(textOf(result, '2%')).toMatchObject({ x: 450, y: 42, align: 'center', fontSize: 10 });
  });

  it('should put an overflowing drop-off beside its node in a vertical funnel, reading away from it', () => {
    const graph = funnelTransform({ data: rows(100, 40, 38), ...accessors });
    const area = { left: 0, top: 0, width: 100, height: 600 };
    const options = { orientation: Vertical, align: Start };
    const layout = layoutFunnel(graph, area, { ...options, extraGap: 'leading' as const }, layoutStyle);

    const result = funnelLabels(layout, area, options, deps, style, percentage, measure);

    // the dropped node of C spans 38-40 by 500-600: the percentage reads to its right, centered on the band
    expect(textOf(result, '2%')).toMatchObject({ x: 42, y: 545, align: 'left', fontSize: 10 });
  });

  it('should hide only a drop-off that fits neither inside nor past its node', () => {
    // the dropped node of B spans 95-100, flush with the far edge: no room inside it, none under it
    const result = labels(Horizontal, Start, { counts: [100, 95] });

    expect(textOf(result, '5%')).toBeUndefined();
    expect(textOf(result, '95%')).toBeDefined();
  });

  it('should adapt a drop-off outside its node to the background, not the node', () => {
    const percentageStyle = { ...percentage, textColor: ColorVariant.Adaptive };
    const labelDeps = { ...deps, nodeStyles: new Map([['dropped:2', filled('#fff')]]) };
    const result = labels(Horizontal, Start, { counts: [100, 40, 38], percentageStyle, labelDeps });

    // a white node on a white background still gets a dark drop-off, as the text sits beside the node
    expect(textOf(result, '2%')!.font.textColor).toBe('rgba(0, 0, 0, 1)');
  });

  it('should wrap a long name over several lines of its gap, in a horizontal funnel', () => {
    const graph = funnelTransform({
      data: [
        { step: 'ABCDEFGHIJKL', count: 100 },
        { step: 'B', count: 40 },
      ],
      ...accessors,
    });
    const area = { left: 0, top: 0, width: 300, height: 100 };
    const options = { orientation: Horizontal, align: Start };
    const layout = layoutFunnel(graph, area, { ...options, extraGap: 'trailing' as const }, layoutStyle);

    const result = funnelLabels(layout, area, options, deps, style, percentage, measure);

    // each 75px band is followed by a 75px gap: 65px hold 6 characters, so the name breaks in two,
    // and the value follows the last line
    expect(textOf(result, 'ABCDEF')).toMatchObject({ x: 80, y: 5 });
    expect(textOf(result, 'GHIJKL')).toMatchObject({ x: 80, y: 18 });
    expect(textOf(result, '100')).toMatchObject({ x: 80, y: 31 });
  });

  it('should truncate the last line of a name that wraps past the room above the value', () => {
    const graph = funnelTransform({
      data: [
        { step: 'ABCDEFGHIJKLMNOPQR', count: 100 },
        { step: 'B', count: 40 },
      ],
      ...accessors,
    });
    const area = { left: 0, top: 0, width: 300, height: 50 };
    const options = { orientation: Horizontal, align: Start };
    const layout = layoutFunnel(graph, area, { ...options, extraGap: 'trailing' as const }, layoutStyle);

    const result = funnelLabels(layout, area, options, deps, style, percentage, measure);

    // the 40px of room hold two name lines and the value: the 18 characters would need three
    expect(textOf(result, 'ABCDEF')).toBeDefined();
    expect(textOf(result, 'GHIJK…')).toBeDefined();
    expect(textOf(result, '100')).toMatchObject({ y: 31 });
  });

  it('should drop the gap label of a depth whose gap is too shallow, but keep the percentage, in a vertical funnel', () => {
    const tight = { ...layoutStyle, depthPadding: { inner: 0.1, outer: 0 } };
    const graph = funnelTransform({ data: rows(100, 40), ...accessors });
    const area = { left: 0, top: 0, width: 100, height: 200 };
    const layout = layoutFunnel(graph, area, { orientation: Vertical, align: Start, extraGap: 'leading' }, tight);

    const result = funnelLabels(
      layout,
      area,
      { orientation: Vertical, align: Start },
      deps,
      style,
      percentage,
      measure,
    );

    // the gaps are 10px tall and the padded row needs 20: only the in-node percentages survive
    expect(result.texts.map(({ text }) => text)).toEqual(['40%', '60%']);
  });

  it('should not attempt a label in a gap narrower than a few characters, but keep the percentages', () => {
    // six depths on 500px make 31.67px wide gaps, under the 40px (four font sizes) a readable label needs
    const graph = funnelTransform({ data: rows(100, 60, 50, 40, 30, 20), ...accessors });
    const area = { left: 0, top: 0, width: 500, height: 100 };
    const options = { orientation: Horizontal, align: Start };
    const layout = layoutFunnel(graph, area, { ...options, extraGap: 'trailing' as const }, layoutStyle);

    const result = funnelLabels(layout, area, options, deps, style, percentage, measure);

    expect(textOf(result, 'A')).toBeUndefined();
    expect(textOf(result, '100')).toBeUndefined();
    expect(textOf(result, '60%')).toBeDefined();
  });

  it('should not compare against a reference of 0', () => {
    const result = labels(Horizontal, Start, { counts: [0, 5] });

    expect(result.texts.map(({ text }) => text)).toEqual(['A', '0', 'B', '5']);
  });

  it('should return no labels for an empty layout', () => {
    const area = { left: 0, top: 0, width: 400, height: 100 };

    expect(
      funnelLabels(
        { nodes: [], links: [] },
        area,
        { orientation: Horizontal, align: Start },
        deps,
        style,
        percentage,
        measure,
      ),
    ).toEqual({ texts: [] });
  });
});
