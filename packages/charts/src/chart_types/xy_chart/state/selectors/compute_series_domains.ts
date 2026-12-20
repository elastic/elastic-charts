/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getScaleConfigsFromSpecsSelector } from './get_api_scale_configs';
import { getAnnotationSpecsSelector, getSeriesSpecsSelector } from './get_specs';
import type { GlobalChartState } from '../../../../state/chart_state';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { getSmallMultiplesIndexOrderSelector } from '../../../../state/selectors/get_small_multiples_index_order';
import { computeSeriesDomains } from '../utils/utils';

const getDeselectedSeriesSelector = (state: GlobalChartState) => state.interactions.deselectedDataSeries;

const computeFilteredSeriesDomainsSelector = createCustomCachedSelector(
  [
    getSeriesSpecsSelector,
    getScaleConfigsFromSpecsSelector,
    getAnnotationSpecsSelector,
    getSettingsSpecSelector,
    getDeselectedSeriesSelector,
    getSmallMultiplesIndexOrderSelector,
  ],
  computeSeriesDomains,
);

/**
 * Share the full dataset with the chart until a series is deselected. Legend toggles
 * invalidate only the filtered domains, so the full legend scan stays cached.
 * @internal
 */
export const computeFullSeriesDomainsSelector = createCustomCachedSelector(
  [
    getSeriesSpecsSelector,
    getScaleConfigsFromSpecsSelector,
    getAnnotationSpecsSelector,
    getSettingsSpecSelector,
    getSmallMultiplesIndexOrderSelector,
  ],
  (seriesSpecs, scaleConfigs, annotations, settings, smallMultiples) =>
    computeSeriesDomains(seriesSpecs, scaleConfigs, annotations, settings, [], smallMultiples),
);

/** @internal */
export const computeSeriesDomainsSelector = (state: GlobalChartState) =>
  getDeselectedSeriesSelector(state).length === 0
    ? computeFullSeriesDomainsSelector(state)
    : computeFilteredSeriesDomainsSelector(state);
