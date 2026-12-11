import * as THREE from 'three'
import type { EnemyActor } from '../actors'
import { frameOf } from './horror'

/**
 * Hell (Solo Hub, our own): where StuckInHell's second quest ends. A crater of black rock a long way south of
 * the compound, ringed by a wall nobody climbs and a moat of fire, with pillars to fight round and a throne
 * at its north end. It stands in the same world as the compound and is in the zombies' walking graph (the
 * bake takes it in), cut off from everything else: whoever is in it is hunted in it, and nothing walks in or
 * out. The only way there is the portal; the only way back is to kill the Devil.
 *
 * The quest, "The Curse": with the power on, three seals glow about the compound. Break them (each has its
 * price) and a portal opens in the city, by the fountain. Step in and everyone is taken down. Kill the Devil
 * and the curse is lifted: the dead are people again.
 */
export const HELL = {
  x: 40, z: -150,
  /** The floor you can stand on, the moat beyond it, and the wall. */
  floor: 23, moat: 28.5, wall: 31,
  /** Standing in the moat. */
  burn: 14,
  seal: { cost: 750, reach: 3.2 },
  /** The Devil: the Brute's health for the round, times this. */
  devilHealth: 4, devilDelay: 5,
  /** Seconds from stepping into the portal to being taken. */
  countdown: 4,
} as const

/** Roughly where the three seals lie (each is moved to the nearest ground a zombie can walk) and the portal. */
export const SEAL_PLACES: readonly [number, number][] = [[-70, 30], [22, 30], [80, -40]]
/** The portal opens in the city, by the fountain at Dead End's crossroads (city.ts: the block stands at 213, 11). */
export const PORTAL_PLACE: readonly [number, number] = [213, 18.5]
/**
 * Where the ending is played: the open ground outside the compound's south-west corner (the most open ground on
 * the map, twenty metres clear all round), the people with the compound behind them and the camera out on the grass.
 * `facing`: the way from the people to the camera's first place.
 */
export const ENDING = { x: -88, z: -64, facing: -2.03 } as const
/** Where players land in Hell, round the south of the floor, and where the Devil climbs out. */
export const hellArrivals = () => [-0.5, 0.5, -1.5, 1.5].map(a => new THREE.Vector3(HELL.x + Math.sin(a * 0.35) * 15, 0, HELL.z + Math.cos(a * 0.35) * 15))
export const devilRise = () => new THREE.Vector3(HELL.x, 0, HELL.z - 12)
/** The edge of the map while you are down there. */
export const HELL_BOUNDS = { minX: HELL.x - HELL.wall - 6, maxX: HELL.x + HELL.wall + 6, minZ: HELL.z - HELL.wall - 6, maxZ: HELL.z + HELL.wall + 6 }
export const inHell = (p: THREE.Vector3) => Math.hypot(p.x - HELL.x, p.z - HELL.z) < HELL.wall + 2

const flat = (colour: number, extra: Partial<THREE.MeshBasicMaterialParameters> = {}) => new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, ...extra })
const ROCK = 0x1b1114, ROCK_LIT = 0x3a1c1c, LAVA = 0xff5a14, LAVA_HOT = 0xffc23a, BONE = 0xd9cfb8, BLOOD = 0xb0121a

/** A small repeatable dice, so the crater is the same crater on every player's screen and in the bake. */
function dice(seed: number) {
  let state = seed >>> 0 || 1
  return () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296 }
}

/**
 * `plug`: the slab that closes the wall. The bake keeps only ground joined to the rest of the map, so the crater
 * is baked with one slab missing; the game puts it back (after the map's fingerprint is taken) and cuts the
 * walking graph across the gap (`hellGap`), and then nothing walks in or out.
 */
