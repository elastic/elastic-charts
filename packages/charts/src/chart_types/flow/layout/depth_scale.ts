/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ScaleBand } from 'd3-scale';
import { scaleBand } from 'd3-scale';

import type { Pixels, Ratio } from '../../../common/geometry';
import type { RelativeBandsPadding } from '../../../specs';
import { clamp } from '../../../utils/common';
import type { Range } from '../../../utils/domain';

/**
 * A d3 band scale with one band per depth, over the whole `range`.
 *
 * - `padding` is a ratio of a step. A single ratio is the inner padding, with half of it as outer padding.
 * - `bandwidth`, when positive, fixes the width of a band in pixels. The inner padding then takes what the bands
 *   leave, and `padding.inner` is ignored. It is capped where the inner padding would be 0, so the bands never
 *   overflow. A single band with no padding to absorb the rest is centered.
 * - `extraStep` reserves one more inner padding, before the first band (`leading`) or after the last (`trailing`),
 *   sized like the others.
 * @internal
 */
export function depthScale(
  domain: number[],
  [r0, r1]: Range,
  bandwidth?: Pixels,
  padding: Ratio | RelativeBandsPadding = 0,
  extraStep?: 'leading' | 'trailing',
): ScaleBand<number> {
  const extent = r1 - r0;
  const count = domain.length;
  const extra = extraStep ? 1 : 0;
  const { inner, outer } = typeof padding === 'number' ? { inner: padding, outer: padding / 2 } : padding;
  const scale = scaleBand<number>().domain(domain);

  if (bandwidth === undefined || bandwidth <= 0) {
    const bandSteps = Math.max(1, count - inner + 2 * outer);
    const step = extent / (bandSteps + extra * inner);
    const start = r0 + (extraStep === 'leading' ? step * inner : 0);
    return scale
      .range([start, start + step * bandSteps])
      .paddingInner(inner)
      .paddingOuter(outer);
  }

  // the range holds the bands, the gaps between them and the extra one, and the outer padding, a ratio of a step
  const width = Math.min(bandwidth, extent / (count + 2 * outer));
  const gapCount = count - 1 + extra + 2 * outer;
  const gap = gapCount > 0 ? (extent - width * (count + 2 * outer)) / gapCount : 0;
  const start = r0 + (extraStep === 'leading' ? gap : 0);
  const end = r1 - (extraStep === 'trailing' ? gap : 0);
  // with a single band, d3 ignores the inner padding: the outer one alone sets the width
  return count > 1
    ? scale
        .range([start, end])
        .paddingInner(gap / (width + gap))
        .paddingOuter(outer)
    : scale.range([start, end]).paddingOuter(clamp(((end - start) / width - 1) / 2, 0, Infinity));
}
