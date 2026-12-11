/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { CanvasPainter, displayColorSpace, WIDE_GAMUT_QUERY } from './painter';

class FakePath2D {
  constructor(readonly d: string) {}
}

const fakeContext = () => {
  const canvas = { width: 200, height: 100 };
  const calls: unknown[][] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) =>
      calls.push([name, ...args]);
  const ctx = {
    canvas,
    calls,
    fillStyle: '#000',
    lineWidth: 1,
    save: record('save'),
    restore: record('restore'),
    setTransform: record('setTransform'),
    clearRect: record('clearRect'),
    fillRect: record('fillRect'),
    fill: record('fill'),
    stroke: record('stroke'),
    clip: record('clip'),
    translate: record('translate'),
  };
  return ctx;
};

describe('CanvasPainter', () => {
  beforeAll(() => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath2D;
  });

  it('delegates calls and properties to the context', () => {
    const ctx = fakeContext();
    const painter = new CanvasPainter(ctx as unknown as CanvasRenderingContext2D);
    painter.translate(1, 2);
    painter.fillStyle = 'red';
    painter.lineWidth = 3;
    expect(ctx.calls).toEqual([['translate', 1, 2]]);
    expect(ctx.fillStyle).toBe('red');
    expect(painter.lineWidth).toBe(3);
  });

  it('maps css pixels onto the bitmap at the start of a frame', () => {
    const ctx = fakeContext();
    new CanvasPainter(ctx as unknown as CanvasRenderingContext2D).begin(2);
    expect(ctx.calls).toEqual([['setTransform', 2, 0, 0, 2, 0, 0]]);
  });

  it('clears the whole bitmap under the identity transform and paints a non transparent background', () => {
    const ctx = fakeContext();
    const painter = new CanvasPainter(ctx as unknown as CanvasRenderingContext2D);
    painter.clear('transparent');
    expect(ctx.calls).toEqual([
      ['save'],
      ['setTransform', 1, 0, 0, 1, 0, 0],
      ['clearRect', 0, 0, 200, 100],
      ['restore'],
    ]);
    ctx.calls.length = 0;
    painter.clear('white');
    expect(ctx.calls).toEqual([
      ['save'],
      ['setTransform', 1, 0, 0, 1, 0, 0],
      ['clearRect', 0, 0, 200, 100],
      ['fillRect', 0, 0, 200, 100],
      ['restore'],
    ]);
    expect(ctx.fillStyle).toBe('white');
  });

  it('fills and strokes string paths through Path2D', () => {
    const ctx = fakeContext();
    const painter = new CanvasPainter(ctx as unknown as CanvasRenderingContext2D);
    painter.fillPath('M0,0L1,1', 'evenodd');
    painter.strokePath('M2,2L3,3');
    expect(ctx.calls).toEqual([
      ['fill', new FakePath2D('M0,0L1,1'), 'evenodd'],
      ['stroke', new FakePath2D('M2,2L3,3')],
    ]);
  });

  it('leaves an omitted fill rule out of the context calls', () => {
    const ctx = fakeContext();
    const painter = new CanvasPainter(ctx as unknown as CanvasRenderingContext2D);
    painter.fill();
    painter.clip();
    painter.fillPath('M0,0L1,1');
    // strict equality tells `fill()` from `fill(undefined)`, which argument counting contexts reject
    expect(ctx.calls).toStrictEqual([['fill'], ['clip'], ['fill', new FakePath2D('M0,0L1,1')]]);
  });

  it('passes a given fill rule on to the context', () => {
    const ctx = fakeContext();
    const painter = new CanvasPainter(ctx as unknown as CanvasRenderingContext2D);
    painter.fill('evenodd');
    painter.clip('nonzero');
    expect(ctx.calls).toStrictEqual([
      ['fill', 'evenodd'],
      ['clip', 'nonzero'],
    ]);
  });
});

describe('displayColorSpace', () => {
  const original = window.matchMedia;
  const withGamut = (isWide: boolean) => {
    window.matchMedia = jest.fn((query: string) => ({ matches: query === WIDE_GAMUT_QUERY && isWide })) as never;
  };

  afterEach(() => {
    window.matchMedia = original;
  });

  it('is display-p3 on a wide gamut display', () => {
    withGamut(true);
    expect(displayColorSpace()).toBe('display-p3');
  });

  it('is srgb on any other display', () => {
    withGamut(false);
    expect(displayColorSpace()).toBe('srgb');
  });

  it('is srgb where media queries are not available', () => {
    window.matchMedia = undefined as never;
    expect(displayColorSpace()).toBe('srgb');
  });
});