export type Hell = { root: THREE.Group; plug: THREE.Mesh; update(dt: number): void }
const SLABS = 16, SLAB_WIDTH = 2 * HELL.wall * Math.tan(Math.PI / SLABS) + 1.2, GAP_ANGLE = 0.5 / SLABS * Math.PI * 2
/** The two ends of the gap the plug closes, on the ground, in the world. */
export function hellGap(): [{ x: number; z: number }, { x: number; z: number }] {
  const r = HELL.wall + 0.3, cx = HELL.x + Math.sin(GAP_ANGLE) * r, cz = HELL.z + Math.cos(GAP_ANGLE) * r
  const tx = Math.cos(GAP_ANGLE) * (SLAB_WIDTH / 2 + 1.5), tz = -Math.sin(GAP_ANGLE) * (SLAB_WIDTH / 2 + 1.5)
  return [{ x: cx - tx, z: cz - tz }, { x: cx + tx, z: cz + tz }]
}

/** Build the crater. Everything solid is a plain box or cylinder, so the bake and the game agree on it. */
export function createHell(): Hell {
  const root = new THREE.Group()
  root.name = 'Hell'
  root.position.set(HELL.x, 0, HELL.z)
  const roll = dice(66613)
  const solid = (geometry: THREE.BufferGeometry, colour: number, x: number, y: number, z: number, turn = 0) => {
    const mesh = new THREE.Mesh(geometry, flat(colour))
    mesh.position.set(x, y, z); mesh.rotation.y = turn
    root.add(mesh)
    return mesh
  }
  const decor = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z); mesh.userData.noCollision = true
    root.add(mesh)
    return mesh
  }
  // The scorched floor and the moat of fire round it, drawn just over the ground.
  const floor = decor(new THREE.CircleGeometry(HELL.wall, 48), flat(0x241416), 0, 0.02, 0); floor.rotation.x = -Math.PI / 2
  const lava = flat(LAVA)
  const moat = decor(new THREE.RingGeometry(HELL.floor, HELL.moat + 1, 64), lava, 0, 0.035, 0); moat.rotation.x = -Math.PI / 2
  const crust = flat(ROCK)
  for (let i = 0; i < 46; i++) {
    const a = roll() * Math.PI * 2, r = HELL.floor + 0.6 + roll() * (HELL.moat - HELL.floor - 0.6)
    const slab = decor(new THREE.CircleGeometry(0.5 + roll() * 1.1, 6), crust, Math.sin(a) * r, 0.05, Math.cos(a) * r); slab.rotation.x = -Math.PI / 2
  }
  // Cracks of fire across the floor, and the Devil's circle in the middle of it.
  const crack = flat(LAVA_HOT)
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + roll() * 0.4, length = 7 + roll() * 9
    const line = decor(new THREE.PlaneGeometry(0.16 + roll() * 0.12, length), crack, Math.sin(a) * (HELL.floor - length / 2 - 0.5), 0.045, Math.cos(a) * (HELL.floor - length / 2 - 0.5))
    line.rotation.set(-Math.PI / 2, 0, -a)
  }
  for (const [inner, outer] of [[4.6, 4.9], [6.4, 6.55]] as const) { const ring = decor(new THREE.RingGeometry(inner, outer, 48), flat(BLOOD), 0, 0.05, -12); ring.rotation.x = -Math.PI / 2 }
  // The wall: sixteen slabs of rock shoulder to shoulder, a tooth of rock on each.
  let plug: THREE.Mesh | null = null
  for (let i = 0; i < SLABS; i++) {
    // What stops you is a thin slab, like every wall of the compound, with the rock you see standing behind it.
    // (The bake takes ground inside a thick solid for ground, and lets a zombie walk out of it; and it looks for
    // ground from eleven metres up, so a taller slab is looked through.)
    const a = (i + 0.5) / SLABS * Math.PI * 2, height = 8 + roll() * 1.6
    const slab = solid(new THREE.BoxGeometry(SLAB_WIDTH, height, 0.6), i % 2 ? ROCK : 0x23161a, Math.sin(a) * (HELL.wall + 0.3), height / 2, Math.cos(a) * (HELL.wall + 0.3), a)
    const rock = new THREE.Mesh(new THREE.BoxGeometry(SLAB_WIDTH, height, 3.6), flat(i % 2 ? ROCK : 0x23161a)); rock.position.z = 2.0; rock.userData.noCollision = true; slab.add(rock)
    const tall = 6 + roll() * 8
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(2.6 + roll() * 1.8, tall, 5), flat(ROCK)); tooth.position.set(roll() * 3 - 1.5, height / 2 + tall / 2 - 0.6, 2.0); tooth.rotation.y = roll() * 3; tooth.userData.noCollision = true; slab.add(tooth)
    if (i === 0) { slab.removeFromParent(); slab.name = 'Hell wall plug'; plug = slab }
  }
  // Cover: six pillars to circle, and four fallen slabs to crouch behind.
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.52, r = 13.5, height = 5.2 + (i % 3) * 0.9
    // Three thin plates crossing stop you (for the reason the wall is thin); the column is drawn round them.
    for (let k = 0; k < 3; k++) solid(new THREE.BoxGeometry(2.5, height, 0.5), ROCK_LIT, Math.sin(a) * r, height / 2, Math.cos(a) * r, a + k * Math.PI / 3)
    decor(new THREE.CylinderGeometry(0.85, 1.05, height, 9), flat(ROCK), Math.sin(a) * r, height / 2, Math.cos(a) * r)
    const cap = decor(new THREE.ConeGeometry(1.25, 2.4, 6), flat(ROCK), Math.sin(a) * r, height + 1.1, Math.cos(a) * r); cap.rotation.y = a
  }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + 0.2, r = 19
    solid(new THREE.BoxGeometry(4.2, 1.05, 1.1), ROCK_LIT, Math.sin(a) * r, 0.52, Math.cos(a) * r, a + 0.3)
  }
  // The throne, beyond the fire at the north end: spires, and a horned skull as big as a house looking down.
  const throne = new THREE.Group()
  throne.position.set(0, 0, -HELL.moat - 1)
  throne.userData.noCollision = true
  root.add(throne)
  const piece = (geometry: THREE.BufferGeometry, colour: number, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geometry, flat(colour)); mesh.position.set(x, y, z); mesh.rotation.set(...turn); throne.add(mesh); return mesh
  }
  for (const [x, h] of [[-9, 15], [-5.5, 20], [5.5, 20], [9, 15]] as const) piece(new THREE.ConeGeometry(1.7, h, 5), ROCK, x, h / 2, 0.5)
  piece(new THREE.SphereGeometry(4.2, 16, 12), BONE, 0, 11, 1.2).scale.set(1, 1.08, 0.9)
  piece(new THREE.BoxGeometry(4.6, 2.8, 3), BONE, 0, 7.2, 2.4)
  for (const side of [-1, 1]) {
    piece(new THREE.SphereGeometry(1.15, 10, 8), 0x0a0506, side * 1.7, 11.2, 4.4).scale.set(1, 1.2, 0.5)
    piece(new THREE.SphereGeometry(0.42, 8, 6), LAVA_HOT, side * 1.7, 11.1, 4.75).name = 'Throne eye'
    piece(new THREE.ConeGeometry(1.25, 7.5, 7), BLOOD, side * 4.6, 15.6, 0.8, [0, 0, -side * 0.75])
    piece(new THREE.ConeGeometry(0.75, 4.5, 7), BLOOD, side * 7.1, 19.2, 0.8, [0, 0, -side * 0.2])
  }
  piece(new THREE.ConeGeometry(0.6, 1.5, 3), 0x0a0506, 0, 9.4, 5, [Math.PI, 0, 0])
  for (let i = -3; i <= 3; i++) piece(new THREE.BoxGeometry(0.5, 1.3, 0.4), BONE, i * 0.62, 5.6, 3.9)

  // Embers climbing out of the fire, and the fire breathing.
  const count = 160, positions = new Float32Array(count * 3), speeds = new Float32Array(count)
  const place = (i: number, low: boolean) => {
    const a = roll() * Math.PI * 2, r = roll() < 0.7 ? HELL.floor + roll() * (HELL.moat - HELL.floor) : roll() * HELL.floor
    positions[i * 3] = Math.sin(a) * r; positions[i * 3 + 1] = low ? 0.1 : roll() * 14; positions[i * 3 + 2] = Math.cos(a) * r
    speeds[i] = 0.7 + roll() * 1.8
  }
  for (let i = 0; i < count; i++) place(i, false)
  const embers = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3)),
    new THREE.PointsMaterial({ color: LAVA_HOT, size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }))
  embers.userData.noCollision = true
  embers.frustumCulled = false
  root.add(embers)
  let time = 0
  const cool = new THREE.Color(LAVA), hot = new THREE.Color(LAVA_HOT)
  return { root, plug: plug!, update(dt) {
    time += dt
    lava.color.copy(cool).lerp(hot, 0.25 + 0.25 * Math.sin(time * 1.7))
    for (let i = 0; i < count; i++) { positions[i * 3 + 1] += speeds[i] * dt; positions[i * 3] += Math.sin(time * 0.9 + i) * dt * 0.25; if (positions[i * 3 + 1] > 15) place(i, true) }
    embers.geometry.getAttribute('position').needsUpdate = true
  } }
}

