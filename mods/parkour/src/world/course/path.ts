import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { Decor } from '../endless/decor'
import { Kit, type Skin } from './kit'
import type { Checkpoint, Course, RouteAct, RoutePoint } from './monolith'

/**
 * Lays out a course as a run of pieces, always heading -z: roofs with things to jump and slide under, gaps,
 * slabs on pillars, walls to run across a chasm, spires of facing walls to run up, ledges to climb, vents that
 * throw you up, narrow rails. Each piece starts where the last one ends (`x`, `y`: the middle and top of the
 * surface you are on; `z`: its far edge) and adds the line a good run takes (the checks' bot runs it).
 */

export type Thing = 'pipes' | 'beam' | 'crates' | 'fence' | 'ac' | 'kerb' | 'duct'
/** An updraft across a roof: `half` deep each side of `at` along its heading (`yaw`), `wide` each side across. */
export type Vent = { at: THREE.Vector3; half: number; wide: number; up: number; yaw: number }
/** A zip line from `a` (high) to `b` (lower): catch it in the air and ride it down. */
export type Zip = { a: THREE.Vector3; b: THREE.Vector3 }

/** Is (x, y, z) inside the vent's grate (and standing on it)? */
export function onVent(v: Vent, feet: THREE.Vector3) {
  const dx = feet.x - v.at.x, dz = feet.z - v.at.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw)
  const across = dx * c - dz * s, along = dx * s + dz * c
  return Math.abs(across) < v.wide && Math.abs(along) < v.half && Math.abs(feet.y - v.at.y) < 0.6
}

