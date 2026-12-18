/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { boolean } from '@storybook/addon-knobs';
import React from 'react';

import { Chart, Funnel, Predicate, Settings } from '@elastic/charts';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';
import { customKnobs } from '../utils/knobs';

export const Example: ChartsStory = (_, { title, description }) => {
  const predicate = customKnobs.fromEnum('stepOrder predicate', Predicate, Predicate.NumAsc);
  const useList = boolean('stepOrder list [0, 2, 4]', false);

  return (
    <Chart title={title} description={description}>
      <Settings baseTheme={useBaseTheme()} />
      <Funnel
        id="funnel"
        data={[
          { step: 3, name: 'Checkout', count: 351 },
          { step: 1, name: 'Viewed product', count: 1600 },
          { step: 4, name: 'Paid', count: 290 },
          { step: 0, name: 'Visited', count: 2500 },
          { step: 2, name: 'Added to cart', count: 630 },
        ]}
        stepAccessor="step"
        valueAccessor="count"
        stepOrder={useList ? [0, 2, 4] : predicate}
        stepLabel={(_step, datum) => datum.name}
        valueFormatter={(value) => value.toLocaleString('en-US')}
      />
    </Chart>
  );
};

Example.parameters = {
  markdown: `The rows are not in funnel order. Their step key is the position of the step, sorted by \`stepOrder\`.
A list of keys keeps only those steps, in its order.`,
};
