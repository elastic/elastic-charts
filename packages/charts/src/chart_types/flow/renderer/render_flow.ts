/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { brush } from './brush';
import type { Color } from '../../../common/colors';
import { Colors } from '../../../common/colors';
import { withContext } from '../../../renderers/canvas';
import type { Painter } from '../../../renderers/painter';
import { LayoutDirection } from '../../../utils/common';
import type { FlowStyle } from '../theme';
import type { FlowLayout } from '../types';

/** @internal */
export interface FlowRenderProps {
  layout: FlowLayout;
  /** The color of each node, by node id */
  nodeColors: Map<string, Color>;
  orientation: LayoutDirection;
  style: FlowStyle;
  background: Color;
}

/**
 * Draws the links, then the nodes on top of them.
 * @internal
 */
export function renderFlow(painter: Painter, { layout, nodeColors, orientation, style, background }: FlowRenderProps) {
  const horizontal = orientation === LayoutDirection.Horizontal;
  const colorOf = (id: string) => nodeColors.get(id) ?? Colors.Transparent.keyword;

  withContext(painter, () => {
    painter.clear(background);

    withContext(painter, () => {
      painter.globalAlpha = style.linkOpacity;
      for (const geometry of layout.links) {
        const { link, source, target } = geometry;
        // the color changes along the flow, from the color of the source node to the one of the target node
        const gradient = horizontal
          ? painter.createLinearGradient(source[0].x, 0, target[0].x, 0)
          : painter.createLinearGradient(0, source[0].y, 0, target[0].y);
        gradient.addColorStop(0, colorOf(link.source));
        gradient.addColorStop(1, colorOf(link.target));
        painter.fillStyle = gradient;
        painter.fillPath(brush(geometry, horizontal));
      }
    });

    for (const { node, x0, y0, x1, y1 } of layout.nodes) {
      painter.fillStyle = colorOf(node.id);
      painter.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  });
}
