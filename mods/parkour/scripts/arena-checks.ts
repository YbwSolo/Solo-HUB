// The Yard, the arena tag is played in: it is closed in (nobody running, jumping or climbing outwards gets out
// or falls out), every spawn can be got to from every other with the real movement, and a player who leaves
// is known to have left. Run: tsx scripts/arena-checks.ts [--trace <route>]
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { CollisionWorld } from '../src/world/collision'
import { Mover, type Input } from '../src/movement/mover'
import { nearZip } from '../src/world/course/path'
import { YARD, YARD_SPAWNS, buildYard, inYard, nearestSpawn } from '../src/world/arena/yard'
import { TAG } from '../src/game/tag'

const trace = process.argv.includes('--trace') ? process.argv[process.argv.indexOf('--trace') + 1] : ''
let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }
const STEP = 1 / 120
const yard = buildYard(), world = new CollisionWorld(yard.geometry)
const tris = (yard.geometry.index?.count ?? 0) / 3, decorTris = [...yard.decor.values()].reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0)

// ---- What it is.
check(YARD_SPAWNS.length >= 4, `there are ${YARD_SPAWNS.length} spawns`)
for (const [i, s] of YARD_SPAWNS.entries()) {
  check(inYard(s.at), `spawn "${s.name}" is in the yard`)
  const hit = world.raycast(s.at.clone().setY(s.at.y + 1), new THREE.Vector3(0, -1, 0), 1.5)
  check(hit && Math.abs(hit.distance - 1.05) < 0.1, `spawn "${s.name}" stands on something`)
  for (const [j, o] of YARD_SPAWNS.entries()) if (j > i) check(s.at.distanceTo(o.at) > 6, `spawns "${s.name}" and "${o.name}" are well apart`)
  check(nearestSpawn(s.at) === s, `the spawn nearest "${s.name}" is itself`)
}
// A round starts side by side at the first spawn (main.ts: 2.3 m apart along x, four players): each place is clear and out of reach of the next.
check(2.3 > TAG.reach, 'players start out of reach of each other')
for (let id = 0; id < 4; id++) {
  const at = YARD_SPAWNS[0].at.clone(); at.x += (id - 1.5) * 2.3
  const m = new Mover(world, at.clone())
  for (let t = 0; t < 1; t += STEP) m.step(STEP, { forward: 0, right: 0, jump: false, slide: false, yaw: 0, pitch: 0 })
  check(m.state === 'ground' && m.feet.distanceTo(at) < 0.2, `start place ${id + 1} is clear ground`)
}
check(!inYard({ x: 0, y: 0, z: YARD.half + 1 }) && !inYard({ x: -YARD.half - 1, y: 2, z: 0 }) && !inYard({ x: 0, y: YARD.wall, z: 0 }) && !inYard({ x: 0, y: -5, z: 0 }), 'outside it, over the wall and under it are not in the yard')
check(inYard({ x: 29.6, y: 8, z: -29.6 }) && inYard({ x: 0, y: YARD.block + 3, z: 0 }), 'a corner, and the air over the block, are')
check(yard.diamonds.length === 0 && yard.finish.x0 === yard.finish.x1, 'no diamonds and no way out')
check(yard.zips.length === 2, 'two cables')

// ---- Closed in: from every spawn, sixteen ways outward, running, jumping (twice) all the way, and looking up
// at whatever wall is met so as to climb it. Nobody leaves, nobody falls.
let highest = 0
for (const s of YARD_SPAWNS) for (let k = 0; k < 16; k++) for (const pitch of [0, 0.5]) {
  const yaw = (k / 16) * Math.PI * 2, m = new Mover(world, s.at.clone())
  let out = false, fell = false, hop = 0
  for (let t = 0; t < 14 && !out; t += STEP) {
    hop += STEP
    const jump = hop > 0.45; if (hop > 0.55) hop = 0
    m.step(STEP, { forward: 1, right: 0, jump, slide: false, sprint: true, yaw, pitch })
    for (const e of m.drain()) if (e.type === 'respawn') fell = true
    highest = Math.max(highest, m.feet.y)
    if (!inYard(m.feet)) out = true
  }
  check(!out && !fell, `from "${s.name}" heading ${Math.round(yaw * 180 / Math.PI)}° ${pitch ? 'looking up' : 'level'}: still in the yard (${m.feet.x.toFixed(1)}, ${m.feet.y.toFixed(1)}, ${m.feet.z.toFixed(1)})`)
}
// And along each wall looking up (a wall-run that climbs): from the ground and from a terrace.
for (const [x, y, z, yaw, right] of [[28.9, 0.05, 19, 0, 1], [-28.9, 0.05, 19, 0, -1], [-28, 3.05, -28.9, Math.PI / 2 * -1, -1], [28, 3.05, 28.9, Math.PI / 2, -1]] as const) {
  const m = new Mover(world, new THREE.Vector3(x, y, z))
  let out = false, top = 0, ran = false
  for (let t = 0; t < 9 && !out; t += STEP) {
    m.step(STEP, { forward: 1, right: t < 2.5 ? right * 0.5 : 0, jump: t > 0.5 && t < 0.6, slide: false, sprint: true, yaw, pitch: 0.6 })
    if (m.state === 'wallrun') ran = true
    top = Math.max(top, m.feet.y); highest = Math.max(highest, top)
    if (!inYard(m.feet)) out = true
  }
  check(!out && top < YARD.lean, `a climbing wall-run from (${x}, ${z}) stays under the top of the wall (it ${ran ? 'ran' : 'did not run'}, reached ${top.toFixed(1)} m of ${YARD.wall})`)
}

