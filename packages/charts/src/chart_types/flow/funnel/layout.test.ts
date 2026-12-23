/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { layoutFunnel } from './layout';
import { funnelTransform } from './transform';
import { FunnelAlign } from './types';
import { LayoutDirection } from '../../../utils/common';
import type { FlowGraph, FlowLayout } from '../types';

const { Horizontal, Vertical } = LayoutDirection;
const { Start, End } = FunnelAlign;
const horizontal = { orientation: Horizontal, align: Start };
const vertical = { orientation: Vertical, align: Start };

/** The graph of a funnel with one row per count */
const funnel = (...counts: number[]) =>
  funnelTransform({
    data: counts.map((count, i) => ({ step: `step ${i}`, count })),
    stepAccessor: 'step',
    valueAccessor: 'count',
  });

/** The rectangle of the node with the given id */
const rect = ({ nodes }: FlowLayout, id: string) => {
  const { x0, x1, y0, y1 } = nodes.find(({ node }) => node.id === id)!;
  return { x0, x1, y0, y1 };
};

// With this padding, two depths split the depth axis in three equal parts: a node, a link, a node.
const style = { depthPadding: { inner: 0.5, outer: 0 }, nodeGap: 0, linkGap: 0, linkBorderRadius: 0 };

const area = { left: 0, top: 0, width: 300, height: 100 };

