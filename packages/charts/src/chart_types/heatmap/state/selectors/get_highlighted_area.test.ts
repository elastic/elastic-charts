/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getHighlightedAreaSelector } from './get_highlighted_area';
import { MockGlobalSpec, MockSeriesSpec } from '../../../../mocks/specs/specs';
import { MockStore } from '../../../../mocks/store/store';
import { ScaleType } from '../../../../scales/constants';
import type { HeatmapSpec } from '../../specs/heatmap';

function getHighlightedArea(highlightedData: HeatmapSpec['highlightedData']) {
  const store = MockStore.default({ width: 300, height: 300, top: 0, left: 0 }, 'chartId');
  MockStore.addSpecs(
    [
      MockGlobalSpec.settingsNoMargins({
        theme: { heatmap: { xAxisLabel: { visible: false }, yAxisLabel: { visible: false } } },
      }),
      MockSeriesSpec.heatmap({
        xScale: { type: ScaleType.Linear, interval: 10 },
        yScale: { type: ScaleType.Linear, interval: 10 },
        data: [
          { x: 0, y: 0, value: 1 },
          { x: 30, y: 30, value: 2 },
        ],
        highlightedData,
      }),
    ],
    store,
  );
  return getHighlightedAreaSelector(store.getState());
}

describe('getHighlightedAreaSelector', () => {
  it('should highlight the bins overlapping bounds inside a bin', () => {
    const area = getHighlightedArea({ x: [5, 15], y: [5, 15] });
    expect(area).not.toBeNull();
    expect(area).toEqual(getHighlightedArea({ x: [0, 20], y: [0, 20] }));
  });

  it('should highlight up to the last bin', () => {
    const area = getHighlightedArea({ x: [20, 40], y: [0, 40] });
    const fullArea = getHighlightedArea({ x: [0, 40], y: [0, 40] });
    expect(area?.x).toBeGreaterThan(fullArea?.x ?? NaN);
    expect((area?.x ?? NaN) + (area?.width ?? NaN)).toBeCloseTo((fullArea?.x ?? NaN) + (fullArea?.width ?? NaN));
  });

  it('should treat infinite bounds as open', () => {
    const area = getHighlightedArea({ x: [-Infinity, 15], y: [5, Infinity] });
    expect(area).not.toBeNull();
    expect(area).toEqual(getHighlightedArea({ x: [0, 20], y: [0, 40] }));
  });

  it('should not highlight a range outside the domain', () => {
    expect(getHighlightedArea({ x: [100, 200], y: [0, 40] })).toBeNull();
  });

  it('should not highlight a NaN bound', () => {
    expect(getHighlightedArea({ x: [NaN, 20], y: [0, 40] })).toBeNull();
  });
});
