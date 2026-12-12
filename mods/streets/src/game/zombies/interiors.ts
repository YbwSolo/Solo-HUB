import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Draft, type Point } from '../../render/ink'

/**
 * Insides of buildings. Every room of a district is drawn into one `Interiors`: its pieces are merged into one
 * mesh a colour (solid ones you bump into, flat ones you do not), its glowing things into one mesh a colour too,
 * and its ink into one Draft, so twenty shops cost a couple of dozen draws and not thousands.
 *
 * A room is laid out in its own metres: `u` across its front, left to right as you face it from the street, and
 * `v` from the inside of the front wall back into the building. Everything here is made up: no shop, brand or
 * place in it is a real one.
 */

const basic = (color: number, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...extra })
export const MAT = {
  wall: basic(0x8f8471), wallTile: basic(0xc9c6bc), wallDark: basic(0x3c3a40), wallGreen: basic(0x2f5244), wallRed: basic(0x7a2a26), wallBlue: basic(0x34465e),
  ceiling: basic(0x5d5a55), lino: basic(0x6a645a), tileA: basic(0xd8d4ca), tileB: basic(0x2a2a2e), tileRed: basic(0xa8282a), carpet: basic(0x5a2430), boards: basic(0x5d4030),
  wood: basic(0x7c5534), woodDark: basic(0x46301f), steel: basic(0x9ba1a8), black: basic(0x1c1c20), white: basic(0xe4e2dc), red: basic(0xb8282a), cream: basic(0xd8c8a2),
  felt: basic(0x1d6a3c), leather: basic(0x5a1e1e), plastic: basic(0x3d6fa8), chrome: basic(0xc5c9ce), crate: basic(0x8a6a3e),
  goods: [0xd94a3a, 0xe7b23a, 0x3f8fd4, 0x4fae5c, 0xe8e2d0, 0x9b4fc4, 0xf07c2e, 0x2d2d33].map(color => basic(color)),
  produce: [0x5fae3a, 0xd8402a, 0xf0a020, 0xe8d040, 0x7a3a8a, 0x9ac040].map(color => basic(color)),
  glass: basic(0x9fcfe0, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
}
export const GLOW = {
  strip: basic(0xfff6e0), warm: basic(0xffd08a), fridge: basic(0xe6f4ff), menu: basic(0xffe7a8), screen: basic(0x6fb6ff), screenGreen: basic(0x5fe08a),
  mirror: basic(0xb9d6e2), neonRed: basic(0xff4a5e), neonBlue: basic(0x58c8ff), cross: basic(0x3ee07a), lamp: basic(0xffe2a0), amber: basic(0xffa84a),
  bottle: [0xffc46a, 0x7ad0a0, 0xd06a4a, 0xe8e0c0, 0x8ab0ff].map(color => basic(color)),
}

const unit = new THREE.BoxGeometry(1, 1, 1), plane = new THREE.PlaneGeometry(1, 1), round = new THREE.CircleGeometry(0.5, 20), tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 16)
const placed = new THREE.Object3D()

/** Where something can be done in a room (a counter, a chair, a regular at the bar), by the room's title: world metres. Filled as rooms are built. */
export type ServicePoint = { title: string; kind: RoomKind | 'corner' | 'lobby'; at: [number, number, number] }
export const SERVICE_POINTS = new Map<string, ServicePoint>()
function serve(room: Room, title: string, kind: ServicePoint['kind'], u: number, y: number, v: number) {
  const at: [number, number, number] = [room.k.x + room.x(u), y, room.k.z + room.z(v)]
  SERVICE_POINTS.set(`${title}@${at[0].toFixed(1)},${at[2].toFixed(1)}`, { title, kind, at })
}

/** The floor of every named room (world metres), for the screen to say where you are when you walk in. */
export type RoomArea = { title: string; place: string; minX: number; maxX: number; minZ: number; maxZ: number }
export const ROOM_AREAS = new Map<string, RoomArea>()

export class Interiors {
  readonly ink: Draft
  private solid = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private loose = new Map<THREE.Material, THREE.BufferGeometry[]>()

  /** `x`, `z`: the world point every room's coordinates are measured from (a district's own origin). */
  constructor(readonly name: string, readonly x: number, readonly z: number) {
    this.ink = new Draft(`${name} · ink`, x, z)
  }

  private put(list: Map<THREE.Material, THREE.BufferGeometry[]>, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, turnX = 0, turnY = 0) {
    placed.position.set(this.x + x, y, this.z + z); placed.rotation.set(turnX, turnY, 0, 'YXZ'); placed.scale.set(sx, sy, sz); placed.updateMatrix()
    const bucket = list.get(material) ?? []
    list.set(material, bucket)
    bucket.push(geometry.clone().applyMatrix4(placed.matrix))
  }
  /** A box in district metres, by its centre and size. Solid: players and people bump into it. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, solid = true, outline = true) {
    this.put(solid ? this.solid : this.loose, unit, material, x, y, z, w, h, d)
    if (outline) this.edges(x, y, z, w, h, d)
  }
  /** A flat face: on the floor (`facing` 'up'), or upright facing +x, -x, +z or -z. Never solid. */
  face(x: number, y: number, z: number, w: number, h: number, material: THREE.Material, facing: 'up' | 'x' | '-x' | 'z' | '-z') {
    const turn = { up: [-Math.PI / 2, 0], x: [0, Math.PI / 2], '-x': [0, -Math.PI / 2], z: [0, 0], '-z': [0, Math.PI] }[facing]
    this.put(this.loose, plane, material, x, y, z, w, h, 1, turn[0], turn[1])
  }
  disc(x: number, y: number, z: number, r: number, material: THREE.Material, facing: 'up' | 'x' | '-x' | 'z' | '-z') {
    const turn = { up: [-Math.PI / 2, 0], x: [0, Math.PI / 2], '-x': [0, -Math.PI / 2], z: [0, 0], '-z': [0, Math.PI] }[facing]
    this.put(this.loose, round, material, x, y, z, r * 2, r * 2, 1, turn[0], turn[1])
  }
  post(x: number, y: number, z: number, r: number, h: number, material: THREE.Material, solid = true) {
    this.put(solid ? this.solid : this.loose, tube, material, x, y, z, r * 2, h, r * 2)
  }
  /** The ink round a box: the drawing's own outline, so the rooms belong to the same world as the street. */
  edges(x: number, y: number, z: number, w: number, h: number, d: number) {
    const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2]
    const p = (px: number, py: number, pz: number): Point => [px, py, pz]
    this.ink.line([p(a, e, f), p(b, e, f), p(b, e, g), p(a, e, g)], 'mesh', true)
    if (h > 0.25) for (const [px, pz] of [[a, f], [b, f], [b, g], [a, g]]) this.ink.line([p(px, c, pz), p(px, e, pz)], 'mesh')
  }
  line(points: Point[], close = false) { this.ink.line(points, 'mesh', close) }

  finish() {
    const root = new THREE.Group()
    root.name = this.name
    for (const [list, solid] of [[this.solid, true], [this.loose, false]] as const) {
      for (const [material, geometries] of list) {
        const merged = mergeGeometries(geometries, false)
        for (const geometry of geometries) geometry.dispose()
        if (!merged) continue
        const mesh = new THREE.Mesh(merged, material)
        mesh.name = `${this.name} · ${solid ? 'solid' : 'flat'}`
        mesh.matrixAutoUpdate = false
        if (!solid) mesh.userData.noCollision = true
        // You see through glass: it stops you, not your eyes.
        if (material === MAT.glass) { mesh.userData.blocksSight = false; mesh.renderOrder = 2 }
        root.add(mesh)
      }
      list.clear()
    }
    root.add(this.ink.finish())
    return root
  }
}

