/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { act, render } from '@testing-library/react';
import React from 'react';
import { Provider } from 'react-redux';

import { Highlighter } from './highlighter';
import { MockGlobalSpec, MockSeriesSpec } from '../../../../mocks/specs/specs';
import { MockStore } from '../../../../mocks/store/store';
import { ScaleType } from '../../../../scales/constants';
import { onPointerMove } from '../../../../state/actions/mouse';
import { PointShape } from '../../../../utils/themes/theme';

describe('Highlighter', () => {
  it('draws the hovered bubble halo in the bubble shape, beyond its size', () => {
    // a 300 x 300 chart with no margins, 150px per x unit and 30px per y unit
    const store = MockStore.default({ width: 300, height: 300, top: 0, left: 0 }, 'chartId');
    MockStore.addSpecs(
      [
        MockGlobalSpec.settingsNoMargins({
          theme: { bubbleSeriesStyle: { point: { radius: 8, shape: PointShape.Square } } },
        }),
        MockSeriesSpec.bubble({
          data: [
            { x: 0, y: 0 },
            { x: 1, y: 5 },
            { x: 2, y: 10 },
          ],
          xScaleType: ScaleType.Linear,
        }),
      ],
      store,
    );
    const { container } = render(
      <Provider store={store}>
        <Highlighter />
      </Provider>,
    );

    act(() => {
      store.dispatch(onPointerMove({ position: { x: 150, y: 150 }, time: 0 }));
    });

    // the light theme halo extends 2px beyond the point (hover radius 5, point radius 3)
    const haloPaths = [...container.querySelectorAll('path')].map((path) => path.getAttribute('d'));
    expect(haloPaths).toEqual(['M -10 -10 L -10 10 L 10 10 L 10 -10 Z']);
  });
});
