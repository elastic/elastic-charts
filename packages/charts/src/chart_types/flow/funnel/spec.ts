/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ComponentProps } from 'react';

import type { FunnelNode } from './types';
import { FunnelAlign } from './types';
import { ChartType } from '../..';
import type { Color } from '../../../common/colors';
import type { Predicate } from '../../../common/predicate';
import type { BaseDatum } from '../../../specs';
import type { Spec } from '../../../specs/spec_type';
import { SpecType } from '../../../specs/spec_type'; // kept as long-winded import on separate line otherwise import circularity emerges
import type { SFProps } from '../../../state/spec_factory';
import { buildSFProps, useSpecFactory } from '../../../state/spec_factory';
import type { Accessor, AccessorFn } from '../../../utils/accessor';
import type { Datum, ValueFormatter } from '../../../utils/common';
import { LayoutDirection, stripUndefined } from '../../../utils/common';

/**
 * Returns the color of a funnel node, or `undefined` to keep the color the theme gives to its category.
 * `datum` is the row the node comes from.
 * @alpha
 */
export type FunnelColorAccessor<D extends BaseDatum = Datum> = (node: FunnelNode, datum: D) => Color | undefined;

/**
 * The spec of a funnel
 * @alpha
 */
export interface FunnelSpec<D extends BaseDatum = Datum> extends Spec {
  specType: typeof SpecType.Series;
  chartType: typeof ChartType.Flow;
  data: D[];
  labelAccessor: Accessor<D> | AccessorFn<D>;
  valueAccessor: Accessor<D> | AccessorFn<D>;
  /**
   * The step of a row
   * @defaultValue the `labelAccessor`
   */
  stepAccessor?: Accessor<D> | AccessorFn<D>;
  /**
   * The order of the steps: a predicate, or the steps to show, in order
   * @defaultValue `dataIndex`
   */
  stepOrder?: Predicate | Array<string | number>;
  /**
   * Formats a value where the chart shows it, as in the label of a step
   * @defaultValue `String`
   */
  valueFormatter?: ValueFormatter;
  /**
   * The direction of the flow: `horizontal` runs left to right, `vertical` runs top to bottom
   * @defaultValue `horizontal`
   */
  orientation: LayoutDirection;
  /**
   * The screen edge the straight side of the funnel sits on: `start` is the top of a horizontal funnel and
   * the left of a vertical one, and `end` is the opposite edge
   * @defaultValue `start`
   */
  align: FunnelAlign;
  color?: FunnelColorAccessor<D>;
}

const buildProps = buildSFProps<FunnelSpec>()(
  {
    specType: SpecType.Series,
    chartType: ChartType.Flow,
  },
  {
    orientation: LayoutDirection.Horizontal,
    align: FunnelAlign.Start,
  },
);

/**
 * Adds a funnel spec to the chart
 * @alpha
 */
export const Funnel = function <D extends BaseDatum = Datum>(
  props: SFProps<
    FunnelSpec<D>,
    keyof (typeof buildProps)['overrides'],
    keyof (typeof buildProps)['defaults'],
    keyof (typeof buildProps)['optionals'],
    keyof (typeof buildProps)['requires']
  >,
) {
  const { defaults, overrides } = buildProps;
  useSpecFactory<FunnelSpec<D>>({ ...defaults, ...stripUndefined(props), ...overrides });
  return null;
};

/**
 * The props of the `Funnel` component
 * @alpha
 */
export type FunnelProps = ComponentProps<typeof Funnel>;
