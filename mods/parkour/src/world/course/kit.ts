import * as THREE from 'three'
import type { WorldBuilder } from '../builder'
import type { Decor } from '../endless/decor'

/**
 * The pieces a handmade course is built from: slabs on pillars over the drop, walls to run, beams to slide
 * under, tunnels, ramps, ledges to climb, walkways that curve, monuments that are only there to be looked at.
 * Everything you can touch goes in the builder (collision and drawing); everything you only see goes in decor.
 */
export class Kit {
  constructor(readonly b: WorldBuilder, readonly decor: Decor) {}

  /** A slab you run on: its top at `y`, a metre thick, a pillar under it down into the clouds. */
  slab(x0: number, x1: number, z0: number, z1: number, y: number, mat = 'courseFloor', { pillar = true, side = 'coursePanel', thick = 1.2 } = {}) {
    this.b.span(x0, x1, y - 0.3, y, z0, z1, { mat, surface: 'concrete' })
    this.b.span(x0, x1, y - thick, y - 0.3, z0, z1, { mat: side, surface: 'concrete' })
    // A strip of light along every edge you might jump from, so edges read in the fog.
    this.decor.span('lightStrip', x0, x1, y - 0.36, y - 0.3, Math.max(z0, z1) + 0.01, Math.max(z0, z1) + 0.04)
    this.decor.span('lightStrip', x0, x1, y - 0.36, y - 0.3, Math.min(z0, z1) - 0.04, Math.min(z0, z1) - 0.01)
    if (pillar) {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = Math.min(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 0.45
      this.decor.span('courseCast', cx - w / 2, cx + w / 2, y - 90, y - thick, cz - w / 2, cz + w / 2)
      this.decor.span('courseCast', cx - w / 2 - 0.4, cx + w / 2 + 0.4, y - thick - 1.2, y - thick, cz - w / 2 - 0.4, cz + w / 2 + 0.4)
    }
  }

  /** A whole building's roof: the slab and the mass of the building under it. */
  block(x0: number, x1: number, z0: number, z1: number, y: number, mat = 'courseFloor', walls = 'coursePanel') {
    this.slab(x0, x1, z0, z1, y, mat, { pillar: false, side: walls })
    this.b.span(x0, x1, y - 6, y - 1.2, z0, z1, { mat: walls, surface: 'concrete' })
    this.b.span(x0, x1, y - 90, y - 6, z0, z1, { mat: walls, surface: 'concrete', coarse: true })
  }

  /** A wall to run along: its face at `face`, standing out towards `side` (+1: +x). Along z. */
  runWallZ(face: number, side: number, z0: number, z1: number, y: number, height = 7) {
    this.b.span(face, face + side * 6, y - 6, y + height, z0, z1, { mat: 'runwall', surface: 'concrete' })
    this.b.span(face, face + side * 6, y - 90, y - 6, z0, z1, { mat: 'runwall', surface: 'concrete', coarse: true })
    this.decor.strip('chevron', face - side * 0.03, y + 1.6, y + 3.4, Math.max(z0, z1) - 0.5, Math.min(z0, z1) + 0.5, -side)
    this.decor.span('lightRed', face - side * 0.02, face - side * 0.06, y + height - 0.25, y + height - 0.2, z0, z1)
  }

  /** Something across the way at head height: slide under it. Along x (`z` is where it crosses) or z. */
  beam(a0: number, a1: number, at: number, y: number, alongX: boolean, depth = 1, clear = 1.15, mat = 'courseCast') {
    if (alongX) this.b.span(a0, a1, y + clear, y + clear + 0.9, at + depth / 2, at - depth / 2, { mat, surface: 'concrete' })
    else this.b.span(at + depth / 2, at - depth / 2, y + clear, y + clear + 0.9, a0, a1, { mat, surface: 'concrete' })
  }

  /** A low thing across the way to jump: pipes on stands. */
  pipes(x0: number, x1: number, z: number, y: number, h = 0.6) {
    this.b.span(x0, x1, y + h - 0.5, y + h, z + 0.25, z - 0.25, { mat: 'none', surface: 'metal' })
    for (const dy of [0.12, 0.38]) this.decor.rod('pipe', new THREE.Vector3(x0, y + h - dy, z), new THREE.Vector3(x1, y + h - dy, z), 0.13)
    for (let x = x0 + 0.5; x < x1; x += 2.5) this.decor.box('courseCast', x, y + (h - 0.5) / 2, z, 0.14, h - 0.5, 0.4)
  }

  /** A tunnel running along x from x0 to x1: walls at z0 and z1, a roof `h` above the floor, lamps. */
  tunnelX(x0: number, x1: number, z0: number, z1: number, y: number, h = 3.6) {
    const lo = Math.min(z0, z1), hi = Math.max(z0, z1)
    this.b.span(x0, x1, y, y + h, hi, hi + 0.8, { mat: 'courseCast', surface: 'concrete' })
    this.b.span(x0, x1, y, y + h, lo - 0.8, lo, { mat: 'courseCast', surface: 'concrete' })
    this.b.span(x0, x1, y + h, y + h + 1.2, lo - 0.8, hi + 0.8, { mat: 'coursePanel', surface: 'concrete' })
    // Ribs across the ceiling, and warm lamps in recesses down both sides.
    const step = Math.sign(x1 - x0) * 4
    for (let x = x0 + step / 2; Math.abs(x - x0) < Math.abs(x1 - x0); x += step) {
      this.decor.span('courseCast', x - 0.3, x + 0.3, y + h - 0.45, y + h, lo, hi)
      for (const [z, s] of [[hi, -1], [lo, 1]] as const) {
        this.decor.span('dark', x - 0.6, x + 0.6, y + 2.3, y + 2.9, z + s * 0.01, z + s * 0.12)
        this.decor.span('lampWarm', x - 0.45, x + 0.45, y + 2.38, y + 2.48, z + s * 0.12, z + s * 0.16)
      }
    }
  }

  /** A ramp rising along x from (x0, y0) to (x1, y1), `w` wide about z = cz. */
  rampX(x0: number, x1: number, y0: number, y1: number, cz: number, w: number, mat = 'courseFloor') {
    const a = cz - w / 2, c = cz + w / 2, floor = Math.min(y0, y1) - 2
    const t0 = new THREE.Vector3(x0, y0, a), t1 = new THREE.Vector3(x0, y0, c), t2 = new THREE.Vector3(x1, y1, c), t3 = new THREE.Vector3(x1, y1, a)
    const up = new THREE.Vector3().subVectors(t3, t0).cross(new THREE.Vector3(0, 0, 1)).normalize()
    if (up.y < 0) up.negate()
    this.b.face([t0, t1, t2, t3], up, { mat, surface: 'concrete' })
    const f = (p: THREE.Vector3) => p.clone().setY(floor)
    this.b.face([t0, t3, f(t3), f(t0)], new THREE.Vector3(0, 0, -1), { mat: 'coursePanel' })
    this.b.face([t1, t2, f(t2), f(t1)], new THREE.Vector3(0, 0, 1), { mat: 'coursePanel' })
    this.b.face([t3, t2, f(t2), f(t3)], new THREE.Vector3(Math.sign(x1 - x0), 0, 0), { mat: 'coursePanel' })
    this.decor.span('lightStrip', x1 - 0.03 * Math.sign(x1 - x0), x1, y1 - 0.12, y1 - 0.06, a, c)
  }

  /** A walkway through `points` (x, z), `w` wide, its top at `y`: a run of slabs turning at each point. */
  walkway(points: [number, number][], y: number, w = 2.4) {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1]
      const len = Math.hypot(bx - ax, bz - az), turn = Math.atan2(bx - ax, bz - az)
      this.b.box((ax + bx) / 2, y - 0.3, (az + bz) / 2, w, 0.6, len + 0.3, { mat: 'courseFloor', surface: 'concrete' }, turn)
      this.b.box((ax + bx) / 2, y - 1.0, (az + bz) / 2, w - 0.3, 0.8, len, { mat: 'coursePanel' }, turn)
    }
    // Joints: a round pad at each bend so the walkway reads as one curve.
    for (const [x, z] of points.slice(1, -1)) this.decor.post('courseFloor', x, y - 0.62, y - 0.02, z, w / 2)
  }

  /** A step up a wall to a ledge: a wall `h` high at z = `front` across x0..x1, its top `depth` deep. Along -z. */
  ledge(x0: number, x1: number, front: number, depth: number, y: number, h: number) {
    this.b.span(x0, x1, y - 2, y + h, front, front - depth, { mat: 'coursePanel', surface: 'concrete' })
    this.decor.span('lightStrip', x0, x1, y + h - 0.12, y + h - 0.06, front + 0.01, front + 0.04)
  }
}
