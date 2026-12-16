/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import classNames from 'classnames';
import React from 'react';
import { connect } from 'react-redux';

import type { GlobalChartState } from '../../../state/chart_state';
import { getA11ySettingsSelector } from '../../../state/selectors/get_accessibility_config';
import { getChartThemeSelector } from '../../../state/selectors/get_chart_theme';
import { getSettingsSpecSelector } from '../../../state/selectors/get_settings_spec';
import { isNil } from '../../../utils/common';
import { funnelScreenReaderTable } from '../funnel/screen_reader_table';
import { getFunnelSpec } from '../state/selectors/get_funnel_spec';
import { getGraph } from '../state/selectors/get_graph';

// the table is built in render from these inputs, which keep their references while the pointer moves
const mapStateToProps = (state: GlobalChartState) => ({
  tableCaption: getA11ySettingsSelector(state).tableCaption,
  nodes: getGraph(state).nodes,
  spec: getFunnelSpec(state),
  reference: getChartThemeSelector(state).flow.funnel.percentage.reference,
  debug: getSettingsSpecSelector(state).debug,
});

type ScreenReaderFunnelTableProps = ReturnType<typeof mapStateToProps>;

const ScreenReaderFunnelTableComponent = ({
  tableCaption,
  nodes,
  spec,
  reference,
  debug,
}: ScreenReaderFunnelTableProps) => {
  if (!spec) return null;
  const { columns, rows } = funnelScreenReaderTable(nodes, spec, reference);
  return (
    <div
      className={classNames('echScreenReaderOnly', 'echScreenReaderTable', { echScreenReaderOnlyDebug: debug })}
      data-testid="echScreenReaderTable"
    >
      <table>
        <caption>
          {isNil(tableCaption)
            ? `The table represents the funnel of ${rows.length} step${rows.length > 1 ? 's' : ''}`
            : tableCaption}
        </caption>
        <thead>
          <tr>
            <th scope="col">Step</th>
            {columns.map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, label, cells }) => (
            <tr key={id}>
              <th scope="row">{label}</th>
              {cells.map((cell, column) => (
                <td key={columns[column]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** @internal */
export const ScreenReaderFunnelTable = connect(mapStateToProps)(ScreenReaderFunnelTableComponent);
