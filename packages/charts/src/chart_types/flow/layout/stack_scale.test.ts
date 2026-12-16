/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { stackScale } from './stack_scale';

describe('stackScale', () => {
  it('should fill the range with the largest stack when there is no padding', () => {
    const { scale } = stackScale([[50], [100, 60, 40]], [0, 100], 0);

    expect(scale(200)).toBe(100);
    expect(scale(50)).toBe(25);
  });

  it('should take the padding out of the range, never out of a value', () => {
    const { scale, padding } = stackScale([[25, 25, 50]], [0, 100], 10);

    expect(padding).toBe(10);
    expect(scale(100)).toBe(80);
    expect(scale(25)).toBe(20);
  });

  it('should be sized by the stack that needs the most room, which is not always the largest', () => {
    // 100 in one item would get 1px per unit; 90 in five items, with four gaps, only leaves 60px
    const { scale } = stackScale([[100], [18, 18, 18, 18, 18]], [0, 100], 10);

    expect(scale(90)).toBeCloseTo(60);
    expect(scale(100)).toBeCloseTo(66.67);
  });

  it('should map 0 to the start of the range, whatever its direction', () => {
    const { scale } = stackScale([[10, 10]], [100, 0], 20);

    expect(scale(0)).toBe(100);
    expect(scale(20)).toBe(20);
  });

  it('should treat a negative padding as none', () => {
    const { scale, padding } = stackScale([[50, 50]], [0, 100], -10);

    expect(padding).toBe(0);
    expect(scale(100)).toBe(100);
  });

  it('should scale every value to 0 when no stack has a positive sum', () => {
    expect(stackScale([[0, 50]], [0, 100], 10).scale(50)).toBe(100);
    expect(stackScale([], [0, 100], 10).scale(10)).toBe(0);
    expect(stackScale([[], [0, 0]], [0, 100], 10).scale(10)).toBe(0);
  });

  it('should scale every value to 0, not below, when the padding alone fills the range', () => {
    expect(stackScale([Array.from({ length: 12 }, () => 1)], [0, 100], 10).scale(10)).toBe(0);
  });
});
