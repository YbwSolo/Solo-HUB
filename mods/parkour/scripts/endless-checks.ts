// The endless world, run by a bot with the real movement: every stretch of several seeds must be passable, the
// first 600 m at a jog, all of it without a fall. Run: tsx scripts/endless-checks.ts [--trace seed]
import assert from 'node:assert/strict'
import { Mover, type Input } from '../src/movement/mover'
import { Endless, difficulty } from '../src/world/endless/endless'
import type { Beat } from '../src/world/endless/neo'
import * as THREE from 'three'

const STEP = 1 / 120
const trace = process.argv.includes('--trace') ? Number(process.argv[process.argv.indexOf('--trace') + 1]) : NaN
let passed = 0
const [traceFrom, traceTo] = (process.env.TRACE_Z ?? '-120,-160').split(',').map(Number)

type Result = { metres: number; falls: string[]; kinds: Map<string, number>; log: string[] }

/** Run the bot `metres` into the world of `seed`. A jogger never sprints. */
function ride(seed: number, metres: number, jog: boolean, seconds = metres / 4): Result {
  const world = new Endless(seed)
  world.update(12)
  const mover = new Mover(world.chunks, new THREE.Vector3(0, 0.02, 4))
  const falls: string[] = [], log: string[] = [], kinds = new Map<string, number>()
  let slide = false, wallSide = 0, awayFrom = 0, jumpFor = 0, done = new Set<Beat>(), lastSection = ''
  for (let t = 0; t < seconds; t += STEP) {
    world.update(mover.feet.z)
    const section = world.at(mover.feet.z)
    if (section && section.kind + section.from.z !== lastSection) { lastSection = section.kind + section.from.z; kinds.set(section.kind, (kinds.get(section.kind) ?? 0) + 1) }
    const z = mover.feet.z
    // The beats of this section and the next (a jump at the end of one is listed by the next).
    for (const s of world.sections) for (const beat of s.beats) {
      if (done.has(beat) || z > beat.z) continue
      if (z < beat.z - 2.5) { done.add(beat); continue }
      if (beat.act === 'jump' && mover.state !== 'air') { jumpFor = 0.1; done.add(beat) }
      else if (beat.act === 'slide') { slide = true; done.add(beat) }
      else if (beat.act === 'stand') { slide = false; done.add(beat) }
      else if (beat.act === 'wall') { wallSide = beat.side!; done.add(beat) }
      else if (beat.act === 'walljump' && mover.state === 'wallrun') { jumpFor = 0.1; awayFrom = mover.wallSide; wallSide = beat.side!; done.add(beat) }
    }
    if ((mover.state === 'ground' || mover.state === 'slide') && awayFrom !== 0 && mover.timer > 0.1) { wallSide = 0; awayFrom = 0 }
    if (mover.state === 'ground' && wallSide !== 0 && done.size && mover.timer > 0.3 && !world.sections.some(s => s.beats.some(b => b.act === 'wall' && b.side === wallSide && z < b.z && z > b.z - 30))) wallSide = 0
    let right = 0
    if (mover.state === 'air' && wallSide !== 0 && awayFrom === 0) right = wallSide * 0.6
    else if (mover.state === 'air' && awayFrom !== 0) right = wallSide * 0.6
    else if (mover.state !== 'wallrun') right = THREE.MathUtils.clamp((wallSide * 0.8 - mover.feet.x) * 0.6, -0.5, 0.5)
    const input: Input = { forward: 1, right, jump: jumpFor > 0, slide, sprint: !jog, yaw: 0, pitch: 0 }
    jumpFor -= STEP
    mover.step(STEP, input)
    for (const e of mover.drain()) if (e.type === 'respawn' && falls.length < 3) falls.push(`${(12 - mover.feet.z).toFixed(0)} m, in a ${section?.kind ?? '?'} (d ${section?.d.toFixed(2)})`)
    if (Math.round(t * 120) % 30 === 0 || mover.state === 'wallrun') log.push(`${t.toFixed(2)} ${mover.state.padEnd(9)} ${section?.kind.padEnd(7)} x ${mover.feet.x.toFixed(2)} y ${mover.feet.y.toFixed(2)} z ${mover.feet.z.toFixed(2)} v ${mover.speed.toFixed(2)}`)
    if (12 - mover.feet.z >= metres || falls.length >= 3) break
  }
  if (seed === trace) console.log(log.filter(l => { const z = Number(l.split(" z ")[1]?.split(" ")[0]); return z < traceFrom && z > traceTo }).slice(0, 120).join('\n'))
  return { metres: 12 - mover.feet.z, falls, kinds, log }
}
const check = (ok: unknown, what: string, r?: Result) => {
  if (!ok) { if (r) console.log(r.log.slice(-40).join('\n')); assert.fail(what) }
  passed++
}

// ---- The difficulty curve: easy for a good while, then slowly harder, never past 1.
check(difficulty(0) === 0 && difficulty(600) === 0, 'nothing hard in the first 600 m')
check(difficulty(1500) < 0.25 && difficulty(3000) > 0.3 && difficulty(6000) > 0.8 && difficulty(1e6) <= 1, 'and it builds slowly')

// ---- The same seed is the same world (for everyone in a session); another seed is another.
{
  const a = new Endless(7), b = new Endless(7), c = new Endless(8)
  a.update(-2000); b.update(-2000); c.update(-2000)
  const kinds = (e: Endless) => e.sections.map(s => s.kind + s.to.z.toFixed(2)).join()
  check(kinds(a) === kinds(b) && kinds(a) !== kinds(c), 'a seed always builds the same world')
  check(a.sections.length < 60, `and only what is near is kept (${a.sections.length} sections)`)
}

// ---- The bot: the first 600 m at a jog, then the run on at a sprint, for several seeds; nobody falls.
for (const seed of [1, 2, 3, 42, 1234]) {
  const jog = ride(seed, 600, true)
  check(jog.falls.length === 0 && jog.metres >= 600, `seed ${seed}: the first 600 m at a jog without a fall (${jog.metres.toFixed(0)} m; ${jog.falls.join('; ')})`, jog)
  const far = ride(seed, 4000, false)
  check(far.falls.length === 0 && far.metres >= 4000, `seed ${seed}: 4 km at a sprint without a fall (${far.metres.toFixed(0)} m; ${far.falls.join('; ')})`, far)
  console.log(`  seed ${seed}: ${[...far.kinds].map(([k, n]) => `${k} ${n}`).join(', ')}`)
}

console.log(`endless checks: ok (${passed})`)
