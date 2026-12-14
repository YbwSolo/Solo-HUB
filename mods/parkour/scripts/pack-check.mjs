// Is a packed GLB the same model as the file it was packed from? Every triangle, with all its vertices' numbers
// (positions, normals, UVs, bones, weights), must be in both, byte for byte; the order may differ.
// Run: node scripts/pack-check.mjs <before.glb> <after.glb>
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { MeshoptDecoder } from '../src/vendor/meshopt-decoder.js'
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
function read(file) {
  const glb = fs.readFileSync(file), n = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + n).toString())
  const bin = glb.subarray(20 + n + 8)
  // Each view is unpacked once (as the game's loader does), whatever number of accessors read it.
  const seen = new Map(), view = i => { if (!seen.has(i)) seen.set(i, unpack(i)); return seen.get(i) }
  const unpack = i => {
    const v = json.bufferViews[i], e = v.extensions?.EXT_meshopt_compression
    if (!e) return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)
    const out = new Uint8Array(e.count * e.byteStride)
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + e.byteOffset, e.byteLength), e.mode, e.filter)
    return Buffer.from(out.buffer)
  }
  const tris = []
  for (const m of json.meshes) for (const [pi, p] of m.primitives.entries()) {
    const ia = json.accessors[p.indices], ib = view(ia.bufferView), isz = SIZE[ia.componentType]
    const attrs = Object.keys(p.attributes).sort().map(k => { const a = json.accessors[p.attributes[k]], size = SIZE[a.componentType] * COUNT[a.type]; return { data: view(a.bufferView), stride: json.bufferViews[a.bufferView].byteStride ?? size, size, off: a.byteOffset ?? 0 } })
    const vert = v => Buffer.concat(attrs.map(a => a.data.subarray(a.off + v * a.stride, a.off + v * a.stride + a.size))).toString('latin1')
    const off = ia.byteOffset ?? 0
    for (let k = 0; k < ia.count; k += 3) {
      const t = [0, 1, 2].map(c => vert(isz === 2 ? ib.readUInt16LE(off + (k + c) * 2) : ib.readUInt32LE(off + (k + c) * 4)))
      // The packing may turn a triangle round (never over): take the first of its three turns.
      tris.push(pi + ':' + [t[0] + t[1] + t[2], t[1] + t[2] + t[0], t[2] + t[0] + t[1]].sort()[0])
    }
  }
  const skins = JSON.stringify([json.skins, json.nodes, json.materials?.map(m => m.name)])
  return { n: tris.length, hash: createHash('sha256').update(tris.sort().join('|')).update(skins).digest('hex') }
}
const a = read(process.argv[2]), b = read(process.argv[3])
if (a.n !== b.n || a.hash !== b.hash) { console.log('DIFFERENT', process.argv[2], a.n, b.n); process.exit(1) }
console.log('same', a.n, 'triangles', process.argv[3])
