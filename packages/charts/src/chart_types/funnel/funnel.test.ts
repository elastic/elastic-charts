/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store, UnknownAction } from '@reduxjs/toolkit';

import type { FunnelDatum, FunnelSpec } from './spec';
import { FunnelAlignment, FunnelOrientation } from './spec';
import { ChartType } from '..';
import { MockGlobalSpec } from '../../mocks/specs/specs';
import { MockStore } from '../../mocks/store/store';
import { SpecType } from '../../specs/spec_type';
import { onMouseDown, onMouseUp, onPointerMove } from '../../state/actions/mouse';
import type { ChartSelectors } from '../../state/chart_selectors';
import type { GlobalChartState } from '../../state/chart_state';
import { getInternalChartStateSelector } from '../../state/selectors/get_internal_chart_state';

const STEPS: FunnelDatum[] = [
  { label: 'Visited', value: 1000 },
  { label: 'Cart', value: 800 },
  { label: 'Checkout', value: 400 },
  { label: 'Paid', value: 300 },
];

const funnelSpec = (
  data: FunnelDatum[],
  orientation: FunnelOrientation = FunnelOrientation.horizontal,
  alignment: FunnelAlignment = FunnelAlignment.center,
): FunnelSpec => ({
  id: 'funnel',
  chartType: ChartType.Funnel,
  specType: SpecType.Series,
  data,
  orientation,
  alignment,
  valueFormatter: String,
  percentFormatter: (ratio) => `${Math.round(ratio * 100)}%`,
  labels: { step: 'Step', value: 'Value', ofFirst: 'of first', ofPrevious: 'of previous', dropoff: 'dropoff' },
});

