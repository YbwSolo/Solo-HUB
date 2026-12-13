// Copies dist/ to dist-artifact/ with every .glb and .hdr wrapped as <file>.json ({ data: base64 }), for hosts
// that will not serve those file types (src/look/asset.ts unwraps them).
import { cpSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
rmSync('dist-artifact', { recursive: true, force: true })
cpSync('dist', 'dist-artifact', { recursive: true })
rmSync('dist-artifact/fps', { recursive: true, force: true }) // local-only viewmodel test files
const walk = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })
for (const file of walk('dist-artifact')) if (/\.(glb|hdr)$/.test(file)) {
  writeFileSync(`${file}.json`, JSON.stringify({ data: readFileSync(file).toString('base64') }))
  rmSync(file)
}
