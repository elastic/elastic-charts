/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelHighlight, FunnelStep } from './layout';
import type { Rect } from '../../geoms/types';
import { withContext } from '../../renderers/canvas';
import { applyCanvasFill } from '../../renderers/canvas/primitives/fill';
import { renderText } from '../../renderers/canvas/primitives/text';
import type { Painter } from '../../renderers/painter';
import type { Theme } from '../../utils/themes/theme';

/**
 * The path from the first step keeps its bars and paths; then the column keeps all of its marks, the step its bar
 * and path, the dropoff only itself
 */
const isHighlighted = ({ index, target }: FunnelHighlight, stepIndex: number, isDropoff: boolean) =>
  stepIndex < index ? !isDropoff : stepIndex === index && (target === 'column' || (target === 'dropoff') === isDropoff);

/** a rectangle with fully rounded ends */
const pillPath = ({ x, y, width, height }: Rect) => {
  const r = height / 2;
  const arc = `A${r} ${r} 0 0 1`;
  return `M${x + r} ${y}H${x + width - r}${arc} ${x + width - r} ${y + height}H${x + r}${arc} ${x + r} ${y}Z`;
};

/** @internal */
export function paintFunnel(ctx: Painter, steps: FunnelStep[], theme: Theme, highlight: FunnelHighlight | null) {
  const { funnel: style, sharedStyle, background } = theme;
  const opacity = (stepIndex: number, isDropoff: boolean) =>
    !highlight
      ? sharedStyle.default.opacity
      : isHighlighted(highlight, stepIndex, isDropoff)
        ? sharedStyle.highlighted.opacity
        : sharedStyle.unhighlighted.opacity;
  ctx.clear(background.color);

  for (const { separator } of steps) {
    if (!separator) continue;
    ctx.fillStyle = style.border;
    ctx.fillRect(separator.x, separator.y, separator.width, separator.height);
  }
  for (const { index, dropoffFlow } of steps) {
    if (!dropoffFlow) continue;
    withContext(ctx, () => {
      ctx.globalAlpha = style.dropoffOpacity * opacity(index, true);
      ctx.fillStyle = style.dropoffColor;
      ctx.fillPath(dropoffFlow);
    });
  }
  // the paths like areas: a transparent fill, or a gradient, under opaque edges
  for (const { index, path, edges, fill, fillBox, stroke } of steps) {
    if (!path) continue;
    withContext(ctx, () => {
      ctx.globalAlpha = opacity(index, false);
      applyCanvasFill(ctx, fill, fillBox, () => ctx.fillPath(path));
      ctx.strokeStyle = stroke;
      ctx.lineWidth = style.strokeWidth;
      ctx.strokePath(edges);
    });
  }
  for (const { index, bar, color, barOutline } of steps) {
    withContext(ctx, () => {
      ctx.globalAlpha = opacity(index, false);
      ctx.fillStyle = color;
      ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
      if (!barOutline || bar.width < 1 || bar.height < 1) return;
      // inset by half the line, so the outline stays within the bar
      ctx.beginPath();
      ctx.rect(bar.x + 0.5, bar.y + 0.5, bar.width - 1, bar.height - 1);
      ctx.strokeStyle = barOutline;
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }
  for (const { texts } of steps) {
    for (const { text, x, y, font, pill } of texts) {
      if (pill) {
        ctx.fillStyle = pill.color;
        ctx.fillPath(pillPath(pill.rect));
      }
      renderText(ctx, { x, y }, text, font);
    }
  }
}
