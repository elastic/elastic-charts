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
    labelAccessor: 'step',
    valueAccessor: 'count',
  });

/** The rectangle of the node with the given id */
const rect = ({ nodes }: FlowLayout, id: string) => {
  const { x0, x1, y0, y1 } = nodes.find(({ node }) => node.id === id)!;
  return { x0, x1, y0, y1 };
};

// With this padding, two depths split the depth axis in three equal parts: a node, a link, a node.
const style = { depthPadding: { inner: 0.5, outer: 0 }, nodeGap: 0 };

const area = { left: 0, top: 0, width: 300, height: 100 };

describe('layoutFunnel', () => {
  describe('horizontal', () => {
    //     0        100      200      300
    //   0 ┌────────┐        ┌────────┐
    //     │        │        │retained│
    //  40 │retained│  link  ├────────┤
    //     │        │        │dropped │
    // 100 └────────┘        └────────┘
    const graph = funnel(100, 40);
    const layout = layoutFunnel(graph, area, horizontal, style);

    it('should place the depths from left to right and stack their nodes from the top', () => {
      expect(rect(layout, 'retained:0')).toEqual({ x0: 0, x1: 100, y0: 0, y1: 100 });
      expect(rect(layout, 'retained:1')).toEqual({ x0: 200, x1: 300, y0: 0, y1: 40 });
      expect(rect(layout, 'dropped:1')).toEqual({ x0: 200, x1: 300, y0: 40, y1: 100 });
    });

    it('should join the right side of a node to the left side of the next, from the top down', () => {
      expect(layout.links).toEqual([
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
  });

  describe('vertical', () => {
    // the horizontal funnel with x and y swapped: depths go down, and nodes stack from the left
    const graph = funnel(100, 40);
    const layout = layoutFunnel(graph, { left: 0, top: 0, width: 100, height: 300 }, vertical, style);

    it('should place the depths from top to bottom and stack their nodes from the left', () => {
      expect(rect(layout, 'retained:0')).toEqual({ x0: 0, x1: 100, y0: 0, y1: 100 });
      expect(rect(layout, 'retained:1')).toEqual({ x0: 0, x1: 40, y0: 200, y1: 300 });
      expect(rect(layout, 'dropped:1')).toEqual({ x0: 40, x1: 100, y0: 200, y1: 300 });
    });

    it('should join the bottom side of a node to the top side of the next, from the left', () => {
      expect(layout.links).toEqual([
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
  });

  describe('align', () => {
    it('should stack the nodes up from the bottom with end, in a horizontal funnel', () => {
      const graph = funnel(100, 40);
      const layout = layoutFunnel(graph, area, { orientation: Horizontal, align: End }, style);

      expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 100 });
      expect(rect(layout, 'retained:1')).toMatchObject({ y0: 60, y1: 100 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ y0: 0, y1: 60 });
      expect(layout.links).toEqual([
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

    it('should open the gap on the edge two nodes share, half from each, and leave the outer edges alone', () => {
      const layout = layoutFunnel(funnel(100, 40), area, horizontal, gapped);

      expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 100 });
      expect(rect(layout, 'retained:1')).toMatchObject({ y0: 0, y1: 35 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ y0: 45, y1: 100 });
    });

    it('should attach a link to the side of a node as the gap leaves it', () => {
      const layout = layoutFunnel(funnel(100, 40), area, horizontal, gapped);

      expect(layout.links[0]?.target).toEqual([
        { x: 200, y: 0 },
        { x: 200, y: 35 },
      ]);
    });

    it('should open the gap on both sides of a node in the middle of a stack', () => {
      const graph: FlowGraph = {
        nodes: [
          { id: 'first', value: 20, depth: 0, label: '', category: '', datum: {} },
          { id: 'second', value: 20, depth: 0, label: '', category: '', datum: {} },
          { id: 'third', value: 60, depth: 0, label: '', category: '', datum: {} },
        ],
        links: [],
      };
      const layout = layoutFunnel(graph, area, horizontal, gapped);

      expect(rect(layout, 'first')).toMatchObject({ y0: 0, y1: 15 });
      expect(rect(layout, 'second')).toMatchObject({ y0: 25, y1: 35 });
      expect(rect(layout, 'third')).toMatchObject({ y0: 45, y1: 100 });
    });

    it('should collapse a node thinner than its share of the gap, within its own extent', () => {
      const layout = layoutFunnel(funnel(100, 98), area, horizontal, gapped);

      // the dropped node is 2px tall and would lose 5px: it ends up empty, at its far edge
      expect(rect(layout, 'dropped:1')).toMatchObject({ y0: 100, y1: 100 });
      expect(rect(layout, 'retained:1')).toMatchObject({ y0: 0, y1: 93 });
    });

    it('should follow the alignment, in a vertical funnel aligned to the end', () => {
      const layout = layoutFunnel(
        funnel(100, 40),
        { left: 0, top: 0, width: 100, height: 300 },
        { orientation: Vertical, align: End },
        gapped,
      );

      expect(rect(layout, 'retained:1')).toMatchObject({ x0: 65, x1: 100 });
      expect(rect(layout, 'dropped:1')).toMatchObject({ x0: 0, x1: 55 });
    });

    it('should not touch a depth with a single node', () => {
      const layout = layoutFunnel(funnel(50, 100), area, horizontal, gapped);

      expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 50 });
      expect(rect(layout, 'retained:1')).toMatchObject({ y0: 0, y1: 100 });
    });
  });

  describe('extraGap', () => {
    // with inner 0.5 and an extra gap, the 300px depth axis holds two 75px bands and two 75px gaps
    it('should end the depth axis with one more inner gap with trailing, sized like the others', () => {
      const layout = layoutFunnel(funnel(100, 40), area, { ...horizontal, extraGap: 'trailing' }, style);

      expect(rect(layout, 'retained:0')).toMatchObject({ x0: 0, x1: 75 });
      expect(rect(layout, 'retained:1')).toMatchObject({ x0: 150, x1: 225 });
    });

    it('should start the depth axis with one more inner gap with leading, pushing the bands past it', () => {
      const layout = layoutFunnel(funnel(100, 40), area, { ...horizontal, extraGap: 'leading' }, style);

      expect(rect(layout, 'retained:0')).toMatchObject({ x0: 75, x1: 150 });
      expect(rect(layout, 'retained:1')).toMatchObject({ x0: 225, x1: 300 });
    });
  });

  describe('depthBandwidth', () => {
    const fixed = { ...style, depthBandwidth: 50 };

    it('should fix the width of the bands and still fill the area, widening the gaps', () => {
      const layout = layoutFunnel(funnel(100, 40), area, horizontal, fixed);

      expect(rect(layout, 'retained:0')).toMatchObject({ x0: 0, x1: 50 });
      expect(rect(layout, 'retained:1')).toMatchObject({ x0: 250, x1: 300 });
    });

    it('should keep the extra gap, sized like the widened ones', () => {
      const trailing = layoutFunnel(funnel(100, 40), area, { ...horizontal, extraGap: 'trailing' }, fixed);
      const leading = layoutFunnel(funnel(100, 40), area, { ...horizontal, extraGap: 'leading' }, fixed);

      // the 300px axis holds two 50px bands and two 100px gaps
      expect(rect(trailing, 'retained:0')).toMatchObject({ x0: 0, x1: 50 });
      expect(rect(trailing, 'retained:1')).toMatchObject({ x0: 150, x1: 200 });
      expect(rect(leading, 'retained:0')).toMatchObject({ x0: expect.closeTo(100), x1: 150 });
      expect(rect(leading, 'retained:1')).toMatchObject({ x0: 250, x1: 300 });
    });
  });

  it('should move every position by the left and top of the area', () => {
    const layout = layoutFunnel(funnel(100, 40), { ...area, left: 10, top: 20 }, horizontal, style);

    expect(rect(layout, 'retained:1')).toEqual({ x0: 210, x1: 310, y0: 20, y1: 60 });
  });

  it('should reference the nodes and links of the graph', () => {
    const graph = funnel(100, 40);
    const layout = layoutFunnel(graph, area, horizontal, style);

    layout.nodes.forEach(({ node }, i) => expect(node).toBe(graph.nodes[i]));
    layout.links.forEach(({ link }, i) => expect(link).toBe(graph.links[i]));
  });

  it('should size every depth on the same scale, so the largest one fills the value axis', () => {
    const layout = layoutFunnel(funnel(50, 100), area, horizontal, style);

    expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 50 });
    expect(rect(layout, 'retained:1')).toMatchObject({ y0: 0, y1: 100 });
  });

  it('should stack the nodes of a depth in the order the graph lists them', () => {
    const graph: FlowGraph = {
      nodes: [
        { id: 'first', value: 10, depth: 0, label: '', category: '', datum: {} },
        { id: 'second', value: 30, depth: 0, label: '', category: '', datum: {} },
        { id: 'third', value: 60, depth: 0, label: '', category: '', datum: {} },
      ],
      links: [],
    };
    const layout = layoutFunnel(graph, area, horizontal, style);

    expect(rect(layout, 'first')).toMatchObject({ y0: 0, y1: 10 });
    expect(rect(layout, 'second')).toMatchObject({ y0: 10, y1: 40 });
    expect(rect(layout, 'third')).toMatchObject({ y0: 40, y1: 100 });
  });

  it('should give a single node the whole value axis and no links', () => {
    const layout = layoutFunnel(funnel(50), area, horizontal, style);

    expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 100 });
    expect(layout.links).toEqual([]);
  });

  it('should flatten every node on the straight edge when all values are 0', () => {
    const layout = layoutFunnel(funnel(0, 0), area, horizontal, style);

    expect(rect(layout, 'retained:0')).toMatchObject({ y0: 0, y1: 0 });
    expect(rect(layout, 'retained:1')).toMatchObject({ y0: 0, y1: 0 });
  });

  it('should return an empty layout for an empty graph', () => {
    const layout = layoutFunnel({ nodes: [], links: [] }, area, horizontal, style);

    expect(layout).toEqual({ nodes: [], links: [] });
  });

  it('should leave out a link to a node that is not in the graph', () => {
    const graph = funnel(100, 40);
    graph.links.push({ source: 'retained:1', target: 'missing', value: 1 });
    const layout = layoutFunnel(graph, area, horizontal, style);

    expect(layout.links.map(({ link }) => link.target)).toEqual(['retained:1']);
  });
});
