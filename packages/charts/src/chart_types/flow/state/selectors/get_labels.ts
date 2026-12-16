/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './get_funnel_spec';
import { getFlowArea, getLayout, getOrientation } from './get_layout';
import { getNodeColors } from './get_node_colors';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { withTextMeasure } from '../../../../utils/bbox/canvas_text_bbox_calculator';
import { funnelLabels } from '../../funnel/labels';
import { FunnelAlign } from '../../funnel/types';
import type { FlowLabels } from '../../types';

const EMPTY_LABELS: FlowLabels = { texts: [] };

/**
 * @internal
 */
export const getLabels = createCustomCachedSelector(
  [
    getLayout,
    getFlowArea,
    getOrientation,
    getFunnelSpec,
    getNodeColors,
    getChartThemeSelector,
    getSettingsSpecSelector,
  ],
  (layout, area, orientation, spec, nodeColors, { flow, background }, { locale }): FlowLabels => {
    if (!spec || !flow.label.visible) return EMPTY_LABELS;
    const options = { orientation, align: spec.align ?? FunnelAlign.Start };
    const deps = { valueFormatter: spec.valueFormatter ?? String, nodeColors, background: background.color, locale };
    return withTextMeasure((measure) =>
      funnelLabels(layout, area, options, deps, flow.label, flow.funnel.percentage, measure),
    );
  },
);
