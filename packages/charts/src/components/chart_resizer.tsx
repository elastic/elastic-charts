/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Dispatch } from '@reduxjs/toolkit';
import { bindActionCreators } from '@reduxjs/toolkit';
import type { RefObject } from 'react';
import React from 'react';
import { connect } from 'react-redux';

import type { ResizeListener } from '../specs/settings';
import { updateParentDimensions } from '../state/actions/chart_settings';
import type { GlobalChartState } from '../state/chart_state';
import { getSettingsSpecSelector } from '../state/selectors/get_settings_spec';

interface ResizerStateProps {
  onResize?: ResizeListener;
}

interface ResizerDispatchProps {
  updateParentDimensions: (...args: Parameters<typeof updateParentDimensions>) => void;
}

type ResizerProps = ResizerStateProps & ResizerDispatchProps;
type ResizeFn = (entries: ResizeObserverEntry[]) => void;

class Resizer extends React.Component<ResizerProps> {
  private readonly containerRef: RefObject<HTMLDivElement>;

  private ro: ResizeObserver | null = null;

  constructor(props: ResizerProps) {
    super(props);
    this.containerRef = React.createRef();
  }

  componentDidMount() {
    // created here, not in the constructor, which also runs where there is no DOM to observe
    this.ro = new ResizeObserver(this.onResize);
    if (this.containerRef.current) {
      this.ro.observe(this.containerRef.current as Element);
    }
  }

  componentWillUnmount() {
    this.ro?.disconnect();
  }

  onResize: ResizeFn = (entries) => {
    if (!Array.isArray(entries)) {
      return;
    }
    if (entries.length === 0 || !entries[0]) {
      return;
    }
    const { width, height } = entries[0].contentRect;
    this.props.updateParentDimensions({ width, height, top: 0, left: 0 });
    this.props.onResize?.();
  };

  render() {
    return <div ref={this.containerRef} className="echChartResizer" />;
  }
}

const mapDispatchToProps = (dispatch: Dispatch): ResizerDispatchProps =>
  bindActionCreators({ updateParentDimensions }, dispatch);

const mapStateToProps = (state: GlobalChartState): ResizerStateProps => {
  const { onResize } = getSettingsSpecSelector(state);
  return { onResize };
};

/** @internal */
export const ChartResizer = connect(mapStateToProps, mapDispatchToProps)(Resizer);
