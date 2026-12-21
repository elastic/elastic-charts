/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { link, roundedRect } from './link';
import { Colors } from '../../../common/colors';
import { withContext } from '../../../renderers/canvas';
import { renderText } from '../../../renderers/canvas/primitives/text';
import type { Paint, Painter } from '../../../renderers/painter';
import { ColorVariant, LayoutDirection } from '../../../utils/common';
import { LIGHT_BORDER_COLORS } from '../../../utils/themes/base_colors';
import { styleOf } from '../state/selectors/get_node_styles';
import type { FlowLinkStyle, FlowNodeStyle } from '../theme';
import type { FlowChartLayout, FlowLabels } from '../types';

const EMPTY_DEPTH_LINE_WIDTH = 2;
const SEPARATOR_LINE_WIDTH = 1;
const SEPARATOR_LINE_COLOR = LIGHT_BORDER_COLORS.borderBasePlain;

const linkPaint = (paint: FlowLinkStyle['fill'], gradient: Paint): Paint =>
  paint === ColorVariant.Series ? gradient : paint;

/** @internal */
export interface FlowRenderProps {
  layout: FlowChartLayout;
  nodeStyles: Map<string, FlowNodeStyle>;
  /** Everything the chart writes, already positioned and fit */
  labels: FlowLabels;
  linkStyle: FlowLinkStyle;
}

/**
 * Draws the links, then the nodes on top of them, then the labels
 * @internal
 */
export function renderFlow(painter: Painter, { layout, nodeStyles, labels, linkStyle }: FlowRenderProps) {
  const horizontal = layout.orientation === LayoutDirection.Horizontal;
  const filledDepths = new Set(layout.nodes.filter(({ node }) => node.value > 0).map(({ node }) => node.depth));

  withContext(painter, () => {
    painter.clear(Colors.Transparent.keyword);

    withContext(painter, () => {
      painter.globalAlpha = linkStyle.opacity;
      painter.lineWidth = linkStyle.strokeWidth;
      for (const geometry of layout.links) {
        const { source, target } = geometry;
        // `Series` is a gradient along the flow, from the color of the source node to the one of the target node
        const gradient = horizontal
          ? painter.createLinearGradient(source[0].x, 0, target[0].x, 0)
          : painter.createLinearGradient(0, source[0].y, 0, target[0].y);
        gradient.addColorStop(0, styleOf(nodeStyles, geometry.link.source).fill);
        gradient.addColorStop(1, styleOf(nodeStyles, geometry.link.target).fill);

        const path = link(geometry, horizontal, linkStyle.borderRadius);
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
      const { fill, stroke, strokeWidth, borderRadius } = styleOf(nodeStyles, node.id);
      const width = x1 - x0;
      const height = y1 - y0;
      // a depth level with nothing in it shows as a line across its band, so the step is still there
      if (!filledDepths.has(node.depth)) {
        painter.strokeStyle = fill;
        painter.lineWidth = EMPTY_DEPTH_LINE_WIDTH;
        painter.beginPath();
        painter.moveTo(x0, y0);
        painter.lineTo(x1, y1);
        painter.stroke();
        continue;
      }
      if (width <= 0 || height <= 0) continue;
      const r = Math.min(Math.max(0, borderRadius), width / 2, height / 2);
      painter.fillStyle = fill;
      if (r > 0) {
        painter.fillPath(roundedRect(x0, y0, width, height, r));
      } else {
        painter.fillRect(x0, y0, width, height);
      }
      // the stroke is inside the node, so that its size still matches its value. A node thinner than two
      // strokes is left without one, otherwise the stroke would cover its fill.
      if (strokeWidth > 0 && width > 2 * strokeWidth && height > 2 * strokeWidth) {
        painter.strokeStyle = stroke;
        painter.lineWidth = strokeWidth;
        const inset = strokeWidth / 2;
        const innerR = Math.max(0, r - inset);
        if (innerR > 0) {
          painter.strokePath(roundedRect(x0 + inset, y0 + inset, width - strokeWidth, height - strokeWidth, innerR));
        } else {
          painter.beginPath();
          painter.rect(x0 + inset, y0 + inset, width - strokeWidth, height - strokeWidth);
          painter.stroke();
        }
      }
    }
    // labels go on top
    if (labels.lines.length > 0) {
      painter.strokeStyle = SEPARATOR_LINE_COLOR;
      painter.lineWidth = SEPARATOR_LINE_WIDTH;
      for (const { x1, y1, x2, y2 } of labels.lines) {
        painter.beginPath();
        painter.moveTo(x1, y1);
        painter.lineTo(x2, y2);
        painter.stroke();
      }
    }
    for (const { text, x, y, align, font, fontSize } of labels.texts) {
      renderText(painter, { x, y }, text, { ...font, fontSize, align, baseline: 'top' });
    }
  });
}