/** A seal: a circle of fire drawn on the ground with a shard of red glass turning over it. Broken, it is ash. */
export class Seal {
  readonly root = new THREE.Group()
  readonly point: THREE.Vector3
  broken = false
  shown = false
  private shard: THREE.Mesh
  private glow = flat(BLOOD, { transparent: true, opacity: 0.95, depthWrite: false })
  private time = Math.random() * 6

  constructor(at: THREE.Vector3) {
    this.root.name = 'Hell seal'
    this.root.userData.noCollision = true
    this.root.position.copy(at)
    this.root.visible = false
    this.point = at.clone().setY(at.y + 1)
    for (const [inner, outer] of [[1.15, 1.3], [0.72, 0.8]] as const) { const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40), this.glow); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; this.root.add(ring) }
    for (let i = 0; i < 6; i++) {
      const stroke = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.44), this.glow)
      stroke.rotation.set(-Math.PI / 2, 0, i / 6 * Math.PI * 2); stroke.position.set(Math.sin(i / 6 * Math.PI * 2) * 1.0, 0.04, Math.cos(i / 6 * Math.PI * 2) * 1.0)
      this.root.add(stroke)
    }
    this.shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), flat(0xff2a3a))
    this.shard.scale.set(0.7, 1.7, 0.7); this.shard.position.y = 1.15
    this.root.add(this.shard)
  }
  show(on: boolean) { this.shown = on; this.root.visible = on }
  break() {
    if (this.broken) return false
    this.broken = true
    this.shard.visible = false
    this.glow.color.setHex(0x2a2424); this.glow.opacity = 0.7
    return true
  }
  mend() { this.broken = false; this.shard.visible = true; this.glow.color.setHex(BLOOD); this.glow.opacity = 0.95 }
  update(dt: number) {
    if (!this.shown || this.broken) return
    this.time += dt
    this.shard.rotation.y = this.time * 1.4
    this.shard.position.y = 1.15 + Math.sin(this.time * 2) * 0.1
    this.glow.opacity = 0.7 + 0.25 * Math.sin(this.time * 3)
  }
}

