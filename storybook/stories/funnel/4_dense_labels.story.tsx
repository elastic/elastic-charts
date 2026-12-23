/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { number } from '@storybook/addon-knobs';
import React from 'react';

import type { Rotation } from '@elastic/charts';
import { Chart, Funnel, Settings } from '@elastic/charts';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';
import { useIsInterFontReady, withInterFontFamily } from '../utils/inter_font';
import { customKnobs } from '../utils/knobs';

const STEPS = [
  'Landed on the home page from a search engine',
  'Browsed the catalog',
  'Opened a product page',
  'Read the reviews',
  'Compared with similar products',
  'Added the product to the shopping cart',
  'Started the checkout',
  'Entered a shipping address',
  'Chose a delivery option',
  'Entered payment details',
  'Confirmed the order',
  'Paid',
];

const DEFAULT_STEPS = 7;

export const Example: ChartsStory = (_, { title, description }) => {
  const baseTheme = useBaseTheme();
  const isInterReady = useIsInterFontReady();
  const rotation = customKnobs.numberSelect<Rotation>(
    'rotation',
    { '0 deg (horizontal)': 0, '90 deg (vertical)': 90 },
    0,
  );
  const stepCount = number('steps', DEFAULT_STEPS, { range: true, min: 1, max: STEPS.length, step: 1 });
  const data = STEPS.slice(0, stepCount).map((step, i) => ({ step, count: Math.round(182340 * 0.62 ** i) }));

  if (!isInterReady) return <></>;

  return (
    <Chart title={title} description={description}>
      <Settings
        baseTheme={baseTheme}
        rotation={rotation}
        theme={{ flow: { label: { fontFamily: withInterFontFamily(baseTheme.flow.label.fontFamily) } } }}
      />
      <Funnel
        id="funnel"
        data={data}
        stepAccessor="step"
        valueAccessor="count"
        valueFormatter={(value) => value.toLocaleString('en-US')}
      />
    </Chart>
  );
};

Example.parameters = {
  resize: true,
  markdown: `Labels never rotate: they wrap, truncate with an ellipsis, or are left out when they can't fit.
Resize the chart to see them adapt.`,
};