/** One room: `u` across from the left of its front, `v` back from the inside of its front wall. */
export class Room {
  constructor(readonly k: Interiors, readonly x0: number, readonly zFront: number, readonly W: number, readonly D: number, readonly H: number,
    /** The door, across the front (u from, u to). */ readonly door: readonly [number, number], readonly seed: number) {}
  x(u: number) { return this.x0 + u }
  /** Give the room its name on the screen: its title, and the place it is in. */
  name(title: string, place: string) {
    const a = this.k.x + this.x(0), b = this.k.x + this.x(this.W), c = this.k.z + this.z(0), d = this.k.z + this.z(this.D)
    ROOM_AREAS.set(`${title}@${a.toFixed(1)}`, { title, place, minX: Math.min(a, b), maxX: Math.max(a, b), minZ: Math.min(c, d), maxZ: Math.max(c, d) })
    return this
  }
  z(v: number) { return this.zFront - v }
  /** A box by its room-space corner ranges. */
  box(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, material: THREE.Material, solid = true, outline = true) {
    this.k.box(this.x((u0 + u1) / 2), (y0 + y1) / 2, this.z((v0 + v1) / 2), Math.abs(u1 - u0), Math.abs(y1 - y0), Math.abs(v1 - v0), material, solid, outline)
  }
  /** A face on the back wall (looking out to the street), the left wall or the right wall, by room-space ranges. */
  back(u0: number, u1: number, y0: number, y1: number, material: THREE.Material, off = 0.02) { this.k.face(this.x((u0 + u1) / 2), (y0 + y1) / 2, this.z(this.D - off), u1 - u0, y1 - y0, material, 'z') }
  left(v0: number, v1: number, y0: number, y1: number, material: THREE.Material, off = 0.02) { this.k.face(this.x(off), (y0 + y1) / 2, this.z((v0 + v1) / 2), v1 - v0, y1 - y0, material, 'x') }
  right(v0: number, v1: number, y0: number, y1: number, material: THREE.Material, off = 0.02) { this.k.face(this.x(this.W - off), (y0 + y1) / 2, this.z((v0 + v1) / 2), v1 - v0, y1 - y0, material, '-x') }
  floor(u0: number, u1: number, v0: number, v1: number, material: THREE.Material, y = 0.012) { this.k.face(this.x((u0 + u1) / 2), y, this.z((v0 + v1) / 2), u1 - u0, v1 - v0, material, 'up') }
  /** A pseudo-random number in [0, 1), the same every time for this room. */
  rand(i: number) { const s = Math.sin((this.seed + 1) * 12.9898 + i * 78.233) * 43758.5453; return s - Math.floor(s) }
  pick<T>(list: readonly T[], i: number) { return list[Math.floor(this.rand(i) * list.length)] }

  /** The shell: walls left, right and back, the ceiling, the floor, a strip light or two. The front is the street's. */
  shell(wall: THREE.Material, floor: THREE.Material | [THREE.Material, THREE.Material], vFront = 0) {
    const { W, D, H } = this, t = 0.15
    this.box(0, t, 0, H, vFront, D, wall, true, false)
    this.box(W - t, W, 0, H, vFront, D, wall, true, false)
    this.box(0, W, 0, H, D - t, D, wall, true, false)
    this.box(0, W, H, H + 0.15, vFront, D, MAT.ceiling, true, false)
    this.k.line([[this.x(t), H, this.z(D - t)], [this.x(W - t), H, this.z(D - t)]]); this.k.line([[this.x(t), 0.02, this.z(D - t)], [this.x(W - t), 0.02, this.z(D - t)]])
    for (const u of [t, W - t]) this.k.line([[this.x(u), 0.02, this.z(D - t)], [this.x(u), H, this.z(D - t)]])
    if (Array.isArray(floor)) this.checker(floor[0], floor[1], 0.6, vFront)
    else this.floor(t, W - t, vFront, D - t, floor)
    const lights = Math.max(1, Math.round(D / 3.2))
    for (let i = 0; i < lights; i++) this.box(W / 2 - 0.9, W / 2 + 0.9, H - 0.06, H - 0.01, vFront + (i + 0.5) * (D - vFront) / lights - 0.12, vFront + (i + 0.5) * (D - vFront) / lights + 0.12, GLOW.strip, false, false)
  }
  checker(a: THREE.Material, b: THREE.Material, size: number, vFront = 0) {
    const { W, D } = this
    this.floor(0.15, W - 0.15, vFront, D - 0.15, a, 0.011)
    for (let u = 0.15, i = 0; u < W - 0.15; u += size, i++) for (let v = vFront, j = 0; v < D - 0.15; v += size, j++)
      if ((i + j) % 2) this.floor(u, Math.min(u + size, W - 0.15), v, Math.min(v + size, D - 0.15), b, 0.013)
  }

