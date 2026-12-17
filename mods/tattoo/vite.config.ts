import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
const version = (() => { try { return JSON.parse(readFileSync(new URL('../../games/tattoo-career-simulator/game.json', import.meta.url), 'utf8')).version } catch { return 'dev' } })()
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) }, build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 3000 } })
