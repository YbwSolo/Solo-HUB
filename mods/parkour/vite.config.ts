import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
// The version shown in the menu is the hub card's.
const version = (() => { try { return JSON.parse(readFileSync(new URL('../../games/runaway/game.json', import.meta.url), 'utf8')).version } catch { return 'dev' } })()
// Relative paths everywhere: the hub opens the built game from a folder on the player's computer.
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) }, build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 } })