  // ---------------------------------------------------------------- the pieces rooms are furnished with

  /** Shelving against a wall or free-standing: uprights, boards, and rows of goods in their colours. */
  shelves(u0: number, u1: number, v0: number, v1: number, h: number, levels: number, frame: THREE.Material = MAT.steel, goods: readonly THREE.Material[] = MAT.goods, salt = 0) {
    this.box(u0, u1, 0, 0.12, v0, v1, frame)
    this.box(u0, u1, h - 0.04, h, v0, v1, frame, true, false)
    const alongU = u1 - u0 > v1 - v0
    for (const end of alongU ? [u0, u1 - 0.05] : [v0, v1 - 0.05]) {
      if (alongU) this.box(end, end + 0.05, 0, h, v0, v1, frame, true, false); else this.box(u0, u1, 0, h, end, end + 0.05, frame, true, false)
    }
    for (let i = 0; i < levels; i++) {
      const y = 0.18 + i * (h - 0.3) / levels
      this.box(u0, u1, y, y + 0.03, v0, v1, frame, true, false)
      const length = alongU ? u1 - u0 : v1 - v0, pieces = Math.max(2, Math.round(length / 0.45))
      for (let p = 0; p < pieces; p++) {
        const a = p / pieces * length + 0.03, b = (p + 1) / pieces * length - 0.03, tall = 0.16 + this.rand(salt + i * 31 + p) * 0.16
        const material = goods[Math.floor(this.rand(salt + i * 17 + p * 3 + 5) * goods.length)]
        if (alongU) this.box(u0 + a, u0 + b, y + 0.03, y + 0.03 + tall, v0 + 0.04, v1 - 0.04, material, true, false)
        else this.box(u0 + 0.04, u1 - 0.04, y + 0.03, y + 0.03 + tall, v0 + a, v0 + b, material, true, false)
      }
    }
  }
  /** A counter with its top, and a till on it. */
  counter(u0: number, u1: number, v0: number, v1: number, front: THREE.Material = MAT.wood, top: THREE.Material = MAT.woodDark, h = 1.0, till = true) {
    this.box(u0, u1, 0, h - 0.05, v0, v1, front)
    this.box(u0 - 0.03, u1 + 0.03, h - 0.05, h, v0 - 0.03, v1 + 0.03, top, true, false)
    if (till) { const u = u0 + Math.min(0.8, (u1 - u0) / 3); this.box(u - 0.2, u + 0.2, h, h + 0.18, (v0 + v1) / 2 - 0.15, (v0 + v1) / 2 + 0.15, MAT.black); this.box(u - 0.16, u + 0.16, h + 0.2, h + 0.42, (v0 + v1) / 2 + 0.05, (v0 + v1) / 2 + 0.08, GLOW.screen, false, false) }
  }
  /** Drinks fridges against the left wall: their glow, and the bottles behind the glass. */
  fridges(v0: number, v1: number, onRight = false) {
    const u0 = onRight ? this.W - 0.85 : 0.15, u1 = onRight ? this.W - 0.15 : 0.85, faceU = onRight ? u0 : u1
    this.box(u0, u1, 0, 2.1, v0, v1, MAT.white)
    const doors = Math.max(1, Math.round((v1 - v0) / 0.9))
    for (let i = 0; i < doors; i++) {
      const a = v0 + i * (v1 - v0) / doors + 0.06, b = v0 + (i + 1) * (v1 - v0) / doors - 0.06
      this.k.face(this.x(faceU + (onRight ? -0.012 : 0.012)), 1.1, this.z((a + b) / 2), b - a, 1.8, GLOW.fridge, onRight ? '-x' : 'x')
      for (let s = 0; s < 4; s++) for (let n = 0; n < 4; n++) {
        const v = a + (n + 0.5) * (b - a) / 4, y = 0.35 + s * 0.42
        const material = GLOW.bottle[Math.floor(this.rand(i * 23 + s * 7 + n) * GLOW.bottle.length)]
        this.k.face(this.x(faceU + (onRight ? -0.02 : 0.02)), y + 0.12, this.z(v), 0.1, 0.24, material, onRight ? '-x' : 'x')
      }
      this.k.line([[this.x(faceU), 0.2, this.z(a)], [this.x(faceU), 2.0, this.z(a)], [this.x(faceU), 2.0, this.z(b)], [this.x(faceU), 0.2, this.z(b)]], true)
    }
  }
  table(u: number, v: number, w = 0.8, d = 0.8, top: THREE.Material = MAT.wood, h = 0.74, chairs = 2, seat: THREE.Material = MAT.plastic) {
    this.box(u - w / 2, u + w / 2, h - 0.04, h, v - d / 2, v + d / 2, top)
    this.box(u - 0.04, u + 0.04, 0, h - 0.04, v - 0.04, v + 0.04, MAT.black, true, false)
    const at = chairs === 4 ? [[0, -1], [0, 1], [-1, 0], [1, 0]] : chairs === 2 ? [[-1, 0], [1, 0]] : []
    for (const [du, dv] of at) this.chair(u + du * (w / 2 + 0.32), v + dv * (d / 2 + 0.32), seat, du ? (du < 0 ? 'u+' : 'u-') : (dv < 0 ? 'v+' : 'v-'))
  }
  /** A chair facing the way given (towards larger or smaller u or v). */
  chair(u: number, v: number, seat: THREE.Material = MAT.plastic, facing: 'u+' | 'u-' | 'v+' | 'v-' = 'v-') {
    this.box(u - 0.22, u + 0.22, 0.42, 0.47, v - 0.22, v + 0.22, seat)
    for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(u + du * 0.18 - 0.02, u + du * 0.18 + 0.02, 0, 0.42, v + dv * 0.18 - 0.02, v + dv * 0.18 + 0.02, MAT.black, false, false)
    const back = { 'u+': [-0.22, -0.18, -0.22, 0.22], 'u-': [0.18, 0.22, -0.22, 0.22], 'v+': [-0.22, 0.22, -0.22, -0.18], 'v-': [-0.22, 0.22, 0.18, 0.22] }[facing]
    this.box(u + back[0], u + back[1], 0.47, 0.95, v + back[2], v + back[3], seat, false)
  }
  stool(u: number, v: number, h = 0.75, seat: THREE.Material = MAT.leather) {
    this.k.post(this.x(u), h / 2, this.z(v), 0.03, h, MAT.chrome, false)
    this.k.post(this.x(u), h, this.z(v), 0.19, 0.08, seat)
  }
  bench(u0: number, u1: number, v0: number, v1: number, seat: THREE.Material = MAT.leather) {
    this.box(u0, u1, 0, 0.45, v0, v1, seat)
  }
  /** A board on the back wall, lit, with lines of writing you cannot quite read from the door. */
  board(u0: number, u1: number, y0: number, y1: number, material: THREE.Material = GLOW.menu, lines = 4) {
    this.back(u0, u1, y0, y1, material)
    const z = this.z(this.D - 0.03)
    for (let i = 0; i < lines; i++) {
      const y = y1 - (i + 1) * (y1 - y0) / (lines + 1), long = 0.5 + this.rand(i + 40) * 0.4
      this.k.line([[this.x(u0 + 0.15), y, z], [this.x(u0 + 0.15 + (u1 - u0 - 0.3) * long), y, z]])
    }
  }
}

