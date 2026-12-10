/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { RefObject } from 'react';
import React from 'react';

import { paintFunnel } from './paint';
import { FunnelScreenReaderTable } from './screen_reader_table';
import { getFunnelSteps, getHighlight } from './selectors';
import { ScreenReaderSummary } from '../../components/accessibility';
import { Stage } from '../../components/stage';
import { Tooltip } from '../../components/tooltip/tooltip';
import { onChartRendered } from '../../state/actions/chart';
import { useAppDispatch, useAppSelector } from '../../state/hooks';
import type { BackwardRef, ChartRenderer, StageElement } from '../../state/internal_chart_renderer';
import { getA11ySettingsSelector } from '../../state/selectors/get_accessibility_config';
import { getChartThemeSelector } from '../../state/selectors/get_chart_theme';
import { getDevicePixelRatioSelector } from '../../state/selectors/get_device_pixel_ratio';
import { getInternalIsInitializedSelector, InitStatus } from '../../state/selectors/get_internal_is_intialized';
import { getRendererSelector } from '../../state/selectors/get_renderer';

const FunnelChart = ({ forwardStageRef }: { forwardStageRef: RefObject<StageElement> }) => {
  const dispatch = useAppDispatch();
  const initialized = useAppSelector((state) => getInternalIsInitializedSelector(state) === InitStatus.Initialized);
  const chartId = useAppSelector((state) => state.chartId);
  const { width, height } = useAppSelector((state) => state.parentDimensions);
  const renderer = useAppSelector(getRendererSelector);
  const devicePixelRatio = useAppSelector(getDevicePixelRatioSelector);
  const a11ySettings = useAppSelector(getA11ySettingsSelector);
  const theme = useAppSelector(getChartThemeSelector);
  const steps = useAppSelector(getFunnelSteps);
  const highlight = useAppSelector(getHighlight);

  if (!initialized || width === 0 || height === 0) return null;

  return (
    <figure aria-labelledby={a11ySettings.labelId} aria-describedby={a11ySettings.descriptionId}>
      <Stage
        renderer={renderer}
        width={width}
        height={height}
        devicePixelRatio={devicePixelRatio}
        idPrefix={`${chartId}-funnel`}
        forwardStageRef={forwardStageRef}
        paint={(painter) => paintFunnel(painter, steps, theme, highlight)}
        onRendered={() => dispatch(onChartRendered())}
      />
      <ScreenReaderSummary />
      <FunnelScreenReaderTable />
    </figure>
  );
};

/** @internal */
export const chartRenderer: ChartRenderer = (containerRef: BackwardRef, forwardStageRef: RefObject<StageElement>) => (
  <>
    <Tooltip getChartContainerRef={containerRef} />
    <FunnelChart forwardStageRef={forwardStageRef} />
  </>
);
