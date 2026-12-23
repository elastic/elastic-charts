/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

import '@fontsource-variable/inter';
import { useFontFaceReady } from './use_font_face_ready';

export const INTER_FONT_FAMILY = "'Inter Variable'";
const INTER_WEIGHTS = ['400', '500', '600', '700'] as const;

export function withInterFontFamily(fontFamily: string) {
  return fontFamily.includes(INTER_FONT_FAMILY) ? fontFamily : `${INTER_FONT_FAMILY}, ${fontFamily}`;
}

/**
 * Kibana uses Inter, so this is useful when we want to validade how labels and text will look,
 * especially for font weights that are not available in the system font.
 *
 * @internal
 */
export function useIsInterFontReady() {
  return useFontFaceReady(INTER_FONT_FAMILY, { weights: INTER_WEIGHTS });
}
