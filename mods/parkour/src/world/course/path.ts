import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { Decor } from '../endless/decor'
import { Kit, type Skin } from './kit'
import type { Checkpoint, Course, RouteAct, RoutePoint } from './monolith'
import { megastructure, type Structure } from './scenery'

/**
 * Lays out a course as a run of pieces, always heading -z: roofs with things to jump and slide under, gaps,
 * slabs on pillars, walls to run across a chasm, spires of facing walls to run up, ledges to climb, vents that
 * throw you up, narrow rails. Each piece starts where the last one ends (`x`, `y`: the middle and top of the
 * surface you are on; `z`: its far edge) and adds the line a good run takes (the checks' bot runs it).
 */

export type Thing = 'pipes' | 'beam' | 'crates' | 'fence' | 'ac' | 'kerb' | 'duct' | 'barrier' | 'boost' | 'guard'
/** A boost strip on the floor: run over it and you go faster the way it points (`yaw`). Shaped like a vent's grate. */
export type Boost = { at: THREE.Vector3; half: number; wide: number; yaw: number }
/** An updraft across a roof: `half` deep each side of `at` along its heading (`yaw`), `wide` each side across. */
export type Vent = { at: THREE.Vector3; half: number; wide: number; up: number; yaw: number }
/** A zip line from `a` (high) to `b` (lower): catch it in the air and ride it down. `express`: a secret one, much faster. */
export type Zip = { a: THREE.Vector3; b: THREE.Vector3; express?: boolean; grind?: boolean }
/** A frame in the air over a gap: through it (within `r` of its middle) and you go a little faster. */
export type Hoop = { at: THREE.Vector3; r: number }
/** A hanging line over a gap: `at` is its hook. Jump towards it and you swing under it and are flung on. */
export type Swing = { at: THREE.Vector3 }
/** A secret line: a perch off the way with an express zip from it to a roof far ahead. */
export type Secret = { perch: THREE.Vector3; zip: Zip; lands: THREE.Vector3 }

/** The height of the course near (x, z): the lowest of its line within `reach`, or of its nearest point. */
export function floorNear(route: { at: THREE.Vector3 }[], feet: THREE.Vector3, reach = 40) {
  let low = Infinity, near = Infinity, nearY = 0
  for (const p of route) {
    const d = Math.hypot(p.at.x - feet.x, p.at.z - feet.z)
    if (d < reach && p.at.y < low) low = p.at.y
    if (d < near) { near = d; nearY = p.at.y }
  }
  return low === Infinity ? nearY : low
}

/** Is (x, y, z) inside the vent's grate (and standing on it)? */
export function onVent(v: Vent | Boost, feet: THREE.Vector3) {
  const dx = feet.x - v.at.x, dz = feet.z - v.at.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw)
  const across = dx * c - dz * s, along = dx * s + dz * c
  return Math.abs(across) < v.wide && Math.abs(along) < v.half && Math.abs(feet.y - v.at.y) < 0.6
}

/** The zip line within reach of hands raised over `feet`, and how far along it: null if none. */
export function nearZip(zips: Zip[], feet: THREE.Vector3) {
  const hands = feet.clone().setY(feet.y + 2.05)
  for (const z of zips) {
    // A rail is caught with the feet, a cable with the hands.
    const at = z.grind ? feet : hands
    const d = z.b.clone().sub(z.a), len2 = d.lengthSq()
    const t = Math.max(0, Math.min(1, at.clone().sub(z.a).dot(d) / len2))
    if (t > 0.85) continue
    const near = z.a.clone().addScaledVector(d, t)
    if (near.distanceTo(at) < (z.grind ? 0.95 : 1.15)) return { zip: z, t }
  }
  return null
}

