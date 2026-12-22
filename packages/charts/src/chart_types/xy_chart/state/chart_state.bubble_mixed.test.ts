/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store } from '@reduxjs/toolkit';

import { getProjectedScaledValues } from './selectors/get_projected_scaled_values';
import {
  getHighlightMarkersSelector,
  getTooltipInfoAndGeomsSelector,
} from './selectors/get_tooltip_values_highlighted_geoms';
import { createOnClickCaller } from './selectors/on_click_caller';
import { createOnElementOverCaller } from './selectors/on_element_over_caller';
import { MockGlobalSpec, MockSeriesSpec } from '../../../mocks/specs';
import { MockStore } from '../../../mocks/store';
import { ScaleType } from '../../../scales/constants';
import type { SettingsSpec } from '../../../specs';
import { PointerEventType } from '../../../specs/settings_types';
import { onExternalPointerEvent } from '../../../state/actions/events';
import { onMouseDown, onMouseUp, onPointerMove } from '../../../state/actions/mouse';
import type { GlobalChartState } from '../../../state/chart_state';
import type { BubbleSeriesSpec } from '../utils/specs';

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
  let onElementOver: jest.Mock<void, any[]>;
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

  const setup = (
    bubbleData: Array<{ x: number; y: number | null; id: string }>,
    lineData: Array<{ x: number; y: number | null }> = LINE_DATA,
    settings: Pick<Partial<SettingsSpec>, 'xDomain' | 'pointBuffer'> = {},
    axes: ReturnType<typeof MockGlobalSpec.yAxis>[] = [],
    bubble: Pick<BubbleSeriesSpec, 'pointBuffer'> = {},
  ) => {
    store = MockStore.default({ width: 400, height: 100, top: 0, left: 0 });
    onElementClick = jest.fn();
    const onClick = createOnClickCaller();
    onElementOver = jest.fn();
    const onOver = createOnElementOverCaller();
    store.subscribe(() => {
      onClick(store.getState());
      onOver(store.getState());
    });
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins({ ...settings, onElementClick, onElementOver }),
        ...axes,
        MockSeriesSpec.line({
          id: 'line',
          xScaleType: ScaleType.Linear,
          yScaleType: ScaleType.Linear,
          data: lineData,
        }),
        MockSeriesSpec.bubble({
          id: 'bubble',
          xScaleType: ScaleType.Linear,
          yScaleType: ScaleType.Linear,
          data: bubbleData,
          ...bubble,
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

  it('passes every coincident bubble datum to hover and click listeners', () => {
    const second = { ...BUBBLE_A, id: 'second trace' };
    setup([BUBBLE_A, second]);
    const position = { x: 100, y: 20 };
    const { rows } = hover(position.x, position.y);
    expect(rows.filter(({ isHighlighted }) => isHighlighted)).toEqual([
      row('bubble', BUBBLE_A, true),
      row('bubble', second, true),
    ]);
    const elements = [BUBBLE_A, second].map((datum) => [
      expect.objectContaining({ datum }),
      expect.objectContaining({ specId: 'bubble' }),
    ]);
    expect(onElementOver).toHaveBeenLastCalledWith(elements);
    expect(getHighlightMarkersSelector(store.getState())).toHaveLength(1);
    store.dispatch(onMouseDown({ position, time: 100 }));
    store.dispatch(onMouseUp({ position, time: 200 }));
    expect(onElementClick).toHaveBeenCalledWith(elements, expect.anything());
  });

  it('ignores a bubble just outside the Y domain even within the point buffer', () => {
    setup([{ x: 2.05, y: 10.4, id: 'clipped' }], LINE_DATA, {}, [
      MockGlobalSpec.yAxis({ domain: { min: 0, max: 10 }, hide: true }),
    ]);
    expect(hover(200, 2)).toEqual({ header: 2, rows: [row('line', LINE_DATA[2])], highlighted: [] });
  });

  it('keeps the snapped line X in the header when the line sample is null', () => {
    setup(
      [BUBBLE_C],
      LINE_DATA.map((point) => (point.x === 2 ? { ...point, y: null } : point)),
    );
    expect(hover(240, 50)).toEqual({ header: 2, rows: [row('bubble', BUBBLE_C, true)], highlighted: [BUBBLE_C] });
    expect(getProjectedScaledValues(store.getState())?.x).toBe(2);
  });

  it('picks a bubble before the first line sample with a zero minimum interval', () => {
    const lineData = [
      { x: 2, y: 0 },
      { x: 4, y: 10 },
    ];
    setup([BUBBLE_A], lineData, { xDomain: { min: 0, max: 4, minInterval: 0 } });
    expect(hover(100, 20)).toEqual({
      header: 2,
      rows: [row('line', lineData[0]), row('bubble', BUBBLE_A, true)],
      highlighted: [BUBBLE_A],
    });
    expect(getProjectedScaledValues(store.getState())?.x).toBe(2);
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

  describe('with a point buffer on the bubble series', () => {
    const ALL_BUBBLES = [BUBBLE_A, BUBBLE_B, BUBBLE_C, BUBBLE_D];
    const setupBuffers = (bubble: BubbleSeriesSpec['pointBuffer'], chart?: SettingsSpec['pointBuffer']) =>
      setup(ALL_BUBBLES, LINE_DATA, chart === undefined ? {} : { pointBuffer: chart }, [], { pointBuffer: bubble });

    it('shows a bubble only within its radius when the series buffer is 0', () => {
      setupBuffers(0);
      expect(hover(100, 25)).toEqual({ header: 1, rows: [row('line', LINE_DATA[1])], highlighted: [] });
      expect(hover(101, 20)).toEqual({
        header: 1,
        rows: [row('line', LINE_DATA[1]), row('bubble', BUBBLE_A, true)],
        highlighted: [BUBBLE_A],
      });
    });

    it('shows nearby bubbles apart when the series buffer is 0', () => {
      setupBuffers(0);
      expect(hover(110, 20)).toEqual({ header: 1, rows: [row('line', LINE_DATA[1])], highlighted: [] });
      expect(hover(120, 20)).toEqual({
        header: 1,
        rows: [row('line', LINE_DATA[1]), row('bubble', BUBBLE_D, true)],
        highlighted: [BUBBLE_D],
      });
    });

    it('calls no click listener between bubbles when the series buffer is 0', () => {
      setupBuffers(0);
      hover(110, 20);
      store.dispatch(onMouseDown({ position: { x: 110, y: 20 }, time: 100 }));
      store.dispatch(onMouseUp({ position: { x: 110, y: 20 }, time: 200 }));
      expect(onElementClick).not.toHaveBeenCalled();
    });

    it('keeps the chart buffer for the line points', () => {
      setupBuffers(0);
      expect(hover(100, 10)).toEqual({
        header: 1,
        rows: [row('line', LINE_DATA[1], true)],
        highlighted: [LINE_DATA[1]],
      });
    });

    it('finds bubbles farther away than the chart buffer when the series buffer is larger', () => {
      setupBuffers(30, 0);
      // A and B are 30px away, so the second one is reached only through the larger series buffer
      expect(hover(100, 50)).toEqual({
        header: 1,
        rows: [row('line', LINE_DATA[1]), row('bubble', BUBBLE_A, true), row('bubble', BUBBLE_B, true)],
        highlighted: [BUBBLE_A, BUBBLE_B],
      });
    });

    it('accepts a buffer function of the bubble radius', () => {
      setupBuffers((radius) => radius);
      expect(hover(100, 25)).toEqual({ header: 1, rows: [row('line', LINE_DATA[1])], highlighted: [] });
      expect(hover(100, 23).highlighted).toEqual([BUBBLE_A]);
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
