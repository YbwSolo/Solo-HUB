// MPFB export -> game asset: one body primitive, opaque skin, cut-out hair, small textures
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune, dedup, weld } from '@gltf-transform/functions'
const [,, inp, out] = process.argv
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const d = await io.read(inp); const r = d.getRoot()
for (const m of r.listMeshes()) {
  const ps = m.listPrimitives()
  if (m.getName() === 'base' && ps.length > 1) {
    const body = ps.find(p => p.getMaterial()?.getName() === 'Human.body') || ps[0]
    const j = join(ps); j.setMaterial(body.getMaterial())
    const ex = JSON.parse(JSON.stringify(m.getExtras()))
    for (const p of ps) { m.removePrimitive(p); p.dispose() }
    m.addPrimitive(j); m.setExtras(ex)
  }
}
for (const mat of r.listMaterials()) {
  const n = mat.getName().toLowerCase()
  const cut = /lash|brow|hair|afro|bob|braid|long|pony|short|fedora/.test(n)
  if (cut) { mat.setAlphaMode('MASK'); mat.setAlphaCutoff(0.4); mat.setDoubleSided(true) } else mat.setAlphaMode('OPAQUE')
  mat.setMetallicFactor(0)
}
// printed marks that are not ours to ship (the MakeHuman logo on two tees)
import { execFileSync } from 'child_process'; import fsx from 'fs'
const LABEL = [0.5015, 0.463, 0.012, 'inner']   // the word on the jeans' back patch
const MARKS = { male_casualsuit02_diffuse: [[0.561, 0.166, 0.068], LABEL], male_casualsuit04_diffuse: [[0.561, 0.166, 0.068], LABEL], male_casualsuit06_diffuse: [[0.244, 0.141, 0.062], [0.531, 0.16, 0.1], [0.742, 0.172, 0.022], LABEL], male_casualsuit03_diffuse: [[0.552, 0.0298, 0.012, 'inner']], female_casualsuit01_diffuse: [[0.787, 0.232, 0.088], LABEL], female_casualsuit02_diffuse: [[0.787, 0.232, 0.088]] }
for (const t of r.listTextures()) {
  const m = MARKS[t.getName()]; if (!m) continue
  const ext = t.getMimeType().split('/')[1]
  fsx.writeFileSync('/tmp/tcs/_in.' + ext, t.getImage())
  let src = '/tmp/tcs/_in.' + ext
  for (const c of m) { execFileSync('python3', ['/tmp/tcs/inpaint.py', src, '/tmp/tcs/_out.png', ...c.map(String)]); fsx.copyFileSync('/tmp/tcs/_out.png', '/tmp/tcs/_in2.png'); src = '/tmp/tcs/_in2.png' }
  t.setImage(fsx.readFileSync('/tmp/tcs/_out.png')).setMimeType('image/png')
}
await d.transform(prune(), dedup())
await io.write(out, d)

function cat(accs, Arr) {
  const n = accs.reduce((s, a) => s + a.getArray().length, 0), out = new (Arr || accs[0].getArray().constructor)(n)
  let o = 0; for (const a of accs) { out.set(a.getArray(), o); o += a.getArray().length }
  return out
}
function join(ps) {
  const buf = r.listBuffers()[0]
  const j = d.createPrimitive()
  for (const sem of ps[0].listSemantics()) {
    const a0 = ps[0].getAttribute(sem)
    j.setAttribute(sem, d.createAccessor().setType(a0.getType()).setArray(cat(ps.map(p => p.getAttribute(sem)))).setNormalized(a0.getNormalized()).setBuffer(buf))
  }
  const idx = []; let off = 0
  for (const p of ps) { for (const i of p.getIndices().getArray()) idx.push(i + off); off += p.getAttribute('POSITION').getCount() }
  j.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)).setBuffer(buf))
  const nt = ps[0].listTargets().length
  for (let t = 0; t < nt; t++) {
    const tg = d.createPrimitiveTarget((ps[0].listParents().find(x=>x.propertyType==='Mesh')?.getExtras().targetNames||[])[t] || ps[0].listTargets()[t].getName())
    for (const sem of ps[0].listTargets()[t].listSemantics()) {
      tg.setAttribute(sem, d.createAccessor().setType('VEC3').setArray(cat(ps.map(p => p.listTargets()[t].getAttribute(sem)), Float32Array)).setBuffer(buf))
    }
    j.addTarget(tg)
  }
  return j
}
