/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ScaleLinear } from 'd3-scale';
import { scaleLinear } from 'd3-scale';

import type { Pixels } from '../../../common/geometry';
import type { Range } from '../../../utils/domain';

/** A linear scale shared by stacks, and the padding between the items of a stack @internal */
export interface StackScale {
  scale: ScaleLinear<number, number>;
  padding: Pixels;
}

/**
 * A linear scale shared by every stack of the `domain`, sized so that each stack, with `padding` between its items,
 * fits the `range`. The padding comes out of the range and never out of an item, so every length is proportional
 * to its value.
 * @internal
 */
export function stackScale(domain: number[][], [r0, r1]: Range, padding: Pixels): StackScale {
  const gap = Math.max(0, padding);
  const extent = Math.max(0, r1 - r0);
  const stacks = domain
    .map((values) => ({
      sum: values.reduce((acc, value) => acc + value, 0),
      length: Math.max(0, extent - Math.max(0, values.filter((v) => v > 0).length - 1) * gap),
    }))
    .filter(({ sum }) => sum > 0);
  // the stack with the least length per unit of value: if it fits the range, every other stack does
  const tightest = stacks.reduce(
    (tight, stack) => (stack.length / stack.sum < tight.length / tight.sum ? stack : tight),
    stacks[0] ?? { sum: 1, length: 0 },
  );
  const scale = scaleLinear()
    .domain([0, tightest.sum])
    .range([r0, r0 + tightest.length]);
  return { scale, padding: gap };
}
