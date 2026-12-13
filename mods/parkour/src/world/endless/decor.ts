import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * The look of a section that is not collided with (lattice, antennas, leaves, light strips, cables): shapes
 * gathered per material key and merged into one mesh each when the section is finished. The keys are named in
 * look/materials.ts; the same section code runs in the checks, where nothing is drawn.
 */
// All non-indexed, so any of them can be merged together under one material.
const unit = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 10).toNonIndexed(), ball = new THREE.IcosahedronGeometry(0.5, 1)
const placed = new THREE.Object3D()
const drums = new Map<number, THREE.BufferGeometry>()

/** A 3D model placed in the world (see look/props.ts): its name, where its base sits, its turn and size. */
export type Prop = { name: string; x: number; y: number; z: number; turn: number; scale: number }

/**
 * Texture coordinates in metres, projected from whichever axis each face looks along, so a texture keeps its scale
 * on a pillar a hundred metres tall just as on a kerb (the solid world's builder does the same).
 */
function worldUv(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv')
  if (!p || !n || !uv) return g
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i), p.getZ(i))
    else if (ax >= az) uv.setXY(i, p.getZ(i), p.getY(i))
    else uv.setXY(i, p.getX(i), p.getY(i))
  }
  uv.needsUpdate = true
  return g
}

export class Decor {
  private parts = new Map<string, THREE.BufferGeometry[]>()
  readonly props: Prop[] = []
  /** Everything added from now on is moved by this (a course turning a corner); `frameTurn` is its turn. */
  frame: THREE.Matrix4 | null = null
  frameTurn = 0
  /** A model standing on (`x`, `y`, `z`). */
  prop(name: string, x: number, y: number, z: number, turn = 0, scale = 1) {
    const p = new THREE.Vector3(x, y, z)
    if (this.frame) p.applyMatrix4(this.frame)
    this.props.push({ name, x: p.x, y: p.y, z: p.z, turn: turn + this.frameTurn, scale })
  }

  private put(key: string, geometry: THREE.BufferGeometry, position: THREE.Vector3, scale: THREE.Vector3, quaternion?: THREE.Quaternion) {
    placed.position.copy(position); placed.scale.copy(scale)
    if (quaternion) placed.quaternion.copy(quaternion); else placed.quaternion.identity()
    placed.updateMatrix()
    if (this.frame) placed.matrix.premultiply(this.frame)
    const list = this.parts.get(key) ?? []
    this.parts.set(key, list)
    list.push(worldUv(geometry.clone().applyMatrix4(placed.matrix)))
  }
  box(key: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.put(key, unit, new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d))
  }
  span(key: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.box(key, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))
  }
  /** A rod from a to b. */
  rod(key: string, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    this.put(key, tube, a.clone().add(b).multiplyScalar(0.5), new THREE.Vector3(r * 2, a.distanceTo(b), r * 2), q)
  }
  post(key: string, x: number, y0: number, y1: number, z: number, r: number) {
    this.put(key, tube, new THREE.Vector3(x, (y0 + y1) / 2, z), new THREE.Vector3(r * 2, y1 - y0, r * 2))
  }
  /** A round tower or tank: 28 sides, `taper` its top radius as a share of its foot's. */
  drum(key: string, x: number, y0: number, y1: number, z: number, r: number, taper = 1) {
    const k = Math.round(taper * 100)
    let g = drums.get(k)
    if (!g) { g = new THREE.CylinderGeometry(0.5 * taper, 0.5, 1, 28).toNonIndexed(); drums.set(k, g) }
    this.put(key, g, new THREE.Vector3(x, (y0 + y1) / 2, z), new THREE.Vector3(r * 2, y1 - y0, r * 2))
  }
  /**
   * A flat picture laid on a surface, its texture once across (a pool of light, a sign): `w` by `h`, centred on
   * (x, y, z), facing `face` ('up', or along x or z).
   */
  decal(key: string, x: number, y: number, z: number, w: number, h: number, face: 'up' | 'x+' | 'x-' | 'z+' | 'z-') {
    const a = w / 2, b = h / 2
    const corner = (u: number, v: number) => face === 'up' ? [x + u * a, y, z - v * b] : face[0] === 'x' ? [x, y + v * b, z + (face === 'x+' ? -u : u) * a] : [x + (face === 'z+' ? u : -u) * a, y + v * b, z]
    const n = face === 'up' ? [0, 1, 0] : face === 'x+' ? [1, 0, 0] : face === 'x-' ? [-1, 0, 0] : face === 'z+' ? [0, 0, 1] : [0, 0, -1]
    const q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(([u, v]) => corner(u, v)), 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(q.flatMap(() => n), 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(q.flatMap(([u, v]) => [(u + 1) / 2, (v + 1) / 2]), 2))
    if (this.frame) g.applyMatrix4(this.frame)
    const list = this.parts.get(key) ?? []
    this.parts.set(key, list)
    list.push(g)
  }
  blob(key: string, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
    this.put(key, ball, new THREE.Vector3(x, y, z), new THREE.Vector3(sx, sy, sz))
  }
  /** A tree: a trunk, a few branches and a crown of blossom (or leaves). */
  tree(x: number, y: number, z: number, size: number, crown = 'blossom', seed = 1) {
    const r = (n: number) => { const v = Math.sin(seed * 91.7 + n * 37.3) * 43758.5; return v - Math.floor(v) }
    this.post('bark', x, y, y + size * 0.55, z, size * 0.045)
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + r(i), reach = size * (0.3 + r(i + 5) * 0.2)
      const tip = new THREE.Vector3(x + Math.cos(a) * reach, y + size * (0.6 + r(i + 9) * 0.25), z + Math.sin(a) * reach)
      this.rod('bark', new THREE.Vector3(x, y + size * 0.45, z), tip, size * 0.025)
      this.blob(crown, tip.x, tip.y + size * 0.08, tip.z, size * (0.45 + r(i + 2) * 0.2), size * 0.32, size * (0.45 + r(i + 3) * 0.2))
    }
    this.blob(crown, x, y + size * 0.82, z, size * 0.6, size * 0.38, size * 0.6)
  }

  /**
   * A flat band on an upright face at `x` (facing `facing`, +1 or -1 along x), from `z0` back to `z1`, its texture
   * running along it once every `every` metres the way on (-z): the run walls' chevrons.
   */
  strip(key: string, x: number, y0: number, y1: number, z0: number, z1: number, facing: number, every = 1.6) {
    const u1 = (z0 - z1) / every
    const p = [x, y0, z0, x, y0, z1, x, y1, z1, x, y0, z0, x, y1, z1, x, y1, z0]
    const uv = [0, 0, u1, 0, u1, 1, 0, 0, u1, 1, 0, 1]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [facing, 0, 0]).flat(), 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    if (this.frame) g.applyMatrix4(this.frame)
    const list = this.parts.get(key) ?? []
    this.parts.set(key, list)
    list.push(g)
  }

  finish(): Map<string, THREE.BufferGeometry> {
    const out = new Map<string, THREE.BufferGeometry>()
    for (const [key, list] of this.parts) {
      const merged = mergeGeometries(list, false)
      for (const g of list) g.dispose()
      if (merged) out.set(key, merged)
    }
    this.parts.clear()
    return out
  }
}