/** The zip line within reach of hands raised over `feet`, and how far along it: null if none. */
export function nearZip(zips: Zip[], feet: THREE.Vector3) {
  const hands = feet.clone().setY(feet.y + 2.05)
  for (const z of zips) {
    const d = z.b.clone().sub(z.a), len2 = d.lengthSq()
    const t = Math.max(0, Math.min(1, hands.clone().sub(z.a).dot(d) / len2))
    if (t > 0.85) continue
    const near = z.a.clone().addScaledVector(d, t)
    if (near.distanceTo(hands) < 1.15) return { zip: z, t }
  }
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

  /** Something across a roof at z: to jump, or (beam, duct) to slide under. Adds its line. */
  private thing(kind: Thing, x: number, w: number, y: number, z: number) {
    const x0 = x - w / 2, x1 = x + w / 2
    if (kind === 'pipes') { this.k.pipes(x0, x1, z, y); this.go(x, y, z + 2.6, 'jump'); this.gem(x, y + 1.8, z) }
    else if (kind === 'beam' || kind === 'duct') {
      this.k.beam(x0, x1, z, y, true, kind === 'duct' ? 2.4 : 1, 1.15, kind === 'duct' ? 'metal' : this.k.skin.cast)
      if (kind === 'duct') for (const s of [-1, 1]) this.decor.box('frame', x + s * (w / 2 - 0.3), y + 0.6, z, 0.3, 1.2, 0.3)
      this.go(x, y, z + 3.6, 'slide'); this.go(x, y, z - (kind === 'duct' ? 3.4 : 2.6), 'stand'); this.gem(x, y + 0.5, z)
    } else {
      const h = kind === 'kerb' ? 0.5 : kind === 'fence' ? 0.9 : kind === 'ac' ? 0.85 : 0.8
      this.k.hurdle(x0, x1, z, y, h, kind)
      this.go(x, y, z + 2.9, 'jump'); this.gem(x, y + h + 1.1, z)
    }
  }

  /**
   * A roof: `gap` beyond the edge you are on (0: carries straight on), moved `dx` sideways and `dy` up or down,
   * `len` long and `w` wide, with `things` spaced along it.
   */
  roof({ gap = 0, dx = 0, dy = 0, len = 30, w = 10, things = [] as Thing[], jump = true, mat }: { gap?: number; dx?: number; dy?: number; len?: number; w?: number; things?: Thing[]; jump?: boolean; mat?: string } = {}) {
    const x = this.x + dx, y = this.y + dy, z0 = this.z - gap, z1 = z0 - len
    if (gap > 0 && jump) { this.go(this.x + dx * 0.25, this.y, this.z + 0.7, 'jump'); this.gem(this.x + dx * 0.5, Math.max(this.y, y) + 1.6, this.z - gap / 2) }
    this.k.block(x - w / 2, x + w / 2, z0, z1, y, mat)
    this.go(x, y, z0 - 2.5)
    this.landed.set(x, y, z0 - 3)
    things.forEach((kind, i) => this.thing(kind, x, w, y, z0 - len * (i + 1) / (things.length + 1)))
    this.dress(x, y, z0, z1, w, things.length)
    this.x = x; this.y = y; this.z = z1; this.w = w
    return this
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
  private dress(x: number, y: number, z0: number, z1: number, w: number, things: number) {
    if (w >= 8) for (const s of [-1, 1]) {
      this.b.span(x + s * (w / 2 - 0.3), x + s * w / 2, y, y + 0.85, z0 - 0.8, z1 + 0.8, { mat: this.k.skin.cast, surface: 'concrete' })
      this.decor.span(this.k.skin.cast, x + s * (w / 2 - 0.36), x + s * (w / 2 + 0.06), y + 0.85, y + 0.95, z0 - 0.8, z1 + 0.8)
    }
    if (w >= 8 && things < 4) this.clutter(x, z0 - 4, z1 + 4, w)
  }

  /** Rooftop things by the low walls, both sides, between z0 and z1 (z0 > z1): plant, tanks, a stair hut. */
  private clutter(x: number, z0: number, z1: number, w: number) {
    const y = this.y
    for (let z = z0; z > z1; z -= 3.5 + this.rnd() * 4) for (const s of [-1, 1]) {
      if (this.rnd() < 0.35) continue
      const px = x + s * (w / 2 - 1.3), k = this.rnd()
      if (k < 0.3) { this.decor.prop('exterior_aircon_unit', px, y, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0.9); this.b.span(px - 0.55, px + 0.55, y, y + 0.9, z - 0.5, z + 0.5, { mat: 'none' }) }
      else if (k < 0.45) { this.decor.prop('portable_generator', px, y, z, this.rnd() * 6.28); this.b.span(px - 0.5, px + 0.5, y, y + 0.7, z - 0.5, z + 0.5, { mat: 'none' }) }
      else if (k < 0.6) for (let i = 0; i < 3; i++) this.decor.prop(this.rnd() < 0.5 ? 'Barrel_01' : 'plastic_crate_01', px + (this.rnd() - 0.5) * 0.6, y, z + (i - 1) * 0.75, this.rnd() * 6.28, 0.9)
      else if (k < 0.72) {
        // A water tank on legs.
        const tx = x + s * (w / 2 - 1.6)
        for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) this.decor.post('steel', tx + a, y, y + 1.6, z + b, 0.07)
        this.decor.post('tank', tx, y + 1.6, y + 3.6, z, 1.05); this.decor.post(this.k.skin.cast, tx, y + 3.6, y + 3.8, z, 1.1)
        this.b.span(tx - 1.1, tx + 1.1, y, y + 3.8, z - 1.1, z + 1.1, { mat: 'none' })
      } else if (k < 0.82) {
        // An aerial and a dish.
        this.decor.post('steel', px, y, y + 4 + this.rnd() * 3, z, 0.05)
        this.decor.rod('steel', new THREE.Vector3(px - 0.6, y + 3, z), new THREE.Vector3(px + 0.6, y + 3, z), 0.03)
        this.decor.blob('metal', px, y + 0.6, z + 0.8, 0.9, 0.9, 0.25)
      } else if (k < 0.92) {
        // A skylight.
        this.b.span(px - 0.7, px + 0.7, y, y + 0.35, z - 1.2, z + 1.2, { mat: this.k.skin.cast, surface: 'concrete' })
        this.decor.span('glassRoof', px - 0.6, px + 0.6, y + 0.35, y + 0.6, z - 1.1, z + 1.1)
      } else {
        // A stair hut with a door and a lamp.
        const hx = x + s * (w / 2 - 1.5)
        this.b.span(hx - 1.2, hx + 1.2, y, y + 2.6, z - 1.6, z + 1.6, { mat: this.k.skin.panel, surface: 'concrete' })
        this.decor.span('dark', hx - s * 1.21, hx - s * 1.25, y, y + 2.1, z - 0.5, z + 0.5)
        this.decor.span(this.k.skin.lamp, hx - s * 1.22, hx - s * 1.28, y + 2.25, y + 2.35, z - 0.25, z + 0.25)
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
  clear(x: number, z: number, half: number, margin = 12) { return !this.route.some(p => Math.hypot(p.at.x - x, p.at.z - z) < half + margin) }

  finish(finish: Course['finish']): Course & { vents: Vent[]; zips: Zip[] } {
    this.b.setFrame(null); this.decor.frame = null
    return { zips: this.zips,
      geometry: this.b.finish(), decor: this.decor.finish(), props: this.decor.props, diamonds: this.diamonds,
      checkpoints: this.checkpoints, route: this.route, lights: this.lights, finish, vents: this.vents,
    }
  }
}
