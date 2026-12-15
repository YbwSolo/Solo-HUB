// The movement, run headless on the greybox course with scripted inputs: every move has to happen where it should.
// Run: npm test (or tsx scripts/movement-checks.ts). Add `--trace <name>` to print one run's states.
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { CollisionWorld } from '../src/world/collision'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SPOTS, buildGreybox } from '../src/world/greybox'
import { Mover, type Input, type MoveEvent } from '../src/movement/mover'
import { RUN, SWING } from '../src/movement/tuning'
import { Path, nearSwing } from '../src/world/course/path'
import { CONCRETE } from '../src/world/course/kit'
import { BASIN, PONTOON, PONTOONS, SHARK, inWater } from '../src/world/setpieces'

const built = buildGreybox(), world = new CollisionWorld(built.geometry), sharks = built.sharks
const STEP = 1 / 120
const trace = process.argv.includes('--trace') ? process.argv[process.argv.indexOf('--trace') + 1] : ''
const spot = (name: string) => { const s = SPOTS.find(s => s.name === name); assert(s, name); return s }

type Run = { mover: Mover; events: MoveEvent[]; states: Set<string>; log: string[] }
/** Run `seconds` from a spot, asking `drive` for the input each step. */
function run(name: string, from: string, seconds: number, drive: (t: number, m: Mover) => Partial<Input>, at?: THREE.Vector3, hazards = false): Run {
  const s = spot(from), mover = new Mover(world, at ?? s.at.clone().setY(s.at.y + 0.02))
  const events: MoveEvent[] = [], states = new Set<string>(), log: string[] = []
  let last = ''
  for (let t = 0; t < seconds; t += STEP) {
    const input: Input = { forward: 0, right: 0, jump: false, slide: false, sprint: true, yaw: s.yaw, pitch: 0, ...drive(t, mover) }
    mover.step(STEP, input)
    if (hazards) { if (sharks.bites(mover.clock, mover.feet, mover.height, 0.34)) mover.knock('bitten'); else if (inWater(mover.feet)) mover.knock('splash') }
    for (const e of mover.drain()) events.push(e)
    states.add(mover.state)
    const line = `${mover.state.padEnd(9)} x ${mover.feet.x.toFixed(2)} y ${mover.feet.y.toFixed(2)} z ${mover.feet.z.toFixed(2)} v ${mover.speed.toFixed(2)} vy ${mover.vel.y.toFixed(2)}`
    if (mover.state !== last || Math.round(t * 120) % 12 === 0) log.push(`${t.toFixed(2)} ${line}`)
    last = mover.state
  }
  if (trace === name) console.log(log.join('\n'), '\n', events.map(e => e.type).join(' '))
  return { mover, events, states, log }
}
const has = (r: Run, type: MoveEvent['type']) => r.events.some(e => e.type === type)
const count = (r: Run, type: MoveEvent['type']) => r.events.filter(e => e.type === type).length
let passed = 0
const check = (ok: unknown, what: string, r?: Run) => {
  if (!ok) { if (r) console.log(r.log.slice(-25).join('\n'), '\n', r.events.map(e => e.type).join(' ')); assert.fail(what) }
  passed++
}

// ---- Running: a jog, or a sprint on Shift, each up to speed quickly; stops when you let go.
{
  const jog = run('jog', 'Start', 1.2, () => ({ forward: 1, sprint: false }))
  check(jog.mover.state === 'ground' && Math.abs(jog.mover.speed - RUN.top) < 0.1, `jogs at an easy pace (${jog.mover.speed.toFixed(2)})`, jog)
  const r = run('run', 'Start', 1.8, () => ({ forward: 1 }))
  check(r.mover.state === 'ground' && r.mover.speed > RUN.sprint - 0.3, `sprints with Shift (${r.mover.speed.toFixed(2)})`, r)
  const early = run('run-early', 'Start', 0.3, () => ({ forward: 1 }))
  check(early.mover.speed > 4.5, `gets going fast (${early.mover.speed.toFixed(2)} after 0.3 s)`, early)
  const stop = run('stop', 'Start', 2.0, t => ({ forward: t < 1.2 ? 1 : 0 }))
  check(stop.mover.speed < 0.1, 'and stops when let go', stop)
}

