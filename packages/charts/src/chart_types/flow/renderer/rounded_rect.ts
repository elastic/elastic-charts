/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

/**
 * The outline of a rounded rectangle as SVG path data, with rounded corners.
 * @internal
 */
export function roundedRect(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.min(Math.max(0, radius), width / 2, height / 2);
  const x1 = x + width;
  const y1 = y + height;
  if (r <= 0) return `M${x},${y}H${x1}V${y1}H${x}Z`;
  return [
    `M${x + r},${y}`,
    `H${x1 - r}A${r},${r} 0 0 1 ${x1},${y + r}`,
    `V${y1 - r}A${r},${r} 0 0 1 ${x1 - r},${y1}`,
    `H${x + r}A${r},${r} 0 0 1 ${x},${y1 - r}`,
    `V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`,
  ].join('');
}
