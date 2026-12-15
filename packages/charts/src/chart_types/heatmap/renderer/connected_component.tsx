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

import { renderHeatmap } from './renderers';
import type { Color } from '../../../common/colors';
import { ScreenReaderSummary } from '../../../components/accessibility';
import { Stage } from '../../../components/stage';
import type { Painter, RendererType } from '../../../renderers/painter';
import { onChartFontsLoaded, onChartRendered } from '../../../state/actions/chart';
import type { DispatchProps, GlobalChartState } from '../../../state/chart_state';
import type { StageElement } from '../../../state/internal_chart_renderer';
import type { A11ySettings } from '../../../state/selectors/get_accessibility_config';
import { getA11ySettingsSelector } from '../../../state/selectors/get_accessibility_config';
import { getChartThemeSelector } from '../../../state/selectors/get_chart_theme';
import { getDevicePixelRatioSelector } from '../../../state/selectors/get_device_pixel_ratio';
import { getRendererSelector } from '../../../state/selectors/get_renderer';
import { getSettingsSpecSelector } from '../../../state/selectors/get_settings_spec';
import type { Dimensions } from '../../../utils/dimensions';
import type { GenericDomain } from '../../../utils/domain';
import { deepEqual } from '../../../utils/fast_deep_equal';
import type { Theme } from '../../../utils/themes/theme';
import type { ShapeViewModel } from '../layout/types/viewmodel_types';
import { computeChartDimensionsSelector } from '../state/selectors/compute_chart_dimensions';
import type { ChartElementSizes } from '../state/selectors/compute_chart_element_sizes';
import { computeChartElementSizesSelector } from '../state/selectors/compute_chart_element_sizes';
import { getHeatmapContainerSizeSelector } from '../state/selectors/get_heatmap_container_size';
import { getHighlightedLegendBandsSelector } from '../state/selectors/get_highlighted_legend_bands';
import { getPerPanelHeatmapGeometries } from '../state/selectors/get_per_panel_heatmap_geometries';

/** @internal */
export interface ReactiveChartStateProps {
  chartId: string;
  renderer: RendererType;
  geometries: ShapeViewModel;
  chartContainerDimensions: Dimensions;
  highlightedLegendBands: Array<GenericDomain>;
  theme: Theme;
  a11ySettings: A11ySettings;
  background: Color;
  elementSizes: ChartElementSizes;
  debug: boolean;
  chartDimensions: Dimensions;
  devicePixelRatio: number;
}

interface ReactiveChartOwnProps {
  forwardStageRef: RefObject<StageElement>;
}

type Props = ReactiveChartStateProps & DispatchProps & ReactiveChartOwnProps;
class Component extends React.Component<Props> {
  static displayName = 'Heatmap';

  shouldComponentUpdate(nextProps: ReactiveChartStateProps) {
    return !deepEqual(this.props, nextProps);
  }

  private pendingFontLoad?: Promise<FontFaceSet>;
  private registeredFonts = new Set<FontFace>();
  private fontRegistrationCheck?: number;

  componentDidMount() {
    const { fonts } = document;
    if (!fonts) return;
    fonts.forEach((face) => this.registeredFonts.add(face));
    // Registering an already-loaded face changes metrics without a loading event.
    this.fontRegistrationCheck = window.setInterval(this.checkFontRegistration, 250);
    fonts.addEventListener('loading', this.onFontsLoading);
    if (fonts.status === 'loading') {
      this.onFontsLoading();
    }
  }

  componentWillUnmount() {
    document.fonts?.removeEventListener('loading', this.onFontsLoading);
    window.clearInterval(this.fontRegistrationCheck);
    this.pendingFontLoad = undefined;
  }

  private checkFontRegistration = () => {
    const { fonts } = document;
    let needsMeasurement = false;
    this.registeredFonts.forEach((face) => {
      if (!fonts.has(face)) {
        this.registeredFonts.delete(face);
        needsMeasurement ||= face.status === 'loaded';
      }
    });
    fonts.forEach((face) => {
      if (!this.registeredFonts.has(face)) {
        this.registeredFonts.add(face);
        needsMeasurement ||= face.status === 'loaded';
      }
    });
    if (needsMeasurement) this.props.dispatch(onChartFontsLoaded());
  };

  private onFontsLoading = () => {
    const { ready } = document.fonts;
    if (this.pendingFontLoad === ready) {
      return;
    }
    this.pendingFontLoad = ready;
    // WebKit can resolve font readiness without emitting a completion event.
    void ready.then(() => {
      if (this.pendingFontLoad !== ready) {
        return undefined;
      }
      this.pendingFontLoad = undefined;
      return this.props.dispatch(onChartFontsLoaded());
    });
  };

  private paint = (painter: Painter) => {
    renderHeatmap(painter, this.props);
  };

  // eslint-disable-next-line @typescript-eslint/member-ordering
  render() {
    const {
      chartContainerDimensions: { width, height },
      forwardStageRef,
      a11ySettings,
      renderer,
      devicePixelRatio,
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
          idPrefix={`${chartId}-heatmap`}
          forwardStageRef={forwardStageRef}
          paint={this.paint}
          onRendered={() => dispatch(onChartRendered())}
        />
        <ScreenReaderSummary />
      </figure>
    );
  }
}

const mapStateToProps = (state: GlobalChartState): ReactiveChartStateProps => {
  return {
    chartId: state.chartId,
    renderer: getRendererSelector(state),
    geometries: getPerPanelHeatmapGeometries(state),
    chartContainerDimensions: getHeatmapContainerSizeSelector(state),
    highlightedLegendBands: getHighlightedLegendBandsSelector(state),
    theme: getChartThemeSelector(state),
    a11ySettings: getA11ySettingsSelector(state),
    background: getChartThemeSelector(state).background.color,
    elementSizes: computeChartElementSizesSelector(state),
    debug: getSettingsSpecSelector(state).debug,
    chartDimensions: computeChartDimensionsSelector(state).chartDimensions,
    devicePixelRatio: getDevicePixelRatioSelector(state),
  };
};

/** @internal */
export const Heatmap = connect(mapStateToProps)(Component);
