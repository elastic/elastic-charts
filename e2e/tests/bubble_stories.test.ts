/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { test } from '../fixtures';
import { common } from '../page_objects';

test.describe('Bubble stories', () => {
  test.describe('bubbles mixed with lines', () => {
    const url = 'http://localhost:9001/?path=/story/bubble-chart-alpha--mixed&globals=theme:light';

    test('shows the bubble under the pointer with the line values', async ({ page }) => {
      await common.expectChartWithMouseAtUrlToMatchScreenshot(page)(url, { left: 390, top: 65 });
    });

    test('shows only the line values when away from the bubbles, at the same x', async ({ page }) => {
      await common.expectChartWithMouseAtUrlToMatchScreenshot(page)(url, { left: 390, top: 100 });
    });

    test('shows both of two overlapping bubbles that have the same value', async ({ page }) => {
      await common.expectChartWithMouseAtUrlToMatchScreenshot(page)(url, { left: 360, top: 215 });
    });
  });
});
