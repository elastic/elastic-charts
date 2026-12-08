/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store } from '@reduxjs/toolkit';

import { getTooltipInfoAndGeomsSelector } from './selectors/get_tooltip_values_highlighted_geoms';
import { MockGlobalSpec, MockSeriesSpec } from '../../../mocks/specs';
import { MockStore } from '../../../mocks/store';
import { ScaleType } from '../../../scales/constants';
import { onPointerMove } from '../../../state/actions/mouse';
import type { GlobalChartState } from '../../../state/chart_state';

// a 400 x 100 chart with no margins: 100px per x unit, 10px per y unit, y pointing down
const LINE_DATA = [
  { x: 0, y: 0 },
  { x: 1, y: 10 },
  { x: 2, y: 0 },
  { x: 3, y: 10 },
  { x: 4, y: 0 },
];
// A and B share an x, C is at an x where the line has no point
const BUBBLE_A = { x: 1, y: 8, id: 'A' }; // at 100, 20
const BUBBLE_B = { x: 1, y: 2, id: 'B' }; // at 100, 80
const BUBBLE_C = { x: 2.4, y: 5, id: 'C' }; // at 240, 50

describe('XYChart - bubble series mixed with a line series', () => {
  let store: Store<GlobalChartState>;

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

  beforeEach(() => {
    store = MockStore.default({ width: 400, height: 100, top: 0, left: 0 });
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins(),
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
          data: [BUBBLE_A, BUBBLE_B, BUBBLE_C],
        }),
      ],
      store,
    );
  });

  it('shows every bubble at the hovered x, whatever the y of the pointer', () => {
    const rows = [row('line', LINE_DATA[1]), row('bubble', BUBBLE_A), row('bubble', BUBBLE_B)];
    expect(hover(100, 50)).toEqual({ header: 1, rows, highlighted: [] });
  });

  it('shows both bubbles sharing an x when the pointer is on one of them', () => {
    const rows = [row('line', LINE_DATA[1]), row('bubble', BUBBLE_A, true), row('bubble', BUBBLE_B)];
    expect(hover(100, 20)).toEqual({ header: 1, rows, highlighted: [BUBBLE_A] });
  });

  it('snaps to the x of a bubble, where the line has no value', () => {
    expect(hover(240, 50)).toEqual({ header: 2.4, rows: [row('bubble', BUBBLE_C, true)], highlighted: [BUBBLE_C] });
    expect(hover(240, 90)).toEqual({ header: 2.4, rows: [row('bubble', BUBBLE_C)], highlighted: [] });
  });
});
