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
import type { IndexedGeometry, PointGeometry } from '../../../utils/geometry';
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

  private maxRadius = -Infinity;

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
      this.maxRadius = Math.max(this.maxRadius, geometry.radius);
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

  find(point: Point, pointBuffer: MarkBuffer): IndexedGeometry[] {
    const elements = [];
    const map = this.getMap();
    if (map !== null) {
      const index = map.find(point.x, point.y, this.searchStartIndex);
      const geometry = this.pointGeometries[index];

      if (geometry) {
        // Set next starting search index for faster lookup
        this.searchStartIndex = index;
        elements.push(geometry);
        this.getRadialNeighbors(index, point, new Set([index]), pointBuffer).forEach((g) => elements.push(g));
        // Keep the nearest-point fallback and existing neighbors, but include every point covering the pointer.
        const found = new Set(elements);
        this.findWithin(point, pointBuffer).forEach((g) => {
          if (!found.has(g)) {
            found.add(g);
            elements.push(g);
          }
        });
      }
    }

    return elements;
  }

  /** Find all points that can cover the pointer, including larger, more distant points. */
  findWithin(point: Point, pointBuffer: MarkBuffer): PointGeometry[] {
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

  /**
   * Gets surrounding points whose radius could be within the active cursor position
   *
   */
  private getRadialNeighbors(
    selectedIndex: number,
    point: Point,
    visitedIndices: Set<number>,
    pointBuffer: MarkBuffer,
  ): IndexedGeometry[] {
    const map = this.getMap();
    if (map === null) {
      return [];
    }

    const neighbors = [...map.neighbors(selectedIndex)];
    return neighbors.reduce<IndexedGeometry[]>((acc, i) => {
      if (visitedIndices.has(i)) {
        return acc;
      }

      visitedIndices.add(i);
      const geometry = this.pointGeometries[i];

      if (geometry) {
        acc.push(geometry);
        const radiusBuffer = typeof pointBuffer === 'number' ? pointBuffer : pointBuffer(geometry.radius);
        if (getDistance(drawnPosition(geometry), point) < Math.min(this.maxRadius, radiusBuffer)) {
          // Gets neighbors based on relation to maxRadius
          this.getRadialNeighbors(i, point, visitedIndices, pointBuffer).forEach((g) => acc.push(g));
        }
      }

      return acc;
    }, []);
  }
}