// ---- Every spawn can be got to from every other: these ways between them are each gone by a bot, and
// together they join all seven (checked below).
type Point = [x: number, z: number, act?: 'jump' | 'zip']
const S = YARD_SPAWNS.map(s => [s.at.x, s.at.z] as [number, number])
const WAYS: { name: string; from: number; to: number; by: Point[] }[] = [
  { name: 'start to the west side, on the ground', from: 0, to: 2, by: [[-12, 17], [-22, 9]] },
  { name: 'west side to the north side', from: 2, to: 1, by: [[-22, -9], [-12, -18]] },
  { name: 'north side to the east side', from: 1, to: 3, by: [[12, -17], [22, -9]] },
  { name: 'east side to the start', from: 3, to: 0, by: [[22, 9], [12, 18]] },
  { name: 'start to the east side, the other way round', from: 0, to: 3, by: [[12, 18], [22, 9]] },
  { name: 'east side to the north side', from: 3, to: 1, by: [[22, -9], [12, -17]] },
  { name: 'north side to the west side', from: 1, to: 2, by: [[-12, -18], [-22, -9]] },
  { name: 'west side to the start', from: 2, to: 0, by: [[-22, 9], [-12, 17]] },
  { name: 'east side up the ramp onto the block', from: 3, to: 6, by: [[22, -9.5], [10, -10.5], [10, 6.5], [6, 6.5]] },
  { name: 'the block down the west ramp to the west side', from: 6, to: 2, by: [[-6, -6.5], [-10, -6.5], [-10, 10], [-21, 8]] },
  { name: 'north side up the ramp to the north terrace', from: 1, to: 4, by: [[-24, -10.5], [-24, -22], [-14, -27]] },
  { name: 'north terrace down the other ramp to the north side', from: 4, to: 1, by: [[24, -23], [24, -10.5]] },
  { name: 'start up the ramp to the south terrace', from: 0, to: 5, by: [[16, 10.5], [16, 22], [10, 28]] },
  { name: 'south terrace down the other ramp to the start', from: 5, to: 0, by: [[-16, 23], [-16, 10.5], [-9, 18.5]] },
  { name: 'west side up the ramp onto the block', from: 2, to: 6, by: [[-22, 9.5], [-10, 10.5], [-10, -6.5], [-6, -6.5]] },
  { name: 'the block down the east ramp to the east side', from: 6, to: 3, by: [[6, 6.5], [10, 6.5], [10, -10], [21, -8]] },
  { name: 'the block by cable to the north terrace', from: 6, to: 4, by: [[4, -3], [4, -7.6, 'zip'], [4, -25]] },
  { name: 'the block by cable to the south terrace', from: 6, to: 5, by: [[-4, 3], [-4, 7.6, 'zip'], [-4, 25]] },
  { name: 'north terrace over the stepping block onto the block', from: 4, to: 6, by: [[5, -26], [5, -20.6, 'jump'], [5, -14], [5, -12.4, 'jump'], [5, -6]] },
  { name: 'south terrace over the stepping block onto the block', from: 5, to: 6, by: [[-5, 26], [-5, 20.6, 'jump'], [-5, 14], [-5, 12.4, 'jump'], [-5, 6]] },
]
function go(way: typeof WAYS[number]) {
  const from = YARD_SPAWNS[way.from], to = YARD_SPAWNS[way.to]
  const m = new Mover(world, from.at.clone()), pts: Point[] = [...way.by, [to.at.x, to.at.z]]
  let i = 0, jumpFor = 0, second = 0, stuck = 0, rode = false
  const log: string[] = []
  for (let t = 0; t < 40; t += STEP) {
    const [x, z, act] = pts[i], d = Math.hypot(x - m.feet.x, z - m.feet.z)
    if (i === pts.length - 1 && d < 1.5 && Math.abs(m.feet.y - to.at.y) < 0.6 && m.state === 'ground') return { ok: true, time: t, rode, log }
    if (i < pts.length - 1 && d < (act ? 0.5 : 1.6)) {
      // A jump is made here, and made again at the top of it (the double jump); a cable is jumped at.
      if (act && (m.state === 'ground' || m.state === 'slide')) { jumpFor = 0.1; second = act === 'jump' ? 0.42 : 0 }
      i++
    }
    if (second > 0 && (second -= STEP) <= 0 && m.state === 'air') jumpFor = 0.1
    stuck = (m.state === 'ground' && m.speed < 1 && t > 0.5) ? stuck + STEP : 0
    if (stuck > 0.5) { jumpFor = 0.1; stuck = 0 }
    const [ax, az] = pts[i], yaw = Math.atan2(-(ax - m.feet.x), -(az - m.feet.z))
    const input: Input = { forward: m.state === 'zip' ? 0 : 1, right: 0, jump: jumpFor > 0, slide: false, sprint: true, yaw, pitch: 0 }
    jumpFor -= STEP
    m.step(STEP, input)
    if (m.state === 'air') { const zp = nearZip(yard.zips, m.feet); if (zp) m.zip(zp.zip.a, zp.zip.b, zp.t, zp.zip.express, undefined) }
    if (m.state === 'zip') rode = true
    for (const e of m.drain()) if (e.type === 'respawn') return { ok: false, time: t, rode, log: [...log, 'fell'] }
    if (!inYard(m.feet)) return { ok: false, time: t, rode, log: [...log, 'left the yard'] }
    if (Math.round(t * 120) % 12 === 0) log.push(`${t.toFixed(2)} ${m.state.padEnd(9)} wp ${i} x ${m.feet.x.toFixed(2)} y ${m.feet.y.toFixed(2)} z ${m.feet.z.toFixed(2)} v ${m.speed.toFixed(1)}`)
  }
  return { ok: false, time: 40, rode, log }
}
const joined = new Map<number, Set<number>>(YARD_SPAWNS.map((_s, i) => [i, new Set<number>()]))
for (const way of WAYS) {
  const r = go(way)
  if (trace && way.name.includes(trace)) console.log(r.log.join('\n'))
  if (!r.ok) console.log(r.log.slice(-25).join('\n'))
  check(r.ok, `${way.name}: a bot gets there`)
  check(r.time < 12, `${way.name}: quickly (${r.time.toFixed(1)} s)`)
  if (way.by.some(p => p[2] === 'zip')) check(r.rode, `${way.name}: on the cable`)
  joined.get(way.from)!.add(way.to)
  console.log(`  ${way.name}: ${r.time.toFixed(1)} s`)
}
// From each spawn, every other, by those ways.
for (const i of joined.keys()) {
  const seen = new Set([i]), queue = [i]
  while (queue.length) for (const n of joined.get(queue.pop()!)!) if (!seen.has(n)) { seen.add(n); queue.push(n) }
  check(seen.size === YARD_SPAWNS.length, `from "${YARD_SPAWNS[i].name}" every spawn can be got to (${seen.size} of ${YARD_SPAWNS.length})`)
}
// Nobody is cornered: every spawn has two ways out of it and two ways into it.
for (const i of joined.keys()) {
  const outs = WAYS.filter(w => w.from === i).length, ins = WAYS.filter(w => w.to === i).length
  check(outs >= 2 && ins >= 2, `"${YARD_SPAWNS[i].name}" has ${outs} ways out and ${ins} ways in`)
}
void S
console.log(`arena checks: ok (${passed}); the yard is ${tris} triangles to stand on and ${Math.round(decorTris)} of decoration in ${yard.decor.size} materials, ${yard.props.length} props, ${yard.lights.length} lamps; the highest a bot got was ${highest.toFixed(1)} m of a ${YARD.wall} m wall`)
