/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { GeometryType, IndexedGeometryMap } from './indexed_geometry_map';
import { IndexedGeometrySpatialMap } from './indexed_geometry_spatial_map';
import { MockPointGeometry } from '../../../mocks/geometries';

describe('IndexedGeometrySpatialMap', () => {
  it('finds points by the position they are drawn at', () => {
    // a row of points 100px apart, all drawn 250px to the right of their x
    const points = [0, 100, 200, 300, 400].map((x, i) =>
      MockPointGeometry.default({ x, y: i % 2, transform: { x: 250, y: 0 }, value: { x: i } }),
    );
    const map = new IndexedGeometrySpatialMap(points);

    const [closest] = map.find({ x: 250, y: 0 }, 10);

    expect(closest).toBe(points[0]);
  });

  it('keeps the index aligned when a point has an invalid position', () => {
    const invalid = MockPointGeometry.default({ x: 0, y: NaN });
    const valid = MockPointGeometry.default({ x: 100, y: 0 });
    const map = new IndexedGeometrySpatialMap([invalid, valid]);

    expect(map.size).toBe(1);
    expect(map.find({ x: 100, y: 0 }, 10)[0]).toBe(valid);
  });

  it('returns every datum at a shared center and checks each radius independently', () => {
    const groups = [20, 50, 80].map((y) =>
      [1, 2, 3, 4].map((radius) => MockPointGeometry.default({ x: 100, y, radius, value: { datum: { y, radius } } })),
    );
    const map = new IndexedGeometrySpatialMap(groups.flat());
    for (const group of groups) {
      const { x, y } = group[0]!;
      expect(map.find({ x, y }, 0)).toEqual(group);
      expect(map.find({ x: x + 3, y }, 0)).toEqual(group.slice(2));
    }
  });

  it('finds a large overlapping point beyond a smaller neighbor', () => {
    const points = [
      MockPointGeometry.default({ x: 0, y: 0, radius: 1 }),
      MockPointGeometry.default({ x: 20, y: 0, radius: 1 }),
      MockPointGeometry.default({ x: 40, y: 0, radius: 35 }),
    ];
    const map = new IndexedGeometrySpatialMap(points);

    expect(map.find({ x: 0, y: 0 }, 10)).toEqual(expect.arrayContaining([points[0], points[2]]));
    expect(map.find({ x: 0, y: 0 }, (radius) => radius / 2)).toContain(points[2]);
  });

  it('finds no point when the pointer is away from all of them', () => {
    const points = [
      MockPointGeometry.default({ x: 0, y: 0, radius: 1 }),
      MockPointGeometry.default({ x: 20, y: 0, radius: 1 }),
      MockPointGeometry.default({ x: 40, y: 0, radius: 35 }),
    ];
    const map = new IndexedGeometrySpatialMap(points);

    expect(map.find({ x: -100, y: 0 }, 10)).toEqual([]);
  });

  it('finds an overlapping bubble in the active panel despite closer points in another panel', () => {
    const map = new IndexedGeometryMap();
    map.set(MockPointGeometry.default({ value: { x: 0 }, seriesIdentifier: { smHorizontalAccessorValue: 'active' } }));
    const other = MockPointGeometry.default({
      x: 0,
      y: 0,
      radius: 1,
      seriesIdentifier: { smHorizontalAccessorValue: 'other' },
    });
    const middle = MockPointGeometry.default({
      x: 20,
      y: 0,
      radius: 1,
      seriesIdentifier: { smHorizontalAccessorValue: 'other' },
    });
    const active = MockPointGeometry.default({
      x: 40,
      y: 0,
      radius: 35,
      seriesIdentifier: { smHorizontalAccessorValue: 'active' },
    });
    [other, middle, active].forEach((geometry) => map.set(geometry, GeometryType.spatial));

    expect(map.find(0, 10, { x: 0, y: 0 }, 'active')).toContain(active);
    expect(map.find(0, 10, { x: 0, y: 0 }, 'active')).not.toContain(other);
  });
});
