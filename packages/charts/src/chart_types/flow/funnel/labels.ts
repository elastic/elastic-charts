/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { FunnelLayoutOptions } from './layout';
import type { FunnelNode } from './types';
import { FunnelAlign, FunnelCategory } from './types';
import type { Color } from '../../../common/colors';
import { fillTextColor } from '../../../common/fill_text_color';
import type { Font } from '../../../common/text_utils';
import { fitText } from '../../../common/text_utils';
import type { TextMeasure } from '../../../utils/bbox/canvas_text_bbox_calculator';
import type { ValueFormatter } from '../../../utils/common';
import { ColorVariant, LayoutDirection } from '../../../utils/common';
import type { Dimensions } from '../../../utils/dimensions';
import { wrapText } from '../../../utils/text/wrap';
import type { FlowLabelStyle, FunnelShareStyle } from '../theme';
import type { FlowLabels, FlowLayout, FlowText } from '../types';

const LINE_SPACING = 0.3;
const MIN_LABEL_WIDTH_RATIO = 4;
const ROW_GAP = 8;
const SHARE_PADDING = 2;

/** @internal */
export interface FunnelLabelDeps {
  valueFormatter: ValueFormatter;
  nodeColors: Map<string, Color>;
  background: Color;
  locale: string;
}

const shareText = (share: number) => `${Math.round(share * 100)}%`;

/**
 * The labels of a funnel, as positioned texts the renderer paints.
 *
 * Each depth is labeled in a gap, pinned to the aligned edge: a horizontal label stacks the name over
 * the value, wrapping a long name, and a vertical one reads them in one row across the value axis.
 * Text never rotates: it truncates with an ellipsis, or disappears when its block cannot fit.
 * @internal
 */
