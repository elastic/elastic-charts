/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { render, screen } from '@testing-library/react';
import React from 'react';

import { Chart } from './chart';
import { Settings, BarSeries } from '../specs';
import type { GlobalChartState } from '../state/chart_state';
import { selectorMemos } from '../state/create_selector';
import { getInternalIsInitializedSelector, InitStatus } from '../state/selectors/get_internal_is_intialized';

type MapState = (state: GlobalChartState) => unknown;

/** The status of the chart each time the props of the XY renderer were derived from its state */
const mockXYStatuses: InitStatus[] = [];

jest.mock('react-redux', () => {
  const reactRedux = jest.requireActual('react-redux');
  const connect =
    (mapState: MapState, ...rest: unknown[]) =>
    (component: { name: string }) =>
      component.name === 'XYChartComponent'
        ? reactRedux.connect(
            (state: GlobalChartState) => {
              mockXYStatuses.push(getInternalIsInitializedSelector(state));
              return mapState(state);
            },
            ...rest,
          )(component)
        : reactRedux.connect(mapState, ...rest)(component);
  return { ...reactRedux, connect };
});

interface Datum {
  x: number;
  y: number;
}

describe('Chart', () => {
  it("should render 'No data to display' without series", () => {
    render(<Chart />);
    expect(screen.getByText('No data to display')).toBeInTheDocument();
  });

  it("should render 'No data to display' with settings but without series", () => {
    render(
      <Chart>
        <Settings debug rendering="svg" />
      </Chart>,
    );
    expect(screen.getByText('No data to display')).toBeInTheDocument();
  });

  it("should render 'No data to display' with an empty dataset", () => {
    render(
      <Chart size={[100, 100]}>
        <Settings debug rendering="svg" />
        <BarSeries<Datum> id="test" data={[]} xAccessor="x" yAccessors={['y']} />
      </Chart>,
    );
    expect(screen.getByText('No data to display')).toBeInTheDocument();
  });

  it('should render the legend name test', () => {
    render(
      <Chart size={[100, 100]} id="chart1">
        <Settings debug rendering="svg" showLegend />
        <BarSeries id="tests the series name in legend" data={[{ x: 0, y: 2 }]} xAccessor="x" yAccessors={['y']} />
      </Chart>,
    );
    expect(screen.getByText('tests the series name in legend')).toBeInTheDocument();
  });

  it('derives the props of the XY renderer only from the state of an initialized chart', () => {
    mockXYStatuses.length = 0;
    const series = <BarSeries id="test" data={[{ x: 0, y: 2 }]} xAccessor="x" yAccessors={['y']} />;
    const { rerender, container } = render(<Chart size={[100, 100]}>{series}</Chart>);
    expect(container.querySelector('canvas')).not.toBeNull();
    // without a spec the chart has no type
    rerender(<Chart size={[100, 100]} />);
    expect(container.querySelector('canvas')).toBeNull();
    rerender(<Chart size={[100, 100]}>{series}</Chart>);
    expect(container.querySelector('canvas')).not.toBeNull();
    expect(new Set(mockXYStatuses)).toEqual(new Set([InitStatus.Initialized]));
  });

  it('lets go of the memos of its selectors when it unmounts', () => {
    const chartMemos = jest.spyOn(selectorMemos, 'chartMemos');
    const release = jest.spyOn(selectorMemos, 'release');
    const { unmount } = render(
      <Chart size={[100, 100]}>
        <BarSeries id="test" data={[{ x: 0, y: 2 }]} xAccessor="x" yAccessors={['y']} />
      </Chart>,
    );
    expect(release).not.toHaveBeenCalled();
    unmount();
    expect(release).toHaveBeenCalledTimes(1);
    // the key of the states that the selectors of this chart were asked about
    expect(release.mock.calls[0]?.[0]).toBe(chartMemos.mock.calls[0]?.[0].uniqueChartKey);
    jest.restoreAllMocks();
  });
});
