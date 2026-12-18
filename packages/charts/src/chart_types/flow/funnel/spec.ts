/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ComponentProps } from 'react';

import { asPercentage } from './format';
import type { FunnelLabels, FunnelNode } from './types';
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
import { stripUndefined } from '../../../utils/common';

/**
 * Returns the color of a funnel node, or `undefined` to keep the fill the theme gives it: `theme.flow.node.fill`
 * for a `retained` node, `theme.flow.funnel.dropped.fill` for a `dropped` one. `datum` is the row the node comes from.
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
  /**
   * The step of a row: the key `stepOrder` sorts or lists
   */
  stepAccessor: Accessor<D> | AccessorFn<D>;
  /**
   * The value of a row: non-positive or non-finite values count as `0`
   */
  valueAccessor: Accessor<D> | AccessorFn<D>;
  /**
   * The label of a step, from its key and its row
   * @defaultValue the key, as a string
   */
  stepLabel?: (step: string | number, datum: D) => string;
  /**
   * The order of the steps: a predicate, or the keys of the steps to show, in order
   * @defaultValue `dataIndex`
   */
  stepOrder?: Predicate | Array<string | number>;
  /**
   * Formats a value where the chart shows it, as in the label of a step
   * @defaultValue `String`
   */
  valueFormatter: ValueFormatter;
  /**
   * Formats a node ratio (e.g. `0.4` for 40%) in the node labels, the tooltip and the screen reader table.
   * Only called with finite numbers.
   * @defaultValue rounds `ratio * 100` to an integer followed by `%`
   */
  ratioFormatter: ValueFormatter;
  /**
   * The screen edge the straight side of the funnel sits on: `start` is the top of a horizontal funnel and
   * the left of a vertical one, and `end` is the opposite edge
   * @defaultValue `start`
   */
  align: FunnelAlign;
  /**
   * The color of a funnel node, or `undefined` to keep the fill the theme gives it: `theme.flow.node.fill`
   * for a `retained` node, `theme.flow.funnel.dropped.fill` for a `dropped` one.
   * @defaultValue `undefined`
   */
  color?: FunnelColorAccessor<D>;
  /**
   * Labels the chart writes out in the tooltip and the screen reader table.
   * @defaultValue `{ step: 'Step', status: 'Status', value: 'Value', retained: 'Retained', dropped: 'Dropped', prev: 'Step %', first: 'Overall %' }`
   */
  labels?: Partial<FunnelLabels>;
}

const buildProps = buildSFProps<FunnelSpec>()(
  {
    specType: SpecType.Series,
    chartType: ChartType.Flow,
  },
  {
    align: FunnelAlign.Start,
    valueFormatter: String,
    ratioFormatter: asPercentage,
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
