// Section 01, run by a bot with the real movement along the course's own route: it must reach the gate without a
// fall, in good time, picking up diamonds on the way. Run: tsx scripts/course-checks.ts [--trace]
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Mover, type Input } from '../src/movement/mover'
import { CollisionWorld } from '../src/world/collision'
import { buildMonolithGate } from '../src/world/course/monolith'

const STEP = 1 / 120, trace = process.argv.includes('--trace')
const course = buildMonolithGate(), world = new CollisionWorld(course.geometry)
let passed = 0
const check = (ok: unknown, what: string, log?: string[]) => { if (!ok) { if (log) console.log(log.slice(-60).join('\n')); assert.fail(what) } passed++ }

type Result = { time: number; finished: boolean; falls: number; diamonds: number; top: number; log: string[] }

/** Run the route. Each point is steered at; its act happens on reaching it (a jump waits for your feet). */
function ride(seconds = 90): Result {
  const start = course.checkpoints[0]
  const mover = new Mover(world, start.at.clone())
  const log: string[] = [], got = new Set<number>()
  let i = 0, jumpFor = 0, pendingJump = false, slide = false, wallSide = 0, falls = 0, t = 0, stuck = 0
  for (; t < seconds; t += STEP) {
    const target = course.route[Math.min(i, course.route.length - 1)]
    const from = i > 0 ? course.route[i - 1].at : start.at
    const dir = new THREE.Vector3().subVectors(target.at, from).setY(0)
    const passedIt = dir.lengthSq() > 0 && new THREE.Vector3().subVectors(mover.feet, target.at).setY(0).dot(dir.normalize()) > -0.15
    if (passedIt && i < course.route.length) {
      if (target.act === 'jump') pendingJump = true
      if (target.act === 'slide') slide = true
      if (target.act === 'stand') slide = false
      if (target.act === 'wall') wallSide = target.side!
      if (target.act === 'walljump') { pendingJump = true; wallSide = target.side! }
      i++
    }
    if (pendingJump && (mover.state === 'ground' || mover.state === 'slide' || mover.state === 'wallrun')) { jumpFor = 0.1; pendingJump = false }
    // Face the next point; on a wall, face along it.
    const next = course.route[Math.min(i, course.route.length - 1)].at
    const yaw = Math.atan2(-(next.x - mover.feet.x), -(next.z - mover.feet.z))
    let right = 0
    if (mover.state === 'air' && wallSide !== 0) right = wallSide * 0.6
    if (mover.state === 'ground' && mover.timer > 0.3 && wallSide !== 0 && !course.route.slice(i, i + 2).some(p => p.act === 'jump' || p.act === 'walljump')) wallSide = 0
    stuck = mover.state === 'ground' && mover.speed < 1 && t > 1 ? stuck + STEP : 0
    if (stuck > 0.4) { jumpFor = 0.1; stuck = 0 }
    const input: Input = { forward: 1, right, jump: jumpFor > 0, slide, sprint: true, yaw, pitch: 0 }
    jumpFor -= STEP
    mover.step(STEP, input)
    for (const e of mover.drain()) if (e.type === 'respawn') falls++
    const body = mover.feet.clone().setY(mover.feet.y + 0.9)
    course.diamonds.forEach((d, n) => { if (body.distanceTo(d.at) < 1.5) got.add(n) })
    if (trace || Math.round(t * 120) % 15 === 0) log.push(`${t.toFixed(2)} ${mover.state.padEnd(9)} wp ${i} x ${mover.feet.x.toFixed(2)} y ${mover.feet.y.toFixed(2)} z ${mover.feet.z.toFixed(2)} v ${mover.speed.toFixed(2)}`)
    const f = course.finish
    if (mover.feet.z < f.z && mover.feet.x > f.x0 && mover.feet.x < f.x1 && mover.feet.y > f.y - 1) return { time: t, finished: true, falls, diamonds: got.size, top: mover.stats.topSpeed, log }
    if (falls > 0) break
  }
  return { time: t, finished: false, falls, diamonds: got.size, top: mover.stats.topSpeed, log }
}

const r = ride()
if (trace) console.log(r.log.join('\n'))
check(r.falls === 0, `the route runs without a fall (${r.falls})`, r.log)
check(r.finished, `and reaches the gate (${r.log.at(-1)})`, r.log)
check(r.time < 60, `in good time (${r.time.toFixed(1)} s)`)
check(r.diamonds >= course.diamonds.length * 0.6, `picking up diamonds on the way (${r.diamonds} of ${course.diamonds.length})`)
check(course.checkpoints.every(c => world.raycast(c.at.clone().setY(c.at.y + 1), new THREE.Vector3(0, -1, 0), 1.5)), 'every checkpoint stands on something')
console.log(`course checks: ok (${passed}), ${r.time.toFixed(1)} s, ${r.diamonds}/${course.diamonds.length} diamonds, top ${r.top.toFixed(1)} m/s`)
