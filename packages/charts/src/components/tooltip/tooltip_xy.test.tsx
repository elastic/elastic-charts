/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import React, { createRef } from 'react';
import { Provider } from 'react-redux';

import { TooltipTableBody } from './components/tooltip_table_body';
import { Tooltip } from './tooltip';
import { getTooltipInfoSelector } from '../../chart_types/xy_chart/state/selectors/get_tooltip_values_highlighted_geoms';
import type { CustomSeriesTooltip } from '../../chart_types/xy_chart/utils/specs';
import { MockGlobalSpec, MockSeriesSpec } from '../../mocks/specs/specs';
import { MockStore } from '../../mocks/store/store';
import { ScaleType } from '../../scales/constants';
import type { TooltipValue } from '../../specs';
import { onPointerMove } from '../../state/actions/mouse';
import type { GlobalChartState } from '../../state/chart_state';

jest.mock('@popperjs/core', () => {
  const actual = jest.requireActual('@popperjs/core');
  return {
    ...actual,
    createPopper: () => ({
      destroy: () => {},
      update: () => Promise.resolve({}),
      forceUpdate: () => {},
      setOptions: () => Promise.resolve({}),
      state: { placement: 'right' },
    }),
  };
});

const NARROW_X = 'a';
const WIDE_X = 'weekday-bucket-with-a-very-long-name';

describe('xy tooltip hover sizing', () => {
  let store: Store<GlobalChartState>;
  const chartRef = createRef<HTMLDivElement>();
  let getBoundingClientRect: jest.SpyInstance;

  const hover = (position: { x: number; y: number }) => {
    act(() => {
      store.dispatch(onPointerMove({ position, time: position.x * 1000 + position.y }));
    });
  };

  beforeEach(() => {
    const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    getBoundingClientRect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.getAttribute('data-testid') === 'echTooltip') {
        return new DOMRect(0, 0, (this.textContent ?? '').length, 20);
      }
      return originalGetBoundingClientRect.call(this);
    });

    store = MockStore.default({ width: 300, height: 300, top: 0, left: 0 }, 'xy-tooltip');
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins(),
        MockSeriesSpec.bar({
          data: [
            { x: NARROW_X, y: 1 },
            { x: WIDE_X, y: 5 },
          ],
          xScaleType: ScaleType.Ordinal,
        }),
      ],
      store,
    );

    render(
      <Provider store={store}>
        <div ref={chartRef} />
        <Tooltip getChartContainerRef={() => chartRef} />
      </Provider>,
    );
  });

  afterEach(() => {
    getBoundingClientRect.mockRestore();
    document.querySelectorAll('.echTooltipPortal, .echAnchorMainTooltip__xy-tooltip').forEach((node) => {
      node.remove();
    });
  });

  it('shrinks from a wide bar to a narrow bar instead of keeping the first width', () => {
    hover({ x: 220, y: 150 });
    const wideTooltip = screen.getByTestId('echTooltip');
    const wideWidth = wideTooltip.getBoundingClientRect().width;
    expect(wideTooltip).toHaveTextContent(WIDE_X);
    expect(wideTooltip.style.minWidth).toBe('');

    hover({ x: 80, y: 150 });
    const narrowTooltip = screen.getByTestId('echTooltip');
    expect(narrowTooltip).toHaveTextContent(NARROW_X);
    expect(narrowTooltip).not.toHaveTextContent(WIDE_X);
    expect(narrowTooltip.getBoundingClientRect().width).toBeLessThan(wideWidth);
    expect(narrowTooltip.style.minWidth).toBe('');
  });
});

it('preserves focus in a custom cell when a preceding tooltip row disappears', () => {
  const item = (label: string): TooltipValue => ({
    seriesIdentifier: { key: label, specId: label },
    label,
    value: 1,
    formattedValue: '1',
    isVisible: true,
    isHighlighted: false,
    color: 'red',
  });
  const a = item('A');
  const b = item('B');
  const body = (items: TooltipValue[]) => (
    <TooltipTableBody
      items={items}
      selected={[]}
      columns={[{ type: 'custom', cell: ({ label }) => <input aria-label={label} /> }]}
    />
  );
  const { rerender } = render(body([a, b]));
  screen.getByLabelText('B').focus();
  rerender(body([b]));
  expect(screen.getByLabelText('B')).toHaveFocus();
});

