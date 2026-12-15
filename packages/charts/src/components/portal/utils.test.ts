/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getElementZIndex } from './utils';

const chartIn = (html: string) => {
  document.body.innerHTML = html;
  return document.getElementById('chart')!;
};

describe('getElementZIndex', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.body.removeAttribute('style');
  });

  it('returns 0 when no ancestor sets a z-index', () => {
    expect(getElementZIndex(chartIn('<div><div id="chart"></div></div>'))).toBe(0);
  });

  it('returns the z-index of the top-most stacking ancestor, not of a nested one', () => {
    const chart = chartIn(
      '<div style="position: fixed; z-index: 1050"><div style="position: relative; z-index: 5"><div id="chart"></div></div></div>',
    );
    expect(getElementZIndex(chart)).toBe(1050);
  });

  it('counts the z-index of a non-positioned grid item', () => {
    const chart = chartIn(
      '<div style="display: grid"><aside style="z-index: 1050"><div id="chart"></div></aside></div>',
    );
    expect(getElementZIndex(chart)).toBe(1050);
  });

  it('ignores a z-index declared where it has no effect', () => {
    const chart = chartIn(
      '<div style="z-index: 1"><div style="position: fixed; z-index: 1050"><div id="chart"></div></div></div>',
    );
    expect(getElementZIndex(chart)).toBe(1050);
  });

  it('ignores the z-index of body, the shared stacking context', () => {
    document.body.setAttribute('style', 'position: relative; z-index: 1');
    const chart = chartIn('<div style="position: fixed; z-index: 1050"><div id="chart"></div></div>');
    expect(getElementZIndex(chart)).toBe(1050);
  });
});
