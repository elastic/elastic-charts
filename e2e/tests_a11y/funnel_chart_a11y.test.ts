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
        'StepRetainedRetained (Step %)Retained (Overall %)DroppedDropped (Step %)Dropped (Overall %)' +
        'Visited2,500' +
        'Viewed product1,60064%64%90036%36%' +
        'Added to cart63039%25%97061%39%' +
        'Checkout35156%14%27944%11%' +
        'Paid29083%12%6117%2%',
    );
  });
});