// ---- Jumping: a standing jump goes about a metre up; a running jump goes further than a standing one.
{
  let top = 0
  const r = run('jump', 'Start', 1.2, (t, m) => { top = Math.max(top, m.feet.y); return { jump: t > 0.1 && t < 0.5 } })
  check(top > 0.85 && top < 1.3 && r.mover.state === 'ground' && has(r, 'jump') && has(r, 'land'), `a jump goes about a metre up and comes back down (${top.toFixed(2)})`, r)
  let hop = 0
  run('hop', 'Start', 1.0, (t, m) => { hop = Math.max(hop, m.feet.y); return { jump: t > 0.1 && t < 0.14 } })
  check(hop < top - 0.2, `a tap is a lower hop than a held jump (${hop.toFixed(2)} vs ${top.toFixed(2)})`)
}

// ---- No vaults: running into a hurdle without jumping stops you; jumping clears all three at full speed.
const HURDLES = [-3.75, -10, -17.4]
const hurdleJump = (m: Mover) => ({ forward: 1, jump: HURDLES.some(z => m.feet.z - z > 2.0 && m.feet.z - z < 3.0) && m.state === 'ground' })
{
  const r = run('no-vault', 'Hurdle lane', 2, () => ({ forward: 1 }))
  check(!r.states.has('vault') && !r.states.has('mantle') && r.mover.feet.z > -4, `running into a hurdle is not a vault or a climb (z ${r.mover.feet.z.toFixed(1)})`, r)
  const j = run('hurdles', 'Hurdle lane', 3.4, (_t, m) => hurdleJump(m))
  check(count(j, 'hurdle') === 3 && !j.states.has('mantle'), `three hurdles jumped clean (${count(j, 'hurdle')})`, j)
  check(j.mover.feet.z < -19 && j.mover.speed > 8.5, `and still running hard after them (z ${j.mover.feet.z.toFixed(1)}, ${j.mover.speed.toFixed(1)} m/s)`, j)
}

// ---- Sliding: under the bars in the slide lane; standing up, they stop you.
{
  const r = run('slide', 'Slide lane', 2.6, (_t, m) => ({ forward: 1, slide: m.feet.z < -1.5 && m.feet.z > -16 }))
  check(has(r, 'slide') && r.mover.feet.z < -15, `slides under both bars (z ${r.mover.feet.z.toFixed(1)})`, r)
  const blocked = run('blocked', 'Slide lane', 2.0, () => ({ forward: 1 }))
  check(blocked.mover.feet.z > -6, `standing, the first bar stops you (z ${blocked.mover.feet.z.toFixed(1)})`, blocked)
  const keep = run('slide-speed', 'Slide lane', 1.6, (_t, m) => ({ forward: 1, slide: m.feet.z < -1.5 }))
  check(keep.mover.state === 'slide' || has(keep, 'slide'), 'a slide is a slide', keep)
}

