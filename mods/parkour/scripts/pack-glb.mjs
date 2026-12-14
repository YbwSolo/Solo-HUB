// Packs a GLB's vertex and index data with meshopt (EXT_meshopt_compression), losing nothing: every number
// comes back as it went in. The vertices are put in the order the triangles use them first (which is what makes
// them pack small); the accessors stay as they are. Run: node scripts/pack-glb.mjs <file.glb>... (in place;
// a file already packed is left alone). The game reads them with three's MeshoptDecoder.
import fs from 'node:fs'
import { MeshoptEncoder } from 'meshoptimizer'
await MeshoptEncoder.ready

const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const pad4 = n => (n + 3) & ~3

export function pack(file) {
  const glb = fs.readFileSync(file)
  const jsonLen = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString())
  if ((json.extensionsUsed ?? []).includes('EXT_meshopt_compression')) return null
  const bin = glb.subarray(20 + jsonLen + 8, 20 + jsonLen + 8 + glb.readUInt32LE(20 + jsonLen))
  const view = i => { const v = json.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) }
  // Each view's new bytes (a copy, so reordering one primitive cannot touch another's).
  const data = json.bufferViews.map((_, i) => Buffer.from(view(i)))
  const kind = new Map()   // view -> { mode, stride, count }
  const uses = new Map()   // view -> how many primitives read it
  for (const m of json.meshes) for (const p of m.primitives) for (const a of [p.indices, ...Object.values(p.attributes)]) { const v = json.accessors[a].bufferView; uses.set(v, (uses.get(v) ?? 0) + 1) }
  for (const m of json.meshes) for (const p of m.primitives) {
    if (p.mode !== undefined && p.mode !== 4) continue
    const ia = json.accessors[p.indices], attrs = Object.values(p.attributes).map(a => json.accessors[a])
    const own = [ia, ...attrs].every(a => uses.get(a.bufferView) === 1 && !a.byteOffset && !a.sparse)
    const isz = SIZE[ia.componentType], ib = data[ia.bufferView]
    const indices = new Uint32Array(ia.count); for (let k = 0; k < ia.count; k++) indices[k] = isz === 2 ? ib.readUInt16LE(k * 2) : ib.readUInt32LE(k * 4)
    const verts = attrs[0].count
    // (A primitive with morph targets keeps its order: the targets' numbers go by vertex.)
    if (own && !p.targets && attrs.every(a => a.count === verts)) {
      // Triangles in an order that is kind to the cache, then the vertices in the order they are first used.
      const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, false)
      if (unique === verts) {
        for (const a of attrs) {
          const stride = json.bufferViews[a.bufferView].byteStride ?? SIZE[a.componentType] * COUNT[a.type], src = Buffer.from(data[a.bufferView]), dst = data[a.bufferView]
          for (let v = 0; v < verts; v++) src.copy(dst, remap[v] * stride, v * stride, (v + 1) * stride)
        }
        for (let k = 0; k < ia.count; k++) isz === 2 ? ib.writeUInt16LE(indices[k], k * 2) : ib.writeUInt32LE(indices[k], k * 4)
      }
    }
    // An index view all one primitive's is packed as triangles; one shared between primitives as a plain run of
    // numbers (which keeps every one where it was).
    const whole = uses.get(ia.bufferView) === 1 && !ia.byteOffset && data[ia.bufferView].length === ia.count * isz && ia.count % 3 === 0
    if (whole) kind.set(ia.bufferView, { mode: 'TRIANGLES', stride: isz, count: ia.count })
    else if (data[ia.bufferView].length % isz === 0 && kind.get(ia.bufferView)?.mode !== 'INDICES') kind.set(ia.bufferView, { mode: 'INDICES', stride: isz, count: data[ia.bufferView].length / isz })
    for (const a of attrs) {
      const stride = json.bufferViews[a.bufferView].byteStride ?? SIZE[a.componentType] * COUNT[a.type]
      if (stride % 4 === 0 && stride <= 256 && data[a.bufferView].length % stride === 0 && data[a.bufferView].length >= stride * a.count) kind.set(a.bufferView, { mode: 'ATTRIBUTES', stride, count: data[a.bufferView].length / stride })
    }
  }
  // Write: buffer 0 holds what is packed (and whatever is not), buffer 1 is the stand-in the unpacked views point at.
  const parts = []; let at = 0, fallback = 0
  json.bufferViews.forEach((v, i) => {
    const k = kind.get(i), raw = data[i]
    let bytes = raw
    if (k) {
      bytes = Buffer.from(k.mode === 'TRIANGLES' ? MeshoptEncoder.encodeIndexBuffer(new Uint8Array(raw.buffer, raw.byteOffset, raw.length), k.count, k.stride) : k.mode === 'INDICES' ? MeshoptEncoder.encodeIndexSequence(new Uint8Array(raw.buffer, raw.byteOffset, raw.length), k.count, k.stride) : MeshoptEncoder.encodeVertexBuffer(new Uint8Array(raw.buffer, raw.byteOffset, raw.length), k.count, k.stride))
      v.extensions = { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: bytes.length, byteStride: k.stride, count: k.count, mode: k.mode } }
      v.buffer = 1; v.byteOffset = fallback; fallback += pad4(raw.length)
    } else { v.buffer = 0; v.byteOffset = at }
    parts.push(bytes); const gap = pad4(bytes.length) - bytes.length; if (gap) parts.push(Buffer.alloc(gap)); at += pad4(bytes.length)
  })
  json.buffers = [{ byteLength: at }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }]
  json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), 'EXT_meshopt_compression'])]
  json.extensionsRequired = [...new Set([...(json.extensionsRequired ?? []), 'EXT_meshopt_compression'])]
  let text = Buffer.from(JSON.stringify(json)); if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - text.length % 4, 0x20)])
  const body = Buffer.concat(parts), head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8)
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + text.length + 8 + body.length, 8)
  jh.writeUInt32LE(text.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(body.length, 0); bh.writeUInt32LE(0x004e4942, 4)
  const out = Buffer.concat([head, jh, text, bh, body])
  return { out, before: glb.length, after: out.length }
}

if (process.argv[1]?.endsWith('pack-glb.mjs')) {
  let was = 0, now = 0
  const dry = process.argv.includes('--dry')
  for (const f of process.argv.slice(2).filter(a => !a.startsWith('--'))) {
    const r = pack(f)
    if (!r) { console.log(f, 'already packed'); continue }
    was += r.before; now += r.after
    if (!dry) fs.writeFileSync(f, r.out)
  }
  console.log(`${(was / 1e6).toFixed(2)} MB -> ${(now / 1e6).toFixed(2)} MB`)
}
