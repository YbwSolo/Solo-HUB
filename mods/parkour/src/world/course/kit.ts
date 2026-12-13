import * as THREE from 'three'
import type { WorldBuilder } from '../builder'
import type { Decor } from '../endless/decor'

/**
 * The pieces a handmade course is built from: slabs on pillars over the drop, walls to run, beams to slide
 * under, tunnels, ramps, ledges to climb, walkways that curve, monuments that are only there to be looked at.
 * Everything you can touch goes in the builder (collision and drawing); everything you only see goes in decor.
 */
/** Which materials a place is made of: Section 01's pale concrete, a rain-soaked roof, a frozen plant, a ruin. */
export type Skin = { floor: string; panel: string; cast: string; run: string; edge: string; lamp: string; mark: string; wall: string; slit: string; pool: string }
export const CONCRETE: Skin = { floor: 'courseFloor', panel: 'coursePanel', cast: 'courseCast', run: 'runwall', edge: 'lightStrip', lamp: 'lampWarm', mark: 'lightRed', wall: 'formPale', slit: 'slitWarm', pool: 'poolWarm' }

export class Kit {
  constructor(readonly b: WorldBuilder, readonly decor: Decor, public skin: Skin = CONCRETE) {}

  /** A slab you run on: its top at `y`, a metre thick, a pillar under it down into the clouds. */
  slab(x0: number, x1: number, z0: number, z1: number, y: number, mat = this.skin.floor, { pillar = true, side = this.skin.panel, thick = 1.2 } = {}) {
    this.b.span(x0, x1, y - 0.3, y, z0, z1, { mat, surface: 'concrete' })
    this.b.span(x0, x1, y - thick, y - 0.3, z0, z1, { mat: side, surface: 'concrete' })
    // A strip of light along every edge you might jump from, so edges read in the fog.
    this.decor.span(this.skin.edge, x0, x1, y - 0.36, y - 0.3, Math.max(z0, z1) + 0.01, Math.max(z0, z1) + 0.04)
    this.decor.span(this.skin.edge, x0, x1, y - 0.36, y - 0.3, Math.min(z0, z1) - 0.04, Math.min(z0, z1) - 0.01)
    if (pillar) {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = Math.min(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 0.45
      this.decor.span(this.skin.cast, cx - w / 2, cx + w / 2, y - 90, y - thick, cz - w / 2, cz + w / 2)
      this.decor.span(this.skin.cast, cx - w / 2 - 0.4, cx + w / 2 + 0.4, y - thick - 1.2, y - thick, cz - w / 2 - 0.4, cz + w / 2 + 0.4)
    }
  }

  /** A whole building's roof: the slab and the mass of the building under it. */
  block(x0: number, x1: number, z0: number, z1: number, y: number, mat = this.skin.floor, walls = this.skin.panel) {
    this.slab(x0, x1, z0, z1, y, mat, { pillar: false, side: walls })
    this.b.span(x0, x1, y - 6, y - 1.2, z0, z1, { mat: walls, surface: 'concrete' })
    this.b.span(x0, x1, y - 90, y - 6, z0, z1, { mat: walls, surface: 'concrete', coarse: true })
  }

  /** A wall to run along: its face at `face`, standing out towards `side` (+1: +x). Along z. */
  runWallZ(face: number, side: number, z0: number, z1: number, y: number, height = 7) {
    this.b.span(face, face + side * 6, y - 6, y + height, z0, z1, { mat: this.skin.run, surface: 'concrete' })
    this.b.span(face, face + side * 6, y - 90, y - 6, z0, z1, { mat: this.skin.run, surface: 'concrete', coarse: true })
    this.decor.strip('chevron', face - side * 0.03, y + 1.6, y + 3.4, Math.max(z0, z1) - 0.5, Math.min(z0, z1) + 0.5, -side)
    this.decor.span(this.skin.mark, face - side * 0.02, face - side * 0.06, y + height - 0.25, y + height - 0.2, z0, z1)
  }

  /** Something across the way at head height: slide under it. Along x (`z` is where it crosses) or z. */
  beam(a0: number, a1: number, at: number, y: number, alongX: boolean, depth = 1, clear = 1.15, mat = this.skin.cast) {
    if (alongX) this.b.span(a0, a1, y + clear, y + clear + 0.9, at + depth / 2, at - depth / 2, { mat, surface: 'concrete' })
    else this.b.span(at + depth / 2, at - depth / 2, y + clear, y + clear + 0.9, a0, a1, { mat, surface: 'concrete' })
  }

  /** A low thing across the way to jump: pipes on stands. */
  pipes(x0: number, x1: number, z: number, y: number, h = 0.6) {
    this.b.span(x0, x1, y + h - 0.5, y + h, z + 0.25, z - 0.25, { mat: 'none', surface: 'metal' })
    for (const dy of [0.12, 0.38]) this.decor.rod('pipe', new THREE.Vector3(x0, y + h - dy, z), new THREE.Vector3(x1, y + h - dy, z), 0.13)
    for (let x = x0 + 0.5; x < x1; x += 2.5) this.decor.box(this.skin.cast, x, y + (h - 0.5) / 2, z, 0.14, h - 0.5, 0.4)
  }

  /** A tunnel running along x from x0 to x1: walls at z0 and z1, a roof `h` above the floor, lamps. */
  tunnelX(x0: number, x1: number, z0: number, z1: number, y: number, h = 3.6) {
    const lo = Math.min(z0, z1), hi = Math.max(z0, z1)
    this.b.span(x0, x1, y, y + h, hi, hi + 0.8, { mat: this.skin.cast, surface: 'concrete' })
    this.b.span(x0, x1, y, y + h, lo - 0.8, lo, { mat: this.skin.cast, surface: 'concrete' })
    this.b.span(x0, x1, y + h, y + h + 1.2, lo - 0.8, hi + 0.8, { mat: this.skin.panel, surface: 'concrete' })
    // Ribs across the ceiling, and warm lamps in recesses down both sides.
    const step = Math.sign(x1 - x0) * 4
    for (let x = x0 + step / 2; Math.abs(x - x0) < Math.abs(x1 - x0); x += step) {
      this.decor.span(this.skin.cast, x - 0.3, x + 0.3, y + h - 0.45, y + h, lo, hi)
      for (const [z, s] of [[hi, -1], [lo, 1]] as const) {
        this.decor.span('dark', x - 0.6, x + 0.6, y + 2.3, y + 2.9, z + s * 0.01, z + s * 0.12)
        this.decor.span(this.skin.lamp, x - 0.45, x + 0.45, y + 2.38, y + 2.48, z + s * 0.12, z + s * 0.16)
      }
    }
  }

  /** A ramp rising along x from (x0, y0) to (x1, y1), `w` wide about z = cz. */
  rampX(x0: number, x1: number, y0: number, y1: number, cz: number, w: number, mat = this.skin.floor) {
    const a = cz - w / 2, c = cz + w / 2, floor = Math.min(y0, y1) - 2
    const t0 = new THREE.Vector3(x0, y0, a), t1 = new THREE.Vector3(x0, y0, c), t2 = new THREE.Vector3(x1, y1, c), t3 = new THREE.Vector3(x1, y1, a)
    const up = new THREE.Vector3().subVectors(t3, t0).cross(new THREE.Vector3(0, 0, 1)).normalize()
    if (up.y < 0) up.negate()
    this.b.face([t0, t1, t2, t3], up, { mat, surface: 'concrete' })
    const f = (p: THREE.Vector3) => p.clone().setY(floor)
    this.b.face([t0, t3, f(t3), f(t0)], new THREE.Vector3(0, 0, -1), { mat: this.skin.panel })
    this.b.face([t1, t2, f(t2), f(t1)], new THREE.Vector3(0, 0, 1), { mat: this.skin.panel })
    this.b.face([t3, t2, f(t2), f(t3)], new THREE.Vector3(Math.sign(x1 - x0), 0, 0), { mat: this.skin.panel })
    this.decor.span(this.skin.edge, x1 - 0.03 * Math.sign(x1 - x0), x1, y1 - 0.12, y1 - 0.06, a, c)
  }

  /** A walkway through `points` (x, z), `w` wide, its top at `y`: a run of slabs turning at each point. */
  walkway(points: [number, number][], y: number, w = 2.4) {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1]
      const len = Math.hypot(bx - ax, bz - az), turn = Math.atan2(bx - ax, bz - az)
      this.b.box((ax + bx) / 2, y - 0.3, (az + bz) / 2, w, 0.6, len + 0.3, { mat: this.skin.floor, surface: 'concrete' }, turn)
      this.b.box((ax + bx) / 2, y - 1.0, (az + bz) / 2, w - 0.3, 0.8, len, { mat: this.skin.panel }, turn)
    }
    // Joints: a round pad at each bend so the walkway reads as one curve.
    for (const [x, z] of points.slice(1, -1)) this.decor.post(this.skin.floor, x, y - 0.62, y - 0.02, z, w / 2)
  }

  /** A step up a wall to a ledge: a wall `h` high at z = `front` across x0..x1, its top `depth` deep. Along -z. */
  ledge(x0: number, x1: number, front: number, depth: number, y: number, h: number) {
    this.b.span(x0, x1, y - 2, y + h, front, front - depth, { mat: this.skin.panel, surface: 'concrete' })
    this.decor.span(this.skin.edge, x0, x1, y + h - 0.12, y + h - 0.06, front + 0.01, front + 0.04)
  }

  /** A wall to run along that you climb: like `runWallZ`, with arrows pointing up its face. Its top at `top`. */
  climbWallZ(face: number, side: number, z0: number, z1: number, foot: number, top: number) {
    this.b.span(face, face + side * 5, foot - 4, top, z0, z1, { mat: this.skin.run, surface: 'concrete' })
    this.b.span(face, face + side * 5, foot - 90, foot - 4, z0, z1, { mat: this.skin.run, surface: 'concrete', coarse: true })
    // Arrows up the face, light along its top edge and its leading edge.
    const lo = Math.min(z0, z1), hi = Math.max(z0, z1)
    for (let z = hi - 2; z > lo + 1; z -= 3.2) for (let y = foot + 1.5; y < top - 1.5; y += 3.4)
      this.decor.rod(this.skin.mark, new THREE.Vector3(face - side * 0.05, y, z + 0.9), new THREE.Vector3(face - side * 0.05, y + 1.1, z), 0.07)
    this.decor.span(this.skin.edge, face - side * 0.02, face - side * 0.08, top - 0.2, top - 0.12, z0, z1)
    this.decor.span(this.skin.mark, face - side * 0.02, face - side * 0.08, foot - 2, top, hi - 0.12, hi)
  }

  /**
   * A bonus line beside a roof: a marked wall to run up (look up on it) for 12 m from z0, and at its end a deck
   * 4.6 m up to land on. Returns where the deck's middle line is, for its diamonds.
   */
  bonusClimb(face: number, side: number, z0: number, y: number) {
    const zEnd = z0 - 12, top = y + 4.6
    this.climbWallZ(face, side, z0, zEnd, y, y + 9)
    this.b.span(face - side * 3.4, face + side * 2.2, top - 0.5, top, zEnd, zEnd - 9, { mat: this.skin.floor, surface: 'concrete' })
    this.b.span(face, face + side * 2.2, y - 6, top - 0.5, zEnd, zEnd - 9, { mat: this.skin.wall, surface: 'concrete' })
    for (const z of [zEnd - 0.5, zEnd - 8.5]) this.decor.span(this.skin.cast, face - side * 3.2, face - side * 2.8, y, top - 0.5, z - 0.2, z + 0.2)
    this.decor.span(this.skin.mark, face - side * 3.4, face - side * 3.46, top - 0.14, top - 0.06, zEnd, zEnd - 9)
    this.decor.span(this.skin.mark, face - side * 3.4, face + side * 2.2, top - 0.14, top - 0.06, zEnd - 9, zEnd - 9.06)
    return { x: face - side * 1.2, y: top, z0: zEnd - 2, z1: zEnd - 7.5 }
  }

  /** A hurdle across the way: crates, a rail fence, an AC unit or a low wall. `h` high, about a metre deep. */
  hurdle(x0: number, x1: number, z: number, y: number, h = 0.8, kind: 'crates' | 'fence' | 'ac' | 'kerb' | 'barrier' = 'crates') {
    this.b.span(x0, x1, y, y + h, z + 0.45, z - 0.45, { mat: kind === 'kerb' ? this.skin.cast : 'none', surface: kind === 'fence' ? 'metal' : 'concrete' })
    if (kind === 'crates') for (let x = x0; x < x1 - 0.1; x += 1.25) {
      const w = Math.min(1.2, x1 - x), tall = (Math.round(x * 3) & 1) === 0
      this.decor.box('deck', x + w / 2, y + (tall ? h : h * 0.7) / 2, z, w - 0.06, tall ? h : h * 0.7, 0.9)
    }
    if (kind === 'barrier') for (let x = x0 + 0.05; x < x1 - 0.4; x += 1.6) this.decor.prop('concrete_road_barrier', Math.min(x + 0.78, x1 - 0.78), y, z, 0, 1)
    if (kind === 'fence') {
      for (const dy of [h - 0.05, h * 0.55]) this.decor.rod('steel', new THREE.Vector3(x0, y + dy, z), new THREE.Vector3(x1, y + dy, z), 0.05)
      for (let x = x0 + 0.2; x <= x1; x += 1.4) this.decor.box('steel', x, y + h / 2, z, 0.08, h, 0.08)
      this.decor.box('grate', (x0 + x1) / 2, y + h * 0.4, z, x1 - x0, h * 0.7, 0.03)
    }
    if (kind === 'ac') for (let x = x0 + 0.1; x < x1 - 0.1; x += 2.2) {
      const w = Math.min(2, x1 - x)
      this.decor.box('metal', x + w / 2, y + h / 2, z, w, h, 0.9)
      this.decor.post('dark', x + w / 2, y + h - 0.02, y + h + 0.01, z, 0.36)
    }
  }

  /** A vent across the floor that throws you up: a grate `wide` each side of x, `half` each side of z (the push is the stage's). */
  vent(x: number, y: number, z: number, wide: number, half: number) {
    this.b.span(x - wide - 0.3, x + wide + 0.3, y - 0.3, y + 0.04, z - half - 0.3, z + half + 0.3, { mat: 'frame', surface: 'metal' })
    this.decor.span('grate', x - wide, x + wide, y + 0.04, y + 0.07, z - half, z + half)
    for (const s of [-1, 1]) this.decor.span(this.skin.mark, x - wide - 0.3, x + wide + 0.3, y + 0.02, y + 0.08, z + s * (half + 0.15) - 0.1, z + s * (half + 0.15) + 0.1)
  }

  /** A narrow beam to run along, `w` wide, from z0 to z1 (along z) at `y`. */
  rail(x: number, z0: number, z1: number, y: number, w = 1.6) {
    this.b.span(x - w / 2, x + w / 2, y - 0.5, y, z0, z1, { mat: 'steel', surface: 'metal' })
    this.decor.span(this.skin.edge, x - w / 2 - 0.02, x - w / 2, y - 0.2, y - 0.12, z0, z1)
    this.decor.span(this.skin.edge, x + w / 2, x + w / 2 + 0.02, y - 0.2, y - 0.12, z0, z1)
    for (let z = Math.max(z0, z1) - 6; z > Math.min(z0, z1); z -= 12) this.decor.span(this.skin.cast, x - 0.3, x + 0.3, y - 60, y - 0.5, z - 0.3, z + 0.3)
  }

  /**
   * A great concrete wall along z beside the way: its face at `face`, standing out towards `side` (+1: +x), from
   * z0 to z1, `h` high above `y`. Solid. On its face: fins, a coping, rows of window slits (a few lit), pipe runs
   * with drops, and lamps that pool light on the wall and the floor.
   */
  megaWall(face: number, side: number, z0: number, z1: number, y: number, h: number, seed = 1) {
    const r = (n: number) => { const v = Math.sin((seed * 31 + n) * 91.7) * 43758.5; return v - Math.floor(v) }
    const hi = Math.max(z0, z1), lo = Math.min(z0, z1), far = face + side * 3.2, k = this.skin
    this.b.span(face, far, y - 6, y + 9, z0, z1, { mat: k.wall, surface: 'concrete' })
    this.b.span(face, far, y + 9, y + h, z0, z1, { mat: k.wall, surface: 'concrete', coarse: true })
    this.b.span(face, far, y - 90, y - 6, z0, z1, { mat: k.wall, surface: 'concrete', coarse: true })
    const out = (d: number) => face - side * d
    // A coping along the top and a plinth along the foot.
    this.decor.span(k.cast, out(0.35), far + side * 0.2, y + h, y + h + 0.7, hi + 0.2, lo - 0.2)
    this.decor.span(k.cast, out(0.22), face, y, y + 0.5, hi, lo)
    // Fins up the face.
    for (let z = hi - 2.4; z > lo + 1; z -= 7.2) this.decor.span(k.wall, out(0.55), face, y + 0.5, y + h * (0.7 + r(z) * 0.3), z - 0.35, z + 0.35)
    // Window slits in rows: narrow, deep-set, a few of them lit.
    for (let row = 0; row < Math.floor((h - 5) / 4.4); row++) {
      const wy = y + 5.2 + row * 4.4
      for (let z = hi - 4.2; z > lo + 2; z -= 2.4) {
        if (r(z * 3 + row) < 0.45) continue
        this.decor.span(r(z * 7 + row * 13) < 0.22 ? k.slit : 'dark', out(0.03), face + side * 0.05, wy, wy + 1.5, z - 0.17, z + 0.17)
      }
    }
    // Pipes along the wall on brackets, with a drop here and there.
    const py = y + 3.5 + r(1) * 1.2
    for (const [dy, rad] of [[0, 0.11], [0.32, 0.07]] as const) this.decor.rod('pipe', new THREE.Vector3(out(0.2 + rad), py + dy, hi - 0.5), new THREE.Vector3(out(0.2 + rad), py + dy, lo + 0.5), rad)
    for (let z = hi - 3; z > lo + 2; z -= 5.5) {
      this.decor.box('steel', out(0.15), py + 0.1, z, 0.3, 0.5, 0.08)
      if (r(z + 5) < 0.3) this.decor.rod('pipe', new THREE.Vector3(out(0.31), py, z + 0.6), new THREE.Vector3(out(0.31), y + 0.5, z + 0.6), 0.11)
    }
    // A power box here and there, and a camera watching the way.
    for (let z = hi - 8; z > lo + 4; z -= 17) {
      this.decor.prop('power_box_01', out(0.04), y + 1.2, z, side > 0 ? -Math.PI / 2 : Math.PI / 2)
      if (r(z + 9) < 0.6) this.decor.prop('security_camera_01', out(0.06), y + 4.3, z - 3.5, side > 0 ? -Math.PI / 2 : Math.PI / 2)
    }
    // Lamps: a hooded fitting on the wall, light pooling down the wall and out over the floor.
    for (let z = hi - 5; z > lo + 3; z -= 11) {
      this.decor.span('dark', out(0.38), face, y + 2.95, y + 3.1, z - 0.5, z + 0.5)
      this.decor.span(k.lamp, out(0.3), out(0.06), y + 2.86, y + 2.95, z - 0.4, z + 0.4)
      this.decor.decal(k.pool, out(0.04), y + 1.6, z, 4.6, 3.4, side > 0 ? 'x-' : 'x+')
      this.decor.decal(k.pool, out(1.9), y + 0.03, z, 5.5, 6.5, 'up')
    }
  }

  /** A beam across the way from x0 to x1 at z, its underside `clear` above y, with haunches at both ends. */
  beamAcross(x0: number, x1: number, z: number, y: number, clear = 6.6, depth = 1.1) {
    this.decor.span(this.skin.wall, x0, x1, y + clear, y + clear + 1.3, z - depth / 2, z + depth / 2)
    for (const [x, s] of [[x0, 1], [x1, -1]] as const) this.decor.span(this.skin.wall, x, x + s * 1.2, y + clear - 0.9, y + clear, z - depth / 2, z + depth / 2)
  }

  /** Cables slung across the way, sagging in the middle. */
  cables(x0: number, x1: number, z: number, y: number, n = 3) {
    for (let i = 0; i < n; i++) {
      const sag = 0.7 + i * 0.35, zz = z + i * 0.25, yy = y + i * 0.3, mid = (x0 + x1) / 2
      let from = new THREE.Vector3(x0, yy, zz)
      for (let k = 1; k <= 6; k++) {
        const t = k / 6, x = x0 + (x1 - x0) * t, to = new THREE.Vector3(x, yy - sag * (1 - ((x - mid) / ((x1 - x0) / 2)) ** 2), zz)
        this.decor.rod('cable', from, to, 0.025); from = to
      }
    }
  }
}