// ---- Climbing: jump at the 1.5 m block and you mantle onto it; run up the 3.3 m wall and over.
{
  const r = run('mantle', 'Climb lane', 1.6, (_t, m) => ({ forward: 1, jump: m.feet.z < -4.6 && m.feet.z > -6 }))
  check(has(r, 'mantle') && r.mover.feet.y > 1.45, `mantles onto the 1.5 m block (y ${r.mover.feet.y.toFixed(2)})`, r)
  const high = run('high', 'Climb lane', 3.4, (_t, m) => ({ forward: 1, jump: (m.feet.z < -4.6 && m.feet.z > -6) || (m.feet.z < -12.4 && m.feet.z > -14) }))
  check(high.mover.feet.y > 2.15, `on over the 2.2 m block too (y ${high.mover.feet.y.toFixed(2)})`, high)
  let up = 0
  // (What the hands are on, for drawing them there: the wall on the way up, then its top edge, ahead and near.)
  const held = new Map<string, number>()
  const wall = run('runup', 'Run up', 1.4, (_t, m) => {
    if (m.state === 'ground') up = Math.max(up, m.feet.y)
    const g = m.grip
    if (g) held.set(g.kind, Math.max(held.get(g.kind) ?? 0, Math.hypot(g.at.x - m.feet.x, g.at.z - m.feet.z)))
    return { forward: 1, jump: m.feet.z < -84.6 && m.feet.z > -86 }
  })
  check((held.get('climb') ?? 9) < 0.5 && (held.get('mantle') ?? 9) < 1.2 && wall.mover.grip === null, `the hands have the wall, then its edge, then nothing (${[...held].map(([k, d]) => `${k} ${d.toFixed(2)} m`).join(', ')})`, wall)
  check(has(wall, 'wallclimb') && has(wall, 'mantle') && up > 3.1, `runs up the 3.2 m wall and stands on it (y ${up.toFixed(2)})`, wall)
  const catchIt = run('catch', 'Catch a ledge', 1.2, (t) => ({ forward: t < 0.35 ? 1 : 0, jump: t > 0.18 && t < 0.25 }))
  check(has(catchIt, 'hang') || has(catchIt, 'mantle') || has(catchIt, 'wallclimb'), `jumping at the 2.35 m ledge catches it or climbs it (${catchIt.events.map(e => e.type).join(' ')})`, catchIt)
}

// ---- Gaps: run and jump at the edge across 3 m, then 5 m.
{
  const r = run('gaps', 'Gaps', 5.0, (_t, m) => ({ forward: m.feet.z < -47 ? 0 : 1, jump: (m.feet.z < -23.3 && m.feet.z > -24.2) || (m.feet.z < -37.3 && m.feet.z > -38.2) }))
  check(r.mover.feet.y > -0.1 && r.mover.feet.z < -43, `across both gaps onto the third roof (z ${r.mover.feet.z.toFixed(1)}, y ${r.mover.feet.y.toFixed(1)})`, r)
  check(count(r, 'longjump') >= 2, 'with running (long) jumps', r)
}

// ---- Wall-running: off the end of the roof onto the wall to the right, along it 16 m, onto the next roof.
{
  const r = run('wallrun', 'Wall-run', 4.0, (_t, m) => ({ forward: 1, right: m.feet.z < -50 && m.state === 'air' ? 0.6 : 0, jump: m.feet.z < -53.3 && m.feet.z > -54.2 }))
  check(has(r, 'wallrun'), 'runs on the wall', r)
  check(r.mover.feet.z < -70.5 && r.mover.feet.y > -0.1, `and lands on the far roof (z ${r.mover.feet.z.toFixed(1)}, y ${r.mover.feet.y.toFixed(1)})`, r)
  check(r.mover.stats.wallDistance > 8, `a long way on the wall (${r.mover.stats.wallDistance.toFixed(1)} m)`, r)
}

// ---- The flow line: sprint, wall-run, jump off, land on the roof below, slide down the ramp, run on.
{
  let phase = 0
  const r = run('flow', 'Flow line', 7.2, (_t, m) => {
    if (phase === 0 && m.state === 'wallrun') phase = 1
    if (phase === 1 && m.state === 'wallrun' && m.feet.z < -105) phase = 2
    if (phase === 2 && m.state !== 'wallrun') phase = 3
    return { forward: 1, jump: (m.feet.z < -93.4 && m.feet.z > -94.3) || (phase === 2), slide: phase >= 3 && m.feet.z < -112 && m.feet.z > -134 }
  })
  const order = r.events.map(e => e.type).filter(t => ['wallrun', 'walljump', 'land', 'dive', 'slide', 'hardland'].includes(t))
  check(has(r, 'wallrun') && has(r, 'walljump'), `wall-runs along the orange wall and jumps off it (${order.join(' ')})`, r)
  check(r.mover.feet.y < -3.5 && r.mover.feet.z < -134, `down onto the lower roofs and away down the ramp (z ${r.mover.feet.z.toFixed(1)}, y ${r.mover.feet.y.toFixed(1)})`, r)
  check(has(r, 'slide') || has(r, 'dive'), 'with a slide on the way', r)
  check(r.mover.speed > 6.5, `still moving fast at the end (${r.mover.speed.toFixed(1)} m/s)`, r)
}

