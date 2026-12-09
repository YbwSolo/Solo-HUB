#!/usr/bin/env bash
# Builds Dead Ink from this folder and puts the result in games/dead-ink.
# The game's assets (music, sounds, textures, models, nav) are not kept twice: they are taken from games/dead-ink.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
game="$here/../../games/dead-ink"
cd "$here"
rm -rf public && mkdir public
for asset in music sounds textures models nav favicon-dead-ink.svg favicon-hostage.svg; do cp -r "$game/$asset" public/; done
[ -d node_modules ] || npm ci --no-audit --no-fund
npx tsc --noEmit
npx vite build
keep="$(mktemp -d)"
for file in game.json thumb.jpg LICENSE SOLO_HUB.md; do cp "$game/$file" "$keep/"; done
rm -rf "$game" && mkdir "$game"
cp -r dist/. "$game/" && rm -f "$game/lab.html"
cp "$keep"/* "$game/"
echo "Built. Now: npm test here, bump version in games/dead-ink/game.json, list the change in SOLO_HUB.md, run node scripts/build-index.mjs."
