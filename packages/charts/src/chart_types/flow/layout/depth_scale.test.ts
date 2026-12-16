/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ScaleBand } from 'd3-scale';

import { depthScale } from './depth_scale';

// with this padding, two depths split the range in three equal parts: a band, a padding, a band
const padding = { inner: 0.5, outer: 0 };

/** The start of every band, and the bandwidth */
const bands = (scale: ScaleBand<number>) => ({
  starts: scale.domain().map((d) => scale(d)),
  bandwidth: scale.bandwidth(),
});

describe('depthScale', () => {
  it('should split the range into one band per depth, with the padding between them', () => {
    expect(bands(depthScale([0, 1], [0, 300], undefined, padding))).toEqual({ starts: [0, 200], bandwidth: 100 });
  });

  it('should take a single ratio as the inner padding, with half of it as outer padding, like ScaleBand', () => {
    // 2 steps, less 0.5 of inner padding, plus 2 outer paddings of 0.25, make 2 steps of 150px with 75px bands
    expect(bands(depthScale([0, 1], [0, 300], undefined, 0.5))).toEqual({ starts: [37.5, 187.5], bandwidth: 75 });
  });

  it('should start the bands at the start of the range', () => {
    expect(bands(depthScale([0, 1], [50, 350], undefined, padding)).starts).toEqual([50, 250]);
  });

  it('should reserve one more step after the last band with trailing, sized like the others', () => {
    const scale = depthScale([0, 1], [0, 300], undefined, padding, 'trailing');

    expect(bands(scale)).toEqual({ starts: [0, 150], bandwidth: 75 });
  });

  it('should reserve one more step before the first band with leading, pushing the bands past it', () => {
    const scale = depthScale([0, 1], [0, 300], undefined, padding, 'leading');

    expect(bands(scale)).toEqual({ starts: [75, 225], bandwidth: 75 });
  });

  describe('bandwidth', () => {
    it('should fix the bandwidth and still fill the range, widening the padding', () => {
      const scale = depthScale([0, 1], [0, 300], 50, padding);

      expect(scale(0)).toBeCloseTo(0);
      expect(scale(1)).toBeCloseTo(250);
      expect(scale.bandwidth()).toBeCloseTo(50);
    });

    it('should size the extra step like the widened padding', () => {
      const scale = depthScale([0, 1], [0, 300], 50, padding, 'leading');

      expect(scale(0)).toBeCloseTo(100);
      expect(scale(1)).toBeCloseTo(250);
      expect(scale.bandwidth()).toBeCloseTo(50);
    });

    it('should keep the outer padding as a ratio of the widened step', () => {
      // two 50px bands, one 75px gap and two outer paddings of half a 125px step fill the 300px
      const scale = depthScale([0, 1], [0, 300], 50, { inner: 0, outer: 0.5 });

      expect(scale(0)).toBeCloseTo(62.5);
      expect(scale(1)).toBeCloseTo(187.5);
      expect(scale.bandwidth()).toBeCloseTo(50);
    });

    it('should cap the bandwidth where the inner padding would be 0, so the bands never overflow', () => {
      expect(bands(depthScale([0, 1], [0, 300], 200, padding))).toEqual({ starts: [0, 150], bandwidth: 150 });
    });

    it('should keep the outer padding when it caps the bandwidth', () => {
      const scale = depthScale([0, 1], [0, 300], 200, { inner: 0.5, outer: 0.5 });

      expect(bands(scale)).toEqual({ starts: [50, 150], bandwidth: 100 });
    });

    it('should ignore a bandwidth that is not positive', () => {
      expect(bands(depthScale([0, 1], [0, 300], 0, padding))).toEqual({ starts: [0, 200], bandwidth: 100 });
    });

    describe('with a single depth', () => {
      it('should keep the bandwidth and center the band, with no padding to absorb the rest', () => {
        expect(bands(depthScale([0], [0, 300], 50, padding))).toEqual({ starts: [125], bandwidth: 50 });
      });

      it('should give the rest to the extra step', () => {
        expect(bands(depthScale([0], [0, 300], 50, padding, 'trailing'))).toEqual({ starts: [0], bandwidth: 50 });
        expect(bands(depthScale([0], [0, 300], 50, padding, 'leading'))).toEqual({ starts: [250], bandwidth: 50 });
      });
    });
  });
});
