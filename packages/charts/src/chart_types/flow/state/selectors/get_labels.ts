/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { getFunnelSpec } from './get_funnel_spec';
import { getLayout } from './get_layout';
import { getNodeStyles } from './get_node_styles';
import { createCustomCachedSelector } from '../../../../state/create_selector';
import { getChartThemeSelector } from '../../../../state/selectors/get_chart_theme';
import { getSettingsSpecSelector } from '../../../../state/selectors/get_settings_spec';
import { withTextMeasure } from '../../../../utils/bbox/canvas_text_bbox_calculator';
import { funnelLabels } from '../../funnel/labels';
import type { FlowLabels } from '../../types';

const EMPTY_LABELS: FlowLabels = { texts: [] };

/**
 * @internal
 */
export const getLabels = createCustomCachedSelector(
  [getLayout, getFunnelSpec, getNodeStyles, getChartThemeSelector, getSettingsSpecSelector],
  (layout, spec, nodeStyles, { flow, background }, { locale }): FlowLabels => {
    if (!spec || !flow.label.visible) return EMPTY_LABELS;
    const options = { orientation: layout.orientation, align: spec.align };
    const deps = {
      valueFormatter: spec.valueFormatter,
      ratioFormatter: spec.ratioFormatter,
      nodeStyles,
      background,
      locale,
    };
    return withTextMeasure((measure) =>
      funnelLabels(layout, layout.area, options, deps, flow.label, flow.funnel.ratio, measure),
    );
  },
);
