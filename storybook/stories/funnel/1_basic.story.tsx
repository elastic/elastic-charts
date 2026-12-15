/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { euiPaletteCool } from '@elastic/eui';
import { boolean, number, select } from '@storybook/addon-knobs';
import React from 'react';

import { Chart, Funnel, FunnelAlign, FunnelCategory, LayoutDirection, Settings } from '@elastic/charts';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';
import { customKnobs } from '../utils/knobs';

const data = [
  { step: 'Visited', count: 2500 },
  { step: 'Viewed product', count: 1600 },
  { step: 'Added to cart', count: 630 },
  { step: 'Checkout', count: 351 },
  { step: 'Paid', count: 290 },
];
const sequential = euiPaletteCool(data.length).reverse();

export const Example: ChartsStory = (_, { title, description }) => {
  const baseTheme = useBaseTheme();
  const { vizColors } = baseTheme.colors;

  const orientation = customKnobs.fromEnum('orientation', LayoutDirection, LayoutDirection.Horizontal);
  const align = customKnobs.fromEnum('align', FunnelAlign, FunnelAlign.Start);
  const colorBy = select('color', { theme: 'theme', categorical: 'categorical', sequential: 'sequential' }, 'theme');

  const { depthPadding, nodeGap: themeNodeGap, link, label, funnel } = baseTheme.flow;
  const ratio = { range: true, min: 0, max: 1, step: 0.05 } as const;
  const inner = number('depthPadding inner', depthPadding.inner, ratio, 'Theme');
  const outer = number('depthPadding outer', depthPadding.outer, ratio, 'Theme');
  const depthBandwidth = number(
    'depthBandwidth (0 uses the theme padding)',
    0,
    { range: true, min: 0, max: 200, step: 5 },
    'Theme',
  );
  const nodeGap = number('nodeGap', themeNodeGap, { range: true, min: 0, max: 10, step: 1 }, 'Theme');
  const linkOpacity = number('link opacity', link.opacity, ratio, 'Theme');
  const labelVisible = boolean('label visible', label.visible, 'Theme');
  const labelFontSize = number('label fontSize', label.fontSize, { range: true, min: 8, max: 20, step: 1 }, 'Theme');
  const shareVisible = boolean('share visible', funnel.share.visible, 'Theme');
  const shareReference = select(
    'share reference',
    { First: 'first', Previous: 'prev' },
    funnel.share.reference,
    'Theme',
  );

  return (
    <Chart title={title} description={description}>
      <Settings
        baseTheme={baseTheme}
        theme={{
          flow: {
            depthPadding: { inner, outer },
            depthBandwidth: depthBandwidth || undefined,
            nodeGap,
            link: { opacity: linkOpacity },
            label: { visible: labelVisible, fontSize: labelFontSize },
            funnel: { share: { visible: shareVisible, reference: shareReference } },
          },
        }}
      />
      <Funnel
        id="funnel"
        data={data}
        labelAccessor="step"
        valueAccessor="count"
        valueFormatter={(value) => value.toLocaleString('en-US')}
        orientation={orientation}
        align={align}
        color={
          colorBy === 'theme'
            ? undefined
            : (node) => {
                if (node.category !== FunnelCategory.Retained) return undefined;
                return colorBy === 'categorical' ? vizColors[node.depth % vizColors.length] : sequential[node.depth];
              }
        }
      />
    </Chart>
  );
};

Example.parameters = {
  markdown: `Nodes, links and labels: the tooltip and click events are not there yet.

- **color**: the color of the retained nodes, from the theme or from a palette through the \`color\` accessor.
- **labels**: each step is labeled in a gap.`,
};
