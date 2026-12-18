/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { Required } from 'utility-types';

import type { TooltipPortalSettings } from './types';
import { Placement } from './types';

/** @internal */
export const DEFAULT_POPPER_SETTINGS: Required<TooltipPortalSettings, 'fallbackPlacements' | 'placement' | 'offset'> = {
  fallbackPlacements: [Placement.Right, Placement.Left, Placement.Top, Placement.Bottom],
  placement: Placement.Right,
  offset: 10,
};

/**
 * Creates new dom element with given id and attaches to parent
 *
 * @internal
 */
export function getOrCreateNode(id: string, className?: string, parent?: HTMLElement | null): HTMLDivElement {
  const node = document.getElementById(id);
  if (node) {
    return node as HTMLDivElement;
  }

  const newNode = document.createElement('div');
  newNode.id = id;
  if (className) {
    newNode.classList.add(className);
  }
  (parent ?? document.body).appendChild(newNode);
  return newNode;
}

/**
 * @link https://stackoverflow.com/questions/254302/how-can-i-determine-the-type-of-an-html-element-in-javascript
 * @internal
 */
export function isHTMLElement(value: any): value is HTMLElement {
  return typeof value === 'object' && value !== null && 'nodeName' in value;
}

const POSITIONED = new Set(['relative', 'absolute', 'fixed', 'sticky']);
const FLEX_OR_GRID_CONTAINER = /flex|grid/;

/**
 * Returns the z-index of the top-most ancestor of `element` (below `body`) where z-index takes effect,
 * i.e. the z-index a node appended to `body` needs to stack next to `element`; if there is none, returns 0
 * @internal
 */
export function getElementZIndex(element: HTMLElement): number {
  /**
   * finding the z-index of `element` is not the full story
   * its the CSS stacking context that is important
   * take this DOM for example:
   * body
   *   section[z-index: 1000]
   *     p[z-index: 500]
   *       button
   *   div
   *
   * what z-index does the `div` need to display next to `button`?
   * the `div` and `section` are where the stacking context splits
   * so `div` needs to copy `section`'s z-index in order to
   * appear next to / over `button`
   *
   * calculate this by starting at `button` and collecting its DOM parents up to `body`,
   * then walk them from top -> down until the stacking context
   * split is found, or if there is no split then a specific z-index is unimportant
   *
   * z-index only takes effect on positioned elements and flex/grid items (that are not
   * necessarily `offsetParent`s), but browsers report the declared value on any element
   */
  const ancestors: HTMLElement[] = [];
  for (let node: HTMLElement | null = element; node && node !== document.body; node = node.parentElement) {
    ancestors.push(node);
  }

  let parentStyle = getComputedStyle(document.body);
  for (const node of ancestors.toReversed()) {
    const style = getComputedStyle(node);
    const zIndex = Number.parseInt(style.zIndex, 10);
    if (
      Number.isFinite(zIndex) &&
      (POSITIONED.has(style.position) || FLEX_OR_GRID_CONTAINER.test(parentStyle.display))
    ) {
      return zIndex;
    }
    parentStyle = style;
  }

  return 0;
}
