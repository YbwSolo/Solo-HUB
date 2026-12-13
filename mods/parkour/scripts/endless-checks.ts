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

type Result = { metres: number; falls: string[]; kinds: Map<string, number>; log: string[]; sparks: number; placed: number; top: number }

/** Run the bot `metres` into the world of `seed`. A jogger never sprints. */
function ride(seed: number, metres: number, jog: boolean, seconds = metres / 4): Result {
  const world = new Endless(seed)
  world.update(12)
  const mover = new Mover(world.chunks, new THREE.Vector3(0, 0.02, 4))
  const falls: string[] = [], log: string[] = [], kinds = new Map<string, number>(), got = new Set<object>(), seen = new Set<object>()
  let slide = false, wallSide = 0, awayFrom = 0, wasWallrun = false, stuck = 0, jumpFor = 0, surfInto = 0, done = new Set<Beat>(), lastSection = ''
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
      else if (beat.act === 'surf') { surfInto = beat.side!; done.add(beat) }
      else if (beat.act === 'walljump' && mover.state === 'wallrun') { jumpFor = 0.1; awayFrom = mover.wallSide; wallSide = beat.side!; done.add(beat) }
    }
    if ((mover.state === 'ground' || mover.state === 'slide') && awayFrom !== 0 && mover.timer > 0.1) { wallSide = 0; awayFrom = 0 }
    if (mover.state === 'ground' && wallSide !== 0 && done.size && mover.timer > 0.3 && !world.sections.some(s => s.beats.some(b => b.act === 'wall' && b.side === wallSide && z < b.z && z > b.z - 30))) wallSide = 0
    // The line to keep to here: its x, from the sections' own lines.
    const points = world.sections.flatMap(s => s.line).sort((a, b) => b.z - a.z)
    let lineX = 0
    for (let i = 0; i < points.length - 1; i++) if (z <= points[i].z && z >= points[i + 1].z) {
      const a = points[i], b = points[i + 1], k = a.z === b.z ? 0 : (a.z - z) / (a.z - b.z)
      lineX = a.x + (b.x - a.x) * k; break
    }
    if (mover.state === 'ground' && mover.timer > 0.2) surfInto = mover.state === 'ground' ? 0 : surfInto
    // Off the end of a wall-run with no wall to kick to next: back to the line.
    if (wasWallrun && mover.state === 'air' && !world.sections.some(s => s.beats.some(b => b.act === 'walljump' && z > b.z - 0.5 && z < b.z + 14))) { wallSide = 0; awayFrom = 0 }
    wasWallrun = mover.state === 'wallrun'
    let right = 0
    if (surfInto !== 0 && (mover.state === 'surf' || mover.state === 'air')) right = surfInto
    else if (mover.state === 'air' && wallSide !== 0 && awayFrom === 0) right = wallSide * 0.6
    else if (mover.state === 'air' && awayFrom !== 0) right = wallSide * 0.6
    else if (mover.state !== 'wallrun') right = THREE.MathUtils.clamp((lineX + wallSide * 0.8 - mover.feet.x) * (mover.state === 'air' ? 1.2 : 0.6), -0.6, 0.6)
    // Stopped against something on the ground: jump, as anyone would.
    stuck = mover.state === 'ground' && mover.speed < 1 ? stuck + STEP : 0
    if (stuck > 0.4) { jumpFor = 0.1; stuck = 0 }
    const input: Input = { forward: 1, right, jump: jumpFor > 0, slide, sprint: !jog, yaw: 0, pitch: 0 }
    jumpFor -= STEP
    mover.step(STEP, input)
    // Sparks the bot's line passes through (it does not go out of its way for them).
    const body = mover.feet.clone().setY(mover.feet.y + 0.9)
    for (const s of world.sections) for (const p of s.sparks) { seen.add(p); if (!got.has(p) && body.distanceTo(new THREE.Vector3(p.x, p.y, p.z)) < 1.4) got.add(p) }
    for (const e of mover.drain()) if (e.type === 'respawn' && falls.length < 3) falls.push(`${(12 - mover.feet.z).toFixed(0)} m, in a ${section?.kind ?? '?'} (d ${section?.d.toFixed(2)})`)
    if (Math.round(t * 120) % (process.env.EVERY ? 1 : 30) === 0 || mover.state === 'wallrun') log.push(`${t.toFixed(2)} ${mover.state.padEnd(9)} ${section?.kind.padEnd(7)} x ${mover.feet.x.toFixed(2)} y ${mover.feet.y.toFixed(2)} z ${mover.feet.z.toFixed(2)} v ${mover.speed.toFixed(2)} h ${(mover as any).heldAt} s ${mover.safe.y.toFixed(1)}`)
    if (process.env.STALLS && Math.round(t * 120) % 1200 === 0) console.log(`t ${t.toFixed(0)} z ${mover.feet.z.toFixed(0)} ${mover.state} ${section?.kind} x ${mover.feet.x.toFixed(1)}`)
    if (12 - mover.feet.z >= metres || falls.length >= 3) break
  }
  if (seed === trace) console.log(log.filter(l => { const z = Number(l.split(" z ")[1]?.split(" ")[0]); return z < traceFrom && z > traceTo }).slice(0, 120).join('\n'))
  const placed = [...seen].filter(p => (p as { z: number }).z > mover.feet.z).length
  return { metres: 12 - mover.feet.z, falls, kinds, log, sparks: got.size, placed, top: mover.stats.topSpeed }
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
  if (process.env.ONLY === "jog") { check(jog.falls.length === 0, `jog ${seed}: ${jog.falls.join("; ")}`, jog); continue }
  check(jog.falls.length === 0 && jog.metres >= 600, `seed ${seed}: the first 600 m at a jog without a fall (${jog.metres.toFixed(0)} m; ${jog.falls.join('; ')})`, jog)
  const far = ride(seed, 4000, false)
  check(far.falls.length === 0 && far.metres >= 4000, `seed ${seed}: 4 km at a sprint without a fall (${far.metres.toFixed(0)} m; ${far.falls.join('; ')})`, far)
  check(far.sparks > far.placed * 0.25, `seed ${seed}: sparks sit on the line you run (${far.sparks} of ${far.placed} on the bot's line)`, far)
  check(far.top > 16, `seed ${seed}: the run lets you build real speed (top ${far.top.toFixed(1)} m/s)`, far)
  console.log(`  seed ${seed}: ${[...far.kinds].map(([k, n]) => `${k} ${n}`).join(', ')}; sparks ${far.sparks}/${far.placed}, top ${far.top.toFixed(1)} m/s`)
}

console.log(`endless checks: ok (${passed})`)
