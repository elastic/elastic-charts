/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Store } from '@reduxjs/toolkit';

import { chartSelectorsFactory } from './chart_selectors';
import { getFunnelSpec } from './selectors/get_funnel_spec';
import { getGraph } from './selectors/get_graph';
import { getNodeStyles } from './selectors/get_node_styles';
import { getPickedNode } from './selectors/get_picked_node';
import { ChartType } from '../..';
import { DEFAULT_CSS_CURSOR } from '../../../common/constants';
import { simulateClickSequence } from '../../../mocks/interactions';
import { MockGlobalSpec } from '../../../mocks/specs/specs';
import { MockStore } from '../../../mocks/store';
import { isFunnelElementEvent } from '../../../specs';
import { SpecType } from '../../../specs/spec_type';
import { onPointerMove } from '../../../state/actions/mouse';
import type { GlobalChartState } from '../../../state/chart_state';
import { getChartThemeSelector } from '../../../state/selectors/get_chart_theme';
import type { Rotation } from '../../../utils/common';
import { getModifierKeys } from '../../../utils/keys';
import type { Point } from '../../../utils/point';
import { funnelScreenReaderTable } from '../funnel/screen_reader_table';
import type { FunnelSpec } from '../funnel/spec';
import { FunnelAlign } from '../funnel/types';

const data = [
  { step: 'Visits', count: 100 },
  { step: 'Signups', count: 40 },
];

const spec: FunnelSpec = {
  id: 'funnel',
  chartType: ChartType.Flow,
  specType: SpecType.Series,
  data,
  stepAccessor: 'step',
  valueAccessor: 'count',
  align: FunnelAlign.Start,
  valueFormatter: String,
};

// With this theme, in a chart of 300 by 100:
//
//     0        100      200      300
//   0 ┌────────┐        ┌────────┐
//     │        │        │retained│
//  40 │retained│  link  ├────────┤
//     │        │        │dropped │
// 100 └────────┘        └────────┘
const theme = { flow: { stepPadding: { inner: 0.5, outer: 0 }, nodeGap: 0, label: { visible: false } } };

const over = {
  visits: { x: 50, y: 50 },
  link: { x: 150, y: 50 },
  retained: { x: 250, y: 20 },
  dropped: { x: 250, y: 70 },
};

