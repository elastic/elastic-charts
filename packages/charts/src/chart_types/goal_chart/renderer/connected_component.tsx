/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { RefObject } from 'react';
import React from 'react';
import { connect } from 'react-redux';

import { renderGoal } from './renderers';
import type { Color } from '../../../common/colors';
import { ScreenReaderSummary } from '../../../components/accessibility';
import { Stage } from '../../../components/stage';
import type { Painter, RendererType } from '../../../renderers/painter';
import { onChartRendered } from '../../../state/actions/chart';
import type { DispatchProps, GlobalChartState } from '../../../state/chart_state';
import type { StageElement } from '../../../state/internal_chart_renderer';
import type { A11ySettings } from '../../../state/selectors/get_accessibility_config';
import { getA11ySettingsSelector } from '../../../state/selectors/get_accessibility_config';
import { getCanvasColorSpaceSelector } from '../../../state/selectors/get_canvas_color_space';
import { getChartThemeSelector } from '../../../state/selectors/get_chart_theme';
import { getDevicePixelRatioSelector } from '../../../state/selectors/get_device_pixel_ratio';
import { getRendererSelector } from '../../../state/selectors/get_renderer';
import type { Dimensions } from '../../../utils/dimensions';
import { GoalSemanticDescription } from '../components/goal_semantic_description';
import type { BandViewModel } from '../layout/types/viewmodel_types';
import type { Mark } from '../layout/viewmodel/geoms';
import { getPrimitiveGeoms } from '../state/selectors/geometries';
import { getFirstTickValueSelector, getGoalChartSemanticDataSelector } from '../state/selectors/get_goal_chart_data';

interface ReactiveChartStateProps {
  chartId: string;
  renderer: RendererType;
  geoms: Mark[];
  chartContainerDimensions: Dimensions;
  a11ySettings: A11ySettings;
  bandLabels: BandViewModel[];
  firstValue: number;
  background: Color;
  devicePixelRatio: number;
  canvasColorSpace: PredefinedColorSpace;
}

interface ReactiveChartOwnProps {
  forwardStageRef: RefObject<StageElement>;
}

type Props = ReactiveChartStateProps & DispatchProps & ReactiveChartOwnProps;

class Component extends React.Component<Props> {
  static displayName = 'Goal';

  private paint = (painter: Painter) => {
    renderGoal(painter, this.props.geoms, this.props.background);
  };

  render() {
    const {
      chartContainerDimensions: { width, height },
      forwardStageRef,
      a11ySettings,
      bandLabels,
      firstValue,
      renderer,
      devicePixelRatio,
      canvasColorSpace,
      chartId,
      dispatch,
    } = this.props;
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
          colorSpace={canvasColorSpace}
          idPrefix={`${chartId}-goal`}
          forwardStageRef={forwardStageRef}
          paint={this.paint}
          onRendered={() => dispatch(onChartRendered())}
        />
        <ScreenReaderSummary />
        <GoalSemanticDescription bandLabels={bandLabels} firstValue={firstValue} {...a11ySettings} />
      </figure>
    );
  }
}

const mapStateToProps = (state: GlobalChartState): ReactiveChartStateProps => {
  return {
    chartId: state.chartId,
    renderer: getRendererSelector(state),
    chartContainerDimensions: state.parentDimensions,
    a11ySettings: getA11ySettingsSelector(state),
    bandLabels: getGoalChartSemanticDataSelector(state),
    firstValue: getFirstTickValueSelector(state),
    geoms: getPrimitiveGeoms(state),
    background: getChartThemeSelector(state).background.color,
    devicePixelRatio: getDevicePixelRatioSelector(state),
    canvasColorSpace: getCanvasColorSpaceSelector(state),
  };
};

/** @internal */
export const Goal = connect(mapStateToProps)(Component);
