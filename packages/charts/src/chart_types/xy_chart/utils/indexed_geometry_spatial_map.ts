/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { MarkBuffer } from '../../../specs';
import { getDistance, isFiniteNumber } from '../../../utils/common';
import type { Bounds } from '../../../utils/d3-delaunay';
import { Delaunay } from '../../../utils/d3-delaunay';
import type { PointGeometry } from '../../../utils/geometry';
import type { Point } from '../../../utils/point';

/** @internal */
export type IndexedGeometrySpatialMapPoint = [number, number];

const drawnPosition = ({ x, y, transform }: PointGeometry): Point => ({ x: x + transform.x, y: y + transform.y });

/** @internal */
export class IndexedGeometrySpatialMap {
  private map: Delaunay<IndexedGeometrySpatialMapPoint> | null = null;

  private points: IndexedGeometrySpatialMapPoint[] = [];

  private pointGeometries: PointGeometry[] = [];

  private searchStartIndex: number = 0;

  private hitRadiusCache?: { buffer: MarkBuffer; radius: number };

  constructor(points: PointGeometry[] = []) {
    this.set(points);
  }

  get size() {
    return this.points.length;
  }

  isSpatial() {
    return this.pointGeometries.length > 0;
  }

  set(points: PointGeometry[]) {
    points.forEach((geometry) => {
      // the position the point is drawn at, which is what the pointer is compared to
      const { x, y } = drawnPosition(geometry);
      if (!isFiniteNumber(x) || !isFiniteNumber(y)) return;
      this.pointGeometries.push(geometry);
      // TODO: handle coincident points better
      // This nonce is used to slightly offset every point such that each point
      // has a unique position in the index. This number is only used in the index.
      // The other option would be to find the point(s) near a Point and add logic
      // to account for multiple values in the pointGeometries array. This would be
      // a very computationally expensive approach having to repeat for every point.
      const nonce = Math.random() * 0.000001;
      this.points.push([x + nonce, y]);
    });

    // the triangulation is built when first needed, not for every point that's added
    this.map = null;
    this.hitRadiusCache = undefined;
  }

  private getMap() {
    if (this.map === null && this.points.length > 0) {
      this.map = Delaunay.from(this.points);
    }
    return this.map;
  }

  triangulation(bounds?: Bounds) {
    return this.getMap()?.voronoi(bounds);
  }

  getMergeData() {
    return [...this.pointGeometries];
  }

  keys(): Array<number> {
    return this.pointGeometries.map(({ value: { x } }) => x);
  }

  /** The points under the pointer, each with its own radius and buffer, so also large ones centered far away. */
  find(point: Point, pointBuffer: MarkBuffer): PointGeometry[] {
    const map = this.getMap();
    if (!map) return [];

    if (!this.hitRadiusCache || this.hitRadiusCache.buffer !== pointBuffer) {
      let radius = 0;
      this.pointGeometries.forEach((geometry) => {
        const buffer = typeof pointBuffer === 'number' ? pointBuffer : pointBuffer(geometry.radius);
        radius = Math.max(radius, geometry.radius + buffer);
      });
      this.hitRadiusCache = { buffer: pointBuffer, radius };
    }

    const start = map.find(point.x, point.y, this.searchStartIndex);
    this.searchStartIndex = start;
    const pending = [start];
    const visited = new Set(pending);
    const result: PointGeometry[] = [];
    while (pending.length > 0) {
      const index = pending.pop()!;
      const geometry = this.pointGeometries[index];
      if (!geometry) continue;
      const distance = getDistance(drawnPosition(geometry), point);
      const buffer = typeof pointBuffer === 'number' ? pointBuffer : pointBuffer(geometry.radius);
      if (distance <= geometry.radius + buffer) result.push(geometry);
      // A path through the Delaunay graph to any point in this disk stays within it.
      // Account for the nonce used to distinguish coincident points in the index.
      if (distance <= this.hitRadiusCache.radius + 0.000001) {
        for (const neighbor of map.neighbors(index)) {
          if (!visited.has(neighbor)) {
            visited.add(neighbor);
            pending.push(neighbor);
          }
        }
      }
    }
    return result;
  }
}