/** The portal: a ring of black rock standing on end, the way down turning inside it. */
export class Portal {
  readonly root = new THREE.Group()
  readonly point: THREE.Vector3
  open = false
  private swirl: THREE.Mesh[] = []
  private time = 0

  constructor(at: THREE.Vector3, facing: number) {
    this.root.name = 'Hell portal'
    this.root.userData.noCollision = true
    this.root.position.copy(at)
    this.root.rotation.y = facing
    this.root.visible = false
    this.point = at.clone().setY(at.y + 1.3)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.24, 7, 14), flat(ROCK)); ring.position.y = 1.75
    this.root.add(ring)
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.75, 5), flat(ROCK)); tooth.position.set(Math.cos(a) * 1.8, 1.75 + Math.sin(a) * 1.8, 0); tooth.rotation.z = a - Math.PI / 2
      this.root.add(tooth)
    }
    for (const [radius, colour, opacity] of [[1.42, 0x2a0408, 1], [1.2, BLOOD, 0.9], [0.86, LAVA, 0.85], [0.48, LAVA_HOT, 0.9]] as const) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 9), flat(colour, { transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: false }))
      disc.position.set(0, 1.75, this.swirl.length * 0.012)
      this.swirl.push(disc); this.root.add(disc)
    }
  }
  setOpen(on: boolean) { this.open = on; this.root.visible = on }
  update(dt: number) {
    if (!this.open) return
    this.time += dt
    this.swirl.forEach((disc, i) => { disc.rotation.z = this.time * (0.6 + i * 0.5) * (i % 2 ? -1 : 1); disc.scale.setScalar(1 + Math.sin(this.time * 2.4 + i) * 0.05) })
  }
}

