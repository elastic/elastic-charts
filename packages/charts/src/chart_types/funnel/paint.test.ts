/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelHighlight } from './layout';
import { funnelLayout } from './layout';
import { paintFunnel } from './paint';
import type { FunnelSpec } from './spec';
import { FunnelAlignment, FunnelOrientation } from './spec';
import { ChartType } from '..';
import type { SvgNode } from '../../renderers/svg/painter';
import { SvgPainter } from '../../renderers/svg/painter';
import { SpecType } from '../../specs/spec_type';
import { LIGHT_THEME } from '../../utils/themes/light_theme';

const COLORS = ['#101010', '#202020', '#303030'];
const size = { width: 300, height: 200 };
const spec: FunnelSpec = {
  id: 'funnel',
  chartType: ChartType.Funnel,
  specType: SpecType.Series,
  data: [
    { label: 'Visited', value: 100, color: COLORS[0] },
    { label: 'Cart', value: 60, color: COLORS[1] },
    { label: 'Paid', value: 30, color: COLORS[2] },
  ],
  orientation: FunnelOrientation.horizontal,
  alignment: FunnelAlignment.center,
  valueFormatter: String,
  percentFormatter: String,
  labels: { step: 'Step', value: 'Value', ofFirst: 'of first', ofPrevious: 'of previous', dropoff: 'dropoff' },
};
const steps = funnelLayout({
  spec,
  style: LIGHT_THEME.funnel,
  palette: [],
  background: '#ffffff',
  locale: 'en',
  size,
  measure: () => ({ width: 0, height: 0 }),
});

const flatten = (nodes: SvgNode[]): SvgNode[] => nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);
const round = (opacity: number) => Math.round(opacity * 100) / 100;

/**
 * The opacity of the bars of the three steps, each in its own color, and of what the last two lost, in the dropoff
 * color, relative to the theme's opacity of dropoffs
 */
const opacities = (highlight: FunnelHighlight | null) => {
  const painter = new SvgPainter({ ...size, idPrefix: 'funnel' });
  paintFunnel(painter, steps, LIGHT_THEME, highlight);
  const nodes = flatten(painter.nodes());
  const opacitiesOf = (tag: string, color: string) =>
    nodes
      .filter((node) => node.tag === tag && node.attrs.fill === color)
      .map(({ attrs }) => Number(attrs.fillOpacity ?? 1));
  return {
    flows: COLORS.map((color) => round(opacitiesOf('rect', color)[0]!)),
    // the pills of the decreases share the color, but not the transparency of the bands
    dropoffs: opacitiesOf('path', LIGHT_THEME.funnel.dropoffColor)
      .filter((opacity) => opacity < 1)
      .map((opacity) => round(opacity / LIGHT_THEME.funnel.dropoffOpacity)),
  };
};

describe('Funnel highlight', () => {
  const dimmed = LIGHT_THEME.sharedStyle.unhighlighted.opacity;

  it('draws everything at full opacity when nothing is hovered', () => {
    expect(opacities(null)).toEqual({ flows: [1, 1, 1], dropoffs: [1, 1] });
  });

  it('keeps the path from the first step and the whole column of a step when its name is hovered', () => {
    expect(opacities({ index: 1, target: 'column' })).toEqual({ flows: [1, 1, dimmed], dropoffs: [1, dimmed] });
  });

  it('keeps the path from the first step up to the flow of a hovered step', () => {
    expect(opacities({ index: 1, target: 'step' })).toEqual({ flows: [1, 1, dimmed], dropoffs: [dimmed, dimmed] });
  });

  it('keeps the path from the first step and the hovered dropoff, not the flow it was lost from', () => {
    expect(opacities({ index: 1, target: 'dropoff' })).toEqual({ flows: [1, dimmed, dimmed], dropoffs: [1, dimmed] });
  });

  it('fades the dropoffs before the hovered step', () => {
    expect(opacities({ index: 2, target: 'step' })).toEqual({ flows: [1, 1, 1], dropoffs: [dimmed, dimmed] });
  });
});
