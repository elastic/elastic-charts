/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { euiPaletteCool } from '@elastic/eui';
import { action } from '@storybook/addon-actions';
import { boolean, number, select } from '@storybook/addon-knobs';
import React from 'react';

import type { Rotation } from '@elastic/charts';
import { Chart, Funnel, FunnelAlign, FunnelStatus, Settings } from '@elastic/charts';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';
import { useIsInterFontReady, withInterFontFamily } from '../utils/inter_font';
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
  const isInterReady = useIsInterFontReady();
  const { vizColors } = baseTheme.colors;

  const rotation = customKnobs.numberSelect<Rotation>(
    'rotation',
    { '0 deg (horizontal)': 0, '90 deg (vertical)': 90 },
    0,
  );
  const align = customKnobs.fromEnum('align', FunnelAlign, FunnelAlign.Start);
  const colorBy = select('color', { theme: 'theme', categorical: 'categorical', sequential: 'sequential' }, 'theme');

  const { stepPadding, nodeGap: themeNodeGap, linkGap: themeLinkGap, node, link, label, funnel } = baseTheme.flow;
  const ratio = { range: true, min: 0, max: 1, step: 0.05 } as const;
  const inner = number('stepPadding inner', stepPadding.inner, ratio, 'Theme');
  const outer = number('stepPadding outer', stepPadding.outer, ratio, 'Theme');
  const stepBandwidth = number(
    'stepBandwidth (0 uses the theme padding)',
    0,
    { range: true, min: 0, max: 200, step: 5 },
    'Theme',
  );
  const nodeGap = number('nodeGap', themeNodeGap, { range: true, min: 0, max: 10, step: 1 }, 'Theme');
  const linkGap = boolean('linkGap', themeLinkGap > 0, 'Theme') ? themeLinkGap : 0;
  const rounded = boolean('borderRadius', node.borderRadius > 0, 'Theme');
  const linkOpacity = number('link opacity', link.opacity, ratio, 'Theme');
  const labelVisible = boolean('label visible', label.visible, 'Theme');
  const labelFontSize = number('label fontSize', label.fontSize, { range: true, min: 8, max: 20, step: 1 }, 'Theme');
  const ratioVisible = boolean('ratio visible', funnel.ratio.visible, 'Theme');
  const ratioReference = select(
    'ratio reference',
    { First: 'first', Previous: 'prev' },
    funnel.ratio.reference,
    'Theme',
  );

  if (!isInterReady) return <></>;

  return (
    <Chart title={title} description={description}>
      <Settings
        baseTheme={baseTheme}
        rotation={rotation}
        theme={{
          flow: {
            stepPadding: { inner, outer },
            stepBandwidth: stepBandwidth || undefined,
            nodeGap,
            linkGap,
            node: { borderRadius: rounded ? node.borderRadius : 0 },
            link: { opacity: linkOpacity, borderRadius: rounded ? link.borderRadius : 0 },
            label: {
              visible: labelVisible,
              fontSize: labelFontSize,
              fontFamily: withInterFontFamily(label.fontFamily),
            },
            funnel: { ratio: { visible: ratioVisible, reference: ratioReference } },
          },
        }}
        onElementClick={action('onElementClick')}
        onElementOver={action('onElementOver')}
        onElementOut={action('onElementOut')}
      />
      <Funnel
        id="funnel"
        data={data}
        stepAccessor="step"
        valueAccessor="count"
        valueFormatter={(value) => value.toLocaleString('en-US')}
        align={align}
        color={
          colorBy === 'theme'
            ? undefined
            : (node) => {
                if (node.status !== FunnelStatus.Retained) return undefined;
                return colorBy === 'categorical' ? vizColors[node.depth % vizColors.length] : sequential[node.depth];
              }
        }
      />
    </Chart>
  );
};

Example.parameters = {
  markdown: `Nodes, links and labels.

- **color**: the color of the retained nodes, from the theme or from a palette through the \`color\` accessor.
- **labels**: each step is labeled in a gap.
- **interaction**: hovering a node lightens it and shows the tooltip of its step. The click, over and out events are logged in the Actions panel.`,
};
