/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import type { NavRect } from './flame_chart';

function isZoomPanNav(nav?: NavRect) {
  return nav && Number.isNaN(nav.index);
}

/** @internal */
export abstract class NavigationStrategy {
  navIndex = 0;
  navQueue: NavRect[] = [];
  root: NavRect;
  lastZoom: NavRect | undefined;

  constructor(root: NavRect) {
    this.root = root;
    this.navQueue.push(this.root);
  }

  abstract add(toAdd: NavRect): void;

  navForward() {
    if (!this.canNavForward()) {
      return;
    }
    this.navIndex++;
    return this.current();
  }

  navBackward() {
    if (!this.canNavBackward()) {
      return;
    }
    this.navIndex--;
    return this.current();
  }

  canNavForward = () => this.navIndex < this.navQueue.length - 1;

  canNavBackward = () => this.navQueue.length > 0 && this.navIndex > 0;

  current = (): NavRect | undefined => this.navQueue[this.navIndex];

  next = (): NavRect | undefined => this.navQueue[this.navIndex + 1];

  prev = (): NavRect | undefined => this.navQueue[this.navIndex - 1];

  reset() {
    this.navIndex = 0;
    this.navQueue.splice(this.navIndex, Infinity, this.root);
  }

  backToTop = () => (this.navIndex = 0);

  queue = () => this.navQueue;

  index = () => this.navIndex;

  lastInQueue = () => this.navIndex === this.navQueue.length - 1;
}

/**
 * Add Zoom/Pan events when back/forward button are clicked
 * @internal
 */
export class NavButtonControlledZoomPanHistory extends NavigationStrategy {
  navForward() {
    if (!this.canNavForward()) {
      return;
    }
    if (this.lastZoom) {
      this.navQueue.splice(++this.navIndex, 0, { ...this.lastZoom });
      this.lastZoom = undefined;
    }
    this.navIndex++;
    return this.current();
  }

  navBackward() {
    if (!this.canNavBackward()) {
      return;
    }
    if (this.lastZoom) {
      this.navQueue.splice(++this.navIndex, 0, { ...this.lastZoom });
      this.lastZoom = undefined;
    }
    this.navIndex--;
    return this.current();
  }

  add(toAdd: NavRect) {
    if (isZoomPanNav(toAdd)) {
      this.lastZoom = { ...toAdd };
    } else {
      this.lastZoom = undefined;
      if (this.current()?.index !== toAdd.index) {
        this.navQueue.splice(++this.navIndex, Infinity, toAdd);
      }
    }
  }
}
