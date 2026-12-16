// The surf maps, ridden by a bot with the real movement along each map's own line: each must be ridden to its way
// out without a fall, in good time, through every ring, picking up diamonds; and from every ramp (where a fall puts
// you back, at the speed it puts you back with) the rest must still be ridden, with the rings and without them.
// Run: tsx scripts/surf-checks.ts [--trace <map>] [--only <map>]
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { CollisionWorld } from '../src/world/collision'
import { SURF_BUILDERS } from '../src/world/surf/maps'
import { SURF_TOP } from '../src/world/surf/line'
import { SURF_MAPS, SURF_PAR } from '../src/game/surf'
import { MEDALS } from '../src/game/medals'
import { Mover } from '../src/movement/mover'
import { surfRide } from './surf-bot'

const arg = (name: string) => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : ''
const trace = arg('--trace'), only = arg('--only')
let passed = 0
const check = (ok: unknown, what: string, log?: string[]) => { if (!ok) { if (log) console.log(log.slice(-40).join('\n')); assert.fail(what) } passed++ }

check(SURF_BUILDERS.length === SURF_MAPS.length && SURF_PAR.length === SURF_MAPS.length, 'every map has a name, a look and a par')
check(new Set(SURF_MAPS.map(m => m.key)).size === SURF_MAPS.length, 'and a key of its own')
for (const [n, build] of SURF_BUILDERS.entries()) {
  const name = SURF_MAPS[n].key
  if (only && only !== name) continue
  const map = build(), world = new CollisionWorld(map.geometry)
  const ramps = Math.max(...map.segs.map(g => g.ramp))
  check(map.checkpoints.length === ramps + 1, `${name}: every ramp is a checkpoint`)
  check(map.finish.y > 5 && map.finish.y < 25, `${name}: it comes down to just over the cloud (its way out at ${map.finish.y.toFixed(1)} m)`)
  check(map.checkpoints.slice(1).every(c => (c.go ?? 0) >= 10), `${name}: and puts you back on it moving`)
  check(map.segs.every(g => Math.abs(g.dir.length() - 1) < 1e-6 && g.dir.y === 0), `${name}: every piece of ramp knows its way on`)
  const r = surfRide(map, world, { trace: trace === name })
  if (trace === name) console.log(r.log.join('\n'))
  check(r.falls === 0, `${name}: the line is ridden without a fall`, r.log)
  check(r.finished, `${name}: and reaches the way out (${r.log.at(-1)})`, r.log)
  check(r.ramps.length === ramps, `${name}: riding every ramp (${r.ramps.length} of ${ramps})`)
  check(r.time < 70, `${name}: in good time (${r.time.toFixed(1)} s)`)
  check(r.top <= SURF_TOP + 3, `${name}: never faster than a ramp gives (top ${r.top.toFixed(1)} m/s)`)
  check(r.hoops === map.hoops.length, `${name}: through every ring (${r.hoops} of ${map.hoops.length})`)
  check(r.diamonds >= map.diamonds.length * 0.75, `${name}: picking up diamonds on the way (${r.diamonds} of ${map.diamonds.length})`)
  check(r.clear.every(c => c > 0.3), `${name}: over the start of every ramp with room (${r.clear.map(c => c.toFixed(1)).join(' ')})`)
  for (let c = 1; c < map.checkpoints.length; c++) for (const hoops of [true, false]) {
    const from = surfRide(map, world, { from: c, hoops })
    check(from.finished && from.falls === 0, `${name}: rides on from "${map.checkpoints[c].name}"${hoops ? '' : ' without the rings'}`, from.log)
  }
  // The medals are set against the rider's time: its own ride is the diamond time, near enough.
  const par = SURF_PAR[n], diamond = par * MEDALS[0].factor
  check(Math.abs(r.time - diamond) < diamond * 0.03, `${name}: its par (${par} s: diamond at ${diamond.toFixed(1)} s) is set by the rider's time (${r.time.toFixed(1)} s)`)
  console.log(`  ${name}: ${r.time.toFixed(1)} s, ${r.diamonds}/${map.diamonds.length} diamonds, ${r.hoops}/${map.hoops.length} rings, top ${r.top.toFixed(1)} m/s, ${ramps} ramps, ${map.geometry.index!.count / 3} triangles`)
}

