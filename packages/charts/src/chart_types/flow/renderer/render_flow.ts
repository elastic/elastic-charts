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
import { renderText } from '../../../renderers/canvas/primitives/text';
import type { Paint, Painter } from '../../../renderers/painter';
import { ColorVariant, LayoutDirection, getColorFromVariant } from '../../../utils/common';
import type { FlowStyle } from '../theme';
import type { FlowLabels, FlowLayout } from '../types';

const linkPaint = (paint: Color | ColorVariant, gradient: Paint): Paint =>
  paint === ColorVariant.Series ? gradient : getColorFromVariant(Colors.Transparent.keyword, paint);

/** @internal */
export interface FlowRenderProps {
  layout: FlowLayout;
  /** The color of each node, by node id */
  nodeColors: Map<string, Color>;
  /** Everything the chart writes, already positioned and fit */
  labels: FlowLabels;
  orientation: LayoutDirection;
  style: FlowStyle;
  background: Color;
}

/**
 * Draws the links, then the nodes on top of them, then the labels.
 * @internal
 */
export function renderFlow(
  painter: Painter,
  { layout, nodeColors, labels, orientation, style: { node: nodeStyle, link: linkStyle }, background }: FlowRenderProps,
) {
  const horizontal = orientation === LayoutDirection.Horizontal;
  const colorOf = (id: string) => nodeColors.get(id) ?? Colors.Transparent.keyword;

  withContext(painter, () => {
    painter.clear(background);

    withContext(painter, () => {
      painter.globalAlpha = linkStyle.opacity;
      painter.lineWidth = linkStyle.strokeWidth;
      for (const geometry of layout.links) {
        const { link, source, target } = geometry;
        // `Series` is a gradient along the flow, from the color of the source node to the one of the target node
        const gradient = horizontal
          ? painter.createLinearGradient(source[0].x, 0, target[0].x, 0)
          : painter.createLinearGradient(0, source[0].y, 0, target[0].y);
        gradient.addColorStop(0, colorOf(link.source));
        gradient.addColorStop(1, colorOf(link.target));

        const path = brush(geometry, horizontal);
        painter.fillStyle = linkPaint(linkStyle.fill, gradient);
        painter.fillPath(path);
        // a canvas ignores a line width of 0 and keeps the previous one
        if (linkStyle.strokeWidth > 0) {
          painter.strokeStyle = linkPaint(linkStyle.stroke, gradient);
          painter.strokePath(path);
        }
      }
    });

    for (const { node, x0, y0, x1, y1 } of layout.nodes) {
      const color = colorOf(node.id);
      const width = x1 - x0;
      const height = y1 - y0;
      painter.fillStyle = getColorFromVariant(color, nodeStyle.fill);
      painter.fillRect(x0, y0, width, height);
      // the stroke is inside the node, so that its size still matches its value. A node thinner than two
      // strokes is left without one, otherwise the stroke would cover its fill.
      const { strokeWidth } = nodeStyle;
      if (strokeWidth > 0 && width > 2 * strokeWidth && height > 2 * strokeWidth) {
        painter.strokeStyle = getColorFromVariant(color, nodeStyle.stroke);
        painter.lineWidth = strokeWidth;
        painter.beginPath();
        painter.rect(x0 + strokeWidth / 2, y0 + strokeWidth / 2, width - strokeWidth, height - strokeWidth);
        painter.stroke();
      }
    }

    // labels go on top
    for (const { text, x, y, align, font, fontSize } of labels.texts) {
      renderText(painter, { x, y }, text, { ...font, fontSize, align, baseline: 'top' });
    }
  });
}