// ---- The crane run: sprint along the jib, jump to the hanging container, jump on to the next roof.
{
  let onBox = false
  const r = run('crane', 'Crane run', 8.5, (_t, m) => {
    if (m.state === 'ground' && m.feet.y > 2.7 && m.feet.y < 2.9) onBox = true
    return { forward: m.feet.z < -64 ? 0 : 1, jump: (m.feet.z < -45.2 && m.feet.z > -46.1) || (m.feet.z < -54.8 && m.feet.z > -56.1) }
  })
  check(onBox, 'off the end of the jib onto the hanging container', r)
  check(r.mover.state === 'ground' && Math.abs(r.mover.feet.y - 2) < 0.05 && r.mover.feet.z < -60, `and on to the roof after it (z ${r.mover.feet.z.toFixed(1)}, y ${r.mover.feet.y.toFixed(2)})`, r)
}

// ---- The shark jump: the pontoons can be crossed; a shark at the top of its leap bites; the water puts you back.
{
  const r = run('pontoons', 'Shark jump', 10.5, (_t, m) => ({ forward: m.feet.z < -123 ? 0 : 1, sprint: false,
    jump: (m.state === 'air' && m.vel.y > 0) || (m.state === 'ground' && [BASIN.z0, ...PONTOONS.map(z => z - PONTOON.depth / 2)].some(edge => m.feet.z < edge + 0.6 && m.feet.z > edge - 0.2)) }))
  check(r.mover.feet.z < -121 && r.mover.feet.y > -0.1, `across the pontoons to the dock, sharks or not (z ${r.mover.feet.z.toFixed(1)}, y ${r.mover.feet.y.toFixed(1)})`, r)
  const leap = sharks.leaps[0]
  const up = (0.5 * SHARK.leap / SHARK.period - leap.offset + 1) % 1 * SHARK.period, down = (0.7 - leap.offset + 1) % 1 * SHARK.period
  const there = new THREE.Vector3((BASIN.x0 + BASIN.x1) / 2, SHARK.apex - 0.9, leap.z)
  check(sharks.bites(up, there, 1.8, 0.34), 'a shark at the top of its leap bites whoever is in its way')
  check(!sharks.bites(down, there, 1.8, 0.34), 'and under the water it does not')
  const wet = run('splash', 'Shark jump', 3.0, (_t, m) => ({ forward: m.feet.z < -79 ? 0 : 1, sprint: false }), undefined, true)
  check(has(wet, 'splash') && wet.mover.feet.y > 1.9, `walking off into the water puts you back on the roof (y ${wet.mover.feet.y.toFixed(1)})`, wet)
}

// ---- Falling off: you are put back where you last stood safely.
{
  const r = run('fall', 'Gaps', 9.0, () => ({ forward: 1 }))
  check(has(r, 'respawn'), 'running off the edge puts you back', r)
}

// ---- The same at any frame rate: the game steps at 120 Hz whatever the screen does, so this is about the step.
{
  const a = run('rate', 'Start', 1.0, () => ({ forward: 1 }))
  check(Math.abs(a.mover.speed - run('rate2', 'Start', 1.0, () => ({ forward: 1 })).mover.speed) < 1e-9, 'deterministic: the same input, the same run')
}

// ---- Clipping a hurdle's top in a jump lifts you over it rather than stopping you.
{
  const j = run('hop-assist', 'Hurdle lane', 1.6, (_t, m) => ({ forward: 1, jump: m.state === 'ground' && m.feet.z - HURDLES[2] < 1.0 && m.feet.z - HURDLES[2] > 0.3 }), new THREE.Vector3(-7, 0.02, -12))
  check(j.mover.feet.z < -19, `a late jump still gets over (z ${j.mover.feet.z.toFixed(1)})`, j)
}

