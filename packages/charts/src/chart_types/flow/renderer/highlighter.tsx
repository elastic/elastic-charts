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
import { getNodeStyles, styleOf } from '../state/selectors/get_node_styles';
import { getPickedNode } from '../state/selectors/get_picked_node';

const mapStateToProps = (state: GlobalChartState) => {
  const picked = getPickedNode(state);
  return {
    zIndex: state.zIndex,
    picked,
    borderRadius: picked ? styleOf(getNodeStyles(state), picked.node.id).borderRadius : 0,
  };
};

type HighlighterProps = ReturnType<typeof mapStateToProps>;

const HighlighterComponent = ({ zIndex, picked, borderRadius }: HighlighterProps) => {
  if (!picked) return null;
  const width = picked.x1 - picked.x0;
  const height = picked.y1 - picked.y0;
  const radius = Math.min(Math.max(0, borderRadius), width / 2, height / 2);
  return (
    <svg className="echHighlighter" style={{ zIndex }}>
      <rect
        x={picked.x0}
        y={picked.y0}
        width={width}
        height={height}
        rx={radius > 0 ? radius : undefined}
        ry={radius > 0 ? radius : undefined}
        className="echHighlighterOverlay__fill"
      />
    </svg>
  );
};

/** @internal */
export const FlowHighlighter = connect(mapStateToProps)(HighlighterComponent);
