/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { environmentUrl, renderer } from '../e2e_config';

async function setupHeatmap(page: Page) {
  test.skip(renderer !== 'canvas', 'Observes text drawn on the canvas');
  if (!environmentUrl) throw new Error('ENV_URL must be provided');
  await page.addInitScript(() => {
    const measureText = CanvasRenderingContext2D.prototype.measureText;
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.measureText = function (text) {
      const metrics = measureText.call(this, text);
      if (document.documentElement.dataset.testFontRegistered && text) {
        Object.defineProperty(metrics, 'width', { value: text.length * 14 });
      }
      return metrics;
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (
        this.textAlign === 'right' &&
        this.textBaseline === 'middle' &&
        (text === 'Cardigans' || (text.endsWith('…') && 'Cardigans'.startsWith(text.slice(0, -1))))
      ) {
        const point = this.getTransform().transformPoint({ x, y });
        const bounds = this.canvas.getBoundingClientRect();
        document.documentElement.dataset.testAxisLabel = text;
        document.documentElement.dataset.testAxisLabelPoint = JSON.stringify({
          x: bounds.x + (point.x * bounds.width) / this.canvas.width - 5,
          y: bounds.y + (point.y * bounds.height) / this.canvas.height,
        });
      }
      return fillText.call(this, text, x, y, ...rest);
    };
  });

  const url = new URL(environmentUrl);
  url.searchParams.set('path', '/story/heatmap-alpha--label-rotation');
  url.searchParams.set('knob-Y-axis auto width', 'false');
  url.searchParams.set('knob-Y-axis width', '90');
  url.searchParams.set('knob-X-Axis visible', 'false');
  url.searchParams.set('knob-Use categorical data', 'true');
  url.searchParams.set('knob-Show font refresh', 'true');
  await page.route('**/*', (route) =>
    route.request().url().startsWith(url.origin) ? route.continue() : route.abort(),
  );
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-test-axis-label', 'Cardigans');
  const point: { x: number; y: number } = JSON.parse((await root.getAttribute('data-test-axis-label-point')) ?? '');
  await page.mouse.move(point.x, point.y);
  const tooltip = page.locator('.echTooltip__value').first();
  await expect(tooltip).toBeHidden();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return { root, tooltip };
}

test('refreshes heatmap labels when a registered font finishes loading', async ({ page }) => {
  const { root, tooltip } = await setupHeatmap(page);
  await page.evaluate(async () => {
    const face = new FontFace('HeatmapLoadingFont', 'url(/fonts/atkinson-hyperlegible-v1-latin-regular.woff2)');
    document.fonts.add(face);
    document.documentElement.dataset.testFontRegistered = 'true';
    await face.load();
  });

  await expect(root).toHaveAttribute('data-test-axis-label', /…$/);
  await expect(tooltip).toHaveText('Cardigans');
});

test('refreshes heatmap labels explicitly after registering a preloaded font', async ({ page }) => {
  await page.clock.install();
  const { root, tooltip } = await setupHeatmap(page);
  await page.evaluate(async () => {
    const face = new FontFace('HeatmapPreloadedFont', 'url(/fonts/atkinson-hyperlegible-v1-latin-regular.woff2)');
    await face.load();
    document.documentElement.dataset.testFontRegistered = 'true';
    document.fonts.add(face);
  });

  await page.clock.runFor(500);
  await expect(root).toHaveAttribute('data-test-axis-label', 'Cardigans');
  await expect(tooltip).toBeHidden();

  // Invoke the app's refresh without moving the pointer away from the axis label.
  await page
    .getByRole('button', { name: 'Refresh font metrics' })
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(root).toHaveAttribute('data-test-axis-label', /…$/);
  await expect(tooltip).toHaveText('Cardigans');
});