describe('xy tooltip rows of bubbles with equal values', () => {
  const chartRef = createRef<HTMLDivElement>();
  // a 300 x 300 chart with no margins, 150px per x unit and 30px per y unit; A and B are 7.5px apart, with a radius
  // of 2 and a buffer of 10
  const data = [
    { x: 0, y: 0, name: 'corner' },
    { x: 1, y: 5, name: 'A' },
    { x: 1.05, y: 5, name: 'B' },
    { x: 2, y: 10, name: 'corner' },
  ];

  it('keeps focus on the same bubble when an equal-valued sibling leaves', () => {
    const store = MockStore.default({ width: 300, height: 300, top: 0, left: 0 }, 'xy-tooltip');
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins(),
        MockSeriesSpec.bubble({ data, xScaleType: ScaleType.Linear, yScaleType: ScaleType.Linear }),
      ],
      store,
    );
    const bodyAt = (x: number) => {
      store.dispatch(onPointerMove({ position: { x, y: 150 }, time: x }));
      return (
        <TooltipTableBody
          items={getTooltipInfoSelector(store.getState()).values}
          selected={[]}
          columns={[{ type: 'custom', cell: ({ datum }) => <input aria-label={datum.name} /> }]}
        />
      );
    };
    const { rerender } = render(bodyAt(151));
    screen.getByLabelText('B').focus();
    rerender(bodyAt(166));
    expect(screen.queryByLabelText('A')).toBeNull();
    expect(screen.getByLabelText('B')).toHaveFocus();
  });

  it('shows one row per bubble under the pointer, and no row of an earlier hover', () => {
    const store = MockStore.default({ width: 300, height: 300, top: 0, left: 0 }, 'xy-tooltip');
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins(),
        MockSeriesSpec.bubble({ data, xScaleType: ScaleType.Linear, yScaleType: ScaleType.Linear }),
      ],
      store,
    );
    render(
      <Provider store={store}>
        <div ref={chartRef} />
        <Tooltip getChartContainerRef={() => chartRef} />
      </Provider>,
    );
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const rowsAt = (x: number) => {
      act(() => {
        store.dispatch(onPointerMove({ position: { x, y: 150 }, time: x }));
      });
      return screen.getAllByRole('row').map((row) => row.textContent);
    };

    const both = rowsAt(154);
    expect(both).toHaveLength(2);
    expect(both[0]).toBe(both[1]);
    expect(rowsAt(140)).toHaveLength(1);
    expect(rowsAt(154)).toHaveLength(2);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe('xy tooltip of a series with a custom tooltip', () => {
  const chartRef = createRef<HTMLDivElement>();
  const CustomTooltip: CustomSeriesTooltip = ({ hoveredValue }) => <div>{`custom ${hoveredValue.formattedValue}`}</div>;

  it('replaces the default tooltip on its values only', () => {
    // a 300 x 300 chart with no margins, 150px per x unit and 30px per y unit
    const store = MockStore.default({ width: 300, height: 300, top: 0, left: 0 }, 'xy-tooltip');
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins(),
        MockSeriesSpec.line({
          data: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
            { x: 2, y: 10 },
          ],
          xScaleType: ScaleType.Linear,
        }),
        MockSeriesSpec.bubble({
          id: 'bubbles',
          data: [{ x: 1, y: 5 }],
          xScaleType: ScaleType.Linear,
          customTooltip: CustomTooltip,
        }),
      ],
      store,
    );
    render(
      <Provider store={store}>
        <div ref={chartRef} />
        <Tooltip getChartContainerRef={() => chartRef} />
      </Provider>,
    );
    const hover = (x: number, y: number) => {
      act(() => {
        store.dispatch(onPointerMove({ position: { x, y }, time: x + y }));
      });
    };

    hover(150, 150);
    expect(screen.getByText('custom 5')).toBeInTheDocument();
    expect(screen.queryByTestId('echTooltip')).toBeNull();

    hover(150, 270);
    expect(screen.queryByText('custom 5')).toBeNull();
    expect(screen.getByTestId('echTooltip')).toBeInTheDocument();
  });
});
