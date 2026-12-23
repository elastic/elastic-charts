/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { roundedRect } from './rounded_rect';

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
