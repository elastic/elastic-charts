#!/usr/bin/env bash

set -euo pipefail

echo "--- Setup pnpm"

PNPM_SPEC="$(node -p "require('./package.json').packageManager")"
if command -v corepack >/dev/null 2>&1; then
  export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
  corepack enable
  corepack prepare "$PNPM_SPEC" --activate
else
  # Playwright's Node 26 image lacks Corepack and already owns the Yarn shims.
  npm install --global "$PNPM_SPEC"
fi

pnpm --version