// The movement on a surf map: a ramp that runs another way is ridden its own way; looking up climbs the face and
// costs speed, looking down drops and gives it; the air holds a fast rider back.
{
  const map = SURF_BUILDERS[0](), world = new CollisionWorld(map.geometry)
  const bend = map.segs.filter(g => Math.abs(g.dir.x) > 0.5)[0]
  check(bend, 'the first map has a ramp that turns well away from the way it starts')
  const at = bend.a.clone().lerp(bend.b, 0.5)
  check(map.run(at)!.distanceTo(bend.dir) < 1e-6, 'and says which way it runs there')
  check(map.run(new THREE.Vector3(at.x, at.y + 400, at.z)) === null, 'and says nothing far from any ramp')
  const ride = (pitch: number) => {
    const c = map.checkpoints[2], m = new Mover(world, c.at.clone())
    m.surfing = { top: SURF_TOP, run: map.run }
    m.vel.set(-Math.sin(c.yaw) * 22, 0, -Math.cos(c.yaw) * 22)
    let y0 = 0, v0 = 0
    for (let t = 0; t < 1.6; t += 1 / 120) {
      m.step(1 / 120, { forward: 1, right: m.state === 'surf' ? m.wallSide : 0, jump: false, slide: false, sprint: true, yaw: c.yaw, pitch: t > 0.8 ? pitch : 0 })
      if (Math.abs(t - 0.8) < 1 / 240) { y0 = m.feet.y; v0 = m.speed }
    }
    return { state: m.state, dy: m.feet.y - y0, dv: m.speed - v0 }
  }
  const level = ride(0), up = ride(0.5), down = ride(-0.5)
  check(level.state === 'surf' && up.state === 'surf' && down.state === 'surf', 'held into a ramp you stay on it, looking up or down')
  check(up.dy > level.dy + 1 && down.dy < level.dy - 1, `looking up climbs the face, looking down drops (${up.dy.toFixed(1)}, ${level.dy.toFixed(1)}, ${down.dy.toFixed(1)} m)`)
  check(up.dv < level.dv - 0.5 && down.dv > level.dv + 0.5, `and height is speed (${up.dv.toFixed(1)}, ${level.dv.toFixed(1)}, ${down.dv.toFixed(1)} m/s)`)
}

// Air-strafing (0.73.0): in the air over a surf map, steering across your way while turning adds speed (as the old
// surf games do); steering straight on adds none; and it never goes above the map's top.
{
  const map = SURF_BUILDERS[0](), world = new CollisionWorld(map.geometry)
  const fly = (strafe: boolean, seconds: number, from = 20) => {
    const m = new Mover(world, new THREE.Vector3(0, 900, 0)); m.surfing = { top: SURF_TOP, run: () => null }
    m.vel.set(0, 0, -from); let yaw = 0
    for (let t = 0; t < seconds; t += 1 / 120) {
      // (Turning with the strafe, as a player does with the mouse: looking the way you go, A held.)
      if (strafe) yaw = Math.atan2(-m.vel.x, -m.vel.z)
      m.step(1 / 120, { forward: 0, right: strafe ? -1 : 0, jump: false, slide: false, sprint: false, yaw, pitch: 0 })
      m.vel.y = 0
    }
    return Math.hypot(m.vel.x, m.vel.z)
  }
  const still = fly(false, 2), strafed = fly(true, 2), long = fly(true, 30, 50)
  check(Math.abs(still - 20) < 0.5 && strafed > 24, `strafing and turning in the air builds speed (${still.toFixed(1)} m/s going straight on, ${strafed.toFixed(1)} strafing)`)
  check(long <= SURF_TOP + 0.01, `and never past the top (${long.toFixed(1)} of ${SURF_TOP} m/s)`)
}
console.log(`surf: ${passed} checks passed`)
