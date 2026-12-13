import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { Decor, type Prop } from '../endless/decor'
import { CONCRETE, Kit } from './kit'
import { megastructure, type Structure } from './scenery'

/**
 * Section 01, "The Monolith Gate": one handmade run through a brutalist city floating over a sea of cloud. It is
 * the test bed for the movement and the level design together: rooftop running, a chain of slabs on pillars,
 * a long momentum jump, a slide, a wall-run over a chasm, a turn into a lamplit tunnel, a ramp launch, a narrow
 * roof, a wall-to-wall chimney, a climb up a tower's ledges, a curving walkway and the gate at the end.
 *
 * Heading: the run starts going -z, turns to -x after the wall-run, and back to -z before the chimney.
 * `route` is the line the checks' bot runs (and the line a good run takes): where to go, and what to do there.
 */

export type RouteAct = 'jump' | 'slide' | 'stand' | 'wall' | 'walljump' | 'wallup' | 'surf'
export type RoutePoint = { at: THREE.Vector3; act?: RouteAct; side?: number }
export type Checkpoint = { at: THREE.Vector3; yaw: number; name: string }

export type Course = {
  geometry: THREE.BufferGeometry
  decor: Map<string, THREE.BufferGeometry>
  props: Prop[]
  /** `bonus`: off the main line, on a harder one beside it. */
  diamonds: { at: THREE.Vector3; rare: boolean; bonus?: boolean }[]
  checkpoints: Checkpoint[]
  /** Past this plane (z below it, inside the gate) the run is finished. */
  finish: { z: number; x0: number; x1: number; y: number }
  route: RoutePoint[]
  lights: { at: THREE.Vector3; colour: number; power: number }[]
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
// The yaw that faces the way: -z is 0, -x is a quarter turn.
const SOUTH = 0, WEST = Math.PI / 2

export function buildMonolithGate(): Course {
  const b = new WorldBuilder(), decor = new Decor(), k = new Kit(b, decor)
  const diamonds: Course['diamonds'] = [], route: RoutePoint[] = [], lights: Course['lights'] = []
  const gem = (x: number, y: number, z: number, rare = false) => diamonds.push({ at: v(x, y, z), rare })
  const go = (x: number, y: number, z: number, act?: RouteAct, side?: number) => route.push({ at: v(x, y, z), act, side })

  // ---- 1. The start roof: a wide roof to get up to speed on, pipes to jump.
  k.block(-7, 7, 26, -20, 0)
  k.pipes(-7, 7, -2, 0)
  for (const s of [-1, 1]) b.span(s * 7, s * 7.4, 0, 1.1, 26, -20, { mat: 'courseCast', surface: 'concrete' })
  gem(0, 1.2, 8); gem(0, 1.7, -2); gem(0, 1.4, -22)
  // A bonus line on the left: up the marked wall onto a deck, three rose diamonds, and down again.
  { const d = k.bonusClimb(-6.7, -1, 12, 0); for (const z of [d.z0, (d.z0 + d.z1) / 2, d.z1]) diamonds.push({ at: v(d.x, d.y + 1.2, z), rare: true, bonus: true }) }
  go(0, 0, 0.6, 'jump'); go(0, 0, -19.3, 'jump')

  // ---- 2. Slabs on pillars over the drop, stepping left and right, up and down.
  k.slab(-3.5, 3.5, -24, -32, -0.5)
  k.slab(-1.2, 2.8, -36, -40, -0.5)
  k.slab(-2.8, 1.2, -43.5, -48, 0.2)
  k.slab(-2, 2, -51.5, -57, -0.3)
  gem(0.8, 0.8, -34); gem(0, 1.2, -42); gem(-0.3, 1.0, -50)
  go(0.6, -0.5, -31.3, 'jump'); go(0.4, -0.5, -39.3, 'jump'); go(-0.4, 0.2, -47.3, 'jump'); go(0, -0.3, -56.3, 'jump')

  // ---- 3. The long jump: down onto a great slab two metres below. Momentum carries you.
  k.block(-6, 6, -63, -92, -2.3)
  gem(0, 0.6, -60, true)
  // A beam across it: slide under.
  k.beam(-6, 6, -72, -2.3, true)
  for (const s of [-1, 1]) decor.span('courseCast', s * 6.4, s * 5.6, -2.3, -1.15, -71.5, -72.5)
  gem(0, -1.6, -72)
  go(0, -2.3, -68.6, 'slide'); go(0, -2.3, -74.5, 'stand')

  // ---- 4. A wall to run across the chasm, on the right.
  k.runWallZ(1.55, 1, -84, -113, -2.3)
  for (let z = -94; z > -110; z -= 5) gem(0.9, 0.4, z)
  go(0.8, -2.3, -84, 'wall', 1); go(0.8, -2.3, -91.3, 'jump')

  // ---- 5. Off the wall onto a raised platform, and a turn left (west) into a tunnel.
  k.block(-6, 4, -110, -122, -1.5)
  k.block(-44, -6, -114, -122, -1.5)
  go(-0.5, -1.5, -114); go(-3, -1.5, -118)
  // The tunnel's mouth comes down low: slide in.
  k.tunnelX(-12, -32, -114, -122, -1.5)
  b.span(-12, -13, -1.5 + 1.15, -1.5 + 3.6, -114, -122, { mat: 'courseCast', surface: 'concrete' })
  for (let x = -16; x > -31; x -= 5) gem(x, -0.4, -118)
  go(-9.4, -1.5, -118, 'slide'); go(-15.5, -1.5, -118, 'stand')
  for (let x = -14; x > -32; x -= 8) lights.push({ at: v(x, 0.9, -118), colour: 0xffb070, power: 6 })

  // ---- 6. Up a ramp and launch across the gap, onto a narrow roof.
  k.rampX(-44, -56, -1.5, 1.6, -118, 6)
  gem(-60, 3.6, -118, true)
  go(-38, -1.5, -118); go(-55.4, 1.6, -118, 'jump')
  k.block(-63, -82, -116, -120, -0.6)
  gem(-70, 0.6, -118)
  go(-66, -0.6, -118); go(-77, -0.6, -118)

  // ---- 7. Turn south down a narrow roof, and the chimney: two walls, run one, kick to the other.
  k.block(-82, -74, -120, -138, -0.6)
  k.runWallZ(-79.55, -1, -130, -149, -0.6)
  k.runWallZ(-76.45, 1, -147, -163, -0.6)
  gem(-78.8, 2.0, -144); gem(-77.2, 2.2, -154)
  go(-78, -0.6, -125); go(-78.8, -0.6, -129, 'wall', -1); go(-78.8, -0.6, -137.3, 'jump'); go(-79, -0.6, -146.5, 'walljump', 1)

  // ---- 8. A landing, and the climb: three walls up a tower, each one run at and run up.
  k.block(-84, -72, -158, -176, -1.6)
  go(-78, -1.6, -165)
  const steps = [2.6, 2.6, 2.6]
  let y = -1.6, front = -176
  for (const [i, h] of steps.entries()) {
    const depth = i === steps.length - 1 ? 8 : 2.2
    k.ledge(-82, -74, front, depth, y, h)
    go(-78, y, front + 1.6, 'jump')
    y += h; front -= depth
    gem(-78, y + 1.2, front + depth / 2)
  }
  // ---- 9. The top: a walkway curving out over the clouds on one pillar, to the gate.
  const top = y
  k.walkway([[-78, front + 0.3], [-77, -196], [-73.5, -204], [-69.5, -211], [-68, -219]], top)
  decor.span('courseCast', -75.5, -72, top - 90, top - 1.4, -205.5, -202)
  for (const [x, z] of [[-77.4, -192], [-75, -201], [-71.3, -208], [-68.6, -215]]) gem(x, top + 1.2, z)
  go(-77.2, top, -194); go(-74, top, -203); go(-70, top, -210); go(-68, top, -219)
  k.block(-76, -60, -219, -246, top)
  gem(-68, top + 1.2, -226, true)
  go(-68, top, -236)

  // ---- The gate: two monumental piers joined by branching beams, the finish between them.
  for (const s of [-1, 1]) {
    const x = -68 + s * 10.5
    b.span(x - 2.5, x + 2.5, top - 1.2, top + 60, -229, -233, { mat: 'coursePanel', surface: 'concrete' })
    // Beams branching up and inward to a central tower behind.
    decor.rod('courseCast', v(x, top + 22, -231), v(-68, top + 44, -238), 1.0)
    decor.rod('courseCast', v(x, top + 34, -231), v(-68, top + 52, -238), 0.8)
  }
  decor.span('coursePanel', -71, -65, top, top + 70, -236, -241)
  decor.span('lampWarm', -69.5, -66.5, top + 0.1, top + 3.4, -235.98, -235.9)
  lights.push({ at: v(-68, top + 2, -233), colour: 0xffc080, power: 14 })

  // ---- The city of monoliths round the course: battered towers, drums, gates of piers and struts, slabs and
  // viaducts, never on or over the line.
  const r = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s) }
  const kinds: Structure[] = ['monolith', 'drum', 'gate', 'monolith', 'slab', 'viaduct', 'drum']
  for (let i = 0; i < 110; i++) {
    const p = route[Math.floor(r(i) * (route.length - 1))].at, side = r(i + 100) < 0.5 ? -1 : 1, off = 30 + r(i + 200) * 190, a = r(i + 50) * Math.PI * 2
    const x = p.x + Math.cos(a) * off * side, z = p.z + Math.sin(a) * off
    const kind = kinds[i % kinds.length], size = 12 + r(i + 400) * 18
    const half = kind === 'viaduct' ? size * 2.2 : kind === 'slab' ? size * 0.9 : size / 2 + 2
    if (route.some(q => Math.hypot(q.at.x - x, q.at.z - z) < half + 16)) continue
    const near = Math.min(...route.map(q => Math.hypot(q.at.x - x, q.at.z - z)))
    const top = (near < 70 ? 10 + r(i + 300) * 30 : 35 + r(i + 300) * 120) * (kind === 'viaduct' ? 0.4 : 1)
    megastructure(decor, kind, x, z, size, top, CONCRETE, n => r(i * 13 + n))
  }

  const checkpoints: Checkpoint[] = [
    { at: v(0, 0.05, 20), yaw: SOUTH, name: 'Start' },
    { at: v(0, -2.25, -66), yaw: SOUTH, name: 'The slab' },
    { at: v(-8, -1.45, -118), yaw: WEST, name: 'The tunnel' },
    { at: v(-68, -0.55, -118), yaw: WEST, name: 'The narrow roof' },
    { at: v(-78, -1.55, -162), yaw: SOUTH, name: 'The tower' },
    { at: v(-78, top + 0.05, front + 4), yaw: SOUTH, name: 'The walkway' },
  ]
  return {
    geometry: b.finish(), decor: decor.finish(), props: decor.props, diamonds, checkpoints, route, lights,
    finish: { z: -231, x0: -76, x1: -60, y: top },
  }
}
