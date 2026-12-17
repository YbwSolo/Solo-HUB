#!/usr/bin/env bash
# Builds Tattoo Career Simulator from this folder and puts the result in games/tattoo-career-simulator (keeping its game.json, thumb and notes).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
game="$here/../../games/tattoo-career-simulator"
cd "$here"
[ -d node_modules ] || npm ci --no-audit --no-fund
npx tsc --noEmit
npx vite build
keep="$(mktemp -d)"
for file in game.json thumb.svg SOLO_HUB.md; do cp "$game/$file" "$keep/"; done
rm -rf "$game" && mkdir "$game"
cp -r dist/. "$game/"
cp "$keep"/* "$game/"
echo "Built. Now: npm test here, bump version in games/tattoo-career-simulator/game.json, list the change in SOLO_HUB.md, run node scripts/build-index.mjs."
