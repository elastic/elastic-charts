/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store } from '@reduxjs/toolkit';

import { getTooltipInfoAndGeomsSelector } from './selectors/get_tooltip_values_highlighted_geoms';
import { createOnClickCaller } from './selectors/on_click_caller';
import { MockGlobalSpec, MockSeriesSpec } from '../../../mocks/specs';
import { MockStore } from '../../../mocks/store';
import { ScaleType } from '../../../scales/constants';
import { PointerEventType } from '../../../specs/settings_types';
import { onExternalPointerEvent } from '../../../state/actions/events';
import { onMouseDown, onMouseUp, onPointerMove } from '../../../state/actions/mouse';
import type { GlobalChartState } from '../../../state/chart_state';

// a 400 x 100 chart with no margins: 100px per x unit, 10px per y unit, y pointing down
const LINE_DATA = [
  { x: 0, y: 0 },
  { x: 1, y: 10 },
  { x: 2, y: 0 },
  { x: 3, y: 10 },
  { x: 4, y: 0 },
];
// A and B share an x, C is at an x where the line has no point; the points have a radius of 2 and a buffer of 10
const BUBBLE_A = { x: 1, y: 8, id: 'A' }; // at 100, 20
const BUBBLE_B = { x: 1, y: 2, id: 'B' }; // at 100, 80
const BUBBLE_C = { x: 2.4, y: 5, id: 'C' }; // at 240, 50
const BUBBLE_D = { x: 1.2, y: 8, id: 'D' }; // at 120, 20, close to A

describe('XYChart - bubble series mixed with a line series', () => {
  let store: Store<GlobalChartState>;
  let onElementClick: jest.Mock<void, any[]>;

  const hover = (x: number, y: number) => {
    store.dispatch(onPointerMove({ position: { x, y }, time: 0 }));
    const { tooltip, highlightedGeometries } = getTooltipInfoAndGeomsSelector(store.getState());
    return {
      header: tooltip.header?.value ?? null,
      rows: tooltip.values.map(({ seriesIdentifier: { specId }, datum, isHighlighted }) => ({
        specId,
        datum,
        isHighlighted,
      })),
      highlighted: highlightedGeometries.map(({ value }) => value.datum),
    };
  };
  const row = (specId: string, datum: unknown, isHighlighted = false) => ({ specId, datum, isHighlighted });

  const setup = (bubbleData: Array<{ x: number; y: number | null; id: string }>) => {
    store = MockStore.default({ width: 400, height: 100, top: 0, left: 0 });
    onElementClick = jest.fn();
    const onClick = createOnClickCaller();
    store.subscribe(() => onClick(store.getState()));
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins({ onElementClick }),
        MockSeriesSpec.line({
          id: 'line',
          xScaleType: ScaleType.Linear,
          yScaleType: ScaleType.Linear,
          data: LINE_DATA,
        }),
        MockSeriesSpec.bubble({
          id: 'bubble',
          xScaleType: ScaleType.Linear,
          yScaleType: ScaleType.Linear,
          data: bubbleData,
        }),
      ],
      store,
    );
  };

  beforeEach(() => setup([BUBBLE_A, BUBBLE_B, BUBBLE_C, BUBBLE_D]));

  it('shows no bubble when the pointer is away from them, even at their x', () => {
    expect(hover(100, 50)).toEqual({ header: 1, rows: [row('line', LINE_DATA[1])], highlighted: [] });
  });

  it('shows only the bubble under the pointer, of those sharing an x', () => {
    const rows = (bubble: unknown) => [row('line', LINE_DATA[1]), row('bubble', bubble, true)];
    expect(hover(100, 20)).toEqual({ header: 1, rows: rows(BUBBLE_A), highlighted: [BUBBLE_A] });
    expect(hover(100, 80)).toEqual({ header: 1, rows: rows(BUBBLE_B), highlighted: [BUBBLE_B] });
  });

  it('shows the bubbles within the point buffer of the pointer', () => {
    const rows = [row('line', LINE_DATA[1]), row('bubble', BUBBLE_A, true), row('bubble', BUBBLE_D, true)];
    expect(hover(110, 20)).toEqual({ header: 1, rows, highlighted: [BUBBLE_A, BUBBLE_D] });
  });

  it('snaps to the x of the line, also when on a bubble at another x', () => {
    const rows = [row('line', LINE_DATA[2]), row('bubble', BUBBLE_C, true)];
    expect(hover(240, 50)).toEqual({ header: 2, rows, highlighted: [BUBBLE_C] });
    expect(hover(240, 90)).toEqual({ header: 2, rows: [row('line', LINE_DATA[2])], highlighted: [] });
  });

  it('passes the bubble under the pointer to the click listener', () => {
    hover(100, 80);
    store.dispatch(onMouseDown({ position: { x: 100, y: 80 }, time: 100 }));
    store.dispatch(onMouseUp({ position: { x: 100, y: 80 }, time: 200 }));

    expect(onElementClick).toHaveBeenCalledTimes(1);
    expect(onElementClick.mock.calls[0]?.[0].map(([value, series]: any[]) => [value.datum, series.specId])).toEqual([
      [BUBBLE_B, 'bubble'],
    ]);
  });

  it('finds valid bubbles after a bubble with a missing y', () => {
    setup([{ x: 0.5, y: null, id: 'missing' }, BUBBLE_A, BUBBLE_B, BUBBLE_C]);

    expect(hover(100, 20)).toEqual({
      header: 1,
      rows: [row('line', LINE_DATA[1]), row('bubble', BUBBLE_A, true)],
      highlighted: [BUBBLE_A],
    });
    expect(hover(240, 50)).toEqual({
      header: 2,
      rows: [row('line', LINE_DATA[2]), row('bubble', BUBBLE_C, true)],
      highlighted: [BUBBLE_C],
    });
  });

  it('shows no bubble for the pointer of another chart, which has an x only', () => {
    store.dispatch(
      onExternalPointerEvent({
        chartId: 'other',
        type: PointerEventType.Over,
        scale: ScaleType.Linear,
        x: 1,
        y: [],
        smHorizontalValue: null,
        smVerticalValue: null,
      }),
    );
    const { tooltip } = getTooltipInfoAndGeomsSelector(store.getState());
    expect(tooltip.values.map(({ datum }) => datum)).toEqual([LINE_DATA[1]]);
  });
});
