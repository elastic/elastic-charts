/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelSpec } from './spec';
import { funnelTransform } from './transform';

type Row = { step: string; count: unknown };

const rows = (...counts: unknown[]): Row[] => counts.map((count, i) => ({ step: `step ${i}`, count }));
const accessors = { stepAccessor: 'step', valueAccessor: 'count' } as const;
const transform = (...counts: unknown[]) => funnelTransform({ data: rows(...counts), ...accessors });

describe('funnelTransform', () => {
  it('should create retained nodes, dropped nodes on decreases, and links between adjacent steps', () => {
    const data = rows(2500, 630, 351, 351);
    const { nodes, links } = funnelTransform({ data, ...accessors });

    expect(nodes).toEqual([
      {
        id: 'retained:0',
        depth: 0,
        label: 'step 0',
        value: 2500,
        series: 'retained',
        percentage: { prev: 1, first: 1 },
        datum: data[0],
        index: 0,
      },
      {
        id: 'retained:1',
        depth: 1,
        label: 'step 1',
        value: 630,
        series: 'retained',
        percentage: { prev: 630 / 2500, first: 630 / 2500 },
        datum: data[1],
        index: 1,
      },
      {
        id: 'dropped:1',
        depth: 1,
        label: 'step 1',
        value: 1870,
        series: 'dropped',
        percentage: { prev: 1870 / 2500, first: 1870 / 2500 },
        datum: data[1],
        index: 1,
      },
      {
        id: 'retained:2',
        depth: 2,
        label: 'step 2',
        value: 351,
        series: 'retained',
        percentage: { prev: 351 / 630, first: 351 / 2500 },
        datum: data[2],
        index: 2,
      },
      {
        id: 'dropped:2',
        depth: 2,
        label: 'step 2',
        value: 279,
        series: 'dropped',
        percentage: { prev: 279 / 630, first: 279 / 2500 },
        datum: data[2],
        index: 2,
      },
      {
        id: 'retained:3',
        depth: 3,
        label: 'step 3',
        value: 351,
        series: 'retained',
        percentage: { prev: 1, first: 351 / 2500 },
        datum: data[3],
        index: 3,
      },
    ]);
    expect(links).toEqual([
      { source: 'retained:0', target: 'retained:1', value: 630 },
      { source: 'retained:1', target: 'retained:2', value: 351 },
      { source: 'retained:2', target: 'retained:3', value: 351 },
    ]);
  });

  it('should handle an increase without a dropped node, capping the link at the previous value', () => {
    const { nodes, links } = transform(5, 8, 4);

    expect(nodes.map(({ id }) => id)).toEqual(['retained:0', 'retained:1', 'retained:2', 'dropped:2']);
    expect(nodes[1]).toMatchObject({ value: 8, percentage: { prev: 1.6, first: 1.6 } });
    expect(links[0]).toEqual({ source: 'retained:0', target: 'retained:1', value: 5 });
    expect(nodes[2]).toMatchObject({ value: 4, percentage: { prev: 0.5, first: 0.8 } });
    expect(nodes[3]).toMatchObject({ value: 4, percentage: { prev: 0.5, first: 0.8 } });
  });

  describe('values that are not positive finite numbers', () => {
    it.each<[string, unknown]>([
      ['negative', -3],
      ['NaN', NaN],
      ['Infinity', Infinity],
      ['null', null],
      ['undefined', undefined],
      ['a string', '12'],
    ])('should count %s as 0', (_, count) => {
      const { nodes, links } = transform(10, count);

      expect(nodes[1]).toMatchObject({ id: 'retained:1', value: 0, percentage: { prev: 0, first: 0 } });
      expect(nodes[2]).toMatchObject({ id: 'dropped:1', value: 10, percentage: { prev: 1, first: 1 } });
      expect(links).toEqual([{ source: 'retained:0', target: 'retained:1', value: 0 }]);
    });

    it('should give a NaN percentage when the reference value is 0', () => {
      const { nodes } = transform(0, 5, 0, 2);

      expect(nodes.map(({ id }) => id)).toEqual(['retained:0', 'retained:1', 'retained:2', 'dropped:2', 'retained:3']);
      expect(nodes.map(({ percentage }) => percentage)).toEqual([
        { prev: NaN, first: NaN },
        { prev: NaN, first: NaN },
        { prev: 0, first: NaN },
        { prev: 1, first: NaN },
        { prev: NaN, first: NaN },
      ]);
    });
  });

  it('should accept accessor functions and array rows', () => {
    const byFunction = funnelTransform({
      data: rows(10, 4),
      stepAccessor: ({ step }) => step.toUpperCase(),
      valueAccessor: ({ count }) => Number(count) * 2,
    });
    expect(byFunction.nodes.map(({ label, value }) => [label, value])).toEqual([
      ['STEP 0', 20],
      ['STEP 1', 8],
      ['STEP 1', 12],
    ]);

    const byIndex = funnelTransform<[string, number]>({
      data: [
        ['visits', 10],
        ['orders', 4],
      ],
      stepAccessor: 0,
      valueAccessor: 1,
    });
    expect(byIndex.nodes.map(({ label, value }) => [label, value])).toEqual([
      ['visits', 10],
      ['orders', 4],
      ['orders', 6],
    ]);
  });

  it('should label a step from its key and its row with stepLabel', () => {
    const { nodes } = funnelTransform({
      data: rows(10, 4),
      ...accessors,
      stepLabel: (step, { count }) => `${step} (${count})`,
    });

    expect(nodes.map(({ label }) => label)).toEqual(['step 0 (10)', 'step 1 (4)', 'step 1 (4)']);
  });

  it('should give unique ids to rows that share a step and label a step with its key as a string', () => {
    const { nodes } = funnelTransform({
      data: [
        { step: 'Any event', count: 9 },
        { step: 'Any event', count: 6 },
        { step: 404, count: 3 },
        { step: null, count: 1 },
      ],
      ...accessors,
    });

    expect(new Set(nodes.map(({ id }) => id)).size).toBe(nodes.length);
    expect(nodes.filter(({ series }) => series === 'retained').map(({ label }) => label)).toEqual([
      'Any event',
      'Any event',
      '404',
      '',
    ]);
  });
});

