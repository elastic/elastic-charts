/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import React from 'react';

import { Chart, Funnel, Settings } from '@elastic/charts';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';

export const Example: ChartsStory = (_, { title, description }) => (
  <Chart title={title} description={description}>
    <Settings baseTheme={useBaseTheme()} />
    <Funnel
      id="funnel"
      data={[
        { step: 'Visited', count: 2500 },
        { step: 'Viewed product', count: 1600 },
        { step: 'Added to cart', count: 0 },
        { step: 'Checkout', count: null },
        { step: 'Paid', count: -10 },
      ]}
      stepAccessor="step"
      valueAccessor="count"
      valueFormatter={(value) => value.toLocaleString('en-US')}
    />
  </Chart>
);

Example.parameters = {
  markdown: `\`0\`, \`null\` and negative values all count as \`0\`.`,
};
