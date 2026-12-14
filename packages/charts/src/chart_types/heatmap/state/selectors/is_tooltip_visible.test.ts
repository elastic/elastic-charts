/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store } from '@reduxjs/toolkit';

import { getPerPanelHeatmapGeometries } from './get_per_panel_heatmap_geometries';
import { isTooltipVisibleSelector } from './is_tooltip_visible';
import * as tooltipInfo from './tooltip';
import { MockGlobalSpec, MockSeriesSpec } from '../../../../mocks/specs/specs';
import { MockStore } from '../../../../mocks/store/store';
import * as measure from '../../../../renderers/measure';
import { createTableMeasureContext } from '../../../../renderers/table_measure';
import { ScaleType } from '../../../../scales/constants';
import { onChartFontsLoaded } from '../../../../state/actions/chart';
import { onPointerMove } from '../../../../state/actions/mouse';
import type { GlobalChartState } from '../../../../state/chart_state';

jest.mock('./tooltip', () => ({
  getTooltipInfoSelector: jest.fn(),
}));

describe('isTooltipVisibleSelector', () => {
  let store: Store<GlobalChartState>;

  beforeEach(() => {
    jest.resetAllMocks();

    // By default use the real implementation in mocked version
    jest
      .mocked(tooltipInfo.getTooltipInfoSelector)
      .mockImplementation(jest.requireActual<typeof tooltipInfo>('./tooltip').getTooltipInfoSelector);

    store = MockStore.default({ width: 700, height: 300, top: 0, left: 0 }, 'chartId');
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins({
          legendPosition: 'right',
          theme: {
            heatmap: {
              xAxisLabel: {
                visible: false,
              },
              yAxisLabel: {
                visible: false,
              },
            },
          },
        }),
        MockSeriesSpec.heatmap({
          xScale: { type: ScaleType.Ordinal },
          data: [
            {
              name: 'Mozilla/5.0 (X11; Linux x86_64; rv:6.0a1) Gecko/20110421 Firefox/6.0a1',
              unifiedY: '',
              value: 674,
            },
            {
              name: 'Mozilla/5.0 (X11; Linux i686) AppleWebKit/534.24 (KHTML, like Gecko) Chrome/11.0.696.50 Safari/534.24',
              unifiedY: '',
              value: 574,
            },
            {
              name: 'Mozilla/4.0 (compatible; MSIE 6.0; Windows NT 5.1; SV1; .NET CLR 1.1.4322)',
              unifiedY: '',
              value: 488,
            },
          ],
          xAccessor: 'name',
          yAccessor: 'unifiedY',
          valueAccessor: 'value',
          xSortPredicate: 'alphaAsc',
          ySortPredicate: 'dataIndex',
        }),
      ],
      store,
    );
  });

  it('should return visible: true when tooltip info is available', () => {
    store.dispatch(onPointerMove({ position: { x: 200, y: 150 }, time: 0 }));
    const state = store.getState();
    const result = isTooltipVisibleSelector(state);

    expect(result.visible).toBe(true);
  });

  it('should return visible: false when tooltip info values is an empty array', () => {
    store.dispatch(onPointerMove({ position: { x: 0, y: 150 }, time: 0 }));
    const state = store.getState();
    const result = isTooltipVisibleSelector(state);

    expect(result.visible).toBe(false);
  });

  it('should return visible: false when every element of the tooltipInfo values has isVisible: false', () => {
    jest.mocked(tooltipInfo.getTooltipInfoSelector).mockReturnValue({
      disableActions: true,
      header: null,
      values: [
        {
          color: 'transparent',
          datum: '',
          displayOnly: true,
          formattedValue: '',
          isHighlighted: false,
          isVisible: false,
          label: '',
          seriesIdentifier: { specId: 'testHeatmap', key: 'testHeatmap' },
          value: '',
        },
      ],
    });
    const state = store.getState();
    const result = isTooltipVisibleSelector(state);

    expect(result.visible).toBe(false);
  });

  describe('y-axis labels', () => {
    const longLabel = 'An unusually long category label';

    beforeEach(() => {
      jest.spyOn(measure, 'getMeasureContext').mockReturnValue(createTableMeasureContext());

      store = MockStore.default({ width: 700, height: 300, top: 0, left: 0 }, 'chartId');
      MockStore.addSpecs(
        [
          MockGlobalSpec.settingsNoMargins({
            theme: {
              heatmap: {
                xAxisLabel: { visible: false },
                yAxisLabel: { visible: true, width: 50, padding: { left: 5, right: 5 } },
              },
            },
          }),
          MockSeriesSpec.heatmap({
            data: [
              { x: 'column', y: 'JP', value: 1 },
              { x: 'column', y: longLabel, value: 2 },
            ],
            xAccessor: 'x',
            yAccessor: 'y',
            valueAccessor: 'value',
            ySortPredicate: 'dataIndex',
          }),
        ],
        store,
      );
    });

    afterEach(() => jest.restoreAllMocks());

    it('hides the tooltip for a label that fits', () => {
      store.dispatch(onPointerMove({ position: { x: 25, y: 75 }, time: 0 }));

      expect(isTooltipVisibleSelector(store.getState()).visible).toBe(false);
    });

    it('shows the full label when the drawn label is truncated', () => {
      store.dispatch(onPointerMove({ position: { x: 25, y: 225 }, time: 0 }));

      const state = store.getState();
      expect(isTooltipVisibleSelector(state).visible).toBe(true);
      expect(tooltipInfo.getTooltipInfoSelector(state).values).toEqual([
        expect.objectContaining({ formattedValue: longLabel }),
      ]);
    });

    it('shows a tooltip only for drawn labels when overlapping labels are hidden', () => {
      const denseStore = MockStore.default({ width: 700, height: 300, top: 0, left: 0 }, 'chartId');
      const data = Array.from({ length: 30 }, (_, index) => ({
        x: 'column',
        y: `${longLabel} ${index}`,
        value: index,
      }));

      MockStore.addSpecs(
        [
          MockGlobalSpec.settingsNoMargins({
            theme: {
              heatmap: {
                xAxisLabel: { visible: false },
                yAxisLabel: { visible: true, width: 50, fontSize: 14 },
              },
            },
          }),
          MockSeriesSpec.heatmap({
            data,
            xAccessor: 'x',
            yAccessor: 'y',
            valueAccessor: 'value',
            ySortPredicate: 'dataIndex',
            yAxisShowOverlappingLabels: false,
          }),
        ],
        denseStore,
      );

      const labels = getPerPanelHeatmapGeometries(denseStore.getState()).heatmapViewModels[0]?.yValues;
      expect(labels?.[0]?.visible).toBe(true);
      expect(labels?.[1]?.visible).toBe(false);

      denseStore.dispatch(onPointerMove({ position: { x: 25, y: 5 }, time: 0 }));
      expect(isTooltipVisibleSelector(denseStore.getState()).visible).toBe(true);

      denseStore.dispatch(onPointerMove({ position: { x: 25, y: 15 }, time: 0 }));
      expect(isTooltipVisibleSelector(denseStore.getState()).visible).toBe(false);
    });

    it('hides the tooltip when no label fits in the gutter', () => {
      const context = createTableMeasureContext();
      const measureText = context.measureText.bind(context);
      context.measureText = (text) => ({ ...measureText(text), width: 100 * text.length });
      jest.mocked(measure.getMeasureContext).mockReturnValue(context);

      store.dispatch(onPointerMove({ position: { x: 25, y: 75 }, time: 0 }));

      expect(isTooltipVisibleSelector(store.getState()).visible).toBe(false);
    });

    it('refreshes the drawn label and tooltip at the same pointer position after a font loads', () => {
      const context = createTableMeasureContext();
      const measureText = context.measureText.bind(context);
      jest.mocked(measure.getMeasureContext).mockReturnValue(context);
      store.dispatch(onPointerMove({ position: { x: 25, y: 75 }, time: 0 }));

      expect(getPerPanelHeatmapGeometries(store.getState()).heatmapViewModels[0]?.yValues[0]?.displayText).toBe('JP');
      expect(isTooltipVisibleSelector(store.getState()).visible).toBe(false);

      context.measureText = (text) => ({ ...measureText(text), width: text === '…' ? 10 : 21 * text.length });
      store.dispatch(onChartFontsLoaded());

      const state = store.getState();
      expect(getPerPanelHeatmapGeometries(state).heatmapViewModels[0]?.yValues[0]?.displayText).toBe('J…');
      expect(isTooltipVisibleSelector(state).visible).toBe(true);
    });

    it('still shows the tooltip for a heatmap cell', () => {
      store.dispatch(onPointerMove({ position: { x: 200, y: 75 }, time: 0 }));

      expect(isTooltipVisibleSelector(store.getState()).visible).toBe(true);
    });
  });
});
