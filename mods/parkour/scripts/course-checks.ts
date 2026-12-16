// The run, place by place, ridden by a bot with the real movement along each place's own route: each must reach
// its rift without a fall, in good time, picking up diamonds on the way. Run: tsx scripts/course-checks.ts
// [--trace <place>] [--only <place>]
import assert from 'node:assert/strict'
import { PAR } from '../src/game/medals'
import * as THREE from 'three'
import { CollisionWorld } from '../src/world/collision'
import { buildBlueHour, buildCrossing, buildDeep, buildEmber, buildEye, buildGolden, buildHarbour, buildMonolith, buildNeon, buildWhiteout } from '../src/world/course/places'
import { ride } from './course-bot'
import { Mover } from '../src/movement/mover'
import { GUARD, Guards } from '../src/game/guards'
import { Path, nearZip, type Secret, type Zip } from '../src/world/course/path'
import { CONCRETE } from '../src/world/course/kit'

const arg = (name: string) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : ''
const trace = arg('--trace'), only = arg('--only')
let passed = 0, total = 0
const check = (ok: unknown, what: string, log?: string[]) => { if (!ok) { if (log) console.log(log.slice(-60).join('\n')); assert.fail(what) } passed++ }

const places = [['monolith', buildMonolith], ['neon', buildNeon], ['whiteout', buildWhiteout], ['eye', buildEye], ['harbour', buildHarbour], ['deep', buildDeep], ['ember', buildEmber], ['golden', buildGolden], ['bluehour', buildBlueHour], ['crossing', () => buildCrossing()]] as const
for (const [name, build] of places) {
  if (only && only !== name) continue
  const course = build(), world = new CollisionWorld(course.geometry)
  const r = ride(course, world, { trace: trace === name })
  if (trace === name) console.log(r.log.join('\n'))
  check(r.falls === 0, `${name}: the route runs without a fall`, r.log)
  check(r.finished, `${name}: and reaches the rift (${r.log.at(-1)})`, r.log)
  check(r.top < 30, `${name}: the line never catches a secret cable by accident (top ${r.top.toFixed(1)} m/s)`)
  check(r.time < 75, `${name}: in good time (${r.time.toFixed(1)} s)`)
  check(r.diamonds >= course.diamonds.filter(d => !d.bonus && !d.aside).length * 0.6, `${name}: picking up diamonds on the way (${r.diamonds} of ${course.diamonds.length})`)
  check(course.checkpoints.every(c => world.raycast(c.at.clone().setY(c.at.y + 1), new THREE.Vector3(0, -1, 0), 1.5)), `${name}: every checkpoint stands on something`)
  // From each checkpoint the rest of the place can still be run.
  for (let i = 1; i < course.checkpoints.length; i++) {
    const from = ride(course, world, { from: i })
    check(from.finished && from.falls === 0, `${name}: runs on from "${course.checkpoints[i].name}"`, from.log)
  }
  // The secret lines: clear all the way (cable, body, feet), and from the perch a run and a jump rides to the roof.
  for (const [n, s] of ((course as { secrets?: Secret[] }).secrets ?? []).entries()) {
    const { a, b } = s.zip, len = a.distanceTo(b), dir = b.clone().sub(a).normalize()
    for (const [down, t0, t1] of [[0, 0, 1], [1, 0.01, 0.99], [2.05, 0.02, 0.985]] as const)
      check(!world.raycast(a.clone().addScaledVector(dir, len * t0).setY(a.y + (b.y - a.y) * t0 - down), dir, len * (t1 - t0)), `${name}: secret line ${n + 1} is clear ${down} m under its cable`)
    const mover = new Mover(world, s.perch.clone().setY(s.perch.y + 0.05)), yaw = Math.atan2(-(s.lands.x - s.perch.x), -(s.lands.z - s.perch.z))
    let rode = false, fell = false, landed = false, t = 0
    for (; t < 14 && !landed; t += 1 / 120) {
      const out = Math.hypot(mover.feet.x - s.perch.x, mover.feet.z - s.perch.z)
      mover.step(1 / 120, { forward: rode && mover.state !== 'zip' ? 0 : 1, right: 0, jump: !rode && out > 0.4 && out < 1.4, slide: false, sprint: true, yaw, pitch: 0 })
      if (mover.state === 'air') { const z = nearZip((course as { zips?: Zip[] }).zips ?? [], mover.feet); if (z) mover.zip(z.zip.a, z.zip.b, z.t, z.zip.express, z.zip.grind ? 0 : undefined) }
      if (mover.state === 'zip') rode = true
      for (const e of mover.drain()) if (e.type === 'respawn') fell = true
      landed = rode && mover.state === 'ground'
    }
    check(rode && landed && !fell && Math.abs(mover.feet.y - s.lands.y) < 0.6 && Math.hypot(mover.feet.x - s.lands.x, mover.feet.z - s.lands.z) < 16, `${name}: secret line ${n + 1} rides from its perch to the roof (rode ${rode}, landed ${landed}, fell ${fell}, at ${mover.feet.toArray().map(v => v.toFixed(1))} for ${s.lands.toArray().map(v => v.toFixed(1))})`)
    check(len / 34 < 8, `${name}: secret line ${n + 1} is quick`)
  }
  total += r.time
  // The medals are set against the runner's time: a layout that changes it needs its par changed (game/medals.ts).
  const par = PAR[places.findIndex(p => p[0] === name)]
  check(Math.abs(r.time - par) < par * 0.08, `${name}: its par (${par} s) is the runner's time (${r.time.toFixed(1)} s)`)
  console.log(`  ${name}: ${r.time.toFixed(1)} s, ${r.diamonds}/${course.diamonds.length} diamonds, top ${r.top.toFixed(1)} m/s, ${course.route.length} points`)
}
// The Crossing's three ways: the left (wall runs) and the right (ledges and a cable) can be run too, as the middle is.
if (!only || only === 'crossing') for (const [main, what] of [[0, 'the wall runs on the left'], [2, 'the climb and the cable on the right']] as const) {
  const course = buildCrossing(main), world = new CollisionWorld(course.geometry), r = ride(course, world)
  check(r.finished && r.falls === 0, `crossing: ${what} run through to the rift (${r.log.at(-1)})`, r.log)
  console.log(`  crossing by ${what}: ${r.time.toFixed(1)} s`)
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
// Guards: run into one and you are shoved and slowed; strike and you go through him at speed and he is down.
if (!only) {
  const build = () => { const p = new Path(CONCRETE); p.roof({ len: 60, things: ['guard'] }); const c = p.finish(p.end()); const g = new Guards(); g.set(c.guards); return { world: new CollisionWorld(c.geometry), g } }
  const run = (strike: boolean) => {
    const { world, g } = build(), mover = new Mover(world, new THREE.Vector3(0, 0.05, 16))
    let before = 0, least = Infinity, shoves = 0
    for (let t = 0; t < 7; t += 1 / 120) {
      mover.step(1 / 120, { forward: 1, right: 0, jump: false, slide: false, sprint: true, yaw: 0, pitch: 0 })
      shoves += g.update(1 / 120, mover).length
      const him = g.list[0]
      if (strike && him.state === 'stand') { const target = g.target(new THREE.Vector3(mover.feet.x, mover.feet.y + 1.64, mover.feet.z), new THREE.Vector3(0, 0, -1), world, GUARD.strike); if (target) { before = mover.speed; g.takedown(target, mover) } }
      if (mover.feet.z < him.at.z - 1 && mover.feet.z > him.at.z - 6) least = Math.min(least, mover.speed)
      mover.drain()
    }
    return { down: g.list[0].state === 'down', before, least, shoves, z: mover.feet.z, him: g.list[0].at.z }
  }
  const hit = run(true), bump = run(false)
  check(hit.down && hit.shoves === 0 && hit.least >= hit.before - 0.5 && hit.least >= GUARD.least - 0.5 && hit.z < hit.him - 10, `a strike fells the guard and keeps your speed (${JSON.stringify(hit)})`)
  check(!bump.down && bump.shoves >= 1 && bump.least < 8, `run into a guard and he shoves you (${JSON.stringify(bump)})`)
  for (const [name, build] of places) { const c = build() as { guards?: unknown[] }; check(name === 'monolith' || (c.guards?.length ?? 0) >= 3, `${name}: has its guards`) }
}
console.log(`course checks: ok (${passed}), the whole run ${total.toFixed(1)} s`)
