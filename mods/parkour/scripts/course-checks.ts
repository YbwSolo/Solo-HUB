// The run, place by place, ridden by a bot with the real movement along each place's own route: each must reach
// its rift without a fall, in good time, picking up diamonds on the way. Run: tsx scripts/course-checks.ts
// [--trace <place>] [--only <place>]
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { CollisionWorld } from '../src/world/collision'
import { buildMonolithGate } from '../src/world/course/monolith'
import { buildEye, buildGolden, buildNeon, buildWhiteout } from '../src/world/course/places'
import { ride } from './course-bot'

const arg = (name: string) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : ''
const trace = arg('--trace'), only = arg('--only')
let passed = 0, total = 0
const check = (ok: unknown, what: string, log?: string[]) => { if (!ok) { if (log) console.log(log.slice(-60).join('\n')); assert.fail(what) } passed++ }

const places = [['monolith', buildMonolithGate], ['neon', buildNeon], ['whiteout', buildWhiteout], ['eye', buildEye], ['golden', buildGolden]] as const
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
console.log(`course checks: ok (${passed}), the whole run ${total.toFixed(1)} s`)
