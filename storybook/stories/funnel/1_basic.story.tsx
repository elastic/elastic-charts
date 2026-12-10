/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { action } from '@storybook/addon-actions';
import { boolean, text } from '@storybook/addon-knobs';
import numeral from 'numeral';
import React from 'react';

import { Chart, ColorVariant, Funnel, FunnelAlignment, FunnelOrientation, Settings } from '@elastic/charts';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';
import { getKnobFromEnum } from '../utils/knobs/utils';

export const Example: ChartsStory = (_, { title, description }) => {
  const format = text('format (numeraljs)', '0.[0]a');
  const orientation = getKnobFromEnum('orientation', FunnelOrientation, FunnelOrientation.horizontal);
  const alignment = getKnobFromEnum('alignment', FunnelAlignment, FunnelAlignment.bottom);
  const gradient = boolean('gradient', false);
  return (
    <Chart title={title} description={description}>
      <Settings
        baseTheme={useBaseTheme()}
        theme={{
          funnel: {
            // fades along the steps
            gradient: gradient
              ? {
                  type: 'linear',
                  x0: 0,
                  y0: 0,
                  x1: 1,
                  y1: 0,
                  stops: [
                    { offset: 0, color: ColorVariant.Series, opacity: 0.6 },
                    { offset: 1, color: ColorVariant.Series, opacity: 0.15 },
                  ],
                }
              : undefined,
          },
        }}
        onElementClick={action('onElementClick')}
        onElementOver={action('onElementOver')}
        onElementOut={action('onElementOut')}
      />
      <Funnel
        id="checkout"
        orientation={orientation}
        alignment={alignment}
        data={[
          { label: '/department/sofas', value: 655_000 },
          { label: 'click on ADD TO CART', value: 514_000 },
          { label: '/cart', value: 495_000 },
          { label: '/checkout', value: 335_000 },
        ]}
        valueFormatter={(value) => numeral(value).format(format)}
      />
    </Chart>
  );
};
