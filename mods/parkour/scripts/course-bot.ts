// The checks' runner: rides a course's own route with the real movement, from its first checkpoint to its finish.
import * as THREE from 'three'
import { Mover, type Input } from '../src/movement/mover'
import type { Space } from '../src/world/space'
import type { Course } from '../src/world/course/monolith'
import { nearSwing, nearZip, onVent, type Boost, type Hoop, type Swing, type Vent, type Zip } from '../src/world/course/path'
import { SWING } from '../src/movement/tuning'

const STEP = 1 / 120
export type Result = { time: number; finished: boolean; falls: number; diamonds: number; top: number; log: string[]; peak: number; mover: Mover }

/** Steer at each route point; its act happens on reaching it (a jump waits for your feet). */
export function ride(course: Course & { vents?: Vent[]; zips?: Zip[]; boosts?: Boost[]; hoops?: Hoop[]; swings?: Swing[] }, world: Space, { seconds = 120, trace = false, from = 0, each = undefined as ((t: number, mover: Mover) => void) | undefined } = {}): Result {
  const start = course.checkpoints[from]
  const mover = new Mover(world, start.at.clone())
  const log: string[] = [], got = new Set<number>()
  // Start at the route point nearest ahead of the checkpoint.
  let i = 0
  if (from > 0) {
    const d = (k: number) => course.route[k].at.distanceTo(start.at)
    i = course.route.reduce((best, _p, k) => d(k) < d(best) ? k : best, 0)
    const next = course.route[Math.min(i + 1, course.route.length - 1)].at, here = course.route[i].at
    if (new THREE.Vector3().subVectors(next, here).setY(0).dot(new THREE.Vector3().subVectors(start.at, here).setY(0)) > 0) i++
  }
  let jumpFor = 0, pendingJump = false, slide = false, wallSide = 0, up = false, falls = 0, t = 0, stuck = 0, peak = -Infinity, surfInto = 0, jumpAt = Infinity
  const lowest = Math.min(...course.route.map(p => p.at.y)), hooped = new Map<Hoop, number>()
  for (; t < seconds; t += STEP) {
    const target = course.route[Math.min(i, course.route.length - 1)]
    const prev = i > 0 ? course.route[i - 1].at : start.at
    const dir = new THREE.Vector3().subVectors(target.at, prev).setY(0)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
    const passedIt = new THREE.Vector3().subVectors(mover.feet, target.at).setY(0).dot(dir.normalize()) > -0.15
    if (passedIt && i < course.route.length) {
      if (target.act === 'jump') { pendingJump = true; jumpAt = i }
      if (target.act === 'slide') slide = true
      if (target.act === 'stand') slide = false
      if (target.act === 'wall') { wallSide = target.side!; up = false }
      if (target.act === 'wallup') { wallSide = target.side!; up = true }
      if (target.act === 'walljump') { pendingJump = true; jumpAt = Infinity; wallSide = target.side! }
      if (target.act === 'surf') surfInto = target.side!
      i++
    }
    // A jump whose gap was already flown over (still in the air from the one before) is not made on landing.
    if (pendingJump && i > jumpAt + 1 && mover.state === 'air') pendingJump = false
    if (pendingJump && (mover.state === 'ground' || mover.state === 'slide' || mover.state === 'wallrun')) { jumpFor = 0.1; pendingJump = false }
    // Steer at a point a little way along the line ahead (not at the next point itself, which weaves at speed).
    const aim = lookAhead(course.route.map(p => p.at), i, i > 0 ? course.route[i - 1].at : start.at, mover.feet, Math.max(3, mover.speed * 0.45))
    const yaw = Math.atan2(-(aim.x - mover.feet.x), -(aim.z - mover.feet.z))
    let right = 0
    if (mover.state === 'ground' && mover.timer > 0.2) surfInto = 0
    if (surfInto !== 0 && (mover.state === 'surf' || mover.state === 'air')) right = surfInto
    else if (mover.state === 'air' && wallSide !== 0) right = wallSide * 0.6
    if (mover.state === 'ground' && mover.timer > 0.3 && wallSide !== 0 && !course.route.slice(i, i + 2).some(p => p.act === 'jump' || p.act === 'walljump')) { wallSide = 0; up = false }
    stuck = mover.state === 'ground' && mover.speed < 1 && t > 1 ? stuck + STEP : 0
    if (stuck > 0.4) { jumpFor = 0.1; stuck = 0 }
    const input: Input = { forward: 1, right, jump: jumpFor > 0, slide, sprint: true, yaw, pitch: up && mover.state === 'wallrun' ? 0.6 : 0 }
    jumpFor -= STEP
    mover.step(STEP, input)
    for (const vent of course.vents ?? []) if (onVent(vent, mover.feet)) mover.launch(vent.up)
    for (const b of course.boosts ?? []) if (onVent(b, mover.feet)) mover.boost(new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)))
    if (mover.state === 'air') { const z = nearZip(course.zips ?? [], mover.feet); if (z) mover.zip(z.zip.a, z.zip.b, z.t, z.zip.express, z.zip.grind ? 0 : undefined) }
    if (mover.state === 'air') { const sw = nearSwing(course.swings ?? [], mover.feet, SWING.reach); if (sw) mover.swing(sw.at) }
    for (const h of course.hoops ?? []) if (t - (hooped.get(h) ?? -9) > 1.5 && h.at.distanceTo(mover.feet.clone().setY(mover.feet.y + 0.9)) < h.r) { hooped.set(h, t); mover.hoop() }
    for (const e of mover.drain()) if (e.type === 'respawn') falls++
    if (mover.state === 'wallrun') peak = Math.max(peak, mover.feet.y)
    each?.(t, mover)
    const body = mover.feet.clone().setY(mover.feet.y + 0.9)
    course.diamonds.forEach((d, n) => { if (body.distanceTo(d.at) < 1.5) got.add(n) })
    if (trace || Math.round(t * 120) % 15 === 0) log.push(`${t.toFixed(2)} ${mover.state.padEnd(9)} wp ${i} x ${mover.feet.x.toFixed(2)} y ${mover.feet.y.toFixed(2)} z ${mover.feet.z.toFixed(2)} v ${mover.speed.toFixed(2)} vy ${mover.vel.y.toFixed(2)}`)
    // A fall: well below the last checkpoint passed.
    const f = course.finish
    if (mover.feet.z < f.z && mover.feet.x > f.x0 && mover.feet.x < f.x1 && mover.feet.y > f.y - 1) return { time: t, finished: true, falls, diamonds: got.size, top: mover.stats.topSpeed, log, peak, mover }
    if (mover.feet.y < lowest - 16) { falls++; break }
    if (falls > 0) break
  }
  return { time: t, finished: false, falls, diamonds: got.size, top: mover.stats.topSpeed, log, peak, mover }
}

/** The point `ahead` metres on along the line from where the feet are, starting on the segment into point `i`. */
function lookAhead(points: THREE.Vector3[], i: number, prev: THREE.Vector3, feet: THREE.Vector3, ahead: number) {
  let a = prev.clone().setY(0), k = Math.min(i, points.length - 1)
  let b = points[k].clone().setY(0)
  const f = feet.clone().setY(0)
  const seg = b.clone().sub(a), len = seg.length()
  let along = len > 1e-6 ? Math.max(0, Math.min(len, f.clone().sub(a).dot(seg) / len)) : 0
  let left = ahead
  for (;;) {
    const l = a.distanceTo(b), dir = l > 1e-6 ? b.clone().sub(a).divideScalar(l) : new THREE.Vector3(0, 0, -1)
    if (along + left <= l || k >= points.length - 1) return a.clone().addScaledVector(dir, Math.min(l + (k >= points.length - 1 ? left : 0), along + left))
    left -= l - along; along = 0
    a = b; k++; b = points[k].clone().setY(0)
  }
}
