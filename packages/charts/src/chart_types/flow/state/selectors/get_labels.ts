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

const EMPTY_LABELS: FlowLabels = { texts: [], lines: [] };

/**
 * @internal
 */
export const getLabels = createCustomCachedSelector(
  [getLayout, getFunnelSpec, getNodeStyles, getChartThemeSelector, getSettingsSpecSelector],
  (layout, spec, styles, { flow, background }, { locale }): FlowLabels => {
    if (!spec || !flow.label.visible) return EMPTY_LABELS;
    return withTextMeasure((measure) =>
      funnelLabels({
        layout,
        area: layout.area,
        orientation: layout.orientation,
        align: spec.align,
        label: flow.label,
        ratio: flow.funnel.ratio,
        format: { value: spec.valueFormatter, ratio: spec.ratioFormatter },
        styles,
        background,
        locale,
        measure,
      }),
    );
  },
);
