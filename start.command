#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js is needed. Install the LTS version from https://nodejs.org and run this again."; exit 1; }
[ -d node_modules ] || { echo "Installing. This happens once and takes a few minutes..."; npm ci --no-fund --no-audit || exit 1; }
exec node scripts/start.mjs
