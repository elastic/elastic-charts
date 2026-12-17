/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { link } from './link';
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
});