export type RoomKind = 'shop' | 'chicken' | 'barber' | 'laundry' | 'cafe' | 'bookies' | 'snooker' | 'pub' | 'pharmacy' | 'phones' | 'cabs' | 'nails' | 'greengrocer' | 'gym' | 'shopfront'

/** What a shop is, from the name over its door. */
export function roomKind(title: string): RoomKind {
  const t = title.toUpperCase()
  if (/CHICKEN|FRY/.test(t)) return 'chicken'
  if (/BARBER|TRIM/.test(t)) return 'barber'
  if (/LAUNDER/.test(t)) return 'laundry'
  if (/CAFF|CAFE|PIZZA|TAKEAWAY|GRILL/.test(t)) return 'cafe'
  if (/BOOKIE/.test(t)) return 'bookies'
  if (/SNOOKER/.test(t)) return 'snooker'
  if (/LOCK KEEPER|ANCHOR|ARMS|TAVERN/.test(t)) return 'pub'
  if (/PHARMACY|CHEMIST/.test(t)) return 'pharmacy'
  if (/PHONE|MOBILE/.test(t)) return 'phones'
  if (/MINICAB|CABS/.test(t)) return 'cabs'
  if (/NAILS/.test(t)) return 'nails'
  if (/FRUIT|VEG|FLOWERS/.test(t)) return 'greengrocer'
  if (/GYM/.test(t)) return 'gym'
  if (/LICENCE|POUND|NEWS|OFFIE|MINI MARKET|LOCAL/.test(t)) return 'shop'
  return 'shopfront'
}

/**
 * Furnish a room as what it is. The way in from the door (`room.door`) to the middle stays clear, and the
 * window side (low u) is where customers sit or browse, the back is where the staff are.
 */
