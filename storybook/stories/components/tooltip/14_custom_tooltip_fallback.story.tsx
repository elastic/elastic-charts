/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { number } from '@storybook/addon-knobs';
import React from 'react';

import type { CustomTooltip } from '@elastic/charts';
import { Axis, BarSeries, Chart, Position, ScaleType, Settings, Tooltip, TooltipContainer } from '@elastic/charts';

import type { ChartsStory } from '../../../types';
import { useBaseTheme } from '../../../use_base_theme';

const data = [
  { x: 'Mon', y: 2 },
  { x: 'Tue', y: 7 },
  { x: 'Wed', y: 3 },
  { x: 'Thu', y: 9 },
  { x: 'Fri', y: 4 },
];

export const Example: ChartsStory = (_, { title, description }) => {
  const threshold = number('threshold', 5, { min: 0, max: 10, step: 1 });

  const ThresholdTooltip: CustomTooltip = ({ header, values, defaultTooltip }) => {
    const value = values[0]?.value ?? 0;
    if (value <= threshold) return defaultTooltip;
    return (
      <TooltipContainer>
        <div style={{ padding: 8 }}>
          <b>{header?.formattedValue}</b>: {value} is above the threshold of {threshold}
        </div>
      </TooltipContainer>
    );
  };

  return (
    <Chart title={title} description={description}>
      <Settings baseTheme={useBaseTheme()} />
      <Tooltip customTooltip={ThresholdTooltip} />
      <Axis id="x" position={Position.Bottom} />
      <Axis id="y" position={Position.Left} />
      <BarSeries
        id="bars"
        xScaleType={ScaleType.Ordinal}
        yScaleType={ScaleType.Linear}
        xAccessor="x"
        yAccessors={['y']}
        data={data}
      />
    </Chart>
  );
};

Example.parameters = {
  markdown: `A \`customTooltip\` receives the default tooltip as its \`defaultTooltip\` prop. Return it to render the default\
  tooltip, here for every bar at or below the threshold, and render your own content otherwise.`,
};
