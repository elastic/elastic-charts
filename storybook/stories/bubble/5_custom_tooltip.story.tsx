/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { action } from '@storybook/addon-actions';
import { boolean } from '@storybook/addon-knobs';
import React from 'react';

import type { CustomSeriesTooltip, TooltipTableColumn, XYChartSeriesIdentifier } from '@elastic/charts';
import {
  Axis,
  BubbleSeries,
  Chart,
  LineSeries,
  Position,
  ScaleType,
  Settings,
  TooltipContainer,
  TooltipDivider,
  TooltipHeader,
  TooltipTable,
} from '@elastic/charts';
import type { Datum } from '@elastic/charts/src/utils/common';

import type { ChartsStory } from '../../types';
import { useBaseTheme } from '../../use_base_theme';

const metric = Array.from({ length: 21 }, (_, x) => ({ x, y: 3 + 2 * Math.sin(x / 3) }));
const events = [
  { x: 3, y: 4.6, name: 'Deploy', version: '1.4.0', author: 'alice' },
  { x: 9, y: 1.2, name: 'Alert', rule: 'Latency above 300 ms', severity: 'high' },
  { x: 15, y: 3.8, name: 'Config change', key: 'cache.size', value: '512 MB' },
];

const columns: TooltipTableColumn<Datum, XYChartSeriesIdentifier>[] = [
  { type: 'color' },
  { type: 'text', cell: ({ label }) => label },
  { type: 'number', cell: ({ formattedValue }) => formattedValue },
];

const EventTooltip: CustomSeriesTooltip = ({ hoveredValue }) => {
  const { name, x, y, ...details }: Record<string, unknown> = hoveredValue.datum;
  return (
    <TooltipContainer>
      <TooltipHeader>{String(name)}</TooltipHeader>
      <TooltipDivider />
      <TooltipTable
        columns={columns}
        items={Object.entries(details).map(([label, value]) => ({
          ...hoveredValue,
          label,
          formattedValue: String(value),
        }))}
      />
    </TooltipContainer>
  );
};

export const Example: ChartsStory = (_, { title, description }) => {
  const hasCustomTooltip = boolean('custom tooltip on events', true);

  return (
    <Chart title={title} description={description}>
      <Settings
        theme={{ bubbleSeriesStyle: { point: { radius: 5 } } }}
        baseTheme={useBaseTheme()}
        pointBuffer={0}
        onElementClick={action('onElementClick')}
      />
      <Axis id="bottom" position={Position.Bottom} />
      <Axis id="left" position={Position.Left} />
      <LineSeries
        id="metric"
        xScaleType={ScaleType.Linear}
        yScaleType={ScaleType.Linear}
        xAccessor="x"
        yAccessors={['y']}
        data={metric}
      />
      <BubbleSeries
        id="events"
        xScaleType={ScaleType.Linear}
        yScaleType={ScaleType.Linear}
        xAccessor="x"
        yAccessors={['y']}
        data={events}
        customTooltip={hasCustomTooltip ? EventTooltip : undefined}
      />
    </Chart>
  );
};

Example.parameters = {
  markdown: `A series can show its own tooltip, the way an annotation does,
    while one of its values is under the pointer.
    Here a bubble series marks events over a metric: hovering an event shows its details,
    hovering anywhere else shows the default tooltip.
    The value shown in the custom tooltip is then the only one highlighted and reported to \`onElementClick\`.`,
};
