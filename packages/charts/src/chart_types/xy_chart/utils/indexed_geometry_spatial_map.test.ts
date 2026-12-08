/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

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
});
