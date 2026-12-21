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
const { Start } = FunnelAlign;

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

const formatDefault: FunnelLabelInput['format'] = { value: String, ratio: asPercentage };
const backgroundDefault: FunnelLabelInput['background'] = { color: '#fff', fallbackColor: '#fff' };
const filled = (fill: string) => ({ fill, stroke: '#fff', strokeWidth: 0, borderRadius: 0 });
const layoutDefault = { depthPadding: { inner: 0.5, outer: 0 }, nodeGap: 0, linkGap: 0 };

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
  it('should show step names and values in the gaps, and ratios on the bands', () => {
    // no ratio on the first step
    expect(textsOf(labels(Horizontal, Start))).toEqual(['A', '100', 'B', '40', '40%', '60%']);
    expect(textsOf(labels(Vertical, Start))).toEqual(['A', '100', 'B', '40', '40%', '60%']);
  });

  it('should keep the step label of a single-step funnel', () => {
    expect(textsOf(labels(Horizontal, Start, { counts: [100] }))).toEqual(['A', '100']);
    expect(textsOf(labels(Vertical, Start, { counts: [100] }))).toEqual(['A', '100']);
  });

  it('should apply wrapLines and truncate to step names', () => {
    const oneLine = labels(Horizontal, Start, {
      data: [
        { step: 'Added cart item', count: 100 },
        { step: 'B', count: 40 },
      ],
      area: { width: 300, height: 150 },
      label: { ...style, wrapLines: 1, truncate: 'middle' },
    });
    expect(textOf(oneLine, 'Add…em')).toBeDefined();
  });

  it('should format ratios by reference and respect ratio visibility', () => {
    const prev = labels(Horizontal, Start, { counts: [100, 40, 30], ratio: { ...ratioDefault, reference: 'prev' } });
    expect(textOf(prev, '75%')).toBeDefined();

    const hidden = labels(Horizontal, Start, { ratio: { ...ratioDefault, visible: false } });
    expect(textsOf(hidden)).toEqual(['A', '100', 'B', '40']);
  });

  it('should adapt ratio colors to the node fill', () => {
    const result = labels(Horizontal, Start, {
      ratio: { ...ratioDefault, textColor: ColorVariant.Adaptive },
      styles: new Map([['retained:1', filled('#000')]]),
    });
    expect(textOf(result, '40%')!.font.textColor).toBe('rgba(255, 255, 255, 1)');
  });

  describe('ratios in step labels', () => {
    // 20px bands are under the 34px that horizontal ratios need
    const narrow = { ...layoutDefault, depthBandwidth: 20 };

    it('should move every ratio to the step labels when any of them does not fit its band', () => {
      // 40px bands fit "50%" and "45%" (34px), but not "5.00%" (54px)
      const result = labels(Horizontal, Start, {
        counts: [100, 50, 5],
        area: { width: 600 },
        layout: { ...layoutDefault, depthBandwidth: 40 },
        format: { ratio: (value: number) => (value === 0.05 ? '5.00%' : asPercentage(value)) },
      });
      expect(textOf(result, '45%')).toBeUndefined();
      expect(textOf(result, '50 (50%)')).toBeDefined();
      expect(textOf(result, '5 (5.00%)')).toBeDefined();
    });

    it('should align the drop-off with its node, or separate it from the step label when they overlap', () => {
      const aligned = labels(Horizontal, Start, { counts: [100, 50], layout: narrow });
      expect(aligned.texts.filter(({ text }) => text === '50 (50%)')).toHaveLength(2);
      expect(aligned.lines).toEqual([]);

      const separated = labels(Horizontal, Start, { counts: [100, 15], area: { height: 100 }, layout: narrow });
      expect(textOf(separated, '85 (85%)')).toBeDefined();
      expect(separated.lines).toHaveLength(1);
    });
  });
});
