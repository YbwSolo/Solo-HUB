import assert from 'node:assert/strict'
import { CAMOS, CATALOGUE, CASE_CAMOS, cosmeticKey } from '../src/game/zombies/cosmetics/catalogue'
import { camoMaterial } from '../src/game/zombies/cosmetics/models'
import { camoSwatch } from '../src/game/zombies/cosmetics/icons'

// Every camo in the catalogue has a pattern of its own in the shader, an icon and a name; and no pattern uses a
// word the shader language keeps for itself. (Koi Pond once called a variable `patch`: the shader would not
// compile, and the gun was drawn blank. Nothing here said so; only a photograph of it did.)
const RESERVED = new Set(('attribute const uniform varying layout centroid flat smooth noperspective patch sample break continue do for while switch case default if else ' +
  'subroutine in out inout float double int void bool true false invariant discard return lowp mediump highp precision struct common partition active asm class union enum ' +
  'typedef template this resource goto inline noinline public static extern external interface long short half fixed unsigned superp input output filter sizeof cast namespace using ' +
  'precise coherent volatile restrict readonly writeonly buffer shared packed').split(' '))
let source = ''
const codes = new Map<number, string>()
for (const id of CAMOS) {
  const material = camoMaterial(id)
  const code = (material.defines as { CAMO: number }).CAMO
  assert(Number.isInteger(code), `${id} has a pattern number`)
  assert(!codes.has(code), `${id} has a pattern of its own, not ${codes.get(code)}'s (${code})`)
  codes.set(code, id)
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' }
  material.onBeforeCompile(shader as never, null as never)
  source = shader.fragmentShader
  assert(source.includes('camoPattern(vCamoPosition.zy)'), `${id}: the pattern is drawn`)
}
// Each branch of the pattern, by its number; the last (`#else`) is Diamond's.
const branches = [...source.matchAll(/#(?:el)?if CAMO == (\d+)\n([\s\S]*?)(?=\n\s*#(?:elif|else))/g)]
const numbered = new Map(branches.map(match => [Number(match[1]), match[2]]))
for (const [code, id] of codes) {
  const body = numbered.get(code) ?? (id === 'diamond' ? source.slice(source.lastIndexOf('#else'), source.lastIndexOf('#endif')) : undefined)
  assert(body, `${id} (${code}) has a branch in the shader`)
  for (const match of body.matchAll(/\b(?:float|vec2|vec3|vec4|int|bool)\s+([A-Za-z_]\w*)/g))
    assert(!RESERVED.has(match[1]), `${id}: \`${match[1]}\` is a word the shader language keeps, and would stop the camo compiling`)
  assert(/return /.test(body), `${id}: the pattern gives a colour`)
}
for (const id of CAMOS) {
  const item = CATALOGUE.find(entry => entry.id === `camo:${id}`)
  assert(item && item.name && item.blurb, `${id} is in the catalogue with a name`)
  assert(camoSwatch(id).includes('<rect') || camoSwatch(id).includes('<path'), `${id} has an icon`)
}
assert.equal(new Set(CATALOGUE.filter(item => item.kind === 'camo').map(item => item.name)).size, CAMOS.length, 'no two camos share a name')
assert(CASE_CAMOS.length >= 30, `plenty of camos come out of a case (${CASE_CAMOS.length})`)
assert.deepEqual(CATALOGUE.filter(item => item.kind === 'camo').map(item => cosmeticKey(item.id)).sort(), [...CAMOS].sort(), 'the catalogue and the list of camos agree')
console.log(`camo shaders: ok (${CAMOS.length} camos)`)
