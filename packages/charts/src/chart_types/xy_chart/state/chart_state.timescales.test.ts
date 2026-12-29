/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store } from '@reduxjs/toolkit';
import { DateTime } from 'luxon';

import { computeSeriesGeometriesSelector } from './selectors/compute_series_geometries';
import { getComputedScalesSelector } from './selectors/get_computed_scales';
import { getCursorBandPositionSelector } from './selectors/get_cursor_band';
import {
  getTooltipInfoAndGeomsSelector,
  getTooltipInfoSelector,
} from './selectors/get_tooltip_values_highlighted_geoms';
import { ChartType } from '../..';
import { MockGlobalSpec, MockSeriesSpec } from '../../../mocks/specs';
import { MockStore } from '../../../mocks/store';
import type { ScaleContinuous } from '../../../scales';
import { ScaleType } from '../../../scales/constants';
import type { SettingsSpec } from '../../../specs';
import { DEFAULT_SETTINGS_SPEC } from '../../../specs/default_settings_spec';
import { SpecType } from '../../../specs/spec_type'; // kept as long-winded import on separate line otherwise import circularity emerges
import { updateParentDimensions } from '../../../state/actions/chart_settings';
import { onPointerMove } from '../../../state/actions/mouse';
import { upsertSpec, specParsed } from '../../../state/actions/specs';
import { createChartStore, type GlobalChartState } from '../../../state/chart_state';
import { chartSelectorsRegistry } from '../../../state/selectors/get_internal_chart_state';
import { LIGHT_THEME } from '../../../utils/themes/light_theme';
import { chartTypeSelectors } from '../../chart_type_selectors';
import type { LineSeriesSpec } from '../utils/specs';
import { SeriesType } from '../utils/specs';

