// The surf checks' rider: rides a surf map's own line with the real movement, from a checkpoint to the way out.
// It steers at the line a little way ahead, holds into whatever ramp it is on, and jumps where the line says.
import * as THREE from 'three'
import { Mover, type Input } from '../src/movement/mover'
import type { Space } from '../src/world/space'
import { floorNear } from '../src/world/course/path'
import { SURF_TOP, type SurfMap } from '../src/world/surf/line'

const STEP = 1 / 120
export type Ride = { time: number; finished: boolean; falls: number; diamonds: number; top: number; log: string[]; hoops: number; mover: Mover; /** Each ramp as it was taken: when, how fast, how far above the line (below: negative) it was first touched, and how fast it was left. */ ramps: { ramp: number; at: number; speed: number; high: number; left: number }[]; /** How far above each ramp's start the rider came over it. */ clear: number[] }

export function surfRide(map: SurfMap, world: Space, { seconds = 150, from = 0, trace = false, hoops = true, each = undefined as ((t: number, mover: Mover) => void) | undefined } = {}): Ride {
  const start = map.checkpoints[from], pts = map.route.map(p => p.at)
  const mover = new Mover(world, start.at.clone())
  mover.surfing = { top: SURF_TOP, run: map.run }
  if (start.go) mover.vel.set(-Math.sin(start.yaw) * start.go, 0, -Math.cos(start.yaw) * start.go)
  const log: string[] = [], got = new Set<number>(), hooped = new Map<number, number>()
  let i = 0
  if (from > 0) { i = pts.reduce((best, p, k) => p.distanceTo(start.at) < pts[best].distanceTo(start.at) ? k : best, 0); if (pts[i].clone().sub(start.at).dot(new THREE.Vector3(-Math.sin(start.yaw), 0, -Math.cos(start.yaw))) < 0) i++ }
  let jumpFor = 0, pending = false, falls = 0, t = 0
  const ramps: Ride['ramps'] = [], clear: number[] = []
  for (; t < seconds; t += STEP) {
    const target = map.route[Math.min(i, pts.length - 1)], prev = i > 0 ? pts[i - 1] : start.at
    const dir = new THREE.Vector3().subVectors(target.at, prev).setY(0)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
    if (i < pts.length && new THREE.Vector3().subVectors(mover.feet, target.at).setY(0).dot(dir.normalize()) > -0.15) { if (target.act === 'jump') pending = true; if (target.act === 'surf') clear.push(mover.feet.y - target.at.y); i++ }
    if (pending && (mover.state === 'ground' || mover.state === 'surf')) { jumpFor = 0.1; pending = false }
    const aim = ahead(pts, i, prev, mover.feet, Math.max(4, mover.speed * 0.4))
    const yaw = Math.atan2(-(aim.x - mover.feet.x), -(aim.z - mover.feet.z))
    // On a ramp: held into it, looking up or down to keep the line's height on its face.
    const seg = new THREE.Vector3().subVectors(target.at, prev), far = seg.x * seg.x + seg.z * seg.z
    const part = far > 1e-6 ? Math.max(0, Math.min(1, ((mover.feet.x - prev.x) * seg.x + (mover.feet.z - prev.z) * seg.z) / far)) : 1
    const pitch = mover.state === 'surf' ? Math.max(-0.5, Math.min(0.5, (prev.y + seg.y * part - mover.feet.y) * 0.25)) : 0
    const input: Input = { forward: 1, right: mover.state === 'surf' ? mover.wallSide : 0, jump: jumpFor > 0, slide: false, sprint: true, yaw, pitch }
    jumpFor -= STEP
    mover.step(STEP, input)
    mover.drain()
    each?.(t, mover)
    if (mover.state === 'surf') {
      const g = map.near(mover.feet)
      if (g && ramps.at(-1)?.ramp !== g.ramp) {
        const ex = g.b.x - g.a.x, ez = g.b.z - g.a.z, u = Math.max(0, Math.min(1, ((mover.feet.x - g.a.x) * ex + (mover.feet.z - g.a.z) * ez) / (ex * ex + ez * ez)))
        ramps.push({ ramp: g.ramp, at: t, speed: mover.speed, high: mover.feet.y - (g.a.y + (g.b.y - g.a.y) * u), left: 0 })
      }
      if (ramps.length) ramps[ramps.length - 1].left = mover.speed
    }
    const body = mover.feet.clone().setY(mover.feet.y + 0.9)
    if (hoops) map.hoops.forEach((h, n) => { if (t - (hooped.get(n) ?? -9) > 1.5 && h.at.distanceTo(body) < h.r) { hooped.set(n, t); mover.hoop() } })
    map.diamonds.forEach((d, n) => { if (body.distanceTo(d.at) < 1.5) got.add(n) })
    if (trace || Math.round(t * 120) % 15 === 0) log.push(`${t.toFixed(2)} ${mover.state.padEnd(7)} wp ${i} x ${mover.feet.x.toFixed(1)} y ${mover.feet.y.toFixed(1)} z ${mover.feet.z.toFixed(1)} v ${mover.speed.toFixed(1)} vy ${mover.vel.y.toFixed(1)}`)
    const f = map.finish
    if (mover.feet.z < f.z && mover.feet.x > f.x0 && mover.feet.x < f.x1 && mover.feet.y > f.y - 1) return { time: t, finished: true, falls, diamonds: got.size, top: mover.stats.topSpeed, log, hoops: hooped.size, mover, ramps, clear }
    // A fall, as the game sees one: well below the line hereabouts and still going down.
    if (mover.vel.y < 0 && mover.state === 'air' && mover.feet.y < floorNear(map.route, mover.feet) - 10) { falls++; break }
  }
  return { time: t, finished: false, falls, diamonds: got.size, top: mover.stats.topSpeed, log, hoops: hooped.size, mover, ramps, clear }
}

/** The point `far` metres on along the line from where the feet are, starting on the piece into point `i`. */
function ahead(points: THREE.Vector3[], i: number, prev: THREE.Vector3, feet: THREE.Vector3, far: number) {
  let a = prev.clone().setY(0), k = Math.min(i, points.length - 1), b = points[k].clone().setY(0)
  const f = feet.clone().setY(0), seg = b.clone().sub(a), len = seg.length()
  let along = len > 1e-6 ? Math.max(0, Math.min(len, f.clone().sub(a).dot(seg) / len)) : 0, left = far
  for (;;) {
    const l = a.distanceTo(b), dir = l > 1e-6 ? b.clone().sub(a).divideScalar(l) : new THREE.Vector3(0, 0, -1)
    if (along + left <= l || k >= points.length - 1) return a.clone().addScaledVector(dir, Math.min(l + (k >= points.length - 1 ? left : 0), along + left))
    left -= l - along; along = 0
    a = b; k++; b = points[k].clone().setY(0)
  }
}