describe('Funnel chart', () => {
  let store: Store<GlobalChartState>;
  const onElementClick = jest.fn();
  const onElementOver = jest.fn();
  const onElementOut = jest.fn();

  const chart = () => getInternalChartStateSelector(store.getState()) as ChartSelectors;
  // what the Chart component does on every state change
  const dispatch = (action: UnknownAction) => {
    store.dispatch(action);
    chart().eventCallbacks(store.getState());
  };
  // four steps in 400px: one column of 100px each, its bar from 8 to 46px in; the flow is centered on y = 168
  const hover = (x: number, y = 100, time = 0) => dispatch(onPointerMove({ position: { x, y }, time }));
  const click = (x: number, y: number, time: number) => {
    dispatch(onMouseDown({ position: { x, y }, time }));
    dispatch(onMouseUp({ position: { x, y }, time: time + 100 }));
  };
  const highlightedRow = () =>
    chart()
      .getTooltipInfo(store.getState())
      ?.values.find(({ isHighlighted }) => isHighlighted)?.label;

  beforeEach(() => {
    jest.clearAllMocks();
    store = MockStore.default({ width: 400, height: 300, top: 0, left: 0 });
    MockStore.addSpecs(
      [MockGlobalSpec.settings({ onElementClick, onElementOver, onElementOut }), funnelSpec(STEPS)],
      store,
    );
  });

  it('shows the value and the ratios of the hovered step in the tooltip', () => {
    hover(150);
    const state = store.getState();
    expect(chart().isTooltipVisible(state).visible).toBe(true);
    expect(
      chart()
        .getTooltipInfo(state)
        ?.values.map(({ label, formattedValue }) => [label, formattedValue]),
    ).toEqual([
      ['Cart', '800'],
      ['of first', '80%'],
      ['of previous', '80%'],
      ['dropoff', '200 (20%)'],
    ]);
  });

  it('has no ratio to a previous step on the first one', () => {
    hover(50);
    expect(
      chart()
        .getTooltipInfo(store.getState())
        ?.values.map(({ label }) => label),
    ).toEqual(['Visited', 'of first']);
  });

  it('places the tooltip above the bar of the hovered step, with what it lost', () => {
    // Cart, with the 177px of the first step around y = 168
    hover(150, 200);
    expect(chart().getTooltipAnchor(store.getState())).toEqual({
      x: 108,
      y: expect.closeTo(168 - 88.4),
      width: expect.closeTo(37.8),
      height: expect.closeTo(176.8),
      placement: 'top',
    });
  });

  it('places the tooltip below the end of the bar when the steps are vertical', () => {
    MockStore.addSpecs([funnelSpec(STEPS, FunnelOrientation.vertical)], store);
    // Cart, in the second row of 75px: its bar from y = 83, with the 325px of the first step around x = 194.5
    hover(150, 100);
    expect(chart().getTooltipAnchor(store.getState())).toEqual({
      x: expect.closeTo(32),
      y: 83,
      width: expect.closeTo(325),
      height: expect.closeTo(26.55),
      placement: 'bottom-end',
    });
  });

  it('sits the flow on the bottom, with the dropoff bands only above it', () => {
    MockStore.addSpecs(
      [
        MockGlobalSpec.settings({ onElementOver }),
        funnelSpec(STEPS, FunnelOrientation.horizontal, FunnelAlignment.bottom),
      ],
      store,
    );
    // the bars sit on y = 256; Cart, with what it lost, is as tall as the first step, 177px
    hover(150, 200);
    expect(chart().getTooltipAnchor(store.getState())).toEqual({
      x: 108,
      y: expect.closeTo(256.4 - 176.8),
      width: expect.closeTo(37.8),
      height: expect.closeTo(176.8),
      placement: 'top',
    });
    // on the bar of Checkout, what it lost is above it, from y = 115 to 186
    hover(220, 150, 100);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 2, part: 'dropoff' }]);
    hover(220, 250, 200);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 2, part: 'step' }]);
  });

  it('hides the tooltip outside the steps', () => {
    hover(-1);
    expect(chart().isTooltipVisible(store.getState()).visible).toBe(false);
  });

  it('calls the element listeners with the step under the pointer', () => {
    hover(250);
    expect(onElementOver).toHaveBeenCalledTimes(1);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 2, part: 'step' }]);
    expect(chart().getPointerCursor(store.getState())).toBe('pointer');
    expect(highlightedRow()).toBe('Checkout');

    click(250, 100, 100);
    expect(onElementClick).toHaveBeenCalledTimes(1);
    expect(onElementClick).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 2, part: 'step' }]);

    hover(-1, -1, 300);
    expect(onElementOut).toHaveBeenCalledTimes(1);
  });

  it('tells the dropoff of a step apart from the step', () => {
    // Checkout keeps 400 of 800: on its bar, what it lost is from 35 to 71px off the middle
    hover(220, 220);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 2, part: 'dropoff' }]);
    expect(highlightedRow()).toBe('dropoff');

    click(220, 220, 100);
    expect(onElementClick).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 2, part: 'dropoff' }]);

    hover(250, 100, 300);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 2, part: 'step' }]);
    expect(onElementOver).toHaveBeenCalledTimes(2);
    expect(onElementOut).not.toHaveBeenCalled();
  });

  it('picks the whole step from its name and value, above the bars', () => {
    hover(150, 20);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 1, part: 'step' }]);
    expect(highlightedRow()).toBe('Cart');
    click(150, 20, 100);
    expect(onElementClick).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 1, part: 'step' }]);

    // the bar of the same step is the same element for the listeners
    hover(120, 100, 300);
    expect(onElementOver).toHaveBeenCalledTimes(1);
  });

  it('picks the step from all of its column but what its bar lost, and the column from its count', () => {
    // on the path of Paid, past its bar
    hover(350, 60);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 3, part: 'step' }]);
    // the count of Cart, below the flow
    hover(150, 280, 100);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 1, part: 'step' }]);
    expect(highlightedRow()).toBe('Cart');
    hover(-1, -1, 200);
    expect(onElementOut).toHaveBeenCalledTimes(1);
  });

  it('picks the steps from the top down when they are vertical', () => {
    MockStore.addSpecs(
      [MockGlobalSpec.settings({ onElementOver }), funnelSpec(STEPS, FunnelOrientation.vertical)],
      store,
    );
    // four rows of 75px, the bars from 8 to 35px down each and centered on x = 194.5; Cart keeps 800 of 1000, so
    // on its bar what it lost is from 130 to 162px off the middle
    hover(150, 100);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 1, part: 'step' }]);
    hover(340, 90);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 1, part: 'dropoff' }]);
    // on the path of Cart, past its bar
    hover(200, 130);
    expect(onElementOver).toHaveBeenLastCalledWith([{ type: 'funnelElementEvent', index: 1, part: 'step' }]);
  });

  it('summarizes the chart type for screen readers, leaving the steps to the table', () => {
    expect(chart().getScreenReaderData(store.getState())).toEqual([
      expect.objectContaining({ label: 'Chart type', value: 'Funnel chart' }),
    ]);
  });

  it('treats a step that grows as converting more than all, with no dropoff', () => {
    MockStore.addSpecs([funnelSpec([STEPS[0]!, { label: 'Returned', value: 1200 }])], store);
    // on the bar of the second step, in the second column of 200px
    hover(220);
    expect(
      chart()
        .getTooltipInfo(store.getState())
        ?.values.map(({ formattedValue }) => formattedValue),
    ).toEqual(['1200', '120%', '120%', '0 (0%)']);
  });

  it('is empty without steps', () => {
    MockStore.addSpecs([funnelSpec([])], store);
    expect(chart().isChartEmpty(store.getState())).toBe(true);
  });
});
