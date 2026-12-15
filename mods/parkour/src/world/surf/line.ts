import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { Decor } from '../endless/decor'
import type { Checkpoint, Course, RoutePoint } from '../course/monolith'
import type { Hoop } from '../course/path'
import type { Skin } from '../course/kit'
import { megastructure, type Structure } from '../course/scenery'

/**
 * A surf map: nothing but ramps. Each is a long ridge with a steep face down one side or both (too steep to
 * stand on: you ride it, held on by steering into it), falling away ahead so that it gives you speed; they bend,
 * they end in the air, and the next one is across a gap, lower, often facing the other way. The line is laid
 * ramp after ramp from where you ride (your feet), not from the ridge: the ridge stands `RIDE` above that line
 * and the face goes on down below it, so a ramp with its face the other way is simply put down on the same line.
 */
/** How steep a face is (from flat), how far it falls from ridge to foot, and how far under the ridge the line rides. */
export const FACE = 1.05, DROP = 10, RIDE = 3.4
/** The most a ramp is ridden at on a surf map (`Mover.surfing.top`). */
export const SURF_TOP = 42
const OFF = RIDE / Math.tan(FACE), WIDE = DROP / Math.tan(FACE)
/** Where everything's foot is: down in the cloud. */
const FOOT = -90

export type Seg = { a: THREE.Vector3; b: THREE.Vector3; dir: THREE.Vector3; /** Which ramp it is a piece of (1: the first; its checkpoint is `checkpoints[ramp]`). */ ramp: number }
export type SurfMap = Course & { hoops: Hoop[]; segs: Seg[]; /** The way on along the ramp nearest `at` (null: none near). */ run(at: THREE.Vector3): THREE.Vector3 | null; /** The piece of ramp nearest `at` (null: none near). */ near(at: THREE.Vector3): Seg | null }
export type Ramp = {
  /** How long, and how far it falls over that. */
  len: number; fall: number
  /** Which way its face looks, seen the way you go: 1 right, -1 left. You ride on that side and steer the other way, into it. */
  side: 1 | -1
  /** How far round it bends over its length (radians; left is positive). */
  turn?: number
  /** Before it: how far on from the end of the last one, how far down, how far across (right is positive). */
  gap?: number; down?: number; over?: number
  /** Its last metres sweep up into a kicker: how long, and how much they rise. */
  kick?: number; lift?: number
  /** A face on one side only (with a lip along the ridge), not both. */
  single?: boolean
  /** Its name, said when you reach it (every ramp is a checkpoint; one with no name is reached without a word), and the speed you are put back on it with. */
  name?: string; go?: number
  /** A ring of light in the air before it, this far along the gap (0 to 1) and this far above the straight line between. */
  hoop?: [number, number]
  /** More rings in the same gap, each as `hoop` is. */
  hoops?: [number, number][]
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const UP = v(0, 1, 0)

export class Line {
  readonly b = new WorldBuilder()
  readonly decor = new Decor()
  readonly route: RoutePoint[] = []
  readonly diamonds: Course['diamonds'] = []
  readonly checkpoints: Checkpoint[] = []
  readonly lights: Course['lights'] = []
  readonly hoops: Hoop[] = []
  readonly segs: Seg[] = []
  /** Where the line is (your feet), and which way it heads (0: -z; left is positive). */
  readonly p: THREE.Vector3
  yaw = 0
  private gems = 0
  private ramps = 0

  constructor(readonly skin: Skin, height: number) {
    // The deck you start on, with a wall behind it and the way off its front.
    const k = skin
    this.b.span(-7, 7, height - 0.3, height, 26, -8, { mat: k.floor, surface: 'concrete' })
    this.b.span(-7, 7, height - 2, height - 0.3, 26, -8, { mat: k.panel, surface: 'concrete' })
    this.b.span(-7, 7, height, height + 5, 26, 27, { mat: k.panel, surface: 'concrete' })
    this.decor.span(k.cast, -3.5, 3.5, FOOT, height - 2, 20, 4)
    this.decor.span(k.edge, -7, 7, height - 0.36, height - 0.3, -8.04, -8.01)
    for (let z = 22; z > -6; z -= 7) this.decor.span('laneMark', -0.06, 0.06, height + 0.012, height + 0.028, z, z - 2.4)
    this.p = v(0, height, -8)
    this.checkpoints.push({ at: v(0, height + 0.05, 20), yaw: 0, name: 'Start' })
    this.route.push({ at: v(0, height, 6) }, { at: v(0, height, -7.3) })
    this.lights.push({ at: v(0, height + 3.2, 4), colour: 0xffffff, power: 12 })
  }

  private fwd(yaw = this.yaw) { return v(-Math.sin(yaw), 0, -Math.cos(yaw)) }
  private right(yaw = this.yaw) { return v(Math.cos(yaw), 0, -Math.sin(yaw)) }
  private gem(at: THREE.Vector3) { this.diamonds.push({ at: at.clone().setY(at.y + 0.9), rare: ++this.gems % 5 === 0 }) }

  /** The next ramp. */
  ramp(r: Ramp) {
    const k = this.skin, s = r.side, from = this.p.clone(), n = ++this.ramps
    this.p.addScaledVector(this.fwd(), r.gap ?? 0).addScaledVector(this.right(), r.over ?? 0)
    this.p.y -= r.down ?? 0
    for (const ring of [...(r.hoop ? [r.hoop] : []), ...(r.hoops ?? [])]) {
      const at = from.clone().lerp(this.p, ring[0]); at.y += ring[1] + 0.9
      this.hoops.push({ at, r: 2.6 })
      this.ring(at, this.fwd(), 2.6)
      this.gem(at.clone().setY(at.y - 0.9))
    }
    // Its pieces: short and straight, each turned a little from the last on a bend; the kicker's rise in the last ones.
    const body = r.len - (r.kick ?? 0), turn = r.turn ?? 0
    const cuts = Math.max(1, Math.ceil(Math.abs(turn) / 0.1), Math.ceil(body / 30)), kicks = r.kick ? 4 : 0
    type Cut = { at: THREE.Vector3; yaw: number }
    const line: Cut[] = [{ at: this.p.clone(), yaw: this.yaw }]
    for (let i = 0; i < cuts + kicks; i++) {
      const kick = i >= cuts, len = kick ? r.kick! / kicks : body / cuts
      // (A kicker sweeps up: each of its pieces rises more than the one before.)
      const fall = kick ? -r.lift! * (2 * (i - cuts) + 1) / (kicks * kicks) : r.fall / cuts
      const bend = kick ? 0 : turn / cuts
      this.yaw += bend / 2
      const a = this.p.clone()
      this.p.addScaledVector(this.fwd(), len); this.p.y -= fall
      this.segs.push({ a, b: this.p.clone(), dir: this.fwd(), ramp: n })
      this.yaw += bend / 2
      line.push({ at: this.p.clone(), yaw: this.yaw })
    }
    // Each cut's section: the ridge over the line, the foot of the face out to its side (and of the other face, on
    // a ramp with two). At a bend the section stands on the bisector, so that the pieces meet.
    const section = (c: Cut, i: number) => {
      const before = i > 0 ? line[i].yaw - (line[i].yaw - line[i - 1].yaw) / 2 : c.yaw, after = i < line.length - 1 ? line[i].yaw + (line[i + 1].yaw - line[i].yaw) / 2 : c.yaw
      const across = this.right(c.yaw), wide = 1 / Math.max(0.6, Math.cos((after - before) / 2))
      const ridge = c.at.clone().addScaledVector(across, -s * OFF * wide).setY(c.at.y + RIDE)
      return { ridge, foot: ridge.clone().addScaledVector(across, s * WIDE * wide).setY(ridge.y - DROP), back: ridge.clone().addScaledVector(across, r.single ? 0 : -s * WIDE * wide).setY(ridge.y - DROP), across }
    }
    const cut = line.map(section), piece = { mat: k.run, surface: 'concrete' as const }, under = { mat: k.wall, surface: 'concrete' as const }
    for (let i = 0; i < cut.length - 1; i++) {
      const a = cut[i], c = cut[i + 1], out = a.across.clone().multiplyScalar(s)
      this.b.face([a.ridge, c.ridge, c.foot, a.foot], out.clone().multiplyScalar(Math.sin(FACE)).setY(Math.cos(FACE)), piece)
      this.b.face([a.ridge, c.ridge, c.back, a.back], out.clone().multiplyScalar(-(r.single ? 1 : Math.sin(FACE))).setY(r.single ? 0 : Math.cos(FACE)), r.single ? under : piece)
      this.b.face([a.back, c.back, c.foot, a.foot], v(0, -1, 0), under)
      if (r.single) {
        // A lip along the ridge, a body high: steer into the ramp as hard as you like, you never go over the top.
        const la = a.ridge.clone().setY(a.ridge.y + 1.7), lc = c.ridge.clone().setY(c.ridge.y + 1.7)
        this.b.face([a.ridge, c.ridge, lc, la], out, under)
        this.b.face([la, lc, lc.clone().addScaledVector(c.across, -s * 0.25), la.clone().addScaledVector(a.across, -s * 0.25)], UP, under)
      }
      // Light along the ridge and along the line to ride; a rib down the face now and then.
      this.decor.rod(k.edge, a.ridge.clone().setY(a.ridge.y + (r.single ? 1.73 : 0.05)), c.ridge.clone().setY(c.ridge.y + (r.single ? 1.73 : 0.05)), 0.07)
      for (const side of r.single ? [1] : [1, -1]) {
        const on = (q: typeof a) => q.ridge.clone().lerp(side > 0 ? q.foot : q.back, (RIDE + 0.25) / DROP).addScaledVector(q.across, s * side * 0.04).setY(q.ridge.y - RIDE - 0.25 + 0.03)
        this.decor.rod(side > 0 ? k.mark : k.edge, on(a), on(c), 0.035)
        this.decor.rod(k.edge, (side > 0 ? a.foot : a.back).clone(), (side > 0 ? c.foot : c.back).clone(), 0.06)
      }
    }
    // Its ends, closed.
    const first = cut[0], last = cut[cut.length - 1]
    this.b.face([first.ridge, first.foot, first.back, first.back.clone()], this.fwd(line[0].yaw).negate(), under)
    this.b.face([last.ridge, last.back, last.foot, last.foot.clone()], this.fwd(), under)
    // A pier under it into the cloud, every so far.
    for (let i = 0; i < cut.length - 1; i += Math.max(1, Math.round(26 / (r.len / (cut.length - 1))))) {
      const a = cut[i], c = cut[i + 1], m = a.ridge.clone().lerp(c.ridge, 0.5).addScaledVector(a.across, r.single ? s * WIDE * 0.5 : 0)
      const half = Math.min(4, 1.3 + (m.y - FOOT) / 170)
      this.decor.span(k.cast, m.x - half, m.x + half, FOOT, m.y - DROP + 0.1, m.z - half, m.z + half)
      this.lights.push({ at: m.clone().addScaledVector(a.across, s * (OFF + 0.6)).setY(m.y - RIDE + 3), colour: n % 2 ? 0xffffff : 0xffe0c0, power: 14 })
    }
    // The line: onto it steering into it, along it, off its end. Diamonds along the way.
    const start = line[0]
    this.route.push({ at: start.at.clone().addScaledVector(this.fwd(start.yaw), 1.5), act: 'surf', side: -s })
    for (let i = 1; i < line.length; i++) this.route.push({ at: line[i].at.clone() })
    // (Not on its first metres after a gap: you come down onto it further along.)
    let since = r.gap && r.gap > 6 ? 18 : 6
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i].at, c = line[i + 1].at, len = a.distanceTo(c)
      for (; since < len; since += 13) this.gem(a.clone().lerp(c, since / len))
      since -= len
    }
    this.checkpoints.push({ at: start.at.clone().addScaledVector(this.fwd(start.yaw), 3).setY(start.at.y + 0.5), yaw: start.yaw, name: r.name ?? `Ramp ${n}`, go: r.go ?? 20, quiet: !r.name })
    return this
  }

  /** A ring of light standing across the way. */
  private ring(at: THREE.Vector3, dir: THREE.Vector3, r: number) {
    const across = v(-dir.z, 0, dir.x)
    const pt = (t: number) => at.clone().addScaledVector(across, Math.cos(t) * r).setY(at.y + Math.sin(t) * r)
    for (let i = 0; i < 16; i++) this.decor.rod(this.skin.mark, pt(i / 16 * Math.PI * 2), pt((i + 1) / 16 * Math.PI * 2), 0.09)
  }

  /** The end: a deck across a last gap, lower, with the way out standing on it. */
  land({ gap = 16, down = 8, len = 44 } = {}): Course['finish'] {
    if (Math.abs(Math.sin(this.yaw)) > 1e-6 || Math.cos(this.yaw) < 0) throw new Error('a surf map must end heading the way it started')
    const k = this.skin, x = this.p.x, y = this.p.y - down, z0 = this.p.z - gap, z1 = z0 - len
    this.b.span(x - 11, x + 11, y - 0.3, y, z0, z1, { mat: k.floor, surface: 'concrete' })
    this.b.span(x - 11, x + 11, y - 2.2, y - 0.3, z0, z1, { mat: k.panel, surface: 'concrete' })
    this.decor.span(k.cast, x - 4, x + 4, FOOT, y - 2.2, z0 - 10, z1 + 10)
    this.decor.span(k.edge, x - 11, x + 11, y - 0.36, y - 0.3, z0 + 0.01, z0 + 0.04)
    for (let z = z0 - 3; z > z1 + 4; z -= 7) this.decor.span('laneMark', x - 0.06, x + 0.06, y + 0.012, y + 0.028, z, z - 2.4)
    const fz = z0 - len * 0.6
    for (const s of [-1, 1]) {
      this.b.span(x + s * 7.2, x + s * 9.2, y, y + 15, fz + 1.2, fz - 1.2, { mat: k.panel, surface: 'concrete' })
      this.decor.span(k.edge, x + s * 7.18, x + s * 7.12, y + 0.3, y + 14.5, fz + 0.3, fz - 0.3)
    }
    this.decor.span(k.panel, x - 9.4, x + 9.4, y + 15, y + 17.5, fz + 1.5, fz - 1.5)
    this.route.push({ at: v(x, y, z0 - 4) }, { at: v(x, y, fz - 4) })
    this.lights.push({ at: v(x, y + 4, z0 - 10), colour: 0xffffff, power: 16 })
    this.p.set(x, y, z1)
    return { z: fz, x0: x - 7.2, x1: x + 7.2, y }
  }

  /** Great structures standing round the line, their heads above it wherever they stand, and clear of it. */
  towers(count: number, kinds: Structure[], { near = 34, far = 240, seed = 1, over = 30, scale = 1 } = {}) {
    const r = (n: number) => { const q = Math.sin((n + seed * 97) * 127.1) * 43758.5; return q - Math.floor(q) }
    const pts = this.route.map(q => q.at)
    for (let i = 0; i < count; i++) {
      const j = Math.min(pts.length - 2, Math.floor(r(i) * (pts.length - 1))), a = pts[j], c = pts[j + 1]
      const at = a.clone().lerp(c, r(i + 300)), dir = c.clone().sub(a).setY(0)
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
      dir.normalize()
      const side = r(i + 100) < 0.5 ? -1 : 1, off = near + r(i + 200) * (far - near)
      const x = at.x + dir.z * side * off, z = at.z - dir.x * side * off
      const kind = kinds[i % kinds.length], size = (12 + r(i * 13 + 1) * 16) * scale
      let d = Infinity, yNear = at.y
      for (const q of pts) { const e = Math.hypot(q.x - x, q.z - z); if (e < d) { d = e; yNear = q.y } }
      if (d < size * (kind === 'viaduct' ? 2.3 : 0.9) + 22) continue
      megastructure(this.decor, kind, x, z, size, yNear + (d < 80 ? -8 + r(i * 13 + 2) * over : over * 0.5 + r(i * 13 + 2) * over * 3) * (kind === 'viaduct' ? 0.4 : 1), this.skin, n => r(i * 13 + n), 0.3)
    }
  }

  finish(finish: Course['finish']): SurfMap {
    const segs = this.segs
    const near = (at: THREE.Vector3) => {
      let best: Seg | null = null, least = 14 * 14
      for (const g of segs) {
        const ex = g.b.x - g.a.x, ez = g.b.z - g.a.z, t = Math.max(0, Math.min(1, ((at.x - g.a.x) * ex + (at.z - g.a.z) * ez) / (ex * ex + ez * ez)))
        const dx = at.x - (g.a.x + ex * t), dz = at.z - (g.a.z + ez * t), dy = at.y - (g.a.y + (g.b.y - g.a.y) * t)
        const d = dx * dx + dz * dz + dy * dy * 0.25
        if (d < least) { least = d; best = g }
      }
      return best
    }
    return { geometry: this.b.finish(), decor: this.decor.finish(), props: this.decor.props, diamonds: this.diamonds, checkpoints: this.checkpoints, route: this.route, lights: this.lights, finish, hoops: this.hoops, segs, near, run: at => near(at)?.dir ?? null }
  }
}