describe('layoutFunnel', () => {
  it('should place horizontal depths left to right, stack nodes from the top, and join facing sides', () => {
    //     0        100      200      300
    //   0 ┌────────┐        ┌────────┐
    //     │        │        │retained│
    //  40 │retained│  link  ├────────┤
    //     │        │        │dropped │
    // 100 └────────┘        └────────┘
    const graph = funnel(100, 40);
    const layout = layoutFunnel(graph, area, horizontal, style);

    expect(rect(layout, 'retained:0')).toEqual({ x0: 0, x1: 100, y0: 0, y1: 100 });
    expect(rect(layout, 'retained:1')).toEqual({ x0: 200, x1: 300, y0: 0, y1: 40 });
    expect(rect(layout, 'dropped:1')).toEqual({ x0: 200, x1: 300, y0: 40, y1: 100 });
    layout.nodes.forEach(({ node }, i) => expect(node).toBe(graph.nodes[i]));
    expect(layout.links).toMatchObject([
      {
        link: graph.links[0],
        source: [
          { x: 100, y: 0 },
          { x: 100, y: 100 },
        ],
        target: [
          { x: 200, y: 0 },
          { x: 200, y: 40 },
        ],
      },
    ]);
  });

  it('should place vertical depths top to bottom, stack nodes from the left, and join facing sides', () => {
    // the horizontal funnel with x and y swapped: depths go down, and nodes stack from the left
    const graph = funnel(100, 40);
    const layout = layoutFunnel(graph, { left: 0, top: 0, width: 100, height: 300 }, vertical, style);

    expect(rect(layout, 'retained:0')).toEqual({ x0: 0, x1: 100, y0: 0, y1: 100 });
    expect(rect(layout, 'retained:1')).toEqual({ x0: 0, x1: 40, y0: 200, y1: 300 });
    expect(rect(layout, 'dropped:1')).toEqual({ x0: 40, x1: 100, y0: 200, y1: 300 });
    expect(layout.links).toMatchObject([
      {
        link: graph.links[0],
        source: [
          { x: 0, y: 100 },
          { x: 100, y: 100 },
        ],
        target: [
          { x: 0, y: 200 },
          { x: 40, y: 200 },
        ],
      },
    ]);
  });

  describe('align', () => {
    it('should stack the nodes up from the bottom with end, in a horizontal funnel', () => {
      const graph = funnel(100, 40);
      const layout = layoutFunnel(graph, area, { orientation: Horizontal, align: End }, style);

      expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 100 });
      expect(rect(layout, 'retained:1')).toMatchObject({ y0: 60, y1: 100 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ y0: 0, y1: 60 });
      expect(layout.links).toMatchObject([
        {
          link: graph.links[0],
          source: [
            { x: 100, y: 100 },
            { x: 100, y: 0 },
          ],
          target: [
            { x: 200, y: 100 },
            { x: 200, y: 60 },
          ],
        },
      ]);
    });

    it('should stack the nodes left from the right with end, in a vertical funnel', () => {
      const layout = layoutFunnel(
        funnel(100, 40),
        { left: 0, top: 0, width: 100, height: 300 },
        { orientation: Vertical, align: End },
        style,
      );

      expect(rect(layout, 'retained:1')).toMatchObject({ x0: 60, x1: 100 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ x0: 0, x1: 60 });
    });
  });

  describe('nodeGap', () => {
    const gapped = { ...style, nodeGap: 10 };

    // the second depth has one gap, so the 100px value axis holds 90px of values: the scale is 0.9 for every depth
    it('should take the gap from the value axis, keep nodes proportional, and attach links to the scaled side', () => {
      const layout = layoutFunnel(funnel(100, 40), area, horizontal, gapped);

      expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 90 });
      expect(rect(layout, 'retained:1')).toMatchObject({ y0: 0, y1: 36 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ y0: 46, y1: expect.closeTo(100) });
      expect(layout.links[0]?.target).toEqual([
        { x: 200, y: 0 },
        { x: 200, y: 36 },
      ]);
    });

    it('should not put a gap past a node of 0, so the next node starts on the straight edge', () => {
      const layout = layoutFunnel(funnel(100, 0), area, horizontal, gapped);

      expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 100 });
      expect(rect(layout, 'retained:1')).toMatchObject({ y0: 0, y1: 0 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ y0: 0, y1: 100 });
    });

    it('should follow the alignment, in a vertical funnel aligned to the end', () => {
      const layout = layoutFunnel(
        funnel(100, 40),
        { left: 0, top: 0, width: 100, height: 300 },
        { orientation: Vertical, align: End },
        gapped,
      );

      expect(rect(layout, 'retained:1')).toMatchObject({ x0: 64, x1: 100 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ x0: expect.closeTo(0), x1: 54 });
    });
  });

  describe('linkGap', () => {
    const gapped = { ...style, linkGap: 2 };

    it('should inset link ends from the source and target nodes in a horizontal funnel', () => {
      const graph = funnel(100, 40);
      const layout = layoutFunnel(graph, area, horizontal, gapped);

      expect(layout.links).toMatchObject([
        {
          link: graph.links[0],
          source: [
            { x: 102, y: 0 },
            { x: 102, y: 100 },
          ],
          target: [
            { x: 198, y: 0 },
            { x: 198, y: 40 },
          ],
        },
      ]);
    });

    it('should inset link ends from the source and target nodes in a vertical funnel', () => {
      const graph = funnel(100, 40);
      const layout = layoutFunnel(graph, { left: 0, top: 0, width: 100, height: 300 }, vertical, gapped);

      expect(layout.links).toMatchObject([
        {
          link: graph.links[0],
          source: [
            { x: 0, y: 102 },
            { x: 100, y: 102 },
          ],
          target: [
            { x: 0, y: 198 },
            { x: 40, y: 198 },
          ],
        },
      ]);
    });

    it('should omit a link when the gap leaves no room between its nodes', () => {
      // the gap between the two depths is 100px, so a linkGap of 50px or more leaves no room
      expect(layoutFunnel(funnel(100, 40), area, horizontal, { ...style, linkGap: 50 }).links).toEqual([]);
      expect(layoutFunnel(funnel(100, 40), area, horizontal, { ...style, linkGap: 60 }).links).toEqual([]);
    });

    it('should clamp negative linkGap to 0', () => {
      const layout = layoutFunnel(funnel(100, 40), area, horizontal, { ...style, linkGap: -5 });

      expect(layout.links[0]?.source[0].x).toBe(100);
      expect(layout.links[0]?.target[0].x).toBe(200);
    });
  });

  it('should move every position by the left and top of the area', () => {
    const layout = layoutFunnel(funnel(100, 40), { ...area, left: 10, top: 20 }, horizontal, style);

    expect(rect(layout, 'retained:1')).toEqual({ x0: 210, x1: 310, y0: 20, y1: 60 });
  });

  it('should stack the nodes of a depth in the order the graph lists them', () => {
    const graph: FlowGraph = {
      nodes: [
        { id: 'first', value: 10, depth: 0, label: '', datum: {} },
        { id: 'second', value: 30, depth: 0, label: '', datum: {} },
        { id: 'third', value: 60, depth: 0, label: '', datum: {} },
      ],
      links: [],
    };
    const layout = layoutFunnel(graph, area, horizontal, style);

    expect(rect(layout, 'first')).toMatchObject({ y0: 0, y1: 10 });
    expect(rect(layout, 'second')).toMatchObject({ y0: 10, y1: 40 });
    expect(rect(layout, 'third')).toMatchObject({ y0: 40, y1: 100 });
  });

  it('should leave out a link of 0', () => {
    const layout = layoutFunnel(funnel(100, 0, 0), area, horizontal, style);

    expect(layout.links).toEqual([]);
  });

  it('should leave out a link to a node that is not in the graph', () => {
    const graph = funnel(100, 40);
    graph.links.push({ source: 'retained:1', target: 'missing', value: 1 });
    const layout = layoutFunnel(graph, area, horizontal, style);

    expect(layout.links.map(({ link }) => link.target)).toEqual(['retained:1']);
  });
});