export function furnish(room: Room, kind: RoomKind, title = kind as string) {
  const { W, D } = room, [d0, d1] = room.door
  const point = ({ shop: [(4.6 + W - 0.3) / 2, 1.15, D - 2.55], chicken: [W / 2, 1.2, D - 2.85], cafe: [W / 2 + 1, 1.2, D - 2.35], pharmacy: [(4.2 + W - 0.3) / 2, 1.15, D - 2.15],
    phones: [W / 2, 1.15, D - 2.75], cabs: [W / 2, 1.15, D - 2.95], barber: [1.45, 1.0, 2.0], pub: [W / 2 + 0.5, 1.15, D - 2.45], laundry: [0.95, 1.0, 2.0], greengrocer: [W - 1.45, 1.1, 2.6], snooker: [W - 0.9, 1.1, 2.5] } as Partial<Record<RoomKind, [number, number, number]>>)[kind]
  if (point) serve(room, title, kind, point[0], point[1], point[2])
  switch (kind) {
    case 'shop': {
      room.shell(MAT.wallTile, MAT.lino)
      room.fridges(1.2, D - 0.5)
      room.shelves(2.0, 2.6, 1.6, D - 2.7, 1.6, 4, MAT.steel, MAT.goods, 1)
      room.shelves(3.3, 3.9, 1.6, D - 2.7, 1.6, 4, MAT.steel, MAT.goods, 2)
      room.counter(4.6, W - 0.3, D - 2.4, D - 1.8, MAT.wood, MAT.woodDark)
      // The gantry behind the till: shutters, and the scratchcards.
      room.box(4.6, W - 0.3, 1.1, 2.4, D - 0.45, D - 0.15, MAT.wallDark)
      for (let y = 1.25; y < 2.35; y += 0.18) room.k.line([[room.x(4.65), y, room.z(D - 0.46)], [room.x(W - 0.35), y, room.z(D - 0.46)]])
      room.back(4.7, 5.8, 1.15, 1.5, GLOW.neonBlue)
      room.shelves(0.9, 1.5, 0.3, 0.75, 1.1, 2, MAT.wood, MAT.goods, 3)
      break
    }
    case 'chicken': {
      room.shell(MAT.wallTile, [MAT.tileRed, MAT.tileA])
      room.counter(0.9, W - 0.3, D - 2.7, D - 2.1, MAT.red, MAT.white, 1.05)
      room.box(1.4, 3.6, 1.05, 1.6, D - 2.65, D - 2.15, GLOW.amber, false)
      room.box(1.35, 3.65, 1.6, 1.64, D - 2.68, D - 2.12, MAT.chrome, false)
      for (const u of [1.2, 2.6, 4.0]) room.box(u, u + 1.0, 0, 0.95, D - 0.85, D - 0.15, MAT.steel)
      room.box(5.3, W - 0.3, 0, 1.9, D - 0.75, D - 0.15, MAT.steel)
      room.board(0.6, W / 2 - 0.1, 1.85, 2.45, GLOW.menu, 5); room.board(W / 2 + 0.1, W - 0.6, 1.85, 2.45, GLOW.menu, 5)
      room.bench(0.15, 0.6, 0.6, 3.2, MAT.red)
      room.table(1.15, 1.2, 0.7, 0.6, MAT.white, 0.74, 0); room.table(1.15, 2.6, 0.7, 0.6, MAT.white, 0.74, 0)
      room.stool(1.95, 1.2, 0.48, MAT.red); room.stool(1.95, 2.6, 0.48, MAT.red)
      room.back(0.4, 1.0, 2.55, 2.75, GLOW.neonRed)
      break
    }
    case 'barber': {
      room.shell(MAT.wallDark, [MAT.tileA, MAT.tileB])
      for (let i = 0; i < 3; i++) {
        const v = 2.0 + i * 1.6
        room.box(0.15, 0.6, 0.75, 0.85, v - 0.6, v + 0.6, MAT.wood)
        room.left(v - 0.55, v + 0.55, 1.05, 2.15, GLOW.mirror, 0.17)
        room.k.line([[room.x(0.17), 1.05, room.z(v - 0.55)], [room.x(0.17), 2.15, room.z(v - 0.55)], [room.x(0.17), 2.15, room.z(v + 0.55)], [room.x(0.17), 1.05, room.z(v + 0.55)]], true)
        room.k.post(room.x(1.45), 0.22, room.z(v), 0.24, 0.44, MAT.chrome)
        room.box(1.2, 1.75, 0.44, 0.62, v - 0.28, v + 0.28, MAT.red)
        room.box(1.72, 1.85, 0.62, 1.3, v - 0.28, v + 0.28, MAT.red, false)
        for (let n = 0; n < 4; n++) room.box(0.2 + n * 0.09, 0.26 + n * 0.09, 0.85, 1.0 + room.rand(i * 9 + n) * 0.12, v + 0.3, v + 0.36, MAT.goods[(i + n) % MAT.goods.length], false, false)
      }
      for (const v of [1.0, 2.0, 3.0]) room.chair(W - 0.5, v, MAT.leather, 'u-')
      room.box(W - 0.6, W - 0.15, 0.5, 0.56, 3.6, 4.6, MAT.wood); room.box(W - 0.55, W - 0.2, 0.56, 0.62, 3.7, 4.0, MAT.goods[2], false, false)
      room.board(2.6, 4.6, 1.5, 2.2, GLOW.screen, 0)
      room.back(5.0, 5.8, 2.3, 2.6, GLOW.neonBlue)
      break
    }
    case 'laundry': {
      room.shell(MAT.wallBlue, MAT.lino)
      for (let v = 1.2; v + 0.7 <= D - 0.3; v += 0.75) {
        room.box(0.15, 0.85, 0, 0.9, v, v + 0.7, MAT.white)
        room.k.disc(room.x(0.86), 0.48, room.z(v + 0.35), 0.22, MAT.black, 'x')
        room.box(0.15, 0.85, 0.9, 1.8, v, v + 0.7, MAT.white)
        room.k.disc(room.x(0.86), 1.35, room.z(v + 0.35), 0.24, GLOW.fridge, 'x')
      }
      for (let u = 1.2; u + 0.7 <= W - 0.8; u += 0.75) { room.box(u, u + 0.7, 0, 0.9, D - 0.85, D - 0.15, MAT.white); room.k.disc(room.x(u + 0.35), 0.48, room.z(D - 0.84), 0.22, MAT.black, 'z') }
      room.box(2.8, 4.4, 0, 0.9, 2.4, 3.2, MAT.wood)
      room.bench(W - 0.6, W - 0.15, 0.8, 3.6, MAT.plastic)
      room.box(W - 0.6, W - 0.15, 1.0, 1.06, 4.0, 5.0, MAT.wood)
      break
    }
    case 'cafe': {
      room.shell(MAT.cream, [MAT.tileA, MAT.tileRed])
      room.counter(2.2, W - 0.3, D - 2.2, D - 1.6, MAT.wood, MAT.white, 1.05)
      room.box(2.6, 4.2, 1.05, 1.55, D - 2.15, D - 1.65, GLOW.warm, false)
      room.box(5.0, 5.7, 1.05, 1.55, D - 2.0, D - 1.7, MAT.chrome)
      room.box(2.2, W - 0.3, 0, 0.92, D - 0.75, D - 0.15, MAT.steel)
      room.board(2.4, W - 0.5, 1.75, 2.45, GLOW.menu, 6)
      room.table(1.0, 1.1, 0.75, 0.75, MAT.white, 0.74, 2, MAT.red)
      room.table(1.0, 2.8, 0.75, 0.75, MAT.white, 0.74, 2, MAT.red)
      room.table(3.0, 1.1, 0.75, 0.75, MAT.white, 0.74, 2, MAT.red)
      room.box(0.15, 0.55, 0.9, 0.95, 0.4, D - 2.5, MAT.wood)
      break
    }
    case 'bookies': {
      room.shell(MAT.wallGreen, MAT.carpet)
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) room.back(0.6 + i * 1.3, 1.75 + i * 1.3, 1.25 + j * 0.75, 1.9 + j * 0.75, (i + j) % 3 ? GLOW.screen : GLOW.screenGreen)
      room.box(0.15, 0.55, 0.95, 1.0, 1.0, D - 1.0, MAT.wood)
      for (const v of [1.5, 2.6, 3.7, 4.8]) if (v < D - 1) room.stool(0.85, v, 0.7)
      room.box(0.15, 0.45, 1.3, 1.9, 1.2, 2.6, GLOW.screenGreen, false, false)
      room.counter(W - 1.6, W - 0.3, 2.4, D - 1.3, MAT.wood, MAT.woodDark, 1.05)
      room.box(W - 1.6, W - 1.55, 1.05, 2.2, 2.4, D - 1.3, MAT.glass)
      room.box(2.6, 3.0, 0, 1.05, 2.6, 3.0, MAT.wood); room.box(2.55, 3.05, 1.05, 1.1, 2.55, 3.05, MAT.white, true, false)
      break
    }
    case 'snooker': {
      room.shell(MAT.wallRed, MAT.carpet)
      const u = W / 2 - 0.4, v = D / 2 + 0.2
      room.box(u - 0.95, u + 0.95, 0, 0.78, v - 1.85, v + 1.85, MAT.woodDark)
      room.box(u - 0.85, u + 0.85, 0.78, 0.82, v - 1.75, v + 1.75, MAT.felt, true, false)
      for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) room.k.disc(room.x(u + du * 0.82), 0.825, room.z(v + dv * 1.72), 0.05, MAT.black, 'up')
      for (let i = 0; i < 7; i++) room.k.disc(room.x(u - 0.3 + room.rand(i) * 0.6), 0.84, room.z(v - 1 + room.rand(i + 9) * 1.6), 0.03, i ? MAT.red : MAT.white, 'up')
      room.box(u - 0.7, u + 0.7, 2.0, 2.12, v - 1.2, v + 1.2, MAT.felt, false)
      room.box(u - 0.6, u + 0.6, 1.98, 2.0, v - 1.1, v + 1.1, GLOW.lamp, false, false)
      room.box(W - 0.3, W - 0.15, 0.6, 1.8, 2.0, 3.0, MAT.wood); for (let n = 0; n < 6; n++) room.box(W - 0.32, W - 0.29, 0.2, 1.75, 2.05 + n * 0.17, 2.08 + n * 0.17, MAT.cream, false, false)
      room.bench(0.15, 0.6, 1.0, D - 1.0, MAT.leather)
      room.board(4.6, 6.4, 1.5, 2.1, MAT.black, 3)
      break
    }
    case 'pub': {
      room.shell(MAT.wallRed, MAT.boards)
      room.counter(1.6, W - 0.3, D - 2.3, D - 1.6, MAT.woodDark, MAT.wood, 1.05, false)
      for (const u of [2.4, 3.6, 4.8]) { room.box(u - 0.05, u + 0.05, 1.05, 1.5, D - 2.0, D - 1.9, MAT.chrome, false); room.box(u - 0.08, u + 0.08, 1.4, 1.48, D - 2.02, D - 1.88, MAT.black, false, false) }
      room.box(1.6, W - 0.3, 0, 0.9, D - 0.65, D - 0.15, MAT.woodDark)
      for (let row = 0; row < 3; row++) {
        room.box(1.6, W - 0.3, 1.2 + row * 0.42, 1.23 + row * 0.42, D - 0.4, D - 0.15, MAT.wood, true, false)
        for (let b = 0; b < 12; b++) room.back(1.75 + b * (W - 2.1) / 12, 1.85 + b * (W - 2.1) / 12, 1.24 + row * 0.42, 1.52 + row * 0.42, GLOW.bottle[(b + row * 2) % GLOW.bottle.length], 0.28)
      }
      for (const u of [2.2, 3.4, 4.6, 5.8]) if (u < W - 0.6) room.stool(u, D - 2.75, 0.75)
      room.table(1.2, 1.2, 0.8, 0.8, MAT.woodDark, 0.74, 2, MAT.leather)
      room.table(3.4, 1.3, 0.8, 0.8, MAT.woodDark, 0.74, 2, MAT.leather)
      room.bench(0.15, 0.6, 2.0, D - 2.6, MAT.leather)
      room.k.disc(room.x(0.17), 1.75, room.z(D - 2.0), 0.23, MAT.cream, 'x')
      room.k.disc(room.x(0.18), 1.75, room.z(D - 2.0), 0.15, MAT.black, 'x')
      room.box(W - 0.75, W - 0.15, 0, 1.7, 0.6, 1.3, MAT.black)
      room.k.face(room.x(W - 0.76), 1.15, room.z(0.95), 0.6, 0.7, GLOW.neonBlue, '-x')
      break
    }
    case 'pharmacy': {
      room.shell(MAT.white, MAT.tileA)
      room.shelves(0.15, 0.6, 1.0, D - 0.6, 1.9, 5, MAT.white, [MAT.white, MAT.goods[2], MAT.goods[3], MAT.goods[4], MAT.goods[0]], 7)
      room.shelves(2.6, 3.2, 1.6, D - 2.6, 1.4, 3, MAT.white, [MAT.white, MAT.goods[2], MAT.goods[3], MAT.goods[4]], 8)
      room.counter(4.2, W - 0.3, D - 2.0, D - 1.4, MAT.white, MAT.cream)
      room.shelves(4.2, W - 0.3, D - 0.6, D - 0.15, 2.1, 5, MAT.white, [MAT.white, MAT.goods[2], MAT.goods[4]], 9)
      room.back(1.0, 1.5, 2.1, 2.6, GLOW.cross)
      break
    }
    case 'phones': {
      room.shell(MAT.white, MAT.tileB)
      room.counter(1.6, W - 0.6, D - 2.6, D - 2.0, MAT.glass, MAT.chrome, 1.0, true)
      room.box(1.7, W - 0.7, 0.3, 0.9, D - 2.55, D - 2.05, GLOW.fridge, false, false)
      for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) room.back(0.6 + i * 0.72, 1.12 + i * 0.72, 1.0 + j * 0.38, 1.3 + j * 0.38, MAT.goods[Math.floor(room.rand(i * 5 + j) * MAT.goods.length)])
      for (const v of [1.0, 1.7]) room.stool(1.0, v, 0.65, MAT.black)
      room.box(W - 0.6, W - 0.15, 0.9, 0.95, 1.0, 3.0, MAT.wood)
      room.back(5.6, 6.6, 2.3, 2.6, GLOW.neonBlue)
      break
    }
    case 'cabs': {
      room.shell(MAT.cream, MAT.lino)
      room.box(0.15, W - 0.15, 0, 1.0, D - 2.8, D - 2.5, MAT.wood)
      room.box(0.15, W - 0.15, 1.0, 2.2, D - 2.66, D - 2.64, MAT.glass)
      room.box(3.4, 4.0, 1.0, 1.25, D - 2.9, D - 2.4, MAT.wood, true, false)
      room.table(4.2, D - 1.6, 1.6, 0.7, MAT.wood, 0.74, 0); room.box(3.8, 4.1, 0.74, 0.92, D - 1.7, D - 1.5, MAT.black)
      room.chair(4.2, D - 0.95, MAT.black, 'v-')
      for (const u of [1.0, 1.7, 2.4]) room.chair(u, 0.9, MAT.plastic, 'v+')
      room.board(0.8, 2.6, 1.5, 2.1, GLOW.screen, 3)
      room.box(0.15, 0.3, 1.2, 1.9, 2.0, 2.4, MAT.goods[0], false)
      break
    }
    case 'nails': {
      room.shell(MAT.white, [MAT.tileA, MAT.wallTile])
      for (const v of [1.8, 3.4]) {
        room.table(1.7, v, 1.2, 0.5, MAT.white, 0.74, 0)
        room.chair(1.7, v - 0.7, MAT.black, 'v+'); room.chair(1.7, v + 0.7, MAT.cream, 'v-')
        room.box(1.25, 1.45, 0.74, 0.9, v - 0.15, v + 0.15, GLOW.lamp, false, false)
      }
      room.shelves(W - 0.55, W - 0.15, 1.0, D - 1.0, 1.9, 6, MAT.white, [MAT.goods[0], MAT.goods[5], MAT.goods[6], MAT.goods[1]], 4)
      room.bench(4.0, 5.6, D - 0.6, D - 0.15, MAT.plastic)
      room.back(0.6, 1.4, 2.25, 2.6, GLOW.neonRed)
      break
    }
    case 'greengrocer': {
      room.shell(MAT.cream, MAT.lino)
      for (let v = 0.9; v + 0.6 <= D - 0.5; v += 0.65) {
        room.box(0.15, 1.0, 0, 0.6 + (v - 0.9) * 0.05, v, v + 0.6, MAT.crate)
        room.box(0.2, 0.95, 0.6 + (v - 0.9) * 0.05, 0.72 + (v - 0.9) * 0.05, v + 0.04, v + 0.56, MAT.produce[Math.floor(room.rand(v * 10) * MAT.produce.length)], true, false)
      }
      for (let u = 2.0; u + 0.6 <= W - 1.4; u += 0.65) {
        room.box(u, u + 0.6, 0, 0.7, D - 0.75, D - 0.15, MAT.crate)
        room.box(u + 0.04, u + 0.56, 0.7, 0.82, D - 0.71, D - 0.19, MAT.produce[Math.floor(room.rand(u * 7 + 3) * MAT.produce.length)], true, false)
      }
      room.counter(W - 1.3, W - 0.3, 1.8, 3.4, MAT.wood, MAT.woodDark)
      room.box(W - 1.25, W - 0.95, 1.0, 1.25, 2.6, 2.9, MAT.steel)
      break
    }
    case 'gym': {
      room.shell(MAT.wallDark, MAT.tileB)
      for (const v of [1.5, 3.5]) { room.box(1.0, 2.2, 0, 1.0, v - 0.4, v + 0.4, MAT.black); room.box(1.0, 2.2, 1.0, 1.05, v - 0.4, v + 0.4, MAT.red, false) }
      room.box(3.4, 4.6, 0, 0.45, 1.2, 1.7, MAT.black); room.box(3.3, 4.7, 0.9, 0.95, 1.1, 1.3, MAT.chrome)
      room.box(W - 0.6, W - 0.15, 0, 1.0, 1.0, D - 1.0, MAT.steel)
      for (let n = 0; n < 8; n++) room.k.post(room.x(W - 0.38), 1.08, room.z(1.3 + n * 0.55), 0.1, 0.16, MAT.black)
      room.left(1.0, D - 1.0, 0.4, 2.2, GLOW.mirror, 0.16)
      room.box(4.2, 4.6, 0, 2.2, D - 1.6, D - 1.2, MAT.leather)
      break
    }
    case 'shopfront': {
      room.shell(MAT.wall, MAT.boards)
      room.counter(W - 2.6, W - 0.3, D - 2.0, D - 1.4, MAT.wood, MAT.woodDark)
      room.shelves(0.15, 0.6, 1.0, D - 0.6, 2.0, 4, MAT.wood, MAT.goods, 11)
      room.shelves(1.4, W - 3.0, D - 0.6, D - 0.15, 2.0, 4, MAT.wood, MAT.goods, 12)
      room.box(2.4, 3.6, 0, 0.8, 2.2, 3.2, MAT.wood)
      for (let n = 0; n < 4; n++) room.box(2.5 + n * 0.27, 2.72 + n * 0.27, 0.8, 0.95 + room.rand(n + 60) * 0.2, 2.4, 3.0, MAT.goods[n + 1], true, false)
      break
    }
  }
  // Keep the way in clear: nothing between the door and the middle of the room is placed above (checked in canal-checks).
  void d0; void d1
}

