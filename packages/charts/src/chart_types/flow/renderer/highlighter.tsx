/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import React from 'react';
import { connect } from 'react-redux';

import type { GlobalChartState } from '../../../state/chart_state';
import { getPickedNode } from '../state/selectors/get_picked_node';

const mapStateToProps = (state: GlobalChartState) => ({
  zIndex: state.zIndex,
  picked: getPickedNode(state),
});

type HighlighterProps = ReturnType<typeof mapStateToProps>;

const HighlighterComponent = ({ zIndex, picked }: HighlighterProps) =>
  picked ? (
    <svg className="echHighlighter" style={{ zIndex }}>
      <rect
        x={picked.x0}
        y={picked.y0}
        width={picked.x1 - picked.x0}
        height={picked.y1 - picked.y0}
        className="echHighlighterOverlay__fill"
      />
    </svg>
  ) : null;

/** @internal */
export const FlowHighlighter = connect(mapStateToProps)(HighlighterComponent);
