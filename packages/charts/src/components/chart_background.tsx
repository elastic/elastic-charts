/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import React from 'react';

import { Colors } from '../common/colors';
import { useAppSelector } from '../state/hooks';
import { getChartThemeSelector } from '../state/selectors/get_chart_theme';
import { getInternalIsInitializedSelector, InitStatus } from '../state/selectors/get_internal_is_intialized';

/** @internal */
export function ChartBackground() {
  const backgroundColor = useAppSelector((state) =>
    getInternalIsInitializedSelector(state) === InitStatus.Initialized
      ? getChartThemeSelector(state).background.color
      : Colors.Transparent.keyword,
  );
  return <div className="echChartBackground" style={{ backgroundColor }} />;
}