/** Dead End's corner shop: bigger than the High Road's, three aisles, the till by the door. */
export function cornerShop(room: Room) {
  const { W, D } = room
  serve(room, 'NEWS & TOBACCO', 'corner', W - 1.15, 1.15, 3.5)
  room.shell(MAT.wallTile, MAT.lino)
  room.fridges(1.0, D - 0.7)
  for (const u of [3.0, 5.2, 7.4]) room.shelves(u, u + 0.6, 2.0, D - 2.6, 1.6, 4, MAT.steel, MAT.goods, Math.round(u * 10))
  room.shelves(1.4, W - 2.0, D - 0.6, D - 0.15, 2.0, 5, MAT.steel, MAT.goods, 90)
  room.shelves(2.0, 10.0, 0.25, 0.65, 1.0, 2, MAT.wood, MAT.goods, 91)
  // The till by the door, and the gantry behind it.
  room.counter(W - 1.0, W - 0.35, 1.4, 5.6, MAT.wood, MAT.woodDark)
  room.box(W - 0.3, W - 0.15, 1.1, 2.5, 1.4, 5.6, MAT.wallDark)
  for (let y = 1.25; y < 2.45; y += 0.18) room.k.line([[room.x(W - 0.31), y, room.z(1.45)], [room.x(W - 0.31), y, room.z(5.55)]])
  room.right(1.6, 3.0, 2.55, 2.85, GLOW.neonBlue, 0.32)
  // A chest freezer, and the paper stand.
  room.box(10.0, 12.2, 0, 0.85, D - 2.4, D - 1.5, MAT.white)
  room.box(10.05, 12.15, 0.85, 0.87, D - 2.35, D - 1.55, GLOW.fridge, false, false)
  room.box(9.0, 9.9, 0, 1.2, 1.4, 1.8, MAT.wood)
  for (let n = 0; n < 4; n++) room.box(9.05, 9.85, 0.3 + n * 0.25, 0.34 + n * 0.25, 1.42, 1.78, MAT.goods[(n + 4) % MAT.goods.length], false, false)
}

