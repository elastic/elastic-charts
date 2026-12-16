/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { RefObject } from 'react';
import React, { useCallback } from 'react';
import { connect } from 'react-redux';

import type { FlowRenderProps } from './render_flow';
import { renderFlow } from './render_flow';
import { ScreenReaderFunnelTable } from './screen_reader_funnel_table';
import { ScreenReaderSummary } from '../../../components/accessibility';
import { Stage } from '../../../components/stage';
import type { Painter, RendererType } from '../../../renderers/painter';
import { onChartRendered } from '../../../state/actions/chart';
import type { DispatchProps, GlobalChartState } from '../../../state/chart_state';
import type { StageElement } from '../../../state/internal_chart_renderer';
import type { A11ySettings } from '../../../state/selectors/get_accessibility_config';
import { getA11ySettingsSelector } from '../../../state/selectors/get_accessibility_config';
import { getChartThemeSelector } from '../../../state/selectors/get_chart_theme';
import { getDevicePixelRatioSelector } from '../../../state/selectors/get_device_pixel_ratio';
import { getRendererSelector } from '../../../state/selectors/get_renderer';
import type { Dimensions } from '../../../utils/dimensions';
import { getLabels } from '../state/selectors/get_labels';
import { getLayout } from '../state/selectors/get_layout';
import { getNodeStyles } from '../state/selectors/get_node_styles';
interface ReactiveChartStateProps extends FlowRenderProps {
  chartId: string;
  renderer: RendererType;
  chartContainerDimensions: Dimensions;
  a11ySettings: A11ySettings;
  devicePixelRatio: number;
}

interface ReactiveChartOwnProps {
  forwardStageRef: RefObject<StageElement>;
}

type Props = ReactiveChartStateProps & DispatchProps & ReactiveChartOwnProps;

const Component = (props: Props) => {
  const {
    chartContainerDimensions: { width, height },
    forwardStageRef,
    a11ySettings,
    renderer,
    devicePixelRatio,
    chartId,
    dispatch,
    layout,
    nodeStyles,
    labels,
    linkStyle,
    background,
  } = props;
  const paint = useCallback(
    (painter: Painter) => renderFlow(painter, { layout, nodeStyles, labels, linkStyle, background }),
    [layout, nodeStyles, labels, linkStyle, background],
  );
  const onRendered = useCallback(() => dispatch(onChartRendered()), [dispatch]);

  if (width === 0 || height === 0) {
    return null;
  }
  return (
    <figure aria-labelledby={a11ySettings.labelId} aria-describedby={a11ySettings.descriptionId}>
      <Stage
        renderer={renderer}
        width={width}
        height={height}
        devicePixelRatio={devicePixelRatio}
        idPrefix={`${chartId}-flow`}
        forwardStageRef={forwardStageRef}
        paint={paint}
        onRendered={onRendered}
      />
      <ScreenReaderSummary />
      <ScreenReaderFunnelTable />
    </figure>
  );
};
Component.displayName = 'Flow';

const mapStateToProps = (state: GlobalChartState): ReactiveChartStateProps => {
  const theme = getChartThemeSelector(state);
  return {
    chartId: state.chartId,
    renderer: getRendererSelector(state),
    chartContainerDimensions: state.parentDimensions,
    a11ySettings: getA11ySettingsSelector(state),
    devicePixelRatio: getDevicePixelRatioSelector(state),
    layout: getLayout(state),
    nodeStyles: getNodeStyles(state),
    labels: getLabels(state),
    linkStyle: theme.flow.link,
    background: theme.background.color,
  };
};

/** @internal */
export const Flow = connect(mapStateToProps)(Component);