describe('Render chart', () => {
  describe('line, utc-time, day interval', () => {
    let store: Store<GlobalChartState>;
    const day1 = 1546300800000; // 2019-01-01T00:00:00.000Z
    const day2 = day1 + 1000 * 60 * 60 * 24;
    const day3 = day2 + 1000 * 60 * 60 * 24;
    beforeEach(() => {
      chartSelectorsRegistry.setChartSelectors(chartTypeSelectors);
      store = createChartStore('chartId');

      const lineSeries: LineSeriesSpec = {
        chartType: ChartType.XYAxis,
        specType: SpecType.Series,
        id: 'lines',
        groupId: 'line',
        seriesType: SeriesType.Line,
        xScaleType: ScaleType.Time,
        yScaleType: ScaleType.Linear,
        xAccessor: 0,
        yAccessors: [1],
        data: [
          [day1, 10],
          [day2, 22],
          [day3, 6],
        ],
      };
      store.dispatch(upsertSpec(lineSeries));

      const settingSpec: SettingsSpec = {
        ...DEFAULT_SETTINGS_SPEC,
        baseTheme: LIGHT_THEME,
        theme: {
          chartPaddings: { top: 0, left: 0, bottom: 0, right: 0 },
          chartMargins: { top: 0, left: 0, bottom: 0, right: 0 },
        },
      };
      store.dispatch(upsertSpec(settingSpec));
      store.dispatch(specParsed());
      store.dispatch(updateParentDimensions({ width: 100, height: 100, top: 0, left: 0 }));
      const state = store.getState();

      expect(state.specs.lines).toBeDefined();
      expect(state.chartType).toBe(ChartType.XYAxis);
    });
    test('check rendered geometries', () => {
      const { geometries } = computeSeriesGeometriesSelector(store.getState());
      expect(geometries).toBeDefined();
      expect(geometries.lines).toBeDefined();
      expect(geometries.lines.length).toBe(1);
      expect(geometries.lines[0]?.value.points.length).toBe(3);
    });
    test('check mouse position correctly return inverted value', () => {
      store.dispatch(onPointerMove({ position: { x: 15, y: 10 }, time: 0 })); // check first valid tooltip
      let tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(day1);
      expect(tooltip.header?.formattedValue).toBe(`${day1}`);
      expect(tooltip.values[0]?.value).toBe(10);
      expect(tooltip.values[0]?.formattedValue).toBe(`${10}`);
      store.dispatch(onPointerMove({ position: { x: 35, y: 10 }, time: 1 })); // check second valid tooltip
      tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(day2);
      expect(tooltip.header?.formattedValue).toBe(`${day2}`);
      expect(tooltip.values[0]?.value).toBe(22);
      expect(tooltip.values[0]?.formattedValue).toBe(`${22}`);
      store.dispatch(onPointerMove({ position: { x: 76, y: 10 }, time: 2 })); // check third valid tooltip
      tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(day3);
      expect(tooltip.header?.formattedValue).toBe(`${day3}`);
      expect(tooltip.values[0]?.value).toBe(6);
      expect(tooltip.values[0]?.formattedValue).toBe(`${6}`);
    });
  });
  describe('line, utc-time, 5m interval', () => {
    let store: Store<GlobalChartState>;
    const date1 = 1546300800000; // 2019-01-01T00:00:00.000Z
    const date2 = date1 + 1000 * 60 * 5;
    const date3 = date2 + 1000 * 60 * 5;
    beforeEach(() => {
      store = createChartStore('chartId');

      const lineSeries: LineSeriesSpec = {
        chartType: ChartType.XYAxis,
        specType: SpecType.Series,
        id: 'lines',
        groupId: 'line',
        seriesType: SeriesType.Line,
        xScaleType: ScaleType.Time,
        yScaleType: ScaleType.Linear,
        xAccessor: 0,
        yAccessors: [1],
        data: [
          [date1, 10],
          [date2, 22],
          [date3, 6],
        ],
      };
      store.dispatch(upsertSpec(lineSeries));
      const settingSpec: SettingsSpec = {
        ...DEFAULT_SETTINGS_SPEC,
        baseTheme: LIGHT_THEME,
        theme: {
          chartPaddings: { top: 0, left: 0, bottom: 0, right: 0 },
          chartMargins: { top: 0, left: 0, bottom: 0, right: 0 },
        },
      };
      store.dispatch(upsertSpec(settingSpec));
      store.dispatch(specParsed());
      store.dispatch(updateParentDimensions({ width: 100, height: 100, top: 0, left: 0 }));
      const state = store.getState();
      expect(state.specs.lines).toBeDefined();
      expect(state.chartType).toBe(ChartType.XYAxis);
    });
    test('check rendered geometries', () => {
      const { geometries } = computeSeriesGeometriesSelector(store.getState());
      expect(geometries).toBeDefined();
      expect(geometries.lines).toBeDefined();
      expect(geometries.lines.length).toBe(1);
      expect(geometries.lines[0]?.value.points.length).toBe(3);
    });
    test('check mouse position correctly return inverted value', () => {
      store.dispatch(onPointerMove({ position: { x: 15, y: 10 }, time: 0 })); // check first valid tooltip
      let tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(date1);
      expect(tooltip.header?.formattedValue).toBe(`${date1}`);
      expect(tooltip.values[0]?.value).toBe(10);
      expect(tooltip.values[0]?.formattedValue).toBe(`${10}`);
      store.dispatch(onPointerMove({ position: { x: 35, y: 10 }, time: 1 })); // check second valid tooltip
      tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(date2);
      expect(tooltip.header?.formattedValue).toBe(`${date2}`);
      expect(tooltip.values[0]?.value).toBe(22);
      expect(tooltip.values[0]?.formattedValue).toBe(`${22}`);
      store.dispatch(onPointerMove({ position: { x: 76, y: 10 }, time: 2 })); // check third valid tooltip
      tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(date3);
      expect(tooltip.header?.formattedValue).toBe(`${date3}`);
      expect(tooltip.values[0]?.value).toBe(6);
      expect(tooltip.values[0]?.formattedValue).toBe(`${6}`);
    });
  });
  describe('line, non utc-time, 5m + 1s interval', () => {
    let store: Store<GlobalChartState>;
    const date1 = DateTime.fromISO('2019-01-01T00:00:01.000-0300', { setZone: true }).toMillis();
    const date2 = date1 + 1000 * 60 * 5;
    const date3 = date2 + 1000 * 60 * 5;
    beforeEach(() => {
      store = createChartStore('chartId');
      const lineSeries: LineSeriesSpec = {
        chartType: ChartType.XYAxis,
        specType: SpecType.Series,
        id: 'lines',
        groupId: 'line',
        seriesType: SeriesType.Line,
        xScaleType: ScaleType.Time,
        yScaleType: ScaleType.Linear,
        xAccessor: 0,
        yAccessors: [1],
        data: [
          [date1, 10],
          [date2, 22],
          [date3, 6],
        ],
      };
      store.dispatch(upsertSpec(lineSeries));
      const settingSpec: SettingsSpec = {
        ...DEFAULT_SETTINGS_SPEC,
        baseTheme: LIGHT_THEME,
        theme: {
          chartPaddings: { top: 0, left: 0, bottom: 0, right: 0 },
          chartMargins: { top: 0, left: 0, bottom: 0, right: 0 },
        },
      };
      store.dispatch(upsertSpec(settingSpec));
      store.dispatch(specParsed());
      store.dispatch(updateParentDimensions({ width: 100, height: 100, top: 0, left: 0 }));
      const state = store.getState();
      expect(state.specs.lines).toBeDefined();
      expect(state.chartType).toBe(ChartType.XYAxis);
    });
    test('check rendered geometries', () => {
      const { geometries } = computeSeriesGeometriesSelector(store.getState());
      expect(geometries).toBeDefined();
      expect(geometries.lines).toBeDefined();
      expect(geometries.lines.length).toBe(1);
      expect(geometries.lines[0]?.value.points.length).toBe(3);
    });
    test('check scale values', () => {
      const xValues = [date1, date2, date3];
      const state = store.getState();
      const computedScales = getComputedScalesSelector(state);
      const xScale = computedScales.xScale as ScaleContinuous;
      expect(xScale.minInterval).toBe(1000 * 60 * 5);
      expect(xScale.domain).toEqual([date1, date3]);
      expect(xScale.range).toEqual([0, 100]);
      expect(xScale.invert(0)).toBe(date1);
      expect(xScale.invert(50)).toBe(date2);
      expect(xScale.invert(100)).toBe(date3);
      expect(xScale.invertWithStep(5, xValues)).toEqual({ value: date1, withinBandwidth: true });
      expect(xScale.invertWithStep(20, xValues)).toEqual({ value: date1, withinBandwidth: true });
      expect(xScale.invertWithStep(30, xValues)).toEqual({ value: date2, withinBandwidth: true });
      expect(xScale.invertWithStep(50, xValues)).toEqual({ value: date2, withinBandwidth: true });
      expect(xScale.invertWithStep(70, xValues)).toEqual({ value: date2, withinBandwidth: true });
      expect(xScale.invertWithStep(80, xValues)).toEqual({ value: date3, withinBandwidth: true });
      expect(xScale.invertWithStep(100, xValues)).toEqual({ value: date3, withinBandwidth: true });
    });
    test('check mouse position correctly return inverted value', () => {
      store.dispatch(onPointerMove({ position: { x: 15, y: 10 }, time: 0 })); // check first valid tooltip
      let tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(date1);
      expect(tooltip.header?.formattedValue).toBe(`${date1}`);
      expect(tooltip.values[0]?.value).toBe(10);
      expect(tooltip.values[0]?.formattedValue).toBe(`${10}`);
      store.dispatch(onPointerMove({ position: { x: 35, y: 10 }, time: 1 })); // check second valid tooltip
      tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(date2);
      expect(tooltip.header?.formattedValue).toBe(`${date2}`);
      expect(tooltip.values[0]?.value).toBe(22);
      expect(tooltip.values[0]?.formattedValue).toBe(`${22}`);
      store.dispatch(onPointerMove({ position: { x: 76, y: 10 }, time: 2 })); // check third valid tooltip
      tooltip = getTooltipInfoSelector(store.getState());
      expect(tooltip.values.length).toBe(1);
      expect(tooltip.header?.value).toBe(date3);
      expect(tooltip.header?.formattedValue).toBe(`${date3}`);
      expect(tooltip.values[0]?.value).toBe(6);
      expect(tooltip.values[0]?.formattedValue).toBe(`${6}`);
    });
  });

  describe('bar, utc-time, 1ms interval', () => {
    const start = new Date('2025-10-27T14:32:00.622Z').valueOf();
    // 29 bars of 10px, only a few of them have data
    const data = [8, 9, 11, 16].map((ms) => ({ x: start + ms, y: ms }));
    let store: Store<GlobalChartState>;

    const hoverBar = (bar: number, offset: number) => {
      store.dispatch(onPointerMove({ position: { x: bar * 10 + offset, y: 50 }, time: bar * 10 + offset }));
      const { tooltip, highlightedGeometries } = getTooltipInfoAndGeomsSelector(store.getState());
      return {
        tooltip: tooltip.values.map(({ value }) => value),
        highlighted: highlightedGeometries.map(({ value }) => value.x - start),
        cursorLeft: Math.round(getCursorBandPositionSelector(store.getState())?.x ?? NaN),
      };
    };

    beforeEach(() => {
      store = MockStore.default({ width: 290, height: 100, top: 0, left: 0 });
      MockStore.addSpecs(
        [
          MockGlobalSpec.settingsNoMargins({ xDomain: { min: start, max: start + 28, minInterval: 1 } }),
          MockSeriesSpec.bar({ xScaleType: ScaleType.Time, yScaleType: ScaleType.Linear, data }),
        ],
        store,
      );
    });

    test.each([1, 5, 9])('shows and highlights the hovered bar only, %ipx from its left side', (offset) => {
      for (let bar = 0; bar < 29; bar++) {
        const values = data.some(({ y }) => y === bar) ? [bar] : [];
        expect(hoverBar(bar, offset)).toEqual({ tooltip: values, highlighted: values, cursorLeft: bar * 10 });
      }
    });
  });
});