// ---- Flow: chaining moves builds speed past the plain sprint.
{
  const r = run('flow-build', 'Hurdle lane', 3.4, (_t, m) => hurdleJump(m))
  check(r.mover.flow > 0.3 && r.mover.stats.topSpeed > RUN.sprint + 1, `three clean hurdles build flow (${r.mover.flow.toFixed(2)}, top ${r.mover.stats.topSpeed.toFixed(1)} m/s)`, r)
}

// ---- Surfing: onto the ramp's face, held on by steering into it, faster and faster, off the end onto the roof.
{
  let fastest = 0
  const r = run('surf', 'Surf ramp', 7, (_t, m) => { fastest = Math.max(fastest, m.speed); return { forward: 1, right: m.state === 'surf' || m.state === 'air' && m.feet.z < -4 ? -1 : 0, jump: m.feet.z < -3.2 && m.feet.z > -4 } }, undefined, false)
  check(has(r, 'surf') && r.states.has('surf'), 'rides the surf ramp', r)
  check(fastest > 15, `and builds up speed on it (${fastest.toFixed(1)} m/s)`, r)
  check(r.mover.feet.z < -66 && r.mover.feet.y > -7.6 && !has(r, 'respawn'), `off the end onto the roof below (z ${r.mover.feet.z.toFixed(1)}, y ${r.mover.feet.y.toFixed(1)})`, r)
}

// ---- The double jump: a second jump in the air goes higher than one, once; a third press does nothing.
{
  const peak = (presses: number[]) => { let top = -Infinity, n = 0; const r = run('double', 'Start', 2.4, (t, m) => { top = Math.max(top, m.feet.y); const press = presses.some(p => t >= p && t < p + 0.05); if (press) n++; return { forward: 0, jump: press } }, undefined, false); return { top, r } }
  const one = peak([0.3]), two = peak([0.3, 0.65]), three = peak([0.3, 0.65, 0.9])
  check(has(two.r, 'doublejump') && two.top > one.top + 0.9, `a second jump in the air goes higher (${one.top.toFixed(2)} then ${two.top.toFixed(2)})`, two.r)
  check(three.r.events.filter(e => e.type === 'doublejump').length === 1 && Math.abs(three.top - two.top) < 0.05, 'and only once before you land', three.r)
}

// ---- The swing: off a roof towards a hanging line, under its hook and onto the roof beyond, faster than you came;
// running off the edge without a jump catches it too.
for (const jumps of [true, false]) {
  const p = new Path(CONCRETE); p.roof({ len: 60 }); const edge = p.roofs[0].z1; p.swing(22)
  const c = p.finish(p.end()), w = new CollisionWorld(c.geometry), mover = new Mover(w, new THREE.Vector3(0, 0.05, edge + 30))
  let swung = false, into = 0, fell = false, jumped = false, landed = false
  for (let t = 0; t < 9 && !landed; t += STEP) {
    const jump = jumps && !jumped && mover.state === 'ground' && mover.feet.z < edge + 0.7
    if (jump) jumped = true
    mover.step(STEP, { forward: 1, right: 0, jump, slide: false, sprint: true, yaw: 0, pitch: 0 })
    if (mover.state === 'air' && !swung) { const s = nearSwing(c.swings, mover.feet, SWING.reach); if (s) { const was = mover.vel.length(); if (mover.swing(s.at)) { swung = true; into = was } } }
    for (const e of mover.drain()) if (e.type === 'respawn') fell = true
    landed = swung && mover.state === 'ground'
  }
  check(swung && landed && !fell && mover.feet.z < p.roofs[1].z0 - 1 && mover.feet.z > p.roofs[1].z1 && mover.speed > into, `the swing${jumps ? '' : ' (run off the edge)'}: caught, round and onto the far roof, faster (${into.toFixed(1)} then ${mover.speed.toFixed(1)} m/s)`)
}

