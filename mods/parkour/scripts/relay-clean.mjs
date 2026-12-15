// Bundles the game's own map rules (src/game/community.ts and what it uses) into relay/maps-clean.mjs, so that the
// relay cleans a posted map with the very code the game does. Run after changing either; `--check` fails if the
// bundle in relay/ is not what these sources make (scripts/community-checks.ts runs it).
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const out = here('../../../relay/maps-clean.mjs')
const made = await build({ entryPoints: [here('../src/game/community.ts')], bundle: true, format: 'esm', platform: 'neutral', write: false, legalComments: 'none', target: 'node18' })
const text = '// Made by mods/parkour/scripts/relay-clean.mjs from the game\'s own rules: do not change by hand.\n' + made.outputFiles[0].text
if (process.argv.includes('--check')) {
  let now = ''
  try { now = readFileSync(out, 'utf8') } catch {}
  if (now !== text) { console.error('relay/maps-clean.mjs is not what the game\'s rules make: run node scripts/relay-clean.mjs'); process.exit(1) }
  console.log('relay/maps-clean.mjs: as the game\'s rules make it')
} else { writeFileSync(out, text); console.log('wrote relay/maps-clean.mjs') }