export function funnelLabels(
  layout: FlowLayout<FunnelNode>,
  area: Dimensions,
  { orientation, align }: FunnelLayoutOptions,
  { valueFormatter, nodeColors, background, locale }: FunnelLabelDeps,
  label: FlowLabelStyle,
  share: FunnelShareStyle,
  measure: TextMeasure,
): FlowLabels {
  const { fontSize, padding } = label;
  const horizontal = orientation === LayoutDirection.Horizontal;
  const atStart = align === FunnelAlign.Start;
  const lineAdvance = Math.round(fontSize * (1 + LINE_SPACING));
  const minLabelWidth = fontSize * MIN_LABEL_WIDTH_RATIO;
  const edgeTextAlign: FlowText['align'] = horizontal || atStart ? 'left' : 'right';

  const { fontFamily, fontStyle, fontVariant, fontWeight, textColor } = label;
  const nameFont: Font = { fontFamily, fontStyle, fontVariant, fontWeight, textColor };
  const valueFont: Font = { ...nameFont, ...label.valueFont };
  const retained = layout.nodes.filter(({ node }) => node.category === FunnelCategory.Retained);

  /** One label per depth: in the gap after it (horizontal) or before it (vertical, as its heading) */
  const gapLabels = (): FlowText[] => {
    const texts: FlowText[] = [];
    retained.forEach(({ node, x1, y0 }, index) => {
      const gapStart = horizontal ? x1 : retained[index - 1]?.y1 ?? area.top;
      const gapEnd = horizontal ? retained[index + 1]?.x0 ?? area.left + area.width : y0;

      if (horizontal) {
        // as column
        const width = gapEnd - gapStart - 2 * padding;
        const room = area.height - 2 * padding;
        if (width < minLabelWidth || room < lineAdvance + fontSize) return;

        const maxNameLines = Math.floor((room - fontSize) / lineAdvance);
        const name = wrapText(node.label, nameFont, fontSize, width, maxNameLines, measure, locale);
        const blockHeight = name.length * lineAdvance + fontSize;
        const x = gapStart + padding;
        const y = area.top + (atStart ? padding : area.height - padding - blockHeight);
        name.forEach((line, lineIndex) => {
          texts.push({ text: line, x, y: y + lineIndex * lineAdvance, align: 'left', font: nameFont, fontSize });
        });
        const value = fitText(measure, valueFormatter(node.value), width, fontSize, valueFont);

        if (value.text.length > 0) {
          const valueY = y + name.length * lineAdvance;
          texts.push({ text: value.text, x, y: valueY, align: 'left', font: valueFont, fontSize });
        }
      } else {
        // as row
        const width = area.width - 2 * padding;
        const room = gapEnd - gapStart - 2 * padding;
        if (width < minLabelWidth || room < fontSize) return;

        const y = gapEnd - padding - fontSize;
        const value = fitText(measure, valueFormatter(node.value), width, fontSize, valueFont);
        const name = fitText(measure, node.label, width - value.width - ROW_GAP, fontSize, nameFont);
        const nameAdvance = name.text.length > 0 ? name.width + ROW_GAP : 0;
        const x = area.left + padding + (atStart ? 0 : width - nameAdvance - value.width);
        if (name.text.length > 0) {
          texts.push({ text: name.text, x, y, align: 'left', font: nameFont, fontSize });
        }
        if (value.text.length > 0) {
          texts.push({ text: value.text, x: x + nameAdvance, y, align: 'left', font: valueFont, fontSize });
        }
      }
    });
    return texts;
  };

  const shareOf = (node: FunnelNode) => node.share[share.reference];

  const shareColor = (id: string, onNode: boolean): Color | null => {
    if (share.textColor === ColorVariant.Adaptive) {
      const fill = onNode ? nodeColors.get(id) ?? null : null;
      return fillTextColor(background, fill, background).color.keyword;
    }
    if (share.textColor === ColorVariant.Series) return nodeColors.get(id) ?? null;
    return share.textColor;
  };

  /**
   * Where a share sits inside its bar: centered on the band, pinned at the label padding to the edge
   * its bar starts on, so the retained share rails with the labels and the drop-off follows it.
   */
  const shareInside = ({ x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }, textWidth: number) => ({
    fits: horizontal
      ? x1 - x0 >= textWidth + 2 * SHARE_PADDING && y1 - y0 >= padding + fontSize + SHARE_PADDING
      : y1 - y0 >= fontSize + 2 * SHARE_PADDING && x1 - x0 >= padding + textWidth + SHARE_PADDING,
    x: horizontal ? (x0 + x1) / 2 : atStart ? x0 + padding : x1 - padding,
    y: horizontal ? (atStart ? y0 + padding : y1 - padding - fontSize) : (y0 + y1) / 2 - fontSize / 2,
    align: horizontal ? ('center' as const) : edgeTextAlign,
  });

  /** The spot just past the outer edge of a node too small for its drop-off, or null at the area edge */
  const shareOutside = (
    { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number },
    textWidth: number,
  ): Pick<FlowText, 'x' | 'y' | 'align'> | null => {
    if (horizontal) {
      const y = atStart ? y1 + SHARE_PADDING : y0 - SHARE_PADDING - fontSize;
      if (y < area.top || y + fontSize > area.top + area.height) return null;
      return { x: (x0 + x1) / 2, y, align: 'center' };
    }
    const x = atStart ? x1 + SHARE_PADDING : x0 - SHARE_PADDING;
    if (atStart ? x + textWidth > area.left + area.width : x - textWidth < area.left) return null;
    return { x, y: (y0 + y1) / 2 - fontSize / 2, align: atStart ? 'left' : 'right' };
  };

  const shares = (): FlowText[] | null => {
    // `None` hides the shares without constraining the geometry
    if (share.textColor === ColorVariant.None) return [];
    const placed: FlowText[] = [];
    for (const { node, x0, y0, x1, y1 } of layout.nodes) {
      if (node.depth === 0 || !Number.isFinite(shareOf(node))) continue;
      const text = shareText(shareOf(node));
      const textWidth = measure(text, nameFont, fontSize).width;
      const inside = shareInside({ x0, y0, x1, y1 }, textWidth);
      const spot = inside.fits
        ? inside
        : node.category === FunnelCategory.Dropped
          ? shareOutside({ x0, y0, x1, y1 }, textWidth)
          : null;
      if (!spot) return null;
      const color = shareColor(node.id, inside.fits);
      if (!color) continue;
      const { x, y, align } = spot;
      placed.push({ text, x, y, align, font: { ...nameFont, textColor: color }, fontSize });
    }
    return placed;
  };

  const texts = gapLabels();
  const placedShares = share.visible ? shares() : [];
  return { texts: placedShares ? [...texts, ...placedShares] : texts };
}
