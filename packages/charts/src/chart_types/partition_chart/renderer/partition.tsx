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

import { ScreenReaderPartitionTable } from './dom/screen_reader_partition_table';
import { renderLinearPartition } from './linear_renderers';
import { renderPartition } from './renderers';
import { renderWrappedPartition } from './wrapped_renderers';
import type { Color } from '../../../common/colors';
import { ScreenReaderSummary } from '../../../components/accessibility';
import { Stage } from '../../../components/stage';
import type { Painter, RendererType } from '../../../renderers/painter';
import type { SettingsSpec } from '../../../specs/settings';
import { onChartRendered } from '../../../state/actions/chart';
import type { LegendPath } from '../../../state/actions/legend';
import type { DispatchProps, GlobalChartState } from '../../../state/chart_state';
import type { StageElement } from '../../../state/internal_chart_renderer';
import type { A11ySettings } from '../../../state/selectors/get_accessibility_config';
import { getA11ySettingsSelector } from '../../../state/selectors/get_accessibility_config';
import { getCanvasColorSpaceSelector } from '../../../state/selectors/get_canvas_color_space';
import { getChartContainerDimensionsSelector } from '../../../state/selectors/get_chart_container_dimensions';
import { getChartThemeSelector } from '../../../state/selectors/get_chart_theme';
import { getDevicePixelRatioSelector } from '../../../state/selectors/get_device_pixel_ratio';
import { getHighlightedPaths } from '../../../state/selectors/get_highlighted_paths';
import { getRendererSelector } from '../../../state/selectors/get_renderer';
import { getSettingsSpecSelector } from '../../../state/selectors/get_settings_spec';
import type { Dimensions } from '../../../utils/dimensions';
import type { PartitionStyle } from '../../../utils/themes/partition';
import type { ShapeViewModel, SmallMultiplesDescriptors } from '../layout/types/viewmodel_types';
import { hasMostlyRTLLabels, nullShapeViewModel } from '../layout/types/viewmodel_types';
import { isSimpleLinear, isWaffle } from '../layout/viewmodel/viewmodel';
import { partitionDrilldownFocus, partitionMultiGeometries } from '../state/selectors/geometries';

/** @internal */
export interface ContinuousDomainFocus {
  currentFocusX0: number;
  currentFocusX1: number;
  prevFocusX0: number;
  prevFocusX1: number;
}

/** @internal */
export interface IndexedContinuousDomainFocus extends ContinuousDomainFocus, SmallMultiplesDescriptors {}

interface ReactiveChartStateProps {
  chartId: string;
  renderer: RendererType;
  isRTL: boolean;
  geometries: ShapeViewModel;
  geometriesFoci: ContinuousDomainFocus[];
  multiGeometries: ShapeViewModel[];
  chartDimensions: Dimensions;
  a11ySettings: A11ySettings;
  debug: SettingsSpec['debug'];
  background: Color;
  highlightedPaths: LegendPath[];
  legendStrategy: SettingsSpec['legendStrategy'];
  partitionStyle: PartitionStyle;
  devicePixelRatio: number;
  canvasColorSpace: PredefinedColorSpace;
}

interface ReactiveChartOwnProps {
  forwardStageRef: RefObject<StageElement>;
}

type PartitionProps = ReactiveChartStateProps & DispatchProps & ReactiveChartOwnProps;

/** @internal */
export type AnimationState = { rafId: number };

interface PartitionState {
  /** svg only: progress of the current drill-down focus change, 1 when settled */
  drilldownTime: number;
}

class PartitionComponent extends React.Component<PartitionProps, PartitionState> {
  static displayName = 'Partition';

  // firstRender = true; // this will be useful for stable resizing of treemaps
  private readonly animationState: AnimationState = { rafId: NaN };

  state: PartitionState = { drilldownTime: 1 };