/** A ground-floor council flat: a front room with the telly on, the kitchen at the back, a door through to the rest. */
export function flat(room: Room) {
  const { W, D } = room
  const walls = [MAT.cream, MAT.wallBlue, MAT.wallGreen, MAT.wall], sofas = [MAT.leather, MAT.plastic, MAT.goods[7], MAT.felt]
  room.shell(room.pick(walls, 1), MAT.carpet)
  // The hall: a partition with a doorway, so the front door does not open straight onto the sofa.
  room.box(2.4, 2.55, 0, room.H, 0.2, 2.2, MAT.cream)
  room.box(0.15, 0.45, 0, 0.9, 1.0, 1.6, MAT.woodDark)
  // The front room: a sofa against the left wall, the telly on the right, a table and a rug between them.
  const sofa = room.pick(sofas, 2)
  room.box(0.2, 1.1, 0, 0.45, 2.6, 4.8, sofa); room.box(0.2, 0.45, 0.45, 0.95, 2.6, 4.8, sofa, false)
  for (const v of [2.6, 4.65]) room.box(0.2, 1.1, 0.45, 0.65, v, v + 0.15, sofa, false)
  room.floor(1.4, 4.2, 2.6, 4.8, MAT.goods[room.rand(3) < 0.5 ? 0 : 5], 0.016)
  room.box(2.2, 3.2, 0, 0.42, 3.3, 4.1, MAT.wood)
  room.box(W - 0.6, W - 0.15, 0, 0.55, 2.6, 4.6, MAT.woodDark)
  room.box(W - 0.45, W - 0.35, 0.55, 1.35, 2.8, 4.4, MAT.black)
  room.k.face(room.x(W - 0.46), 0.95, room.z(3.6), 1.5, 0.7, GLOW.screen, '-x')
  room.box(W - 0.3, W - 0.15, 0.2, 0.85, 1.0, 2.2, MAT.white)
  for (let n = 0; n < 6; n++) room.k.line([[room.x(W - 0.31), 0.25 + n * 0.11, room.z(1.05)], [room.x(W - 0.31), 0.25 + n * 0.11, room.z(2.15)]])
  // The kitchen along the back: units, a worktop, the cooker and the fridge, and a table for two.
  room.box(0.2, W - 1.0, 0, 0.88, D - 0.75, D - 0.15, MAT.white)
  room.box(0.18, W - 0.98, 0.88, 0.92, D - 0.77, D - 0.13, MAT.woodDark, true, false)
  room.box(0.2, W - 1.0, 1.45, 2.15, D - 0.5, D - 0.15, MAT.white)
  room.box(2.4, 3.0, 0.92, 0.94, D - 0.7, D - 0.2, MAT.black, false, false)
  room.box(W - 0.95, W - 0.2, 0, 1.85, D - 0.8, D - 0.15, MAT.white)
  room.table(4.6, D - 2.0, 0.8, 0.8, MAT.wood, 0.74, 2, MAT.wood)
  // The door to the rest of the flat, shut.
  room.box(0.15, 0.2, 0, 2.05, D - 2.8, D - 1.9, MAT.woodDark, false)
  room.k.line([[room.x(0.21), 0.02, room.z(D - 2.8)], [room.x(0.21), 2.05, room.z(D - 2.8)], [room.x(0.21), 2.05, room.z(D - 1.9)], [room.x(0.21), 0.02, room.z(D - 1.9)]])
  room.box(0.2, 0.3, 2.3, 2.5, 2.6, 4.8, GLOW.warm, false, false)
}

