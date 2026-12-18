/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { link, roundedRect } from './link';
import type { FlowLinkGeometry } from '../types';

const flowLink = { source: 'a', target: 'b', value: 40 };

describe('link', () => {
  it('should curve along x between the two sides of a horizontal flow', () => {
    // the source side is 100 tall at x = 100, the target side is 40 tall at x = 200, both rise from y = 100
    const geometry: FlowLinkGeometry = {
      link: flowLink,
      source: [
        { x: 100, y: 100 },
        { x: 100, y: 0 },
      ],
      target: [
        { x: 200, y: 100 },
        { x: 200, y: 60 },
      ],
    };

    expect(link(geometry, true)).toBe('M100,100C150,100 150,100 200,100L200,60C150,60 150,0 100,0Z');
  });

  it('should curve along y between the two sides of a vertical flow', () => {
    // the source side is 100 wide at y = 100, the target side is 40 wide at y = 200, both start at x = 0
    const geometry: FlowLinkGeometry = {
      link: flowLink,
      source: [
        { x: 0, y: 100 },
        { x: 100, y: 100 },
      ],
      target: [
        { x: 0, y: 200 },
        { x: 40, y: 200 },
      ],
    };

    expect(link(geometry, false)).toBe('M0,100C0,150 0,150 0,200L40,200C40,150 100,150 100,100Z');
  });

  describe('borderRadius', () => {
    it('should round all four corners of a horizontal link, matching winding direction', () => {
      // align start: clockwise winding (sweep = 1)
      const startAligned: FlowLinkGeometry = {
        link: flowLink,
        source: [
          { x: 100, y: 0 },
          { x: 100, y: 100 },
        ],
        target: [
          { x: 200, y: 0 },
          { x: 200, y: 40 },
        ],
      };

      expect(link(startAligned, true, 2)).toBe(
        'M102,0C150,0 150,0 198,0A2,2 0 0 1 200,2L200,38A2,2 0 0 1 198,40C150,40 150,100 102,100A2,2 0 0 1 100,98L100,2A2,2 0 0 1 102,0Z',
      );

      // align end: counter-clockwise winding (sweep = 0)
      const endAligned: FlowLinkGeometry = {
        link: flowLink,
        source: [
          { x: 100, y: 100 },
          { x: 100, y: 0 },
        ],
        target: [
          { x: 200, y: 100 },
          { x: 200, y: 60 },
        ],
      };

      expect(link(endAligned, true, 2)).toBe(
        'M102,100C150,100 150,100 198,100A2,2 0 0 0 200,98L200,62A2,2 0 0 0 198,60C150,60 150,0 102,0A2,2 0 0 0 100,2L100,98A2,2 0 0 0 102,100Z',
      );
    });

    it('should round all four corners of a vertical link', () => {
      const geometry: FlowLinkGeometry = {
        link: flowLink,
        source: [
          { x: 0, y: 100 },
          { x: 100, y: 100 },
        ],
        target: [
          { x: 0, y: 200 },
          { x: 40, y: 200 },
        ],
      };

      expect(link(geometry, false, 2)).toBe(
        'M0,102C0,150 0,150 0,198A2,2 0 0 0 2,200L38,200A2,2 0 0 0 40,198C40,150 100,150 100,102A2,2 0 0 0 98,100L2,100A2,2 0 0 0 0,102Z',
      );
    });

    it('should clamp the radius of each end to half its segment length and half the link span', () => {
      // source is 100 tall, target is 2 tall -> target radius clamps to 1 while source stays 4
      const thinTarget: FlowLinkGeometry = {
        link: flowLink,
        source: [
          { x: 100, y: 0 },
          { x: 100, y: 100 },
        ],
        target: [
          { x: 200, y: 0 },
          { x: 200, y: 2 },
        ],
      };

      expect(link(thinTarget, true, 4)).toBe(
        'M104,0C151.5,0 151.5,0 199,0A1,1 0 0 1 200,1L200,1A1,1 0 0 1 199,2C151.5,2 151.5,100 104,100A4,4 0 0 1 100,96L100,4A4,4 0 0 1 104,0Z',
      );

      // span is 6 -> both ends clamp to 3
      const narrowSpan: FlowLinkGeometry = {
        link: flowLink,
        source: [
          { x: 100, y: 0 },
          { x: 100, y: 100 },
        ],
        target: [
          { x: 106, y: 0 },
          { x: 106, y: 40 },
        ],
      };

      expect(link(narrowSpan, true, 10)).toBe(
        'M103,0C103,0 103,0 103,0A3,3 0 0 1 106,3L106,37A3,3 0 0 1 103,40C103,40 103,100 103,100A3,3 0 0 1 100,97L100,3A3,3 0 0 1 103,0Z',
      );
    });
  });
});

describe('roundedRect', () => {
  it('should build a rounded rectangle path with quarter-circle arcs', () => {
    expect(roundedRect(10, 20, 100, 40, 2)).toBe(
      'M12,20H108A2,2 0 0 1 110,22V58A2,2 0 0 1 108,60H12A2,2 0 0 1 10,58V22A2,2 0 0 1 12,20Z',
    );
  });

  it('should clamp the radius to half of the shorter side', () => {
    expect(roundedRect(0, 0, 20, 6, 10)).toBe(
      'M3,0H17A3,3 0 0 1 20,3V3A3,3 0 0 1 17,6H3A3,3 0 0 1 0,3V3A3,3 0 0 1 3,0Z',
    );
  });

  it('should fall back to sharp corners for zero or negative radius', () => {
    expect(roundedRect(10, 20, 100, 40, 0)).toBe('M10,20H110V60H10Z');
    expect(roundedRect(10, 20, 100, 40, -4)).toBe('M10,20H110V60H10Z');
  });
});
