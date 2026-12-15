/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { boolean, number } from '@storybook/addon-knobs';
import React from 'react';

import { Chart, Funnel, FunnelAlign, FunnelCategory, LayoutDirection, Settings } from '@elastic/charts';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';
import { customKnobs } from '../utils/knobs';

const STEPS = ['Visited', 'Viewed product', 'Added to cart', 'Checkout', 'Paid'];

export const Example: ChartsStory = (_, { title, description }) => {
  const baseTheme = useBaseTheme();
  const { vizColors } = baseTheme.colors;

  const orientation = customKnobs.fromEnum('orientation', LayoutDirection, LayoutDirection.Horizontal);
  const align = customKnobs.fromEnum('align', FunnelAlign, FunnelAlign.Start);
  const values = customKnobs.numbersArray('values', [2500, 1600, 630, 351, 290]);
  const colorByStep = boolean('color by step', false);

  const inner = number('depthPadding inner', 0.5, { range: true, min: 0, max: 1, step: 0.05 }, 'Theme');
  const outer = number('depthPadding outer', 0.25, { range: true, min: 0, max: 1, step: 0.05 }, 'Theme');
  const linkOpacity = number('linkOpacity', 0.3, { range: true, min: 0, max: 1, step: 0.05 }, 'Theme');

  const data = values.map((count, i) => ({ step: STEPS[i] ?? `Step ${i + 1}`, count }));

  return (
    <Chart title={title} description={description}>
      <Settings baseTheme={baseTheme} theme={{ flow: { depthPadding: { inner, outer }, linkOpacity } }} />
      <Funnel
        id="funnel"
        data={data}
        labelAccessor="step"
        valueAccessor="count"
        orientation={orientation}
        align={align}
        color={
          colorByStep
            ? (node) =>
                node.category === FunnelCategory.Retained ? vizColors[node.depth % vizColors.length] : undefined
            : undefined
        }
      />
    </Chart>
  );
};

Example.parameters = {
  markdown: `Nodes and links only: labels, the tooltip and click events are not there yet.

- **values**: one per step. A value larger than the one before it is an increase, which has no dropped node.
- **color by step**: gives each retained node its own color, so the links show their gradient.`,
};
