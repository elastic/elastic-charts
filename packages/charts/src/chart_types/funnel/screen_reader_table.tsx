/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import classNames from 'classnames';
import React from 'react';

import { getFunnelSpec, getFunnelSteps } from './selectors';
import { useAppSelector } from '../../state/hooks';
import { getA11ySettingsSelector } from '../../state/selectors/get_accessibility_config';
import { getSettingsSpecSelector } from '../../state/selectors/get_settings_spec';

/** @internal */
export const FunnelScreenReaderTable = () => {
  const spec = useAppSelector(getFunnelSpec);
  const steps = useAppSelector(getFunnelSteps);
  const { tableCaption } = useAppSelector(getA11ySettingsSelector);
  const debug = useAppSelector((state) => getSettingsSpecSelector(state).debug);
  if (!spec || steps.length === 0) return null;
  const { labels } = spec;

  return (
    <div
      className={classNames('echScreenReaderOnly', 'echScreenReaderTable', { echScreenReaderOnlyDebug: debug })}
      data-testid="echScreenReaderTable"
    >
      <table>
        {tableCaption && <caption>{tableCaption}</caption>}
        <thead>
          <tr>
            <th scope="col">{labels.step}</th>
            <th scope="col">{labels.value}</th>
            <th scope="col">{labels.ofFirst}</th>
            <th scope="col">{labels.ofPrevious}</th>
            <th scope="col">{labels.dropoff}</th>
          </tr>
        </thead>
        <tbody>
          {steps.map(({ index, datum, formatted }) => (
            <tr key={index}>
              <th scope="row">{datum.label}</th>
              <td>{formatted.value}</td>
              <td>{formatted.ofFirst}</td>
              <td>{index > 0 && formatted.ofPrevious}</td>
              <td>{index > 0 && `${formatted.dropoff} (${formatted.dropoffRatio})`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