  componentDidUpdate(prevProps: PartitionProps) {
    const { renderer, geometriesFoci, multiGeometries } = this.props;
    const duration = multiGeometries[0]?.animation?.duration ?? 0;
    const [focus] = geometriesFoci;
    const focusChanged =
      !!focus && (focus.currentFocusX0 !== focus.prevFocusX0 || focus.currentFocusX1 !== focus.prevFocusX1);
    if (renderer === 'svg' && duration > 0 && focusChanged && prevProps.geometriesFoci !== geometriesFoci) {
      this.animateDrilldown(duration);
    }
  }

  componentWillUnmount() {
    window.cancelAnimationFrame(this.animationState.rafId);
  }

  /** drives the svg frames of a focus change; the canvas backend runs its own loop in the renderer */
  private animateDrilldown(duration: number) {
    window.cancelAnimationFrame(this.animationState.rafId);
    this.setState({ drilldownTime: 0 });
    this.animationState.rafId = window.requestAnimationFrame((epochStartTime) => {
      const frame = (t: number) => {
        const drilldownTime = Math.max(0, Math.min(1, (t - epochStartTime) / duration));
        this.setState({ drilldownTime });
        if (drilldownTime < 1) this.animationState.rafId = window.requestAnimationFrame(frame);
      };
      this.animationState.rafId = window.requestAnimationFrame(frame);
    });
  }

  private paint = (painter: Painter) => {
    const { background, multiGeometries, geometriesFoci, highlightedPaths, legendStrategy, partitionStyle } =
      this.props;
    painter.clear(background);
    multiGeometries.forEach((geometries, geometryIndex) => {
      const focus = geometriesFoci[geometryIndex];
      if (!focus) return;

      if (isSimpleLinear(geometries.layout, geometries.style.fillLabel, geometries.layers)) {
        renderLinearPartition(
          painter,
          geometries,
          focus,
          highlightedPaths,
          legendStrategy,
          partitionStyle,
          this.animationState,
          this.state.drilldownTime,
        );
      } else if (isWaffle(geometries.layout)) {
        renderWrappedPartition(painter, geometries, highlightedPaths, legendStrategy, partitionStyle);
      } else {
        renderPartition(painter, geometries, highlightedPaths, legendStrategy, partitionStyle);
      }
    });
  };

  render() {
    const {
      forwardStageRef,
      chartDimensions: { width, height },
      a11ySettings,
      isRTL,
      renderer,
      devicePixelRatio,
      canvasColorSpace,
      chartId,
      dispatch,
    } = this.props;
    return width === 0 || height === 0 ? null : (
      <figure aria-labelledby={a11ySettings.labelId} aria-describedby={a11ySettings.descriptionId}>
        <Stage
          renderer={renderer}
          width={width}
          height={height}
          devicePixelRatio={devicePixelRatio}
          colorSpace={canvasColorSpace}
          dir={isRTL ? 'rtl' : 'ltr'}
          idPrefix={`${chartId}-partition`}
          forwardStageRef={forwardStageRef}
          paint={this.paint}
          onRendered={() => dispatch(onChartRendered())}
        />
        <ScreenReaderSummary />
        <ScreenReaderPartitionTable />
      </figure>
    );
  }
}

const mapStateToProps = (state: GlobalChartState): ReactiveChartStateProps => {
  const multiGeometries = partitionMultiGeometries(state);
  const settings = getSettingsSpecSelector(state);
  const theme = getChartThemeSelector(state);

  return {
    chartId: state.chartId,
    renderer: getRendererSelector(state),
    isRTL: hasMostlyRTLLabels(multiGeometries),
    geometries: multiGeometries[0] ?? nullShapeViewModel(),
    multiGeometries,
    chartDimensions: getChartContainerDimensionsSelector(state),
    geometriesFoci: partitionDrilldownFocus(state),
    a11ySettings: getA11ySettingsSelector(state),
    debug: settings.debug,
    background: theme.background.color,
    highlightedPaths: getHighlightedPaths(state),
    legendStrategy: settings.legendStrategy,
    partitionStyle: theme.partition,
    devicePixelRatio: getDevicePixelRatioSelector(state),
    canvasColorSpace: getCanvasColorSpaceSelector(state),
  };
};

/** @internal */
export const Partition = connect(mapStateToProps)(PartitionComponent);