/** The block's way in: post boxes, a lift that does not work, the stairs behind a locked gate, a noticeboard. */
export function lobby(room: Room) {
  const { W, D } = room
  serve(room, 'MINICABS 24HR', 'lobby', W - 0.45, 1.5, 2.1)
  room.shell(MAT.wallBlue, MAT.lino)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) room.box(0.15, 0.4, 1.0 + j * 0.42, 1.38 + j * 0.42, 1.2 + i * 0.42, 1.58 + i * 0.42, MAT.steel)
  room.left(1.1, 2.9, 2.35, 2.6, MAT.black, 0.42)
  // The lift: two steel doors, shut, and the light over them that never changes.
  room.back(2.6, 4.2, 0.02, 2.2, MAT.steel, 0.03)
  room.k.line([[room.x(3.4), 0.02, room.z(D - 0.04)], [room.x(3.4), 2.2, room.z(D - 0.04)]])
  room.back(3.2, 3.6, 2.3, 2.45, GLOW.amber, 0.03)
  room.box(4.4, 4.6, 1.0, 1.3, D - 0.2, D - 0.15, MAT.black)
  // The stairs going up behind a gate.
  for (let n = 0; n < 6; n++) room.box(5.4, W - 0.2, 0, 0.18 * (n + 1), D - 0.4 - (n + 1) * 0.5, D - 0.4 - n * 0.5, MAT.ceiling, true, n === 5)
  room.box(5.3, 5.4, 0, 1.9, D - 3.6, D - 0.4, MAT.steel, true)
  for (let v = D - 3.5; v < D - 0.4; v += 0.18) room.k.line([[room.x(5.35), 0.05, room.z(v)], [room.x(5.35), 1.85, room.z(v)]])
  room.right(1.4, 2.8, 1.2, 1.9, MAT.cream, 0.17)
  for (let n = 0; n < 5; n++) room.right(1.5 + n * 0.25, 1.7 + n * 0.25, 1.3 + (n % 2) * 0.25, 1.6 + (n % 2) * 0.25, MAT.goods[n], 0.16)
  room.box(1.5, 2.1, 0, 0.9, D - 1.4, D - 0.9, MAT.black)
}
