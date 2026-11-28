/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { render } from '@testing-library/react';
import React, { act } from 'react';

import { DEFAULT_SETTINGS_SPEC } from './default_settings_spec';
import { SpecsParser } from './specs_parser';
import { chartTypeSelectors } from '../chart_types/chart_type_selectors';
import { BarSeries } from '../chart_types/specs';
import type { BarSeriesSpec } from '../chart_types/xy_chart/utils/specs';
import { ChartContainer } from '../components/chart_container';
import { Provider } from '../components/store_provider';
import { updateParentDimensions } from '../state/actions/chart_settings';
import { createChartStore } from '../state/chart_state';
import { chartSelectorsRegistry } from '../state/selectors/get_internal_chart_state';

chartSelectorsRegistry.setChartSelectors(chartTypeSelectors);

describe('Specs parser', () => {
  test('can mount the spec parser', () => {
    const chartStore = createChartStore('chart_id');

    expect(chartStore.getState().specsInitialized).toBe(false);
    const component = (
      <Provider store={chartStore}>
        <SpecsParser />
      </Provider>
    );
    render(component);
    expect(chartStore.getState().specsInitialized).toBe(true);
  });
  test('can parse few components', () => {
    const chartStore = createChartStore('chart_id');

    expect(chartStore.getState().specsInitialized).toBe(false);
    const component = (
      <Provider store={chartStore}>
        <SpecsParser>
          <BarSeries
            id="bars"
            xAccessor={0}
            yAccessors={[1]}
            data={[
              [0, 1],
              [1, 2],
            ]}
          />
          <BarSeries
            id="bars"
            xAccessor={0}
            yAccessors={[1]}
            data={[
              [0, 1],
              [1, 2],
            ]}
          />
          <BarSeries
            id="bars2"
            xAccessor={0}
            yAccessors={[1]}
            data={[
              [0, 1],
              [1, 2],
            ]}
          />
        </SpecsParser>
      </Provider>
    );
    render(component);
    const state = chartStore.getState();
    expect(state.specsInitialized).toBe(true);
    expect(Object.keys(state.specs)).toEqual([DEFAULT_SETTINGS_SPEC.id, 'bars', 'bars2']);
    expect(state.specs.bars).toBeDefined();
    expect(state.specs.bars2).toBeDefined();
  });
  test('can update a component', () => {
    const chartStore = createChartStore('chart_id');

    expect(chartStore.getState().specsInitialized).toBe(false);
    const component = (
      <Provider store={chartStore}>
        <SpecsParser>
          <BarSeries
            id="bars"
            xAccessor={0}
            yAccessors={[1]}
            data={[
              [0, 1],
              [1, 2],
            ]}
          />
        </SpecsParser>
      </Provider>
    );
    const { rerender } = render(component);

    rerender(
      <Provider store={chartStore}>
        <SpecsParser>
          <BarSeries
            id="bars"
            xAccessor={1}
            yAccessors={[1]}
            data={[
              [0, 1],
              [1, 2],
            ]}
          />
        </SpecsParser>
      </Provider>,
    );
    const state = chartStore.getState();
    expect((state.specs.bars as BarSeriesSpec).xAccessor).toBe(1);
  });
  test('should remove a spec when replaced with a new', () => {
    const chartStore = createChartStore('chart_id');

    expect(chartStore.getState().specsInitialized).toBe(false);
    const component = (
      <Provider store={chartStore}>
        <SpecsParser>
          <BarSeries
            id="one"
            xAccessor={0}
            yAccessors={[1]}
            data={[
              [0, 1],
              [1, 2],
            ]}
          />
        </SpecsParser>
      </Provider>
    );
    const { rerender } = render(component);

    expect(chartStore.getState().specs.one).toBeDefined();

    rerender(
      <Provider store={chartStore}>
        <SpecsParser>
          <BarSeries
            id="two"
            xAccessor={0}
            yAccessors={[1]}
            data={[
              [0, 4],
              [1, 6],
            ]}
          />
        </SpecsParser>
      </Provider>,
    );
    const state = chartStore.getState();
    expect(state.specs.one).toBeUndefined();
    expect(state.specs.two).toBeDefined();
  });
  test('set initialization to false on unmount', () => {
    const chartStore = createChartStore('chart_id');
    const { unmount } = render(
      <Provider store={chartStore}>
        <SpecsParser />
      </Provider>,
    );
    unmount();
    expect(chartStore.getState().specsInitialized).toBe(false);
  });

  test('correctly set the rendered status', () => {
    const chartStore = createChartStore('chart_id');

    expect(chartStore.getState().specsInitialized).toBe(false);
    const chartContainerRef: React.RefObject<HTMLDivElement> = React.createRef();
    const getChartContainerRef = () => chartContainerRef;
    const chartStageRef: React.RefObject<HTMLCanvasElement> = React.createRef();

    const component = (
      <Provider store={chartStore}>
        <SpecsParser>
          <BarSeries
            id="bars"
            xAccessor={0}
            yAccessors={[1]}
            data={[
              [0, 1],
              [1, 2],
            ]}
          />
        </SpecsParser>
        <ChartContainer getChartContainerRef={getChartContainerRef} forwardStageRef={chartStageRef} />
      </Provider>
    );
    const { rerender } = render(component);
    const state = chartStore.getState();
    expect(state.specsInitialized).toBe(true);
    expect(state.parentDimensions).toEqual({ width: 0, height: 0, top: 0, left: 0 });
    act(() => {
      chartStore.dispatch(updateParentDimensions({ width: 100, height: 100, top: 0, left: 0 }));
    });
    rerender(component);
    expect(chartStore.getState().parentDimensions).toEqual({ width: 100, height: 100, top: 0, left: 0 });
    expect(chartStore.getState().chartRendered).toBe(true);
    expect(chartStore.getState().chartRenderedCount).toBe(1);

    // passing the same parent dimmesion again can be triggered by the ResizeObserver
    act(() => {
      chartStore.dispatch(updateParentDimensions({ width: 100, height: 100, top: 0, left: 0 }));
    });
    rerender(component);
    expect(chartStore.getState().chartRendered).toBe(true);
    expect(chartStore.getState().chartRenderedCount).toBe(1);

    // trigger also with just differences in top/left
    act(() => {
      chartStore.dispatch(updateParentDimensions({ width: 100, height: 100, top: 1, left: 1 }));
    });
    rerender(component);
    expect(chartStore.getState().chartRendered).toBe(true);
    expect(chartStore.getState().chartRenderedCount).toBe(2);
  });
});
