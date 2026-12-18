/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import React from 'react';

import { Tooltip } from '../../../components/tooltip/tooltip';
import type { ChartRenderer } from '../../../state/internal_chart_renderer';
import { Flow } from '../renderer/connected_component';
import { FlowHighlighter } from '../renderer/highlighter';

/** @internal */
export const chartRenderer: ChartRenderer = (containerRef, forwardStageRef) => (
  <>
    <Tooltip getChartContainerRef={containerRef} />
    <Flow forwardStageRef={forwardStageRef} />
    <FlowHighlighter />
  </>
);