/** The hanging line whose hook your hands are in reach of (and under), if any. */
export function nearSwing(swings: Swing[], feet: THREE.Vector3, reach: number) {
  for (const s of swings) { const dy = s.at.y - (feet.y + 2.05); if (dy > 2 && Math.hypot(s.at.x - feet.x, dy, s.at.z - feet.z) < reach) return s }
  return null
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export class Path {
  readonly b = new WorldBuilder()
  readonly decor = new Decor()
  readonly k: Kit
  readonly route: RoutePoint[] = []
  readonly diamonds: Course['diamonds'] = []
  readonly checkpoints: Checkpoint[] = []
  readonly lights: Course['lights'] = []
  readonly vents: Vent[] = []
  readonly zips: Zip[] = []
  readonly boosts: Boost[] = []
  readonly hoops: Hoop[] = []
  readonly swings: Swing[] = []
  /** Where guards stand (game/guards.ts), facing back the way you come. */
  readonly guards: { at: THREE.Vector3; yaw: number }[] = []
  readonly secrets: Secret[] = []
  /** Every roof laid, for secret lines to start from and land on. */
  readonly roofs: { x: number; y: number; z0: number; z1: number; w: number; frame: THREE.Matrix4; open?: [boolean, boolean] }[] = []
  /** Points scenery must keep clear of besides the line itself (the secret lines). */
  private keepClear: THREE.Vector3[] = []
  x = 0; y = 0; z = 0; w = 10
  /** The way the course is heading (0: -z), and where the current leg's own frame sits in the world. */
  yaw = 0
  private frame = new THREE.Matrix4()
  /** A point in the current leg's frame, in the world. */
  world(x: number, y: number, z: number) { return v(x, y, z).applyMatrix4(this.frame) }
  /** Where you last landed on a new surface: the place for a checkpoint. */
  private landed = v(0, 0, 0)
  private gems = 0

  constructor(skin: Skin, startLength = 36) {
    this.k = new Kit(this.b, this.decor, skin)
    this.k.block(-6, 6, 26, 26 - startLength, 0)
    this.z = 26 - startLength
    this.landed.set(0, 0, 20)
    this.checkpoint('Start')
  }

  go(x: number, y: number, z: number, act?: RouteAct, side?: number) { this.route.push({ at: this.world(x, y, z), act, side }) }
  /** A diamond; every fifth is a rose one, worth more. */
  gem(x: number, y: number, z: number, rare = false) { this.diamonds.push({ at: this.world(x, y, z), rare: rare || ++this.gems % 5 === 0 }) }
  /** A diamond on a bonus line: rose, and counted apart. */
  bonusGem(x: number, y: number, z: number) { this.diamonds.push({ at: this.world(x, y, z), rare: true, bonus: true }) }
  checkpoint(name: string) { this.checkpoints.push({ at: this.world(this.landed.x, this.landed.y + 0.05, this.landed.z), yaw: this.yaw, name }) }
  lamp(x: number, y: number, z: number, colour: number, power: number) { this.lights.push({ at: this.world(x, y, z), colour, power }) }

  /**
   * Turn a corner: a square roof (`w` across) just past the edge you are on, and on from it `angle` radians to
   * the left (negative: right). Everything after is laid out in the new direction.
   */
  turn(angle: number, w = 13, run = 14) {
    const pivot = this.world(this.x, this.y, this.z - w * 0.32)
    this.go(this.x, this.y, this.z - w * 0.32)
    this.yaw += angle
    this.frame.makeRotationY(this.yaw).setPosition(pivot.x, 0, pivot.z)
    this.b.setFrame(this.frame); this.decor.frame = this.frame; this.decor.frameTurn = this.yaw
    this.x = 0; this.z = w / 2
    this.k.block(-w / 2, w / 2, w / 2, -w / 2, this.y)
    this.z = -w / 2; this.w = w
    this.go(0, this.y, -w / 2 + 2)
    // And a run out of the corner, so whatever comes next has room to start.
    return run > 0 ? this.roof({ len: run, w: 10 }) : this
  }

  /**
   * Three ways (from 0.84.0): from a wide roof just laid, lanes laid side by side, `apart` metres between their
   * middles (left, middle, right), each a function laying its own pieces straight on (no turns). The way the route
   * and the checkpoints follow is lane `main` (the bot rides it; the checks ride each in turn); the others keep
   * their diamonds and their solids, and each runs on at its own height to where the main lane ends, so all three
   * meet the roof laid next (lay it wide, and lower than every lane's end).
   */
  branch(lanes: ((p: Path) => void)[], { apart = 16, main = 1 } = {}) {
    if (Math.abs(this.yaw - Math.round(this.yaw * 1e6) / 1e6) > 1 || lanes.length < 2) throw new Error('branch: lanes go straight on')
    const start = { x: this.x, y: this.y, z: this.z, w: this.w, landed: this.landed.clone() }
    const yaw = this.yaw, at = (i: number) => start.x + (i - (lanes.length - 1) / 2) * apart
    // The main lane first: its end is where the others run on to.
    this.x = at(main); lanes[main](this)
    if (Math.abs(this.yaw - yaw) > 1e-9) throw new Error('branch: a lane turned')
    const end = { x: this.x, y: this.y, z: this.z, w: this.w, landed: this.landed.clone() }
    let low = end.y
    for (const [i, lane] of lanes.entries()) {
      if (i === main) continue
      const route = this.route.length, cps = this.checkpoints.length, gems = this.diamonds.length
      Object.assign(this, { x: at(i), y: start.y, z: start.z, w: start.w }); this.landed.copy(start.landed)
      lane(this)
      if (Math.abs(this.yaw - yaw) > 1e-9) throw new Error('branch: a lane turned')
      // (On at its own height to where the main lane ends.)
      if (this.z > end.z + 1) this.roof({ len: this.z - end.z })
      low = Math.min(low, this.y)
      this.route.length = route; this.checkpoints.length = cps
      for (let g = gems; g < this.diamonds.length; g++) this.diamonds[g].aside = true
    }
    Object.assign(this, { x: end.x, y: end.y, z: end.z, w: end.w }); this.landed.copy(end.landed)
    return { low, mid: start.x }
  }


  private thing(kind: Thing, x: number, w: number, y: number, z: number) {
    const x0 = x - w / 2, x1 = x + w / 2
    if (kind === 'guard') { this.guards.push({ at: this.world(x, y, z), yaw: this.yaw }); this.go(x, y, z + 3); return }
    if (kind === 'boost') {
      const wide = Math.min(w, 8) / 2 - 0.5
      this.decor.decal('boostPad', x, y + 0.04, z, wide * 2, 5, 'up')
      for (const s of [-1, 1]) this.decor.span(this.k.skin.edge, x + s * wide - 0.04, x + s * wide + 0.04, y + 0.02, y + 0.07, z + 2.5, z - 2.5)
      this.boosts.push({ at: this.world(x, y, z), half: 2.5, wide, yaw: this.yaw })
      this.go(x, y, z + 1); this.gem(x, y + 1.2, z - 4)
    }
    else if (kind === 'pipes') { this.k.pipes(x0, x1, z, y); this.go(x, y, z + 2.6, 'jump'); this.gem(x, y + 1.8, z) }
    else if (kind === 'beam' || kind === 'duct') {
      this.k.beam(x0, x1, z, y, true, kind === 'duct' ? 2.4 : 1, 1.15, kind === 'duct' ? 'metal' : this.k.skin.cast)
      if (kind === 'duct') for (const s of [-1, 1]) this.decor.box('frame', x + s * (w / 2 - 0.3), y + 0.6, z, 0.3, 1.2, 0.3)
      this.go(x, y, z + 3.6, 'slide'); this.go(x, y, z - (kind === 'duct' ? 3.4 : 2.6), 'stand'); this.gem(x, y + 0.5, z)
    } else {
      const h = kind === 'kerb' ? 0.5 : kind === 'fence' ? 0.9 : kind === 'ac' ? 0.85 : kind === 'barrier' ? 0.82 : 0.8
      this.k.hurdle(x0, x1, z, y, h, kind)
      this.go(x, y, z + 2.9, 'jump'); this.gem(x, y + h + 1.1, z)
    }
  }

  /**
   * A roof: `gap` beyond the edge you are on (0: carries straight on), moved `dx` sideways and `dy` up or down,
   * `len` long and `w` wide, with `things` spaced along it.
   */
  roof({ gap = 0, dx = 0, dy = 0, len = 30, w = 10, things = [] as Thing[], jump = true, mat, walls = 'none', wallH = 22, bonus, hoop = false, arch = false }: { arch?: boolean; hoop?: boolean; bonus?: 'left' | 'right'; gap?: number; dx?: number; dy?: number; len?: number; w?: number; things?: Thing[]; jump?: boolean; mat?: string; walls?: 'none' | 'left' | 'right' | 'both'; wallH?: number } = {}) {
    const x = this.x + dx, y = this.y + dy, z0 = this.z - gap, z1 = z0 - len
    if (gap > 0 && jump) { this.go(this.x + dx * 0.25, this.y, this.z + 0.7, 'jump'); this.gem(this.x + dx * 0.5, Math.max(this.y, y) + 1.6, this.z - gap / 2) }
    if (gap > 0 && hoop) this.hoop(this.x + dx * 0.5, Math.max(this.y, y) + 1.5, this.z - gap / 2)
    this.k.block(x - w / 2, x + w / 2, z0, z1, y, mat)
    this.roofs.push({ x, y, z0, z1, w, frame: this.frame.clone(), open: [walls !== 'left' && walls !== 'both' && bonus !== 'left', walls !== 'right' && walls !== 'both' && bonus !== 'right'] })
    this.paint(x, y, z0, z1, w)
    if (arch) this.arch(x, y, (z0 + z1) / 2, w)
    this.go(x, y, z0 - 2.5)
    this.landed.set(x, y, z0 - 3)
    things.forEach((kind, i) => this.thing(kind, x, w, y, z0 - len * (i + 1) / (things.length + 1)))
    this.dress(x, y, z0, z1, w, things.length, walls, wallH, bonus)
    this.x = x; this.y = y; this.z = z1; this.w = w
    return this
  }

  /** What is painted and cut into a roof's floor: a broken line down the middle to follow at speed, joints across it. */
  private paint(x: number, y: number, z0: number, z1: number, w: number) {
    if (z0 - z1 < 16 || w < 8) return
    for (let z = z0 - 3; z > z1 + 4; z -= 7) this.decor.span('laneMark', x - 0.06, x + 0.06, y + 0.012, y + 0.028, z, z - 2.4)
    for (let z = z0 - 6; z > z1 + 3; z -= 6) this.decor.span('dark', x - w / 2 + 0.35, x + w / 2 - 0.35, y + 0.004, y + 0.014, z - 0.03, z + 0.03)
    // A drain channel down one side, a grating in it here and there.
    const dx = x + (this.rnd() < 0.5 ? -1 : 1) * (w / 2 - 1.7)
    this.decor.span('dark', dx - 0.12, dx + 0.12, y + 0.004, y + 0.016, z0 - 1.5, z1 + 1.5)
    for (let z = z0 - 5; z > z1 + 4; z -= 11) this.decor.span('grate', dx - 0.22, dx + 0.22, y + 0.016, y + 0.03, z - 0.5, z + 0.5)
  }

  /** A great arch over the way: piers standing outside the roof, a curved beam between their heads, light under it. */
  private arch(x: number, y: number, z: number, w: number) {
    const k = this.k.skin, half = w / 2 + 2.4, spring = y + 10, rise = 8
    for (const s of [-1, 1]) {
      this.decor.span(k.wall, x + s * half - 1.3, x + s * half + 1.3, y - 90, spring, z - 1.6, z + 1.6)
      this.decor.span(k.cast, x + s * half - 1.5, x + s * half + 1.5, spring, spring + 0.8, z - 1.8, z + 1.8)
      this.decor.span(k.slit, x + s * (half - 1.32), x + s * (half - 1.26), y + 1.5, spring - 1, z - 0.12, z + 0.12)
    }
    const at = (t: number) => v(x - half + 2 * half * t, spring + 0.4 + Math.sin(Math.PI * t) * rise, z)
    for (let i = 0; i < 10; i++) {
      this.decor.rod(k.wall, at(i / 10), at((i + 1) / 10), 1.15)
      this.decor.rod(k.edge, at(i / 10).setY(at(i / 10).y - 1.2), at((i + 1) / 10).setY(at((i + 1) / 10).y - 1.2), 0.05)
    }
    // Hangers from the arch down to a beam over the roof.
    for (const t of [0.3, 0.5, 0.7]) this.decor.rod('steel', at(t).setY(at(t).y - 1.1), v(at(t).x, y + 7.2, z), 0.05)
    this.decor.span(k.cast, x - w / 2 - 0.4, x + w / 2 + 0.4, y + 6.8, y + 7.2, z - 0.4, z + 0.4)
    this.decor.span(k.lamp, x - w / 2 + 1, x + w / 2 - 1, y + 6.72, y + 6.8, z - 0.1, z + 0.1)
    this.lamp(x, y + 5.5, z, 0xffc890, 16)
  }

  /**
   * A rail to grind: from just past the edge you are on, `len` on and `drop` down, to a roof. Jump onto it and
   * you ride it on your feet, faster the steeper it falls; jump to leave it.
   */
  grind(len: number, drop: number, then: Parameters<Path['roof']>[0] = {}) {
    const k = this.k.skin, x = this.x, y = this.y, z = this.z
    const a = this.world(x, y + 0.15, z - 1.6), b = this.world(x, y - drop + 0.35, z - len + 0.4)
    this.decor.rod('steel', v(x, y + 0.07, z - 1.6), v(x, y - drop + 0.27, z - len + 0.4), 0.09)
    for (const s of [-1, 1]) this.decor.rod(k.edge, v(x + s * 0.11, y + 0.1, z - 1.6), v(x + s * 0.11, y - drop + 0.3, z - len + 0.4), 0.025)
    // Its stanchions: a post and a yoke under it every so far, down into the haze.
    for (let d = 3; d < len - 3; d += 8) {
      const t = (d - 1.6) / (len - 2), py = y + 0.07 - (drop - 0.2) * t
      this.decor.span(k.cast, x - 0.5, x + 0.5, py - 0.45, py - 0.12, z - d - 0.12, z - d + 0.12)
      this.decor.span(k.wall, x - 0.22, x + 0.22, py - 90, py - 0.45, z - d - 0.22, z - d + 0.22)
    }
    this.zips.push({ a, b, grind: true })
    this.go(x, y, z + 0.7, 'jump')
    for (let d = 6; d < len - 3; d += 7) this.gem(x, y + 1.2 - drop * d / len, z - d)
    return this.roof({ len: 28, ...then, gap: len, dy: -drop, jump: false })
  }

  /**
   * A gap too wide to jump, with a line hanging over the middle of it from a gantry: jump out towards the line,
   * swing under its hook and be flung onto the roof beyond (`gap` across, the far roof a little lower). The hook
   * hangs near enough to the edge that running off it catches the line too.
   */
  swing(gap = 22, then: Parameters<Path['roof']>[0] = {}) {
    const k = this.k.skin, x = this.x, y = this.y, z = this.z, zm = z - Math.min(8, gap / 2), top = y + 10, half = Math.max(this.w, 10) / 2 + 3.2
    // The gantry: two legs up out of the haze, a box beam across, a trolley, the short cable to the hook.
    for (const s of [-1, 1]) {
      this.decor.span(k.cast, x + s * half - 0.7, x + s * half + 0.7, y - 90, top + 3.2, zm - 0.9, zm + 0.9)
      this.decor.span(k.edge, x + s * (half - 0.72), x + s * (half - 0.75), y + 1, top + 1.6, zm - 0.04, zm + 0.04)
      this.decor.rod(k.cast, v(x + s * half, top - 3, zm), v(x + s * (half - 5), top + 2.6, zm), 0.28)
    }
    this.decor.span(k.cast, x - half - 1.6, x + half + 1.6, top + 2.4, top + 4, zm - 1.1, zm + 1.1)
    this.decor.span(k.wall, x - 1.3, x + 1.3, top + 1.5, top + 2.4, zm - 1.5, zm + 1.5)
    this.decor.rod('cable', v(x, top + 1.5, zm), v(x, top, zm), 0.05)
    this.decor.drum(k.mark, x, top - 0.18, top + 0.18, zm, 0.3)
    this.swings.push({ at: this.world(x, top, zm) })
    this.lamp(x, top + 0.4, zm, 0xffd28a, 16)
    this.go(x, y, z + 0.7, 'jump')
    this.gem(x, y - 1, zm, true)
    this.gem(x, y + 0.6, zm - 9)
    return this.roof({ len: 56, dy: -2, ...then, gap, jump: false })
  }

  /**
   * A great hall to run through: a wide floor between two rows of columns, a roof far overhead with slots that
   * let shafts of light down onto the floor, walls with deep slits, the mass of the works above it all.
   */
  hall(len = 48, { things = [] as Thing[], over = 26 } = {}) {
    const x = this.x, y = this.y, z0 = this.z, z1 = z0 - len, k = this.k.skin, h = 13, half = 9.5, col = 5.6
    this.k.block(x - half, x + half, z0, z1, y)
    this.roofs.push({ x, y, z0, z1, w: 10, frame: this.frame.clone() })
    this.paint(x, y, z0, z1, 10)
    // Walls, and the roof in strips so the slots stay open to the sky.
    for (const s of [-1, 1]) {
      this.b.span(x + s * half, x + s * (half + 2.5), y, y + h + 2, z0, z1, { mat: k.wall, surface: 'concrete' })
      for (let z = z0 - 8; z > z1 + 4; z -= 8) { this.decor.span('dark', x + s * (half - 0.05), x + s * (half + 0.05), y + 4.6, y + 10, z - 0.45, z + 0.45); this.decor.span(k.slit, x + s * (half - 0.07), x + s * (half + 0.05), y + 5.2, y + 7.6, z - 0.1, z + 0.1) }
      this.decor.span(k.cast, x + s * (half - 0.25), x + s * half, y, y + 0.6, z0, z1)
      this.decor.span(k.wall, x + s * 1.7, x + s * (half + 2.5), y + h, y + h + 2, z0, z1)
      for (const [dy, rad] of [[0, 0.14], [0.4, 0.08]] as const) this.decor.rod('pipe', v(x + s * (half - 0.3), y + 3.4 + dy, z0 - 0.4), v(x + s * (half - 0.3), y + 3.4 + dy, z1 + 0.4), rad)
    }
    this.decor.span(k.wall, x - half - 2.5, x + half + 2.5, y + h + 2, y + h + 2 + over, z0 + 1, z0 - 3)
    this.decor.span(k.wall, x - half - 2.5, x + half + 2.5, y + h + 2, y + h + 2 + over, z1 + 3, z1 - 1)
    for (const s of [-1, 1]) this.decor.span(k.wall, x + s * 4, x + s * (half + 2.5), y + h + 2, y + h + 2 + over, z0 - 3, z1 + 3)
    let n = 0
    for (let z = z0 - 4; z > z1 + 3; z -= 8, n++) {
      // A pair of columns with a beam across their heads, and between this pair and the next a shaft of light.
      for (const s of [-1, 1]) {
        this.b.span(x + s * col - 0.65, x + s * col + 0.65, y, y + h, z - 0.65, z + 0.65, { mat: k.cast, surface: 'concrete' })
        this.decor.span(k.cast, x + s * col - 0.95, x + s * col + 0.95, y + h - 1.4, y + h, z - 0.95, z + 0.95)
        this.decor.span(k.cast, x + s * col - 0.85, x + s * col + 0.85, y, y + 0.5, z - 0.85, z + 0.85)
      }
      this.decor.span(k.cast, x - half, x + half, y + h - 0.9, y + h, z - 0.45, z + 0.45)
      if (z - 4 > z1 + 3) {
        this.decor.span('shaft', x - 1.3, x + 1.3, y + 0.05, y + h + 2, z - 6.4, z - 1.6)
        this.decor.span('shaft', x - 0.7, x + 0.7, y + 0.05, y + h + 2, z - 5.4, z - 2.6)
        this.decor.decal(k.pool, x, y + 0.035, z - 4, 5, 7, 'up')
        if (n % 2 === 0) this.lamp(x, y + 3, z - 4, 0xffd9a8, 12)
      }
    }
    // The mouths: open the full width, a deep lintel over each.
    for (const z of [z0, z1]) this.decor.span(k.cast, x - half - 2.5, x + half + 2.5, y + h - 2, y + h + 2, z - 0.6, z + 0.6)
    this.go(x, y, z0 - 2)
    this.landed.set(x, y, z0 - 3)
    things.forEach((kind, i) => this.thing(kind, x, 10, y, z0 - len * (i + 1) / (things.length + 1)))
    for (let z = z0 - 5; z > z1 + 3; z -= 9) this.gem(x, y + 1.2, z)
    this.x = x; this.z = z1; this.w = 10
    this.go(x, y, z1 + 1)
    return this
  }

  /** A frame standing in the air, to jump through. */
  private hoop(x: number, y: number, z: number) {
    const k = this.k.skin, a = 1.9, t = 0.22
    for (const s of [-1, 1]) {
      this.decor.span(k.cast, x + s * a, x + s * (a + t), y - a, y + a + t, z - 0.3, z + 0.3)
      this.decor.span(k.edge, x + s * (a - 0.05), x + s * a, y - a, y + a, z - 0.06, z + 0.06)
    }
    this.decor.span(k.cast, x - a - t, x + a + t, y + a, y + a + t, z - 0.3, z + 0.3)
    this.decor.span(k.edge, x - a, x + a, y + a - 0.05, y + a, z - 0.06, z + 0.06)
    // It hangs from a mast on a pier beside the gap.
    this.decor.span(k.cast, x + a + t, x + a + 1.6, y + a - 0.2, y + a + t, z - 0.2, z + 0.2)
    this.decor.span(k.wall, x + a + 1.2, x + a + 2.2, y - 90, y + a + 1.2, z - 0.5, z + 0.5)
    this.hoops.push({ at: this.world(x, y, z), r: 1.9 })
  }

  /**
   * A surf ramp: off the edge onto the steep face of a long ramp falling away ahead (its face towards `side`);
   * hold into it and ride, faster and faster, off its end onto a roof. Only on a leg heading the way the course
   * starts (the mover takes a ramp's line to run that way).
   */
  surf(side: number, len = 42, then: Parameters<Path['roof']>[0] = {}) {
    if (Math.abs(this.yaw) > 1e-6) throw new Error('a surf ramp goes on a leg heading the way the course starts')
    const x = this.x, y = this.y, z0 = this.z - 1, z1 = z0 - len, top = y + 1.2, fall = len * 0.13, ridge = x - side * 1.5, k = this.k.skin
    this.b.surfRamp(ridge, side, z0, z1, top, top - fall, 7.5, 1.05, { mat: k.run, surface: 'concrete' })
    this.b.span(ridge - side * 2.4, ridge, top - fall - 90, top - fall - 7.5, z0, z1, { mat: k.wall, surface: 'concrete', coarse: true })
    this.decor.rod(k.edge, v(ridge, top + 1.73, z0), v(ridge, top - fall + 1.73, z1), 0.06)
    this.decor.rod(k.mark, v(ridge + side * 4.2, top - 7.4, z0), v(ridge + side * 4.2, top - fall - 7.4, z1), 0.05)
    // The line to ride, lit along the face, and a gate over the way onto it.
    this.decor.rod(k.edge, v(ridge + side * 1.52, top - 2.55, z0), v(ridge + side * 1.52, top - fall - 2.55, z1), 0.04)
    for (const s of [-1, 1]) this.decor.span(k.cast, x + s * 2.6 - 0.2, x + s * 2.6 + 0.2, y, y + 4.6, this.z - 0.1, this.z - 0.5)
    this.decor.span(k.cast, x - 2.8, x + 2.8, y + 4.2, y + 4.8, this.z - 0.1, this.z - 0.5)
    this.decor.span(k.edge, x - 2.4, x + 2.4, y + 4.1, y + 4.2, this.z - 0.06, this.z - 0.12)
    this.go(x, y, this.z + 0.7, 'jump'); this.go(x, top - 2.6, z0 - 0.5, 'surf', -side)
    for (let i = 1; i < 5; i++) this.gem(x, top - fall * i / 5 - 1.7, z0 - len * i / 5)
    this.go(x, top - fall - 2.6, z1 + 1)
    // The roof it throws you onto: a little under the line you ride.
    this.y = top - fall - 4.1; this.z = z1 + 0.2
    return this.roof({ len: 30, ...then, gap: 0.01, jump: false })
  }

  /**
   * Walls facing each other over a drop, staggered: run the first, kick across to the next, and the next, and off
   * the last onto a roof.
   */
  chain(side: number, walls: number, { stage = 12, then = {} as Parameters<Path['roof']>[0] } = {}) {
    const cx = this.x, y = this.y, edge = this.z
    let s = side
    this.go(cx + s * 0.8, y, edge + 7, 'wall', s); this.go(cx + s * 0.8, y, edge + 0.7, 'jump')
    for (let i = 0; i < walls; i++) {
      const start = edge - i * stage
      this.k.runWallZ(cx + s * 1.8, s, start + (i === 0 ? 8 : 4), start - stage - 6, y, 8)
      this.gem(cx + s * 0.9, y + 2.4, start - stage * 0.5)
      if (i < walls - 1) this.go(cx + s * 0.8, y, start - stage + 1.5, 'walljump', -s)
      s = -s
    }
    this.x = cx; this.z = edge - walls * stage - 3
    return this.roof({ len: 26, ...then, gap: 0.01, dy: 0.8, jump: false })
  }

  /**
   * A secret line: on the side (`side`) of roof number `from` (in `roofs`) two blocks to climb, and from the top
   * of them an express zip to roof number `to`, landing `across` from its middle. False (and nothing built) if
   * the line would climb. Call before the scenery, which keeps clear of it.
   */
  secret(from: number, to: number, side: number, across = 0) {
    const f = this.roofs.at(from)!, t = this.roofs.at(to)!
    const px = f.x + side * (f.w / 2 - 1.2), pz = (f.z0 + f.z1) / 2, top = f.y + 2.4
    const perch = v(px, top, pz).applyMatrix4(f.frame), lands = v(t.x + across, t.y, t.z0 - Math.min(8, (t.z0 - t.z1) / 2)).applyMatrix4(t.frame)
    const out = lands.clone().sub(perch).setY(0).normalize()
    const a = perch.clone().addScaledVector(out, 1.7).setY(top + 3.3), b = lands.clone().setY(lands.y + 3.2)
    if (b.y > a.y - 1) return false
    const was = this.frame
    this.b.setFrame(f.frame); this.decor.frame = f.frame
    this.b.span(px - 0.9, px + 0.9, f.y, top, pz - 0.9, pz + 0.9, { mat: this.k.skin.cast, surface: 'concrete' })
    this.b.span(px - 0.8, px + 0.8, f.y, f.y + 1.2, pz + 0.9, pz + 2.5, { mat: this.k.skin.cast, surface: 'concrete' })
    this.decor.span(this.k.skin.mark, px - 0.9, px + 0.9, top - 0.08, top - 0.02, pz - 0.92, pz - 0.9)
    this.decor.frame = null
    this.decor.post('steel', perch.x - out.z * 0.7, top, top + 3.6, perch.z + out.x * 0.7, 0.09)
    this.decor.rod('steel', new THREE.Vector3(perch.x - out.z * 0.7, top + 3.3, perch.z + out.x * 0.7), a, 0.05)
    this.decor.post('steel', lands.x - out.z * 0.7, lands.y, lands.y + 3.5, lands.z + out.x * 0.7, 0.09)
    this.decor.rod('steel', new THREE.Vector3(lands.x - out.z * 0.7, lands.y + 3.2, lands.z + out.x * 0.7), b, 0.05)
    this.decor.rod('cable', a, b, 0.03)
    this.b.setFrame(was); this.decor.frame = was
    const zip = { a, b, express: true }
    this.zips.push(zip)
    this.secrets.push({ perch, zip, lands })
    this.diamonds.push({ at: perch.clone().setY(top + 1.2), rare: true, bonus: true })
    for (let d = 0, n = a.distanceTo(b); d < n; d += 8) this.keepClear.push(a.clone().lerp(b, d / n))
    return true
  }

  /** Slabs on pillars over the drop: each [gap, dx, dy, length, width]. */
  slabs(list: [number, number, number, number, number][]) {
    for (const [gap, dx, dy, len, w] of list) {
      const x = this.x + dx, y = this.y + dy, z0 = this.z - gap, z1 = z0 - len
      this.go(this.x + dx * 0.25, this.y, this.z + 0.7, 'jump')
      this.k.slab(x - w / 2, x + w / 2, z0, z1, y)
      this.gem(x, y + 1.2, (z0 + z1) / 2)
      this.go(x, y, Math.min(z0 - 1, (z0 + z1) / 2))
      this.x = x; this.y = y; this.z = z1; this.w = w
    }
    this.landed.set(this.x, this.y, this.z + 1)
    return this
  }

  /** A wall on `side` (+1: right) to run across a `chasm`, onto a roof (`then`) on the far side. */
  wallrun(side: number, chasm: number, then: Parameters<Path['roof']>[0] = {}) {
    const face = this.x + side * 1.55
    this.k.runWallZ(face, side, this.z + 8, this.z - chasm - 3, this.y)
    for (let z = this.z - 3; z > this.z - chasm + 2; z -= 5) this.gem(this.x + side * 0.9, this.y + 2.6, z)
    this.go(this.x + side * 0.8, this.y, this.z + 8, 'wall', side); this.go(this.x + side * 0.8, this.y, this.z + 0.7, 'jump')
    return this.roof({ dy: 0.8, len: 24, ...then, gap: chasm, jump: false })
  }

  /**
   * A spire: walls facing each other across a gap, staggered on the way, each higher than the last. Run the first
   * looking up and it climbs; jump to the next and climb that; off the last onto the roof at the top.
   * `rise`: how much higher each wall's top is; `stage`: how far on each wall starts.
   */
  spire(side: number, walls: number, { rise = 4.6, stage = 11, top = 0, then = {} as Parameters<Path['roof']>[0] } = {}) {
    const cx = this.x, y0 = this.y, edge = this.z
    let s = side
    this.go(cx + s * 0.8, y0, edge + 7, 'wallup', s); this.go(cx + s * 0.8, y0, edge + 0.7, 'jump')
    for (let i = 0; i < walls; i++) {
      const start = edge - i * stage, foot = y0 + i * rise
      this.k.climbWallZ(cx + s * 1.8, s, start + (i === 0 ? 8 : 4), start - stage - 6, foot, foot + rise + 9)
      this.gem(cx + s * 0.9, foot + rise * 0.6 + 1.5, start - stage * 0.45)
      if (i < walls - 1) this.go(cx + s * 0.8, foot, start - stage + 1.5, 'walljump', -s)
      s = -s
    }
    // The roof at the top starts where the last wall ends.
    const last = edge - (walls - 1) * stage - stage - 6
    const height = top || rise * (walls - 1) + 4.3
    this.x = cx; this.z = last
    return this.roof({ len: 26, ...then, gap: 0.01, dy: height, jump: false })
  }

  /** Walls to climb: each step `h` high, the last one a roof. Run at them and jump. */
  climb(steps: number[], { depth = 2.4, len = 18 } = {}) {
    let y = this.y, front = this.z
    const x = this.x, w = Math.min(this.w, 10)
    steps.forEach((h, i) => {
      const deep = i === steps.length - 1 ? len : depth
      this.k.ledge(x - w / 2, x + w / 2, front, deep, y, h)
      this.go(x, y, front + 1.6, 'jump')
      y += h; front -= deep
      this.gem(x, y + 1.2, front + deep / 2)
    })
    this.y = y; this.z = front
    this.landed.set(x, y, front + len - 2)
    this.go(x, y, front + len - 3)
    return this
  }

  /** A vent near the edge you are on that throws you up `up` m/s, onto a roof `gap` on and `dy` higher. */
  launch(up: number, then: Parameters<Path['roof']>[0] = {}) {
    const at = v(this.x, this.y, this.z + 3.4), wide = Math.min(this.w, 10) / 2 - 0.4
    this.k.vent(at.x, at.y, at.z, wide, 1.5)
    this.vents.push({ at: this.world(at.x, at.y, at.z), half: 1.5, wide, up, yaw: this.yaw })
    this.go(at.x, at.y, at.z + 1.5)
    this.gem(at.x, at.y + 5.5, at.z - 5, true)
    return this.roof({ gap: 4, dy: 4, len: 26, ...then, jump: false })
  }

  /**
   * A bridge that curves: a walkway from the edge you are on, `len` on and bending `bend` to the side, standing
   * on one great pier under its middle, then a roof.
   */
  bridge(len: number, bend: number, then: Parameters<Path['roof']>[0] = {}) {
    const x = this.x, y = this.y, z = this.z
    const pts: [number, number][] = [[x, z + 0.4], [x + bend * 0.12, z - len * 0.25], [x + bend * 0.5, z - len * 0.5], [x + bend * 0.88, z - len * 0.75], [x + bend, z - len - 0.4]]
    this.k.walkway(pts, y, 2.8)
    const [mx, mz] = pts[2]
    this.decor.drum(this.k.skin.wall, mx, y - 90, y - 2.4, mz, 2.2, 0.8)
    this.decor.drum(this.k.skin.wall, mx, y - 2.4, y - 1.2, mz, 4.2)
    for (const [px, pz] of pts.slice(1, 4)) { this.go(px, y, pz); this.gem(px, y + 1.2, pz) }
    this.x = x + bend; this.z = z - len
    return this.roof({ len: 24, ...then, gap: 0.01, jump: false })
  }

  /** A narrow rail across a drop, `len` long, then a roof. */
  rail(len: number, then: Parameters<Path['roof']>[0] = {}) {
    this.k.rail(this.x, this.z, this.z - len, this.y)
    for (let z = this.z - 6; z > this.z - len + 3; z -= 6) this.gem(this.x, this.y + 1.2, z)
    this.go(this.x, this.y, this.z - len / 2)
    this.z -= len
    return this.roof({ len: 24, ...then, gap: 0.01, jump: false })
  }

  private seed = 1
  private rnd() { const s = Math.sin(++this.seed * 12.9898) * 43758.5453; return s - Math.floor(s) }
  /** What a real roof has: a low wall along each side, and things standing by it, off the line. */
  private dress(x: number, y: number, z0: number, z1: number, w: number, things: number, walls: 'none' | 'left' | 'right' | 'both' = 'none', wallH = 22, bonus?: 'left' | 'right') {
    const walled = (s: number) => walls === 'both' || (s < 0 ? walls === 'left' : walls === 'right')
    if (bonus && w >= 8) {
      // A bonus line: up the marked wall onto a deck, three rose diamonds, and down again.
      const s = bonus === 'left' ? -1 : 1, d = this.k.bonusClimb(x + s * (w / 2 - 0.3), s, z0 - 4, y)
      for (const z of [d.z0, (d.z0 + d.z1) / 2, d.z1]) this.bonusGem(d.x, d.y + 1.2, z)
    }
    if (w >= 8) for (const s of [-1, 1]) {
      if (walled(s)) { this.k.megaWall(x + s * w / 2, s, z0, z1, y, wallH + (s > 0 ? 3 : 0), ++this.seed); continue }
      this.b.span(x + s * (w / 2 - 0.3), x + s * w / 2, y, y + 0.85, z0 - 0.8, z1 + 0.8, { mat: this.k.skin.cast, surface: 'concrete' })
      this.decor.span(this.k.skin.cast, x + s * (w / 2 - 0.36), x + s * (w / 2 + 0.06), y + 0.85, y + 0.95, z0 - 0.8, z1 + 0.8)
    }
    if (walls === 'both') {
      // A canyon: beams across overhead and cables slung between the walls.
      for (let z = z0 - 6; z > z1 + 4; z -= 13) { this.k.beamAcross(x - w / 2, x + w / 2, z, y, 7.4 + this.rnd() * 3); if (this.rnd() < 0.6) this.k.cables(x - w / 2, x + w / 2, z - 5, y + 9 + this.rnd() * 3) }
    }
    if (w >= 8 && things < 4) this.clutter(x, z0 - 4, z1 + 4, w, walled(-1) || bonus === 'left', walled(1) || bonus === 'right')
  }

  /**
   * Rooftop things, both sides, between z0 and z1 (z0 > z1). Nothing of it is in your way: the small things sit
   * tight against the low wall (the roof's middle seven metres are always clear), and the big ones (a water
   * tank, a stair hut, an aerial) stand outside the roof on brackets of their own.
   */
  private clutter(x: number, z0: number, z1: number, w: number, skipLeft = false, skipRight = false) {
    const y = this.y
    for (let z = z0; z > z1; z -= 6 + this.rnd() * 7) for (const s of [-1, 1]) {
      if (this.rnd() < 0.45 || (s < 0 ? skipLeft : skipRight)) continue
      const px = x + s * (w / 2 - 0.9), out = x + s * (w / 2 + 1.5), k = this.rnd()
      const bracket = (half: number) => {
        this.decor.span(this.k.skin.cast, out - half, out + half, y - 0.5, y, z - half, z + half)
        this.decor.span(this.k.skin.cast, out - 0.4, out + 0.4, y - 4, y - 0.5, z - 0.4, z + 0.4)
      }
      if (k < 0.24) { this.decor.prop('exterior_aircon_unit', px, y, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0.8); this.b.span(px - 0.4, px + 0.4, y, y + 0.8, z - 0.5, z + 0.5, { mat: 'none' }) }
      else if (k < 0.34) { this.decor.prop('portable_generator', px, y, z, this.rnd() * 6.28, 0.9); this.b.span(px - 0.4, px + 0.4, y, y + 0.65, z - 0.45, z + 0.45, { mat: 'none' }) }
      else if (k < 0.42) for (let i = 0; i < 2; i++) this.decor.prop(this.rnd() < 0.5 ? 'Barrel_01' : 'plastic_crate_01', px + s * 0.1, y, z + (i - 0.5) * 0.8, this.rnd() * 6.28, 0.85)
      else if (k < 0.5) {
        // Builders' leftovers: cement bags stacked, a gas bottle.
        for (let i = 0; i < 3; i++) this.decor.prop('cement_bag', px + s * 0.15, y + i * 0.17, z + (this.rnd() - 0.5) * 0.1, Math.PI / 2 + this.rnd() * 0.3)
        this.decor.prop('propane_tank', px + s * 0.2, y, z - 0.9, this.rnd() * 6.28)
      }
      else if (k < 0.66) {
        // A water tank on legs, out on its bracket.
        bracket(1.4)
        for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) this.decor.post('steel', out + a, y, y + 1.6, z + b, 0.07)
        this.decor.post('tank', out, y + 1.6, y + 3.6, z, 1.05); this.decor.post(this.k.skin.cast, out, y + 3.6, y + 3.8, z, 1.1)
      } else if (k < 0.78) {
        // An aerial and a dish, on the wall itself.
        const ax = x + s * (w / 2 - 0.15)
        this.decor.post('steel', ax, y + 0.9, y + 5 + this.rnd() * 3, z, 0.05)
        this.decor.rod('steel', new THREE.Vector3(ax - 0.6, y + 3.8, z), new THREE.Vector3(ax + 0.6, y + 3.8, z), 0.03)
        this.decor.blob('metal', ax, y + 1.5, z + 0.8, 0.7, 0.7, 0.2)
      } else if (k < 0.86) {
        // A lamp on the wall, light pooling on the roof under it.
        const lx = x + s * (w / 2 - 0.15)
        this.decor.post('steel', lx, y + 0.9, y + 4.2, z, 0.06)
        this.decor.rod('steel', new THREE.Vector3(lx, y + 4.2, z), new THREE.Vector3(lx - s * 1.1, y + 4.2, z), 0.05)
        this.decor.span(this.k.skin.lamp, lx - s * 1.35, lx - s * 0.85, y + 4.08, y + 4.16, z - 0.14, z + 0.14)
        this.decor.decal(this.k.skin.pool, lx - s * 1.6, y + 0.03, z, 6, 6, 'up')
      } else if (k < 0.92) {
        // A skylight, flush enough to run over.
        this.decor.span(this.k.skin.cast, px - 0.7, px + 0.7, y, y + 0.06, z - 1.2, z + 1.2)
        this.decor.span('glassRoof', px - 0.6, px + 0.6, y + 0.06, y + 0.1, z - 1.1, z + 1.1)
      } else {
        // A stair hut with a door and a lamp, out on its bracket.
        bracket(1.7)
        this.decor.span(this.k.skin.panel, out - 1.3, out + 1.3, y, y + 2.6, z - 1.6, z + 1.6)
        this.decor.span('dark', out - s * 1.31, out - s * 1.35, y, y + 2.1, z - 0.5, z + 0.5)
        this.decor.span(this.k.skin.lamp, out - s * 1.32, out - s * 1.38, y + 2.25, y + 2.35, z - 0.25, z + 0.25)
      }
    }
  }

  /** A zip line from a pole by the far edge, `len` on and `drop` down to a roof. Jump at it and you ride it. */
  zip(len: number, drop: number, then: Parameters<Path['roof']>[0] = {}) {
    const a = this.world(this.x, this.y + 3.6, this.z + 1.2), b = this.world(this.x, this.y - drop + 2.7, this.z - len - 4)
    for (const [p, h] of [[this.world(this.x, this.y, this.z + 1.2), 4.2], [this.world(this.x, this.y - drop, this.z - len - 4), 3.3]] as const) {
      const f = this.decor.frame; this.decor.frame = null
      this.decor.post('steel', p.x + 0.6, p.y, p.y + h, p.z, 0.12)
      this.decor.rod('steel', new THREE.Vector3(p.x + 0.6, p.y + h - 0.5, p.z), new THREE.Vector3(p.x, p.y + h - 0.5, p.z), 0.06)
      this.decor.frame = f
    }
    const f = this.decor.frame; this.decor.frame = null
    this.decor.rod('cable', a, b, 0.035)
    this.decor.frame = f
    this.zips.push({ a, b })
    this.go(this.x, this.y, this.z + 4.5, 'jump')
    this.gem(this.x, this.y - drop * 0.5 + 0.5, this.z - len / 2)
    return this.roof({ len: 26, ...then, gap: len, dy: -drop, jump: false })
  }

  /** A slope down to slide on, `len` long, falling `drop`, then a roof at its foot. */
  slope(len: number, drop: number, then: Parameters<Path['roof']>[0] = {}) {
    const x = this.x, w = Math.min(this.w, 8)
    this.b.ramp(x, w, this.z, this.y, this.z - len, this.y - drop, this.y - drop - 6, { mat: this.k.skin.floor, surface: 'concrete' })
    for (const s of [-1, 1]) this.decor.rod(this.k.skin.edge, new THREE.Vector3(x + s * w / 2, this.y + 0.05, this.z), new THREE.Vector3(x + s * w / 2, this.y - drop + 0.05, this.z - len), 0.05)
    this.go(x, this.y, this.z - 1.5, 'slide')
    this.gem(x, this.y - drop / 2 + 0.6, this.z - len / 2)
    this.z -= len; this.y -= drop
    this.go(x, this.y, this.z - 1.2, 'stand')
    return this.roof({ len: 24, ...then, gap: 0.01, jump: false })
  }

  /**
   * The big run: a long steep slope down from a start gate, a short flat at its foot with a vent that throws you
   * out over a wide gap, and a long roof to come down on. Slide the slope and you leave the ground very fast.
   */
  skijump(len = 72, drop = 24, gap = 14, then: Parameters<Path['roof']>[0] = {}) {
    const k = this.k.skin, x = this.x, y = this.y, z = this.z, w = Math.min(this.w, 8)
    // The start gate over the top of the run.
    for (const s of [-1, 1]) { this.decor.span(k.cast, x + s * (w / 2 + 0.9) - 0.35, x + s * (w / 2 + 0.9) + 0.35, y, y + 7, z - 0.6, z + 0.6); this.decor.span(k.mark, x + s * (w / 2 + 0.52), x + s * (w / 2 + 0.56), y + 0.4, y + 6.4, z - 0.08, z + 0.08) }
    this.decor.span(k.cast, x - w / 2 - 1.6, x + w / 2 + 1.6, y + 7, y + 8.2, z - 0.8, z + 0.8)
    this.decor.span(k.mark, x - w / 2 - 0.4, x + w / 2 + 0.4, y + 6.9, y + 6.96, z + 0.62, z + 0.66)
    this.b.ramp(x, w, z, y, z - len, y - drop, y - drop - 6, { mat: k.floor, surface: 'concrete' })
    for (const s of [-1, 1]) {
      this.decor.rod(k.edge, v(x + s * w / 2, y + 0.05, z), v(x + s * w / 2, y - drop + 0.05, z - len), 0.06)
      // A low side wall down each edge, and the legs the run stands on.
      this.decor.rod(k.cast, v(x + s * (w / 2 + 0.25), y + 0.3, z), v(x + s * (w / 2 + 0.25), y - drop + 0.3, z - len), 0.3)
      for (let d = 8; d < len - 2; d += 12) { const py = y - drop * d / len; this.decor.span(k.cast, x + s * (w / 2 - 0.6) - 0.4, x + s * (w / 2 - 0.6) + 0.4, py - 90, py - 5.5, z - d - 0.4, z - d + 0.4) }
    }
    // Chevrons of light down the middle: the way is down.
    for (let d = 10; d < len - 6; d += 12) { const py = y - drop * d / len + 0.03, pz = z - d; for (const s of [-1, 1]) this.decor.rod(k.edge, v(x, py - 0.45 * drop / len, pz - 0.9), v(x + s * 1.5, py + 0.3 * drop / len, pz + 0.6), 0.035) }
    this.go(x, y, z - 1.5, 'slide')
    for (const t of [0.25, 0.5, 0.75]) this.gem(x, y - drop * t + 0.7, z - len * t)
    this.z -= len; this.y -= drop
    this.go(x, this.y, this.z - 1.2, 'stand')
    this.roof({ len: 12, w, gap: 0.01, jump: false })
    return this.launch(16, { gap, dy: -3, len: 64, ...then })
  }

  /**
   * A corridor through the inside of a great block: walls close on both sides, a ribbed ceiling, lamps down the
   * walls pooling light, pipes in the corners, the mass of the building over it. `things` as on a roof.
   */
  corridor(len = 30, { things = [] as Thing[], over = 16 } = {}) {
    const x = this.x, y = this.y, z0 = this.z, z1 = z0 - len, w = 7, o = w / 2 + 3.5, k = this.k.skin, h = 4.6
    this.k.block(x - o, x + o, z0, z1, y)
    for (const s of [-1, 1]) this.b.span(x + s * w / 2, x + s * o, y, y + h, z0, z1, { mat: k.wall, surface: 'concrete' })
    this.b.span(x - o, x + o, y + h, y + h + 1.2, z0, z1, { mat: k.wall, surface: 'concrete' })
    this.decor.span(k.wall, x - o, x + o, y + h + 1.2, y + h + over, z0, z1)
    this.decor.span(k.cast, x - o - 0.5, x + o + 0.5, y + h + over, y + h + over + 1.2, z0 + 0.5, z1 - 0.5)
    // The mouths: a deep frame round each end, a strip of light over the way in.
    for (const z of [z0, z1]) {
      const f = z === z0 ? 1 : -1
      for (const s of [-1, 1]) this.decor.span(k.cast, x + s * w / 2, x + s * (w / 2 + 0.8), y, y + h + 0.9, z, z + f * 0.6)
      this.decor.span(k.cast, x - w / 2 - 0.8, x + w / 2 + 0.8, y + h, y + h + 0.9, z, z + f * 0.6)
      this.decor.span(k.lamp, x - 1.6, x + 1.6, y + h - 0.12, y + h - 0.04, z + f * 0.2, z + f * 0.5)
    }
    for (let z = z0 - 2; z > z1 + 1; z -= 4) this.decor.span(k.cast, x - w / 2, x + w / 2, y + h - 0.4, y + h, z - 0.25, z + 0.25)
    for (const s of [-1, 1]) for (const [dy, rad] of [[0.25, 0.1], [0.5, 0.06]] as const) this.decor.rod('pipe', v(x + s * (w / 2 - 0.2), y + h - dy, z0 - 0.3), v(x + s * (w / 2 - 0.2), y + h - dy, z1 + 0.3), rad)
    let side = 1
    for (let z = z0 - 4; z > z1 + 2; z -= 6.5) {
      const fx = x + side * (w / 2 - 0.02)
      this.decor.span('dark', fx - side * 0.3, fx, y + 2.9, y + 3.05, z - 0.45, z + 0.45)
      this.decor.span(k.lamp, fx - side * 0.26, fx - side * 0.04, y + 2.82, y + 2.9, z - 0.36, z + 0.36)
      this.decor.decal(k.pool, fx - side * 0.03, y + 1.7, z, 4.2, 3.2, side > 0 ? 'x-' : 'x+')
      this.decor.decal(k.pool, x + side * 1.4, y + 0.03, z, 5, 6, 'up')
      side = -side
    }
    this.go(x, y, z0 - 2)
    this.landed.set(x, y, z0 - 3)
    things.forEach((kind, i) => this.thing(kind, x, w, y, z0 - len * (i + 1) / (things.length + 1)))
    for (let z = z0 - 5; z > z1 + 3; z -= 9) this.gem(x, y + 1.2, z)
    this.x = x; this.z = z1; this.w = w
    this.go(x, y, z1 + 1)
    return this
  }

  /** Great structures standing round the course: `kinds` in turn, low near the line, tall further off. */
  megastructures(count: number, kinds: Structure[], { near = 30, far = 230, seed = 1, low = 0, scale = 1, signs = 0 } = {}) {
    const k = this.k.skin
    this.scenery(count, (x, z, n, r) => {
      const d = Math.min(...this.route.map(q => Math.hypot(q.at.x - x, q.at.z - z)))
      const kind = kinds[n % kinds.length], size = (kind === 'cooling' ? 34 + r(1) * 22 : kind === 'stack' ? 16 + r(1) * 14 : 12 + r(1) * 16) * scale
      if (!this.clear(x, z, kind === 'viaduct' || kind === 'crane' ? size * 2.3 : kind === 'slab' || kind === 'boxes' ? size * 0.9 : size / 2 + 2, 14)) return 0
      const top = low + (d < 70 ? 8 + r(2) * 26 : 30 + r(2) * 110) * (kind === 'viaduct' ? 0.4 : kind === 'cooling' ? 0.8 : 1) * scale
      megastructure(this.decor, kind, x, z, size, top, k, r, signs)
      return size
    }, { near, far, seed })
  }

  /**
   * Masts down the open sides of the long roofs: a slim post every fourteen metres with an arm over the edge and
   * a light under it, a wire from each to the next. They stand off the roof, in step with the way you run, so
   * they stream past at speed. Call after the secret lines are laid (they keep clear of them).
   */
  masts(every = 14) {
    const k = this.k.skin, keep = this.decor.frame
    for (const r of this.roofs) {
      if (!r.open || r.z0 - r.z1 < 34 || r.w > 13) continue
      this.decor.frame = r.frame
      for (const s of [-1, 1]) {
        if (!r.open[s < 0 ? 0 : 1]) continue
        const x = r.x + s * (r.w / 2 + 3.3), top = r.y + 8.6
        let last: THREE.Vector3 | null = null
        for (let z = r.z0 - 7; z > r.z1 + 5; z -= every) {
          const at = v(x, r.y, z).applyMatrix4(r.frame)
          if (this.keepClear.some(q => Math.hypot(q.x - at.x, q.z - at.z) < 10)) { last = null; continue }
          this.decor.span(k.cast, x - 0.2, x + 0.2, r.y - 90, top, z - 0.2, z + 0.2)
          this.decor.span(k.cast, x - 0.34, x + 0.34, r.y - 1.4, r.y - 1, z - 0.34, z + 0.34)
          this.decor.rod(k.cast, v(x, top - 0.3, z), v(x - s * 2.2, top + 0.5, z), 0.09)
          this.decor.span(k.edge, x - s * 2.3, x - s * 1.5, top + 0.36, top + 0.42, z - 0.07, z + 0.07)
          const tip = v(x, top, z)
          if (last) this.decor.rod('cable', last, tip, 0.025)
          last = tip
        }
      }
    }
    this.decor.frame = keep
  }

  /** The end: a last roof with the way through to somewhere else in the middle of it. */
  end(len = 34) {
    if (Math.abs(this.yaw) > 1e-6) throw new Error('a course must end heading the way it started (its turns add up to none)')
    this.roof({ len, w: 16 })
    const c = this.world(this.x, this.y, this.z + len * 0.45)
    const finish = { z: c.z, x0: c.x - 8, x1: c.x + 8, y: this.y }
    this.go(this.x, this.y, this.z + len * 0.45 - 4)
    return finish
  }

  /** Scenery beside the course, never on or over its line: `make` draws one at (x, z), `size` across. */
  scenery(count: number, make: (x: number, z: number, n: number, r: (k: number) => number) => number, { near = 26, far = 150, seed = 1 } = {}) {
    const r = (n: number) => { const s = Math.sin((n + seed * 97) * 127.1) * 43758.5; return s - Math.floor(s) }
    const f = this.decor.frame, ft = this.decor.frameTurn
    this.decor.frame = null; this.decor.frameTurn = 0; this.b.setFrame(null)
    const pts = this.route.map(p => p.at)
    for (let i = 0; i < count; i++) {
      // A point somewhere along the line (or a little past either end), and out to one side of it.
      const k = Math.min(pts.length - 2, Math.floor(r(i) * (pts.length - 1))), a = pts[k], b = pts[k + 1]
      const t = r(i + 300), at = a.clone().lerp(b, t), dir = b.clone().sub(a).setY(0)
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
      dir.normalize()
      const side = r(i + 100) < 0.5 ? -1 : 1, off = near + r(i + 200) * (far - near)
      const x = at.x + dir.z * side * off, z = at.z - dir.x * side * off
      make(x, z, i, n => r(i * 13 + n))
    }
    this.decor.frame = f; this.decor.frameTurn = ft; if (f) this.b.setFrame(f)
  }

  /** True if (x, z) with half-size `half` keeps clear of the line. */
  /**
   * Is a thing of half-width `half` at (x, z) clear of the way? Measured to the line between each point of the
   * route and the next, not only to the points (from 0.79.0: on a long ramp or a launch the points are far apart,
   * and a tower stood on The Deep's surf ramp between two of them).
   */
  clear(x: number, z: number, half: number, margin = 12) {
    const r = this.route, room = half + margin
    for (let i = 0; i < r.length; i++) {
      const a = r[i].at, b = r[Math.min(r.length - 1, i + 1)].at
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0
      if (Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < room) return false
    }
    return !this.keepClear.some(p => Math.hypot(p.x - x, p.z - z) < half + 7)
  }

  finish(finish: Course['finish']): Course & { vents: Vent[]; zips: Zip[]; boosts: Boost[]; hoops: Hoop[]; swings: Swing[]; secrets: Secret[]; guards: { at: THREE.Vector3; yaw: number }[] } {
    this.b.setFrame(null); this.decor.frame = null
    return { swings: this.swings, zips: this.zips, boosts: this.boosts, hoops: this.hoops, secrets: this.secrets, guards: this.guards,
      geometry: this.b.finish(), decor: this.decor.finish(), props: this.decor.props, diamonds: this.diamonds,
      checkpoints: this.checkpoints, route: this.route, lights: this.lights, finish, vents: this.vents,
    }
  }
}
