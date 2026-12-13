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
/** An updraft across a roof: `half` deep each side of `at` along z, `wide` each side across. */
export type Vent = { at: THREE.Vector3; half: number; wide: number; up: number }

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
  x = 0; y = 0; z = 0; w = 10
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

  go(x: number, y: number, z: number, act?: RouteAct, side?: number) { this.route.push({ at: v(x, y, z), act, side }) }
  /** A diamond; every fifth is a rose one, worth more. */
  gem(x: number, y: number, z: number, rare = false) { this.diamonds.push({ at: v(x, y, z), rare: rare || ++this.gems % 5 === 0 }) }
  checkpoint(name: string) { this.checkpoints.push({ at: this.landed.clone().setY(this.landed.y + 0.05), yaw: 0, name }) }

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
    this.vents.push({ at, half: 1.5, wide, up })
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

  /** The end: a last roof with the way through to somewhere else in the middle of it. */
  end(len = 34) {
    this.roof({ len, w: 16 })
    const finish = { z: this.z + len * 0.45, x0: this.x - 8, x1: this.x + 8, y: this.y }
    this.go(this.x, this.y, finish.z - 4)
    return finish
  }

  /** Scenery beside the course, never on or over its line: `make` draws one at (x, z), `size` across. */
  scenery(count: number, make: (x: number, z: number, n: number, r: (k: number) => number) => number, { near = 26, far = 150, seed = 1 } = {}) {
    const r = (n: number) => { const s = Math.sin((n + seed * 97) * 127.1) * 43758.5; return s - Math.floor(s) }
    const zs = this.route.map(p => p.at.z), z0 = Math.max(...zs) + 30, z1 = Math.min(...zs) - 30
    for (let i = 0; i < count; i++) {
      const z = z0 + (z1 - z0) * r(i), side = r(i + 100) < 0.5 ? -1 : 1
      // Near the line at this z.
      const nearest = this.route.reduce((a, p) => Math.abs(p.at.z - z) < Math.abs(a.at.z - z) ? p : a)
      const x = nearest.at.x + side * (near + r(i + 200) * (far - near))
      const size = make(x, z, i, k => r(i * 13 + k))
      void size
    }
  }

  /** True if (x, z) with half-size `half` keeps clear of the line. */
  clear(x: number, z: number, half: number, margin = 12) { return !this.route.some(p => Math.hypot(p.at.x - x, p.at.z - z) < half + margin) }

  finish(finish: Course['finish']): Course & { vents: Vent[] } {
    return {
      geometry: this.b.finish(), decor: this.decor.finish(), props: this.decor.props, diamonds: this.diamonds,
      checkpoints: this.checkpoints, route: this.route, lights: this.lights, finish, vents: this.vents,
    }
  }
}