// ---- A swing is safe to press jump on (from 0.59.0): pressed as you catch the line, or before the bottom, it is
// let pass and you swing on; pressed well past the bottom going up, it lets go there, sooner than by itself.
{
  const ride = (pressAt: ((t: number, m: Mover) => boolean) | null) => {
    const p = new Path(CONCRETE); p.roof({ len: 60 }); const edge = p.roofs[0].z1; p.swing(22)
    const c = p.finish(p.end()), w = new CollisionWorld(c.geometry), mover = new Mover(w, new THREE.Vector3(0, 0.05, edge + 30))
    let swung = -1, fell = false, landed = false, off = -1, lowest = Infinity
    for (let t = 0; t < 9 && !landed; t += STEP) {
      const jump = swung >= 0 && off < 0 && !!pressAt?.(t - swung, mover)
      mover.step(STEP, { forward: 1, right: 0, jump, slide: false, sprint: true, yaw: 0, pitch: 0 })
      if (mover.state === 'air' && swung < 0) { const s = nearSwing(c.swings, mover.feet, SWING.reach); if (s && mover.swing(s.at)) swung = t }
      if (swung >= 0 && mover.state === 'swing') lowest = Math.min(lowest, mover.feet.y)
      for (const e of mover.drain()) { if (e.type === 'respawn') fell = true; if (e.type === 'swingEnd' && off < 0) off = t - swung }
      landed = swung >= 0 && mover.state === 'ground'
    }
    return { fell, landed, off, far: mover.feet.z < p.roofs[1].z0 - 1 }
  }
  const itself = ride(null), atOnce = ride(t => t < 0.05), early = ride(t => t > 0.25 && t < 0.3), past = ride((_t, m) => m.state === 'swing' && m.vel.y > 1)
  check(itself.landed && !itself.fell && itself.far, `by itself, the swing lets go at ${itself.off.toFixed(2)} s and lands on the far roof`)
  check(atOnce.landed && !atOnce.fell && atOnce.far && atOnce.off >= SWING.grace, `jump pressed as you catch the line: you hold on (let go at ${atOnce.off.toFixed(2)} s, as by itself) and land on the far roof`)
  check(early.landed && !early.fell && early.far, `jump pressed before the bottom: let pass, and you land on the far roof (let go at ${early.off.toFixed(2)} s)`)
  check(!past.fell && past.off > 0 && past.off <= itself.off, `jump pressed past the bottom going up: you let go there (${past.off.toFixed(2)} s, by itself ${itself.off.toFixed(2)} s)`)
}

// ---- A long drop at a run is a roll: no speed lost. The same drop standing still is only a hard landing.
{
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  const drop = new CollisionWorld(mergeGeometries([box(-6, 6, 0, 6, -10, 4), box(-6, 6, -1, 0, -80, -10)]))
  const fall = (forward: number, from: THREE.Vector3) => {
    const mover = new Mover(drop, from), events: MoveEvent[] = []
    let before = 0, after = 0, landedAt = -1
    for (let t = 0; t < 4; t += STEP) {
      mover.step(STEP, { forward, right: 0, jump: false, slide: false, sprint: true, yaw: 0, pitch: 0 })
      const got = mover.drain(); events.push(...got)
      if (landedAt < 0 && mover.state === 'air' && mover.feet.y < 4) before = mover.speed
      if (landedAt < 0 && got.some(e => e.type === 'roll' || e.type === 'hardland' || e.type === 'land') && mover.feet.y < 1) { landedAt = t; after = mover.speed }
    }
    return { events, before, after }
  }
  const ran = fall(1, new THREE.Vector3(0, 6.02, 2))
  check(ran.events.some(e => e.type === 'roll') && !ran.events.some(e => e.type === 'hardland'), `a six metre drop at a run is a roll (${ran.events.map(e => e.type).join(' ')})`)
  check(ran.after >= ran.before - 0.05, `and it keeps its speed (${ran.before.toFixed(2)} then ${ran.after.toFixed(2)} m/s)`)
  const stood = fall(0, new THREE.Vector3(0, 6.02, -12))
  check(!stood.events.some(e => e.type === 'roll') && stood.events.some(e => e.type === 'hardland'), `standing, the same drop is a hard landing (${stood.events.map(e => e.type).join(' ')})`)
}

console.log(`movement checks: ok (${passed})`)
