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

import { DEFAULT_FUNNEL_LABELS } from './format';
import type { FunnelSpec } from './spec';
import type { FunnelNode } from './types';
import { FunnelStatus } from './types';
import type { GlobalChartState } from '../../../state/chart_state';
import { getA11ySettingsSelector } from '../../../state/selectors/get_accessibility_config';
import { getSettingsSpecSelector } from '../../../state/selectors/get_settings_spec';
import { isNil, mergePartial } from '../../../utils/common';
import { getFunnelSpec } from '../state/selectors/get_funnel_spec';
import { getGraph } from '../state/selectors/get_graph';

/** @internal */
export function funnelScreenReaderTable(
  nodes: FunnelNode[],
  spec: Pick<FunnelSpec, 'labels' | 'valueFormatter' | 'ratioFormatter'>,
) {
  const labels = mergePartial(DEFAULT_FUNNEL_LABELS, spec.labels);
  const steps: FunnelNode[][] = [];
  for (const node of nodes) {
    (steps[node.depth] ??= []).push(node);
  }
  const statuses = Object.values(FunnelStatus).filter((s) =>
    steps.some((step) => step.some((node) => node.status === s)),
  );
  const references: Array<'prev' | 'first'> = [
    ...(steps.length >= 2 ? (['prev'] as const) : []),
    ...(steps.length >= 3 ? (['first'] as const) : []),
  ];

  const columns = statuses.flatMap((s) => [labels[s], ...references.map((ref) => `${labels[s]} (${labels[ref]})`)]);

  const rows = steps.map((step, depth) => ({
    id: step[0]?.id ?? '',
    label: step[0]?.label ?? '',
    cells: statuses.flatMap((s) => {
      const node = step.find((n) => n.status === s);
      if (!node) return new Array<string | undefined>(1 + references.length).fill(undefined);
      return [
        spec.valueFormatter(node.value),
        ...references.map((ref) => {
          const ratio = node.ratio[ref];
          return depth > 0 && Number.isFinite(ratio) ? spec.ratioFormatter(ratio) : undefined;
        }),
      ];
    }),
  }));

  return { header: labels.step, columns, rows };
}

const mapStateToProps = (state: GlobalChartState) => ({
  tableCaption: getA11ySettingsSelector(state).tableCaption,
  nodes: getGraph(state).nodes,
  spec: getFunnelSpec(state),
  debug: getSettingsSpecSelector(state).debug,
});

type ScreenReaderFunnelTableProps = ReturnType<typeof mapStateToProps>;

/** @internal */
const ScreenReaderFunnelTableComponent = ({ tableCaption, nodes, spec, debug }: ScreenReaderFunnelTableProps) => {
  if (!spec) return null;
  const { header, columns, rows } = funnelScreenReaderTable(nodes, spec);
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
            <th scope="col">{header}</th>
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
