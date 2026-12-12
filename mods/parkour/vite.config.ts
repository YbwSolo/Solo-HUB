import { defineConfig } from 'vite'
// Relative paths everywhere: the hub opens the built game from a folder on the player's computer.
export default defineConfig({ base: './', build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 } })
