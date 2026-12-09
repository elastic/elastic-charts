/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { test } from '../fixtures';
import { pwEach } from '../helpers';
import { common } from '../page_objects';

test.describe('Funnel stories', () => {
  pwEach.test(['horizontal', 'vertical'])(
    (orientation) => `should render a ${orientation} funnel`,
    async (page, orientation) => {
      await common.expectChartAtUrlToMatchScreenshot(page)(
        `http://localhost:9001/?path=/story/funnel-alpha--basic&knob-orientation=${orientation}`,
      );
    },
  );
  test('should render a funnel aligned to the top', async ({ page }) => {
    await common.expectChartAtUrlToMatchScreenshot(page)(
      'http://localhost:9001/?path=/story/funnel-alpha--basic&knob-alignment=top',
    );
  });
  test('should render a funnel filled with a gradient', async ({ page }) => {
    await common.expectChartAtUrlToMatchScreenshot(page)(
      'http://localhost:9001/?path=/story/funnel-alpha--basic&knob-gradient=true',
    );
  });
});
