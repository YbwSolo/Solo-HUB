// The run, place by place, ridden by a bot with the real movement along each place's own route: each must reach
// its rift without a fall, in good time, picking up diamonds on the way. Run: tsx scripts/course-checks.ts
// [--trace <place>] [--only <place>]
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { CollisionWorld } from '../src/world/collision'
import { buildMonolithGate } from '../src/world/course/monolith'
import { buildDeep, buildEye, buildGolden, buildNeon, buildWhiteout } from '../src/world/course/places'
import { ride } from './course-bot'
import { Mover } from '../src/movement/mover'
import { Path } from '../src/world/course/path'
import { CONCRETE } from '../src/world/course/kit'

const arg = (name: string) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : ''
const trace = arg('--trace'), only = arg('--only')
let passed = 0, total = 0
const check = (ok: unknown, what: string, log?: string[]) => { if (!ok) { if (log) console.log(log.slice(-60).join('\n')); assert.fail(what) } passed++ }

const places = [['monolith', buildMonolithGate], ['neon', buildNeon], ['whiteout', buildWhiteout], ['eye', buildEye], ['deep', buildDeep], ['golden', buildGolden]] as const
for (const [name, build] of places) {
  if (only && only !== name) continue
  const course = build(), world = new CollisionWorld(course.geometry)
  const r = ride(course, world, { trace: trace === name })
  if (trace === name) console.log(r.log.join('\n'))
  check(r.falls === 0, `${name}: the route runs without a fall`, r.log)
  check(r.finished, `${name}: and reaches the rift (${r.log.at(-1)})`, r.log)
  check(r.time < 75, `${name}: in good time (${r.time.toFixed(1)} s)`)
  check(r.diamonds >= course.diamonds.length * 0.55, `${name}: picking up diamonds on the way (${r.diamonds} of ${course.diamonds.length})`)
  check(course.checkpoints.every(c => world.raycast(c.at.clone().setY(c.at.y + 1), new THREE.Vector3(0, -1, 0), 1.5)), `${name}: every checkpoint stands on something`)
  // From each checkpoint the rest of the place can still be run.
  for (let i = 1; i < course.checkpoints.length; i++) {
    const from = ride(course, world, { from: i })
    check(from.finished && from.falls === 0, `${name}: runs on from "${course.checkpoints[i].name}"`, from.log)
  }
  total += r.time
  console.log(`  ${name}: ${r.time.toFixed(1)} s, ${r.diamonds}/${course.diamonds.length} diamonds, top ${r.top.toFixed(1)} m/s, ${course.route.length} points`)
}
// A bonus line: run at the marked wall, jump, look up on it, and it carries you onto the deck and its diamonds.
if (!only) {
  const p = new Path(CONCRETE)
  p.roof({ len: 40, bonus: 'right' })
  const c = p.finish(p.end()), world = new CollisionWorld(c.geometry), bonus = c.diamonds.filter(d => d.bonus)
  const mover = new Mover(world, new THREE.Vector3(3.6, 0.05, -4)), got = new Set<number>()
  for (let t = 0; t < 8; t += 1 / 120) {
    const jump = mover.state === 'ground' && mover.feet.z < -13.2 && mover.feet.z > -14.6
    mover.step(1 / 120, { forward: 1, right: mover.state === 'air' && mover.feet.z > -26 ? 0.7 : 0, jump, slide: false, sprint: true, yaw: 0, pitch: mover.state === 'wallrun' && mover.feet.y < 3.4 ? 0.6 : 0 })
    mover.drain()
    const body = mover.feet.clone().setY(mover.feet.y + 0.9)
    bonus.forEach((d, n) => { if (body.distanceTo(d.at) < 1.5) got.add(n) })
  }
  check(bonus.length === 3 && got.size === 3, `the bonus line: up the wall, onto the deck, all its diamonds (${got.size} of ${bonus.length})`)
}
console.log(`course checks: ok (${passed}), the whole run ${total.toFixed(1)} s`)
