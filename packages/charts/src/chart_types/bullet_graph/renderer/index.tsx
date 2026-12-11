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

import { renderBullet } from './bullet';
import { BulletMetricGrid } from './metric_grid';
import type { Color } from '../../../common/colors';
import { ScreenReaderSummary } from '../../../components/accessibility';
import { Stage } from '../../../components/stage';
import type { Painter, RendererType } from '../../../renderers/painter';
import type { ElementOverListener } from '../../../specs';
import { onChartRendered } from '../../../state/actions/chart';
import type { DispatchProps, GlobalChartState } from '../../../state/chart_state';
import type { StageElement } from '../../../state/internal_chart_renderer';
import type { A11ySettings } from '../../../state/selectors/get_accessibility_config';
import { getA11ySettingsSelector } from '../../../state/selectors/get_accessibility_config';
import { getCanvasColorSpaceSelector } from '../../../state/selectors/get_canvas_color_space';
import { getChartThemeSelector } from '../../../state/selectors/get_chart_theme';
import { getDevicePixelRatioSelector } from '../../../state/selectors/get_device_pixel_ratio';
import { getRendererSelector } from '../../../state/selectors/get_renderer';
import { getResolvedBackgroundColorSelector } from '../../../state/selectors/get_resolved_background_color';
import { getSettingsSpecSelector } from '../../../state/selectors/get_settings_spec';
import type { Size } from '../../../utils/dimensions';
import type { MetricStyle } from '../../../utils/themes/theme';
import type { ActiveValue } from '../selectors/get_active_values';
import { getActiveValues } from '../selectors/get_active_values';
import { getBulletSpec } from '../selectors/get_bullet_spec';
import { getChartSize } from '../selectors/get_chart_size';
import type { BulletDimensions } from '../selectors/get_panel_dimensions';
import { getPanelDimensions } from '../selectors/get_panel_dimensions';
import { hasChartTitles } from '../selectors/has_chart_titles';
import type { BulletSpec } from '../spec';
import type { BulletStyle } from '../theme';
import type { BulletColorConfig } from '../utils/color';

interface StateProps {
  renderer: RendererType;
  debug: boolean;
  chartId: string;
  hasTitles: boolean;
  spec?: BulletSpec;
  a11y: A11ySettings;
  size: Size;
  dimensions: BulletDimensions;
  activeValues: (ActiveValue | null)[][];
  style: BulletStyle;
  backgroundColor: Color;
  locale: string;
  colorBands: BulletColorConfig;
  metricStyle: MetricStyle;
  onElementOver?: ElementOverListener;
  devicePixelRatio: number;
  canvasColorSpace: PredefinedColorSpace;
}

interface OwnProps {
  forwardStageRef: RefObject<StageElement>;
}

type Props = DispatchProps & StateProps & OwnProps;

const Component = (props: Props) => {
  const {
    renderer,
    debug,
    size,
    forwardStageRef,
    a11y,
    dimensions,
    activeValues,
    spec,
    style,
    backgroundColor,
    locale,
    metricStyle,
    chartId,
    hasTitles,
    dispatch,
    devicePixelRatio,
    canvasColorSpace,
  } = props;

  const paint = useCallback(
    (painter: Painter) =>
      renderBullet(painter, { debug, spec, a11y, dimensions, activeValues, style, backgroundColor }),
    [debug, spec, a11y, dimensions, activeValues, style, backgroundColor],
  );

  if (size.width === 0 || size.height === 0 || !spec) {
    return null;
  }

  return (
    <figure
      aria-labelledby={a11y.labelId}
      aria-describedby={a11y.descriptionId}
      style={{ width: '100%', height: '100%' }}
    >
      <Stage
        renderer={renderer}
        width={size.width}
        height={size.height}
        devicePixelRatio={devicePixelRatio}
        colorSpace={canvasColorSpace}
        idPrefix={`${chartId}-bullet`}
        forwardStageRef={forwardStageRef}
        paint={paint}
        onRendered={() => dispatch(onChartRendered())}
      />
      <ScreenReaderSummary />
      {dimensions.shouldRenderMetric && (
        <div className="echBulletAsMetric" style={{ width: '100%', height: '100%' }}>
          <BulletMetricGrid
            dimensions={dimensions}
            style={style}
            spec={spec}
            metricStyle={metricStyle}
            size={size}
            locale={locale}
            chartId={chartId}
            hasTitles={hasTitles}
            backgroundColor={backgroundColor}
          />
        </div>
      )}
    </figure>
  );
};

Component.displayName = 'Bullet';

const mapStateToProps = (state: GlobalChartState): StateProps => {
  const { bulletGraph: style, metric: metricStyle } = getChartThemeSelector(state);

  const { debug, onElementOver, locale } = getSettingsSpecSelector(state);

  return {
    renderer: getRendererSelector(state),
    debug,
    chartId: state.chartId,
    hasTitles: hasChartTitles(state),
    spec: getBulletSpec(state),
    size: getChartSize(state),
    a11y: getA11ySettingsSelector(state),
    dimensions: getPanelDimensions(state),
    activeValues: getActiveValues(state),
    style,
    locale,
    backgroundColor: getResolvedBackgroundColorSelector(state),
    colorBands: style.colorBands,
    onElementOver,
    metricStyle,
    devicePixelRatio: getDevicePixelRatioSelector(state),
    canvasColorSpace: getCanvasColorSpaceSelector(state),
  };
};

/** @internal */
export const BulletRenderer = connect(mapStateToProps)(Component);