describe('Flow interaction', () => {
  const selectors = chartSelectorsFactory();
  const listeners = { onElementClick: jest.fn(), onElementOver: jest.fn(), onElementOut: jest.fn() };
  let store: Store<GlobalChartState>;

  const hover = (position: Point) => store.dispatch(onPointerMove({ position, time: 0 }));
  const picked = () => getPickedNode(store.getState())?.node.id;
  const nodeColors = () => {
    const state = store.getState();
    const styles = getNodeStyles(state);
    return getGraph(state).nodes.map(({ id }) => styles.get(id)?.fill);
  };
  const screenReaderTable = (state: GlobalChartState) =>
    funnelScreenReaderTable(
      getGraph(state).nodes,
      getFunnelSpec(state)!,
      getChartThemeSelector(state).flow.funnel.percentage.reference,
    );
  const addSpecs = (funnel: FunnelSpec, rotation: Rotation = 0) =>
    MockStore.addSpecs([MockGlobalSpec.settingsNoMargins({ theme, rotation, ...listeners }), funnel], store);

  beforeEach(() => {
    jest.clearAllMocks();
    store = MockStore.default({ width: 300, height: 100, top: 0, left: 0 }, 'chartId');
    addSpecs(spec);
    const { eventCallbacks } = chartSelectorsFactory();
    store.subscribe(() => eventCallbacks(store.getState()));
  });

  it('should pick the node under the pointer, and nothing over a link', () => {
    expect(picked()).toBeUndefined();
    hover(over.visits);
    expect(picked()).toBe('retained:0');
    hover(over.retained);
    expect(picked()).toBe('retained:1');
    hover(over.link);
    expect(picked()).toBeUndefined();
  });

  it('should pick a single node where two nodes meet', () => {
    hover({ x: 250, y: 40 });
    expect(picked()).toBe('dropped:1');
  });

  it('should pick the closest node within the hover buffer', () => {
    // step 2 has retained 20 (y: 0..20) and dropped 20 (y: 20..40) in band [240, 300)
    addSpecs({
      ...spec,
      data: [
        { step: 'Visits', count: 100 },
        { step: 'Signups', count: 40 },
        { step: 'Purchases', count: 20 },
      ],
    });
    hover({ x: 270, y: 45 });
    expect(picked()).toBe('dropped:2');
    hover({ x: 270, y: 55 });
    expect(picked()).toBeUndefined();
  });

  it('should show the step of the picked node in the tooltip, beside the node', () => {
    hover(over.dropped);
    const state = store.getState();

    expect(selectors.isTooltipVisible(state).visible).toBe(true);
    expect(selectors.getTooltipAnchor(state)).toEqual({ x: 200, y: 70, width: 100, height: 0 });
    expect(selectors.getTooltipInfo(state)).toMatchObject({
      header: { formattedValue: 'Signups' },
      values: [
        { label: 'Retained', formattedValue: '40 (40%)', isHighlighted: false },
        { label: 'Dropped', formattedValue: '60 (60%)', isHighlighted: true },
      ],
    });

    // hovering in the right buffer of step 0 expands the anchor past the cursor
    hover({ x: 104, y: 50 });
    expect(selectors.getTooltipAnchor(store.getState())).toEqual({ x: 0, y: 50, width: 104, height: 0 });
  });

  it('should anchor the tooltip to the pointer along the stack, whatever the rotation', () => {
    // the same layout turned a quarter: steps go down, and the nodes of a step stack from the left
    store = MockStore.default({ width: 100, height: 300, top: 0, left: 0 }, 'chartId');
    addSpecs(spec, 90);
    hover({ x: 70, y: 250 });

    expect(picked()).toBe('dropped:1');
    expect(selectors.getTooltipAnchor(store.getState())).toEqual({ x: 70, y: 200, width: 0, height: 100 });
  });

  it('should call onElementClick with the clicked node and the keys pressed, and ignore clicks on links', () => {
    const keyPressed = getModifierKeys({ metaKey: true });
    simulateClickSequence({ store, position: over.retained, keysOnMouseDown: keyPressed });

    expect(listeners.onElementClick).toHaveBeenCalledTimes(1);
    const [[event], options] = listeners.onElementClick.mock.calls[0];
    expect(isFunnelElementEvent(event)).toBe(true);
    expect(event.node).toMatchObject({ id: 'retained:1', value: 40, datum: data[1], index: 1 });
    expect(options).toEqual({ keyPressed });

    simulateClickSequence({ store, position: over.link });
    expect(listeners.onElementClick).toHaveBeenCalledTimes(1);
  });

  it('should call onElementOver once for each node the pointer comes over, and onElementOut when it leaves them', () => {
    hover(over.visits);
    hover({ x: 60, y: 60 });
    expect(listeners.onElementOver).toHaveBeenCalledTimes(1);
    expect(listeners.onElementOver.mock.calls[0][0][0].node.id).toBe('retained:0');

    hover(over.retained);
    expect(listeners.onElementOver).toHaveBeenCalledTimes(2);
    expect(listeners.onElementOut).not.toHaveBeenCalled();

    hover(over.link);
    expect(listeners.onElementOut).toHaveBeenCalledTimes(1);
  });

  it('should show a pointer cursor over a node that can be clicked', () => {
    hover(over.visits);
    expect(selectors.getPointerCursor(store.getState())).toBe('pointer');
    hover(over.link);
    expect(selectors.getPointerCursor(store.getState())).toBe(DEFAULT_CSS_CURSOR);
  });

  it('should say in the table what the percentages are relative to', () => {
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins({
          theme: { ...theme, flow: { ...theme.flow, funnel: { percentage: { reference: 'prev' } } } },
        }),
        spec,
      ],
      store,
    );
    expect(screenReaderTable(store.getState()).columns).toEqual([
      'Retained (% of previous step)',
      'Dropped (% of previous step)',
    ]);
  });

  it('should leave the dropped column out of the table when no step drops anything', () => {
    addSpecs({ ...spec, data: [data[0]!] });
    expect(screenReaderTable(store.getState())).toEqual({
      columns: ['Retained (% of first step)'],
      rows: [{ id: 'retained:0', label: 'Visits', cells: ['100 (100%)'] }],
    });
  });

  it('should label the series as the spec does, and keep the default of one it leaves out', () => {
    addSpecs({ ...spec, seriesLabels: { dropped: 'Lost' } });
    hover(over.dropped);
    const state = store.getState();

    expect(selectors.getTooltipInfo(state)).toMatchObject({ values: [{ label: 'Retained' }, { label: 'Lost' }] });
    expect(screenReaderTable(state).columns).toEqual(['Retained (% of first step)', 'Lost (% of first step)']);
  });

  describe('the color of a node', () => {
    const colors = { flow: { ...theme.flow, node: { fill: 'blue' }, funnel: { dropped: { fill: 'grey' } } } };
    const withColor = (color?: FunnelSpec['color']) => {
      const funnel: FunnelSpec = { ...spec, color };
      MockStore.addSpecs([MockGlobalSpec.settingsNoMargins({ theme: colors }), funnel], store);
    };

    it('should be the fill of the theme: the one of a node when retained, the one of the drop-off when dropped', () => {
      withColor();
      expect(nodeColors()).toEqual(['blue', 'blue', 'grey']);
    });

    it('should use the spec color where given, fall back to the theme fill, and reflect it in the tooltip', () => {
      withColor((node) => (node.id === 'retained:1' ? 'red' : undefined));
      expect(nodeColors()).toEqual(['blue', 'red', 'grey']);

      hover(over.dropped);
      const tooltip = selectors.getTooltipInfo(store.getState());
      expect(tooltip?.values.map(({ color }) => color)).toEqual(['red', 'grey']);
    });
  });

  it('should paint a dropped node as the theme paints a node, but for what the theme changes about it', () => {
    const node = { fill: 'blue', stroke: 'white', strokeWidth: 2 };
    const droppedStyle = (dropped: { fill?: string; stroke?: string }) => {
      const flow = { ...theme.flow, node, funnel: { dropped } };
      MockStore.addSpecs([MockGlobalSpec.settingsNoMargins({ theme: { flow } }), spec], store);
      return getNodeStyles(store.getState()).get('dropped:1');
    };

    expect(droppedStyle({ fill: 'grey' })).toEqual({ fill: 'grey', stroke: 'white', strokeWidth: 2 });
    expect(droppedStyle({ stroke: 'black' })).toEqual({ fill: expect.any(String), stroke: 'black', strokeWidth: 2 });
  });
});
