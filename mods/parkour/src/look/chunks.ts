import * as THREE from 'three'

/**
 * A geometry that covers a whole place (every tower of its skyline in one mesh, every window in another), cut
 * into pieces by where its triangles are: a grid of squares on the ground, `cell` metres a side. One mesh can
 * only be drawn whole or not at all, so as one piece all of it went to the graphics card in every pass, behind
 * you and a kilometre away as much as in front: the view, the sun's shadow (which only reaches 45 m round you),
 * the ambient shadow. In pieces, each pass draws the pieces it can see.
 *
 * A geometry of fewer than `least` triangles, or one in material groups, comes back as it is.
 */
export function chunked(g: THREE.BufferGeometry, cell = 320, least = 100000): THREE.BufferGeometry[] {
  const index = g.index, at = g.attributes.position as THREE.BufferAttribute | undefined
  if (!at || g.groups.length > 1 || Object.values(g.attributes).some(a => (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute)) return [g]
  const corners = index ? index.count : at.count, tris = corners / 3
  if (tris < least) return [g]
  const corner = index ? (k: number) => index.getX(k) : (k: number) => k
  // Which square each triangle is over (by its middle).
  const where = new Int32Array(tris), counts = new Map<number, number>()
  for (let t = 0; t < tris; t++) {
    const a = corner(t * 3), b = corner(t * 3 + 1), c = corner(t * 3 + 2)
    const x = (at.getX(a) + at.getX(b) + at.getX(c)) / 3, z = (at.getZ(a) + at.getZ(b) + at.getZ(c)) / 3
    const key = (Math.floor(x / cell) + 512) * 1024 + Math.floor(z / cell) + 512
    where[t] = key; counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  if (counts.size < 2) return [g]
  // Each square's triangles, with its own points (a point used in two squares is in both).
  const names = Object.keys(g.attributes), slot = new Map<number, number>(), keys = [...counts.keys()]
  keys.forEach((k, i) => slot.set(k, i))
  const lists = keys.map(k => new Uint32Array(counts.get(k)! * 3)), filled = new Uint32Array(keys.length)
  for (let t = 0; t < tris; t++) { const s = slot.get(where[t])!, l = lists[s], f = filled[s]; l[f] = corner(t * 3); l[f + 1] = corner(t * 3 + 1); l[f + 2] = corner(t * 3 + 2); filled[s] = f + 3 }
  const newAt = new Int32Array(at.count), stamp = new Int32Array(at.count).fill(-1), out: THREE.BufferGeometry[] = []
  lists.forEach((list, s) => {
    const olds: number[] = [], idx = new Uint32Array(list.length)
    for (let k = 0; k < list.length; k++) { const v = list[k]; if (stamp[v] !== s) { stamp[v] = s; newAt[v] = olds.length; olds.push(v) } idx[k] = newAt[v] }
    const piece = new THREE.BufferGeometry()
    for (const name of names) {
      const from = g.attributes[name] as THREE.BufferAttribute, size = from.itemSize, src = from.array as Float32Array
      const to = new (src.constructor as Float32ArrayConstructor)(olds.length * size)
      for (let k = 0; k < olds.length; k++) { const o = olds[k] * size; for (let c = 0; c < size; c++) to[k * size + c] = src[o + c] }
      piece.setAttribute(name, new THREE.BufferAttribute(to, size, from.normalized))
    }
    piece.setIndex(new THREE.BufferAttribute(olds.length > 65535 ? idx : new Uint16Array(idx), 1))
    piece.userData = g.userData
    out.push(piece)
  })
  return out
}
