/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { computeAreaBoundingBox, type YDefinedFn } from './utils';
import { sortedByPosition } from '../../../mocks/geometries';
import { MockGlobalSpec, MockSeriesSpec } from '../../../mocks/specs';
import { MockStore } from '../../../mocks/store';
import { ScaleType } from '../../../scales/constants';
import type { Spec } from '../../../specs/spec_type'; // kept as long-winded import on separate line otherwise import circularity emerges
import type { GlobalChartState } from '../../../state/chart_state';
import type { Store } from '../../../state/store';
import type { PointGeometry, AreaGeometry } from '../../../utils/geometry';
import { LIGHT_THEME } from '../../../utils/themes/light_theme';
import { computeSeriesDomainsSelector } from '../state/selectors/compute_series_domains';
import { computeSeriesGeometriesSelector } from '../state/selectors/compute_series_geometries';
import type { ComputedGeometries } from '../state/utils/types';
import type { IndexedGeometryMap } from '../utils/indexed_geometry_map';
import type { DataSeriesDatum } from '../utils/series';
import type { AreaSeriesSpec } from '../utils/specs';
import { StackMode } from '../utils/specs';

const SPEC_ID = 'spec_1';
const GROUP_ID = 'group_1';

function initStore(specs: Spec[], vizColors: string[] = ['red'], width = 100): Store<GlobalChartState> {
  const store = MockStore.default({ width, height: 100, top: 0, left: 0 });
  MockStore.addSpecs(
    [
      ...specs,
      MockGlobalSpec.settingsNoMargins({
        theme: {
          colors: {
            vizColors,
          },
        },
      }),
    ],
    store,
  );
  return store;
}

// helpers for the pure computeAreaBoundingBox tests: datum carries already-scaled
// coordinates, and the injected scaling fns simply read them back
const bboxDatum = (x: number, y1: number | null, y0: number | null = 100): DataSeriesDatum =>
  ({ x, y1, y0, initialY1: y1, initialY0: y0, mark: null, datum: null }) as DataSeriesDatum;
const bboxXFn = (d: DataSeriesDatum) => d.x as number;
const bboxY0Fn = (d: DataSeriesDatum) => d.y0 as number;
const bboxY1Fn = (d: DataSeriesDatum) => d.y1 as number;
const bboxY1Accessor = (d: DataSeriesDatum) => d.y1;
const bboxDefinedFn: YDefinedFn = (d, accessor) => accessor(d) !== null;
const computeBbox = (data: DataSeriesDatum[]) =>
  computeAreaBoundingBox(data, bboxXFn, bboxY0Fn, bboxY1Fn, bboxDefinedFn, bboxY1Accessor);