describe('stepOrder', () => {
  const shuffled = [
    { stage: 2, step: 'Paid', count: 10 },
    { stage: 0, step: 'Visited', count: 100 },
    { stage: 1, step: 'Signed up', count: 40 },
  ];
  type Stage = (typeof shuffled)[number];
  // the steps are keyed by their name unless a test says otherwise, and always labeled with it
  const graph = (steps: Partial<Pick<FunnelSpec<Stage>, 'stepAccessor' | 'stepOrder'>>, data: Stage[] = shuffled) =>
    funnelTransform({ data, ...accessors, stepLabel: (_, { step }) => step, ...steps });
  const retainedLabels = ({ nodes }: ReturnType<typeof funnelTransform>) =>
    nodes.filter(({ series }) => series === 'retained').map(({ label }) => label);

  it('should keep the rows as given by default, whatever the step accessor', () => {
    expect(retainedLabels(graph({}))).toEqual(['Paid', 'Visited', 'Signed up']);
    expect(retainedLabels(graph({ stepAccessor: 'stage' }))).toEqual(['Paid', 'Visited', 'Signed up']);
  });

  it('should sort rows by a predicate, rebase percentage.first, and keep original row references', () => {
    const { nodes } = graph({ stepAccessor: 'stage', stepOrder: 'numAsc' });

    expect(retainedLabels({ nodes, links: [] })).toEqual(['Visited', 'Signed up', 'Paid']);
    expect(nodes[0]).toMatchObject({ label: 'Visited', percentage: { first: 1 } });
    expect(nodes.find(({ label, series }) => label === 'Paid' && series === 'retained')).toMatchObject({
      percentage: { first: 0.1 },
    });
    expect(nodes.map(({ label, index }) => [label, index])).toEqual([
      ['Visited', 1],
      ['Signed up', 2],
      ['Signed up', 2],
      ['Paid', 0],
      ['Paid', 0],
    ]);
    nodes.forEach(({ datum, index }) => expect(datum).toBe(shuffled[index]!));

    expect(retainedLabels(graph({ stepOrder: 'alphaDesc' }))).toEqual(['Visited', 'Signed up', 'Paid']);
  });

  it('should filter, order, and renumber depths by an explicit list of step keys matched strictly', () => {
    expect(retainedLabels(graph({ stepOrder: ['Visited', 'Signed up', 'Paid'] }))).toEqual([
      'Visited',
      'Signed up',
      'Paid',
    ]);
    expect(retainedLabels(graph({ stepAccessor: ({ stage }) => `s${stage}`, stepOrder: ['s0', 's1', 's2'] }))).toEqual([
      'Visited',
      'Signed up',
      'Paid',
    ]);

    const { nodes } = graph({ stepAccessor: 'stage', stepOrder: [3, 1, 0] });
    expect(nodes.map(({ depth, label }) => [depth, label])).toEqual([
      [0, 'Signed up'],
      [1, 'Visited'],
    ]);
    expect(retainedLabels(graph({ stepAccessor: 'stage', stepOrder: ['0', '1', '2'] }))).toEqual([]);
  });

  it('should not mutate the input', () => {
    graph({ stepAccessor: 'stage', stepOrder: 'numAsc' });
    graph({ stepAccessor: 'stage', stepOrder: [1, 0] });

    expect(shuffled.map(({ stage }) => stage)).toEqual([2, 0, 1]);
  });
});
