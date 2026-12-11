/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { act, render } from '@testing-library/react';
import React from 'react';

import { Chart } from './chart';
import { Partition, Settings } from '../specs';

const GAMUT_QUERY = '(color-gamut: p3)';

/** a display whose gamut can change, as when the window moves to another display */
const mockDisplay = (isWide: boolean) => {
  const display = { isWide, listeners: new Set<() => void>() };
  window.matchMedia = jest.fn((query: string) => {
    const isGamutQuery = query === GAMUT_QUERY;
    return {
      get matches() {
        return isGamutQuery && display.isWide;
      },
      addEventListener: (_: string, listener: () => void) => isGamutQuery && display.listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => isGamutQuery && display.listeners.delete(listener),
    };
  }) as never;
  const moveTo = (nextIsWide: boolean) =>
    act(() => {
      display.isWide = nextIsWide;
      display.listeners.forEach((listener) => listener());
    });
  return { display, moveTo };
};

const chart = (renderer: 'canvas' | 'svg') => (
  <Chart size={[200, 200]} id="color-space-test" renderer={renderer}>
    <Settings />
    <Partition
      id="pie"
      data={[{ region: 'EMEA', size: 40 }]}
      valueAccessor={(d) => d.size}
      layers={[{ groupByRollup: (d: { region: string }) => d.region }]}
    />
  </Chart>
);

describe('ChartColorSpaceObserver', () => {
  const originalMatchMedia = window.matchMedia;
  const getContext = jest.spyOn(window.HTMLCanvasElement.prototype, 'getContext');
  const lastStageColorSpace = () =>
    getContext.mock.calls
      .map(([, options]) => (options as CanvasRenderingContext2DSettings | undefined)?.colorSpace)
      .filter(Boolean)
      .at(-1);

  beforeEach(() => getContext.mockClear());

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('gives the stage a new canvas in the color space of the display the window moves to', () => {
    const { moveTo } = mockDisplay(false);
    const { container } = render(chart('canvas'));
    const first = container.querySelector('canvas.echCanvasRenderer');
    expect(lastStageColorSpace()).toBe('srgb');

    moveTo(true);
    const second = container.querySelector('canvas.echCanvasRenderer');
    expect(lastStageColorSpace()).toBe('display-p3');
    // a context keeps the color space it was created with
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);

    moveTo(false);
    expect(lastStageColorSpace()).toBe('srgb');
    expect(container.querySelector('canvas.echCanvasRenderer')).not.toBe(second);
    expect(container.querySelectorAll('canvas.echCanvasRenderer')).toHaveLength(1);
  });

  it('keeps the canvas when the display reports a change with the same gamut', () => {
    const { moveTo } = mockDisplay(true);
    const { container } = render(chart('canvas'));
    const first = container.querySelector('canvas.echCanvasRenderer');
    moveTo(true);
    expect(container.querySelector('canvas.echCanvasRenderer')).toBe(first);
  });

  it('stops listening when the chart unmounts', () => {
    const { display } = mockDisplay(false);
    const { unmount } = render(chart('canvas'));
    expect(display.listeners.size).toBe(1);
    unmount();
    expect(display.listeners.size).toBe(0);
  });

  it('does not listen for an svg stage, and picks up the current display on a switch to canvas', () => {
    const { display } = mockDisplay(false);
    const { rerender } = render(chart('svg'));
    expect(display.listeners.size).toBe(0);
    // the window moves while the stage is svg: nothing is told
    display.isWide = true;
    rerender(chart('canvas'));
    expect(display.listeners.size).toBe(1);
    expect(lastStageColorSpace()).toBe('display-p3');
  });
});
