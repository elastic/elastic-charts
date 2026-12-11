/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getTicks } from './axis';
import type { ResolvedHeatmapScale } from './scales';
import { Predicate } from '../../../../common/predicate';
import { ScaleType } from '../../../../scales/constants';

const ordinal: ResolvedHeatmapScale = { type: ScaleType.Ordinal, sort: Predicate.DataIndex };
const linear: ResolvedHeatmapScale = { type: ScaleType.Linear, interval: 10 };
const time: ResolvedHeatmapScale = { type: ScaleType.Time, interval: { type: 'fixed', unit: 'h', value: 1 } };
const HOUR = 60 * 60 * 1000;

describe('getTicks', () => {
  it('centers ordinal ticks in their band', () => {
    expect(getTicks(ordinal, ['a', 'b', 'c', 'd'])).toEqual([
      { value: 'a', position: 0.125, align: 'center' },
      { value: 'b', position: 0.375, align: 'center' },
      { value: 'c', position: 0.625, align: 'center' },
      { value: 'd', position: 0.875, align: 'center' },
    ]);
  });

  it('places time ticks at the start of each bin without a domain end tick', () => {
    expect(getTicks(time, [0, HOUR, 2 * HOUR, 3 * HOUR])).toEqual([
      { value: 0, position: 0, align: 'start' },
      { value: HOUR, position: 0.25, align: 'start' },
      { value: 2 * HOUR, position: 0.5, align: 'start' },
      { value: 3 * HOUR, position: 0.75, align: 'start' },
    ]);
  });

  it('places linear ticks at the start of each bin and adds an end aligned tick at the domain end', () => {
    expect(getTicks(linear, [0, 10, 20, 30])).toEqual([
      { value: 0, position: 0, align: 'start' },
      { value: 10, position: 0.25, align: 'start' },
      { value: 20, position: 0.5, align: 'start' },
      { value: 30, position: 0.75, align: 'start' },
      { value: 40, position: 1, align: 'end' },
    ]);
  });

  it('flips the positions and swaps the alignment when reversed', () => {
    expect(getTicks(linear, [0, 10, 20, 30], true)).toEqual([
      { value: 0, position: 1, align: 'end' },
      { value: 10, position: 0.75, align: 'end' },
      { value: 20, position: 0.5, align: 'end' },
      { value: 30, position: 0.25, align: 'end' },
      { value: 40, position: 0, align: 'start' },
    ]);
  });

  it('keeps centered ticks centered when reversed', () => {
    expect(getTicks(ordinal, ['a', 'b'], true)).toEqual([
      { value: 'a', position: 0.75, align: 'center' },
      { value: 'b', position: 0.25, align: 'center' },
    ]);
  });

  it('returns no ticks without values', () => {
    expect(getTicks(ordinal, [])).toEqual([]);
    expect(getTicks(time, [])).toEqual([]);
    expect(getTicks(linear, [])).toEqual([]);
  });
});
