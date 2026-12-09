/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { ComponentProps } from 'react';
import type { $Values } from 'utility-types';

import { ChartType } from '..';
import type { Color } from '../../common/colors';
import type { Spec } from '../../specs/spec_type';
import { SpecType } from '../../specs/spec_type'; // kept as long-winded import on separate line otherwise import circularity emerges
import { specComponentFactory } from '../../state/spec_factory';
import type { ValueFormatter } from '../../utils/common';

/**
 * One step of a funnel
 * @alpha
 */
export interface FunnelDatum {
  label: string;
  /** how many reached this step, for example sessions */
  value: number;
  /** replaces the color the theme palette gives this step */
  color?: Color;
}

/**
 * The words shown next to the ratios between steps, in the labels and the tooltip, and the headers of the table
 * read by screen readers
 * @alpha
 */
export interface FunnelLabels {
  step: string;
  value: string;
  ofFirst: string;
  ofPrevious: string;
  dropoff: string;
}

/**
 * The direction the steps follow
 * @alpha
 */
export const FunnelOrientation = Object.freeze({
  /** left to right, with the names above the flow and the counts below it */
  horizontal: 'horizontal' as const,
  /** top to bottom, with the names before the flow and the counts after it */
  vertical: 'vertical' as const,
});
/**
 * The direction the steps follow
 * @alpha
 */
export type FunnelOrientation = $Values<typeof FunnelOrientation>;

/**
 * Where the flow sits across the chart: on the side of the names, centered, or on the side of the counts, which
 * are the top and the bottom when the steps go right, the left and the right when they go down
 * @alpha
 */
export const FunnelAlignment = Object.freeze({
  top: 'top' as const,
  center: 'center' as const,
  bottom: 'bottom' as const,
});
/**
 * Where the flow sits across the chart
 * @alpha
 */
export type FunnelAlignment = $Values<typeof FunnelAlignment>;

/**
 * The spec of a funnel chart
 * @alpha
 */
export interface FunnelSpec extends Spec {
  chartType: typeof ChartType.Funnel;
  specType: typeof SpecType.Series;
  /** the steps, in the order they are taken */
  data: FunnelDatum[];
  orientation: FunnelOrientation;
  alignment: FunnelAlignment;
  /** formats the values of the steps and of their dropoffs */
  valueFormatter: ValueFormatter;
  /** formats a ratio between two steps, where 1 is all of them */
  percentFormatter: ValueFormatter;
  labels: FunnelLabels;
}

/**
 * Adds a funnel chart: ordered steps with the conversion and the dropoff between them
 * @alpha
 */
export const Funnel = specComponentFactory<FunnelSpec>()(
  {
    chartType: ChartType.Funnel,
    specType: SpecType.Series,
  },
  {
    orientation: FunnelOrientation.horizontal,
    alignment: FunnelAlignment.bottom,
    valueFormatter: String,
    percentFormatter: (ratio: number) => `${Math.round(ratio * 100)}%`,
    labels: { step: 'Step', value: 'Value', ofFirst: 'of first', ofPrevious: 'of previous', dropoff: 'dropoff' },
  },
);

/**
 * The props of the {@link Funnel} component
 * @alpha
 */
export type FunnelProps = ComponentProps<typeof Funnel>;