const DEVIL_WEAR = 'Devil wear'
/** The Devil is the Brute's body with the Devil's own: horns, wings and a crown of fire, all in red. */
export function dressDevil(actor: EnemyActor, on: boolean) {
  const head = actor.rig.bones.head, chest = actor.rig.bones.chest
  const worn = head.getObjectByName(DEVIL_WEAR)
  if (on === !!worn) return
  if (!on) {
    for (const bone of [head, chest]) { const old = bone.getObjectByName(DEVIL_WEAR); if (old) { old.removeFromParent(); old.traverse((part: THREE.Object3D) => { const m = part as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } }) } }
    return
  }
  const mount = (bone: THREE.Bone, least: number) => {
    const frame = frameOf(actor, bone, least)
    if (!frame) return null
    const group = new THREE.Group()
    group.name = DEVIL_WEAR
    group.userData.noCollision = true
    group.applyMatrix4(new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.forward).setPosition(frame.centre))
    bone.add(group)
    return { group, frame }
  }
  const add = (group: THREE.Group, geometry: THREE.BufferGeometry, colour: number, at: [number, number, number], turn: [number, number, number] = [0, 0, 0]) => {
    const part = new THREE.Mesh(geometry, flat(colour, { side: THREE.DoubleSide }))
    part.position.set(...at); part.rotation.set(...turn); part.userData.noCollision = true; part.frustumCulled = false
    group.add(part)
    return part
  }
  const top = mount(head, 0.6)
  if (top) {
    const R = top.frame.front
    for (const side of [-1, 1]) {
      add(top.group, new THREE.ConeGeometry(0.3 * R, 1.1 * R, 8), BLOOD, [side * 0.78 * R, 1.0 * R, 0.05 * R], [0, 0, -side * 0.95])
      add(top.group, new THREE.ConeGeometry(0.2 * R, 1.0 * R, 8), 0x7a0c12, [side * 1.42 * R, 1.72 * R, 0.05 * R], [0, 0, -side * 0.2])
    }
    for (let i = 0; i < 5; i++) add(top.group, new THREE.ConeGeometry(0.16 * R, (0.5 + (i % 2) * 0.3) * R, 5), i % 2 ? LAVA_HOT : LAVA, [(i - 2) * 0.3 * R, 1.25 * R, -0.1 * R])
  }
  const back = mount(chest, 0.5)
  if (back) {
    const D = back.frame.back
    const wing = new THREE.ShapeGeometry(new THREE.Shape(([[0, 0.02], [0.26, 0.5], [0.9, 0.62], [0.78, 0.3], [0.64, 0.08], [0.58, -0.16], [0.4, -0.04], [0.32, -0.3], [0.18, -0.08], [0.06, -0.3]] as [number, number][]).map(([x, y]) => new THREE.Vector2(x, y))))
    for (const side of [-1, 1]) add(back.group, wing, 0x7a0c12, [side * 0.04, 0.05, -D - 0.03], [0, side * 0.5 + (side < 0 ? Math.PI : 0), 0])
  }
}
