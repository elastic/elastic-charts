/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { test } from '@playwright/test';

import { common } from '../page_objects/common';

test.describe('Funnel Chart Accessibility', () => {
  test('should generate correct a11y summary for basic funnel chart', async ({ page }) => {
    await common.testA11ySummary(page)(
      'http://localhost:9001/?path=/story/funnel-alpha--basic',
      'Chart type:Funnel chart The table represents the funnel of 5 steps' +
        'StepRetained (% of first step)Dropped (% of first step)' +
        'Visited2,500 (100%)' +
        'Viewed product1,600 (64%)900 (36%)' +
        'Added to cart630 (25%)970 (39%)' +
        'Checkout351 (14%)279 (11%)' +
        'Paid290 (12%)61 (2%)',
    );
  });
});
