/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import { render } from '@testing-library/react';
import React, { createRef } from 'react';

import { TooltipPortal } from './tooltip_portal';

describe('TooltipPortal', () => {
  it('applies a z-index that changes after the portal is created', () => {
    const appendRef = createRef<HTMLDivElement>();
    const portal = (zIndex: number) => (
      <>
        <div ref={appendRef} />
        <TooltipPortal
          scope="Test"
          chartId="z-index"
          zIndex={zIndex}
          visible
          anchor={{ position: { x: 0, y: 0, width: 0, height: 0 }, appendRef }}
        >
          tooltip
        </TooltipPortal>
      </>
    );

    const { rerender, unmount } = render(portal(100));
    const portalNode = document.getElementById('echTooltipPortalTest__z-index')!;
    expect(portalNode.style.zIndex).toBe('100');

    rerender(portal(1150));
    expect(document.getElementById('echTooltipPortalTest__z-index')).toBe(portalNode);
    expect(portalNode.style.zIndex).toBe('1150');

    unmount();
  });
});
