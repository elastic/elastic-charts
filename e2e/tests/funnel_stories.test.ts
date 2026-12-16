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

const basic = 'http://localhost:9001/?path=/story/funnel-alpha--basic';
const sorting = 'http://localhost:9001/?path=/story/funnel-alpha--sorting';
const denseLabels = 'http://localhost:9001/?path=/story/funnel-alpha--dense-labels';

test.describe('Funnel stories', () => {
  test.describe('rotation and align', () => {
    pwEach.test([
      { rotation: 0, align: 'start' },
      { rotation: 0, align: 'end' },
      { rotation: 90, align: 'start' },
      { rotation: 90, align: 'end' },
    ])(
      ({ rotation, align }) => `should render with rotation ${rotation} aligned to the ${align}`,
      async (page, { rotation, align }) => {
        await common.expectChartAtUrlToMatchScreenshot(page)(`${basic}&knob-rotation=${rotation}&knob-align=${align}`);
      },
    );
  });

  pwEach.test(['categorical', 'sequential'])(
    (color) => `should color the retained nodes with a ${color} palette`,
    async (page, color) => {
      await common.expectChartAtUrlToMatchScreenshot(page)(`${basic}&knob-color=${color}`);
    },
  );

  test('should show percentages relative to the previous step', async ({ page }) => {
    await common.expectChartAtUrlToMatchScreenshot(page)(`${basic}&knob-percentage%20reference_Theme=prev`);
  });

  test('should render without labels or percentages', async ({ page }) => {
    await common.expectChartAtUrlToMatchScreenshot(page)(
      `${basic}&knob-label%20visible_Theme=false&knob-percentage%20visible_Theme=false`,
    );
  });

  test('should render with a fixed step bandwidth and a node gap', async ({ page }) => {
    await common.expectChartAtUrlToMatchScreenshot(page)(
      `${basic}&knob-stepBandwidth%20(0%20uses%20the%20theme%20padding)_Theme=40&knob-nodeGap_Theme=8`,
    );
  });

  test.describe('sorting', () => {
    pwEach.test(['numDesc', 'alphaAsc'])(
      (predicate) => `should sort the steps by ${predicate}`,
      async (page, predicate) => {
        await common.expectChartAtUrlToMatchScreenshot(page)(`${sorting}&knob-stepOrder%20predicate=${predicate}`);
      },
    );

    test('should keep only the steps of a list, in its order', async ({ page }) => {
      await common.expectChartAtUrlToMatchScreenshot(page)(`${sorting}&knob-stepOrder%20list%20%5B0,%202,%204%5D=true`);
    });
  });

  test.describe('dense labels', () => {
    pwEach.test([
      { rotation: 0, steps: 6 },
      { rotation: 0, steps: 8 },
      { rotation: 90, steps: 6 },
      { rotation: 90, steps: 8 },
    ])(
      ({ rotation, steps }) => `should fit the labels of ${steps} steps with rotation ${rotation}`,
      async (page, { rotation, steps }) => {
        await common.expectChartAtUrlToMatchScreenshot(page)(
          `${denseLabels}&knob-rotation=${rotation}&knob-steps=${steps}`,
        );
      },
    );
  });
});