describe('Rendering points - areas', () => {
  test('Missing geometry if no data', () => {
    const store = initStore([
      MockSeriesSpec.area({
        id: SPEC_ID,
        groupId: GROUP_ID,
        xScaleType: ScaleType.Ordinal,
        yScaleType: ScaleType.Linear,
        xAccessor: 0,
        yAccessors: [1],
        data: [],
      }),
    ]);
    const {
      geometries: { areas },
    } = computeSeriesGeometriesSelector(store.getState());
    expect(areas).toHaveLength(0);
  });
  describe('Single series area chart - ordinal', () => {
    let areaGeometry: AreaGeometry;
    let geometriesIndex: IndexedGeometryMap;
    beforeEach(() => {
      const store = initStore([
        MockSeriesSpec.area({
          id: SPEC_ID,
          groupId: GROUP_ID,
          xScaleType: ScaleType.Ordinal,
          yScaleType: ScaleType.Linear,
          xAccessor: 0,
          yAccessors: [1],
          data: [
            [0, 10],
            [1, 5],
          ],
        }),
      ]);
      const geometries = computeSeriesGeometriesSelector(store.getState());
      areaGeometry = geometries.geometries.areas[0]!.value;
      geometriesIndex = geometries.geometriesIndex;
    });
    test('Can render an line and area paths', () => {
      const { lines, area, color, seriesIdentifier, transform } = areaGeometry;
      expect(lines[0]).toBe('M0,0L50,50');
      expect(area).toBe('M0,0L50,50L50,100L0,100Z');
      expect(color).toBe('red');
      expect(seriesIdentifier.seriesKeys).toEqual([1]);
      expect(seriesIdentifier.specId).toEqual(SPEC_ID);
      expect(transform).toEqual({ x: 25, y: 0 });
    });

    test('Can render two points', () => {
      const { points } = areaGeometry;
      expect(sortedByPosition(points)).toMatchSnapshot();
      expect(geometriesIndex.size).toEqual(points.length);
    });
  });
  describe('Multi series area chart - ordinal', () => {
    let geometries: ComputedGeometries;
    beforeEach(() => {
      const store = initStore(
        [
          MockSeriesSpec.area({
            id: 'spec_1',
            groupId: GROUP_ID,
            xScaleType: ScaleType.Ordinal,
            yScaleType: ScaleType.Linear,
            xAccessor: 0,
            yAccessors: [1],
            data: [
              [0, 10],
              [1, 5],
            ],
          }),
          MockSeriesSpec.area({
            id: 'spec_2',
            groupId: GROUP_ID,
            xScaleType: ScaleType.Ordinal,
            yScaleType: ScaleType.Linear,
            xAccessor: 0,
            yAccessors: [1],
            data: [
              [0, 20],
              [1, 10],
            ],
          }),
        ],
        ['red', 'blue'],
      );
      geometries = computeSeriesGeometriesSelector(store.getState());
    });

    test('Can render two ordinal areas', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      const { value: secondArea } = areas[1]!;
      expect(firstArea.lines[0]).toBe('M0,50L50,75');
      expect(firstArea.area).toBe('M0,50L50,75L50,100L0,100Z');
      expect(firstArea.color).toBe('red');
      expect(firstArea.seriesIdentifier.seriesKeys).toEqual([1]);
      expect(firstArea.seriesIdentifier.specId).toEqual('spec_1');
      expect(firstArea.transform).toEqual({ x: 25, y: 0 });

      expect(secondArea.lines[0]).toBe('M0,0L50,50');
      expect(secondArea.area).toBe('M0,0L50,50L50,100L0,100Z');
      expect(secondArea.color).toBe('blue');
      expect(secondArea.seriesIdentifier.seriesKeys).toEqual([1]);
      expect(secondArea.seriesIdentifier.specId).toEqual('spec_2');
      expect(secondArea.transform).toEqual({ x: 25, y: 0 });
    });
    test('can render first spec points', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(firstArea.points.length).toEqual(2);
      expect(sortedByPosition(firstArea.points)).toMatchSnapshot();
    });
    test('can render second spec points', () => {
      const { areas } = geometries.geometries;
      const { value: secondArea } = areas[1]!;
      expect(secondArea.points.length).toEqual(2);
      expect(sortedByPosition(secondArea.points)).toMatchSnapshot();
    });
    test('has the right number of geometry in the indexes', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(geometries.geometriesIndex.size).toEqual(firstArea.points.length);
    });
  });

  describe('Single series area chart - linear', () => {
    let geometries: ComputedGeometries;
    const spec = MockSeriesSpec.area({
      id: 'spec_1',
      groupId: GROUP_ID,
      xScaleType: ScaleType.Linear,
      yScaleType: ScaleType.Linear,
      xAccessor: 0,
      yAccessors: [1],
      data: [
        [0, 10],
        [1, 5],
      ],
    });
    beforeEach(() => {
      const store = initStore([spec], ['red']);
      geometries = computeSeriesGeometriesSelector(store.getState());
    });

    test('Can render a linear area', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(firstArea.lines[0]).toBe('M0,0L100,50');
      expect(firstArea.area).toBe('M0,0L100,50L100,100L0,100Z');
      expect(firstArea.color).toBe('red');
      expect(firstArea.seriesIdentifier.seriesKeys).toEqual([1]);
      expect(firstArea.seriesIdentifier.specId).toEqual(SPEC_ID);
      expect(firstArea.transform).toEqual({ x: 0, y: 0 });
    });
    test('Can render two points', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(sortedByPosition(firstArea.points)).toMatchSnapshot();
      expect(geometries.geometriesIndex.size).toEqual(firstArea.points.length);
    });
  });

  describe('Multi series area chart - linear', () => {
    let geometries: ComputedGeometries;
    const spec1 = MockSeriesSpec.area({
      id: 'spec_1',
      groupId: GROUP_ID,
      xScaleType: ScaleType.Linear,
      yScaleType: ScaleType.Linear,
      xAccessor: 0,
      yAccessors: [1],
      data: [
        [0, 10],
        [1, 5],
      ],
    });
    const spec2 = MockSeriesSpec.area({
      id: 'spec_2',
      groupId: GROUP_ID,
      xScaleType: ScaleType.Linear,
      yScaleType: ScaleType.Linear,
      xAccessor: 0,
      yAccessors: [1],
      data: [
        [0, 20],
        [1, 10],
      ],
    });
    beforeEach(() => {
      const store = initStore([spec1, spec2], ['red', 'blue']);
      geometries = computeSeriesGeometriesSelector(store.getState());
    });
    test('can render two linear areas', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      const { value: secondArea } = areas[1]!;
      expect(firstArea.lines[0]).toBe('M0,50L100,75');
      expect(firstArea.area).toBe('M0,50L100,75L100,100L0,100Z');
      expect(firstArea.color).toBe('red');
      expect(firstArea.seriesIdentifier.seriesKeys).toEqual([1]);
      expect(firstArea.seriesIdentifier.specId).toEqual('spec_1');
      expect(firstArea.transform).toEqual({ x: 0, y: 0 });

      expect(secondArea.lines[0]).toBe('M0,0L100,50');
      expect(secondArea.area).toBe('M0,0L100,50L100,100L0,100Z');
      expect(secondArea.color).toBe('blue');
      expect(secondArea.seriesIdentifier.seriesKeys).toEqual([1]);
      expect(secondArea.seriesIdentifier.specId).toEqual('spec_2');
      expect(secondArea.transform).toEqual({ x: 0, y: 0 });
    });
    test('can render first spec points', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(firstArea.points.length).toEqual(2);
      expect(sortedByPosition(firstArea.points)).toMatchSnapshot();
      expect(geometries.geometriesIndex.size).toEqual(firstArea.points.length);
    });
    test('can render second spec points', () => {
      const { areas } = geometries.geometries;
      const { value: secondArea } = areas[1]!;
      expect(secondArea.points.length).toEqual(2);
      expect(sortedByPosition(secondArea.points)).toMatchSnapshot();
      expect(geometries.geometriesIndex.size).toEqual(secondArea.points.length);
    });
  });
  describe('Single series area chart - time', () => {
    let geometries: ComputedGeometries;
    const spec = MockSeriesSpec.area({
      id: 'spec_1',
      groupId: GROUP_ID,
      xScaleType: ScaleType.Time,
      yScaleType: ScaleType.Linear,
      xAccessor: 0,
      yAccessors: [1],
      data: [
        [1546300800000, 10],
        [1546387200000, 5],
      ],
    });
    beforeEach(() => {
      const store = initStore([spec], ['red']);
      geometries = computeSeriesGeometriesSelector(store.getState());
    });

    test('Can render a time area', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(firstArea.lines[0]).toBe('M0,0L100,50');
      expect(firstArea.area).toBe('M0,0L100,50L100,100L0,100Z');
      expect(firstArea.color).toBe('red');
      expect(firstArea.seriesIdentifier.seriesKeys).toEqual([1]);
      expect(firstArea.seriesIdentifier.specId).toEqual(SPEC_ID);
      expect(firstArea.transform).toEqual({ x: 0, y: 0 });
    });
    test('Can render two points', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(sortedByPosition(firstArea.points)).toMatchSnapshot();
      expect(geometries.geometriesIndex.size).toEqual(firstArea.points.length);
    });
  });
  describe('Multi series area chart - time', () => {
    let geometries: ComputedGeometries;
    const spec1 = MockSeriesSpec.area({
      id: 'spec_1',
      groupId: GROUP_ID,
      xScaleType: ScaleType.Time,
      yScaleType: ScaleType.Linear,
      xAccessor: 0,
      yAccessors: [1],
      data: [
        [1546300800000, 10],
        [1546387200000, 5],
      ],
    });
    const spec2 = MockSeriesSpec.area({
      id: 'spec_2',
      groupId: GROUP_ID,
      xScaleType: ScaleType.Time,
      yScaleType: ScaleType.Linear,
      xAccessor: 0,
      yAccessors: [1],
      data: [
        [1546300800000, 20],
        [1546387200000, 10],
      ],
    });
    beforeEach(() => {
      const store = initStore([spec1, spec2], ['red', 'blue']);
      geometries = computeSeriesGeometriesSelector(store.getState());
    });

    test('can render first spec points', () => {
      const { areas } = geometries.geometries;
      const { value: firstArea } = areas[0]!;
      expect(sortedByPosition(firstArea.points)).toMatchSnapshot();
      expect(geometries.geometriesIndex.size).toEqual(firstArea.points.length);
    });
    test('can render second spec points', () => {
      const { areas } = geometries.geometries;
      const { value: secondArea } = areas[1]!;

      expect(sortedByPosition(secondArea.points)).toMatchSnapshot();
      expect(geometries.geometriesIndex.size).toEqual(secondArea.points.length);
    });
  });
  describe('Single series area chart - y log', () => {
    let geometries: ComputedGeometries;
    const spec = MockSeriesSpec.area({
      id: 'spec_1',
      groupId: GROUP_ID,
      xScaleType: ScaleType.Linear,
      yScaleType: ScaleType.Log,
      xAccessor: 0,
      yAccessors: [1],
      data: [
        [0, 10],
        [1, 5],
        [2, null],
        [3, 5],
        [4, 5],
        [5, 0],
        [6, 10],
        [7, 10],
        [8, 10],
      ],
    });
    beforeEach(() => {
      const store = initStore([spec], ['red'], 90);
      geometries = computeSeriesGeometriesSelector(store.getState());
    });

    test('Can render a split area and line', () => {
      const { areas } = geometries.geometries;

      const { value: firstArea } = areas[0]!;
      expect(firstArea.lines[0]!.split('M').length - 1).toBe(3);
      expect(firstArea.area.split('M').length - 1).toBe(3);
      expect(firstArea.color).toBe('red');
      expect(firstArea.seriesIdentifier.seriesKeys).toEqual([1]);
      expect(firstArea.seriesIdentifier.specId).toEqual(SPEC_ID);
      expect(firstArea.transform).toEqual({ x: 0, y: 0 });
    });
    test('Can render points', () => {
      const {
        geometriesIndex,
        geometries: { areas },
      } = geometries;
      const {
        value: { points },
      } = areas[0]!;
      // all the points minus the undefined ones on a log scale
      expect(points.length).toBe(7);
      // all the points expect null geometries
      expect(geometriesIndex.size).toEqual(9);
      const nullIndexdGeometry = geometriesIndex.find(2, 10);
      expect(nullIndexdGeometry).toHaveLength(1);

      const zeroValueIndexdGeometry = geometriesIndex.find(5, 10);
      expect(zeroValueIndexdGeometry).toBeDefined();
      expect(zeroValueIndexdGeometry.length).toBe(1);
      // the zero value is scaled to NaN
      expect(zeroValueIndexdGeometry[0]?.y).toBe(NaN);
      // default area theme point radius
      expect((zeroValueIndexdGeometry[0] as PointGeometry).radius).toBe(LIGHT_THEME.areaSeriesStyle.point.radius);
    });
  });
  it('Stacked areas with 0 values', () => {
    const pointSeriesSpec1: AreaSeriesSpec = MockSeriesSpec.area({
      id: 'spec_1',
      data: [
        [1546300800000, 0],
        [1546387200000, 5],
      ],
      xAccessor: 0,
      yAccessors: [1],
      xScaleType: ScaleType.Time,
      yScaleType: ScaleType.Linear,
      stackAccessors: [0],
      stackMode: StackMode.Percentage,
    });
    const pointSeriesSpec2: AreaSeriesSpec = MockSeriesSpec.area({
      id: 'spec_2',
      data: [
        [1546300800000, 0],
        [1546387200000, 2],
      ],
      xAccessor: 0,
      yAccessors: [1],
      xScaleType: ScaleType.Time,
      yScaleType: ScaleType.Linear,
      stackAccessors: [0],
      stackMode: StackMode.Percentage,
    });

    const store = initStore([pointSeriesSpec1, pointSeriesSpec2]);
    const domains = computeSeriesDomainsSelector(store.getState());

    expect(domains.formattedDataSeries[0]?.data).toMatchSnapshot();
  });
  it('Stacked areas with null values', () => {
    const pointSeriesSpec1: AreaSeriesSpec = MockSeriesSpec.area({
      id: 'spec_1',
      data: [
        [1546300800000, null],
        [1546387200000, 5],
      ],
      xAccessor: 0,
      yAccessors: [1],
      xScaleType: ScaleType.Time,
      yScaleType: ScaleType.Linear,
      stackAccessors: [0],
    });
    const pointSeriesSpec2: AreaSeriesSpec = MockSeriesSpec.area({
      id: 'spec_2',
      data: [
        [1546300800000, 3],
        [1546387200000, null],
      ],
      xAccessor: 0,
      yAccessors: [1],
      xScaleType: ScaleType.Time,
      yScaleType: ScaleType.Linear,
      stackAccessors: [0],
    });
    const store = initStore([pointSeriesSpec1, pointSeriesSpec2]);
    const domains = computeSeriesDomainsSelector(store.getState());

    expect(domains.formattedDataSeries[0]?.data).toMatchSnapshot();
    expect(domains.formattedDataSeries[1]?.data).toMatchSnapshot();
  });

  describe('computeAreaBoundingBox', () => {
    it('spans the min/max of the scaled x and y0/y1 coordinates', () => {
      const bbox = computeBbox([bboxDatum(0, 0), bboxDatum(50, 50), bboxDatum(100, 20)]);
      expect(bbox).toEqual({ x0: 0, y0: 0, x1: 100, y1: 100 });
    });

    it('skips data points that are not defined', () => {
      const bbox = computeBbox([bboxDatum(0, 0), bboxDatum(50, 50), bboxDatum(200, null)]);
      expect(bbox).toEqual({ x0: 0, y0: 0, x1: 50, y1: 100 });
    });

    it('falls back to a zero box when there are no finite points', () => {
      expect(computeBbox([])).toEqual({ x0: 0, y0: 0, x1: 0, y1: 0 });
      expect(computeBbox([bboxDatum(0, null), bboxDatum(50, null)])).toEqual({ x0: 0, y0: 0, x1: 0, y1: 0 });
    });
  });
});
