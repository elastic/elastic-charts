/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import React from 'react';

import type { CustomLegend as CustomLegendType, CustomLegendProps } from '../../specs';
import { useAppSelector } from '../../state/hooks';
import { getPointerValueSelector } from '../../state/selectors/get_pointer_value';

interface Props extends Omit<CustomLegendProps, 'pointerValue'> {
  component: CustomLegendType;
}

/** @internal */
export const CustomLegend = ({ component: Component, ...props }: Props) => (
  <Component {...props} pointerValue={useAppSelector(getPointerValueSelector)} />
);
