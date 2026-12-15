import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { Decor } from '../endless/decor'
import { Kit, type Skin } from '../course/kit'
import type { Checkpoint, Course } from '../course/monolith'
import type { Zip } from '../course/path'
import { megastructure, type Structure } from '../course/scenery'

/**
 * The Yard: a place made for tag (game/tag.ts), not for the run. A walled square sixty metres a side with no
 * way out and no rift: the ground, a terrace along the north and south walls (a storey up), a block in the
 * middle (two storeys), ramps between them, stepping blocks, two cables down from the block, low walls to vault
 * and long walls to run along. There is more than one way between any two spots, so nobody is cornered.
 *
 * Built only from what the places are built from (world/builder.ts, course/kit.ts, the same materials and props).
 * The wall leans in over the yard above nine metres, so that it cannot be climbed out of; and whoever does
 * leave it (over the wall, or through anything) is put back on the nearest spawn: `inYard`.
 */
export const YARD = {
  /** Half its side, the height of the terraces and of the block, and how high the wall stands. */
  half: 30, terrace: 3, block: 6, wall: 14,
  /** From this high the wall leans in over the yard (too far over to run along or climb), this far in at its top. */
  lean: 9, over: 2.9,
  /** How far in from the north and south walls the terraces reach, and half the block's side. */
  deep: 10, mid: 8,
}
const { half: H, terrace: T, block: B, wall: W, deep: D, mid: M, lean: L, over: O } = YARD
const SKIN: Skin = { floor: 'courseFloor', panel: 'coursePanel', cast: 'courseCast', run: 'runwall', edge: 'lightStrip', lamp: 'lampWarm', mark: 'lightRed', wall: 'formPale', slit: 'slitWarm', pool: 'poolWarm' }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Where players are put: the first is where a round starts (side by side along x), the rest are where a player who left is put back. */
export const YARD_SPAWNS: Checkpoint[] = [
  { at: v(0, 0.05, 17.5), yaw: 0, name: 'The Yard' },
  { at: v(0, 0.05, -17.5), yaw: Math.PI, name: 'North side', quiet: true },
  { at: v(-21, 0.05, 0), yaw: -Math.PI / 2, name: 'West side', quiet: true },
  { at: v(21, 0.05, 0), yaw: Math.PI / 2, name: 'East side', quiet: true },
  { at: v(0, T + 0.05, -26), yaw: Math.PI, name: 'North terrace', quiet: true },
  { at: v(0, T + 0.05, 26), yaw: 0, name: 'South terrace', quiet: true },
  { at: v(0, B + 0.05, 0), yaw: 0, name: 'The block', quiet: true },
]
/** Is a player (their feet) still in the yard? Over the wall, outside it or under it is not. */
export const inYard = (feet: { x: number; y: number; z: number }) => Math.abs(feet.x) <= H + 0.2 && Math.abs(feet.z) <= H + 0.2 && feet.y > -3 && feet.y < W - 0.5
/** The spawn nearest a point (a player who left is put back there). */
export function nearestSpawn(at: { x: number; y: number; z: number }) {
  let best = YARD_SPAWNS[0], least = Infinity
  for (const s of YARD_SPAWNS) { const d = Math.hypot(s.at.x - at.x, s.at.z - at.z, (s.at.y - at.y) * 2); if (d < least) { least = d; best = s } }
  return best
}

export type Arena = Course & { zips: Zip[] }

export function buildYard(): Arena {
  const b = new WorldBuilder(), decor = new Decor(), k = new Kit(b, decor, SKIN)
  const zips: Zip[] = [], lights: Course['lights'] = []
  const solid = { surface: 'concrete' as const }

  // The ground, and the mass under it.
  b.span(-H, H, -0.3, 0, -H, H, { mat: SKIN.floor, ...solid })
  b.span(-H - 2, H + 2, -90, -0.3, -H - 2, H + 2, { mat: SKIN.panel, ...solid, coarse: true })

  // The wall all round: plain behind the terraces, a face to run along down the east and west sides.
  for (const s of [-1, 1]) {
    b.span(s * H, s * (H + 2), 0, 6, -D * 2, D * 2, { mat: SKIN.run, ...solid })
    b.span(s * H, s * (H + 2), 6, L, -D * 2, D * 2, { mat: SKIN.wall, ...solid })
    for (const e of [-1, 1]) b.span(s * H, s * (H + 2), 0, L, e * D * 2, e * (H + 2), { mat: SKIN.wall, ...solid })
    b.span(s * H, s * (H + 2), L, W, -H - 2, H + 2, { mat: SKIN.panel, ...solid, coarse: true })
    b.span(-H, H, 0, W, s * H, s * (H + 2), { mat: SKIN.wall, ...solid })
    decor.strip('chevron', s * (H - 0.03), 1.6, 3.4, D * 2 - 0.5, -D * 2 + 0.5, -s)
    // Above that the wall leans in over the yard: a climbing run stops under it, and there is nothing on it to stand on.
    b.face([v(s * H, L, -H - 2), v(s * H, L, H + 2), v(s * (H - O), W, H + 2), v(s * (H - O), W, -H - 2)], v(-s * (W - L), -O, 0), { mat: SKIN.panel, ...solid })
    b.face([v(s * (H - O), W, -H - 2), v(s * (H - O), W, H + 2), v(s * (H + 2), W, H + 2), v(s * (H + 2), W, -H - 2)], v(0, 1, 0), { mat: SKIN.cast, ...solid, coarse: true })
    b.face([v(-H - 2, L, s * H), v(H + 2, L, s * H), v(H + 2, W, s * (H - O)), v(-H - 2, W, s * (H - O))], v(0, -O, -s * (W - L)), { mat: SKIN.panel, ...solid })
    b.face([v(-H - 2, W, s * (H - O)), v(H + 2, W, s * (H - O)), v(H + 2, W, s * (H + 2)), v(-H - 2, W, s * (H + 2))], v(0, 1, 0), { mat: SKIN.cast, ...solid, coarse: true })
    // A line of light under the lean of each wall, and one at head height to run by.
    decor.span(SKIN.mark, s * (H - 0.02), s * (H - 0.06), L - 0.3, L - 0.22, -H, H)
    decor.span(SKIN.edge, -H, H, L - 0.3, L - 0.22, s * (H - 0.06), s * (H - 0.02))
    decor.span(SKIN.edge, s * (H - 0.02), s * (H - 0.06), 6, 6.06, -D * 2, D * 2)
  }

  // The terraces along the north and south walls, a storey up, and two ramps down from each.
  for (const s of [-1, 1]) {
    const edge = s * (H - D)
    b.span(-H, H, 0, T - 0.02, edge, s * H, { mat: SKIN.panel, ...solid })
    b.span(-H, H, T - 0.02, T, edge, s * H, { mat: SKIN.floor, ...solid })
    decor.span(SKIN.edge, -H, H, T - 0.14, T - 0.08, edge - s * 0.04, edge - s * 0.01)
    for (const x of s < 0 ? [-24, 24] : [-16, 16]) {
      b.ramp(x, 5, edge - s * 8, 0, edge, T, -0.3, { mat: SKIN.floor, ...solid })
      for (const e of [-1, 1]) decor.span(SKIN.mark, x + e * 2.5 - 0.03, x + e * 2.5 + 0.03, 0.012, 0.03, edge - s * 8.6, edge - s * 8.2)
    }
  }

  // The block in the middle, two storeys, with a ramp up along its west side and one along its east.
  b.span(-M, M, 0, B - 0.02, -M, M, { mat: SKIN.panel, ...solid })
  b.span(-M, M, B - 0.02, B, -M, M, { mat: SKIN.floor, ...solid })
  for (const s of [-1, 1]) {
    decor.span(SKIN.edge, -M, M, B - 0.14, B - 0.08, s * (M + 0.01), s * (M + 0.04))
    decor.span(SKIN.edge, s * (M + 0.01), s * (M + 0.04), B - 0.14, B - 0.08, -M, M)
  }
  b.ramp(-M - 2, 4, M, 0, -M, B, -0.3, { mat: SKIN.floor, ...solid })
  b.ramp(M + 2, 4, -M, 0, M, B, -0.3, { mat: SKIN.floor, ...solid })

  // Stepping blocks between each terrace and the block: a jump, a climb, a jump.
  b.span(3, 7, 0, 4.5, -16, -12, { mat: SKIN.cast, ...solid })
  b.span(-7, -3, 0, 4.5, 12, 16, { mat: SKIN.cast, ...solid })
  for (const [x, z] of [[5, -14], [-5, 14]]) decor.span(SKIN.edge, x - 2, x + 2, 4.5, 4.53, z - 2, z + 2)

  // Two walls standing free in the yard, to run along either side of and to break the view across.
  for (const s of [-1, 1]) {
    b.span(s * 18.6, s * 19.4, 0, 5, -6, 6, { mat: SKIN.run, ...solid })
    for (const e of [-1, 1]) decor.strip('chevron', s * 19 + e * 0.43, 1.6, 3.4, 5.5, -5.5, e)
    decor.span(SKIN.mark, s * 18.6, s * 19.4, 5, 5.04, -6, 6)
  }

  // Low things to vault: on the ground and on the terraces.
  k.hurdle(-20, -14, 13, 0, 1.0, 'barrier')
  k.hurdle(14, 20, -13, 0, 1.0, 'barrier')
  k.hurdle(-12, -7, -15, 0, 0.9, 'crates')
  k.hurdle(7, 12, 15, 0, 0.9, 'crates')
  k.hurdle(-11, -6, -25, T, 0.9, 'ac')
  k.hurdle(6, 11, 25, T, 0.9, 'ac')
  k.hurdle(16, 21, -25, T, 0.8, 'kerb')
  k.hurdle(-21, -16, 25, T, 0.8, 'kerb')

  // Two cables down from the block: one to the north terrace, one to the south. Jump at one and you ride it.
  for (const s of [-1, 1]) {
    const x = -s * 4, a = v(x, B + 3.6, s * (M - 1.2)), c = v(x, T + 2.7, s * (H - D + 5))
    decor.post('steel', x + 0.6, B, B + 4.2, a.z, 0.12)
    decor.rod('steel', v(x + 0.6, B + 3.7, a.z), v(x, B + 3.7, a.z), 0.06)
    decor.post('steel', x + 0.6, T, T + 3.3, c.z, 0.12)
    decor.rod('steel', v(x + 0.6, T + 2.8, c.z), v(x, T + 2.8, c.z), 0.06)
    decor.rod('cable', a, c, 0.035)
    zips.push({ a, b: c })
  }

  // Lines on the ground: a ring round the block, and where a round starts.
  for (const s of [-1, 1]) {
    decor.span('laneMark', -14, 14, 0.012, 0.028, s * 11 - 0.06, s * 11 + 0.06)
    decor.span('laneMark', s * 14 - 0.06, s * 14 + 0.06, 0.012, 0.028, -11, 11)
  }
  for (let i = 0; i < 4; i++) decor.span('laneMark', (i - 1.5) * 2.3 - 0.5, (i - 1.5) * 2.3 + 0.5, 0.012, 0.028, 18.4, 18.5)

  // Things standing about, out of the way: by the walls and in the corners.
  for (const [name, x, z, turn] of [['portable_generator', -27.5, 17, 0.3], ['propane_tank', -28, 15, 0], ['Barrel_01', 27.6, -17.5, 0], ['Barrel_01', 28.4, -16.6, 1], ['old_tyre', 27.8, 16.4, 0.5], ['cement_bag', -27.6, -16.8, 0.8], ['plastic_crate_01', 26.9, 18.6, 0.2], ['trashbag', -26.8, -18.4, 0]] as const)
    decor.prop(name, x, 0, z, turn, 1)
  for (const [name, x, z] of [['exterior_aircon_unit', -27, -28.4], ['exterior_aircon_unit', 27, 28.4], ['utility_box_01', 24, -29.2], ['power_box_01', -24, 29.2]] as const) decor.prop(name, x, T, z, z < 0 ? 0 : Math.PI, 1)

  // Lamps: over the block, over each terrace, and in the four corners of the ground.
  lights.push({ at: v(0, B + 4, 0), colour: 0xffe0b0, power: 16 })
  for (const s of [-1, 1]) {
    lights.push({ at: v(0, T + 4, s * 25), colour: 0xffc080, power: 14 }, { at: v(s * 22, 4.2, s * 12), colour: 0xffe0b0, power: 14 }, { at: v(s * 22, 4.2, -s * 12), colour: 0xffc080, power: 14 })
    for (const x of [-22, 0, 22]) { decor.post('steel', x, T, T + 4.4, s * 29.4, 0.09); decor.box(SKIN.lamp, x, T + 4.4, s * 29.1, 0.9, 0.12, 0.5) }
  }

  // What stands round it, over the wall: the same great structures the run goes among.
  const r = (n: number) => { const q = Math.sin(n * 127.1 + 311.7) * 43758.5; return q - Math.floor(q) }
  const kinds: Structure[] = ['monolith', 'slab', 'drum', 'gate', 'monolith', 'slab']
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r(i) * 0.1, far = i % 3 === 0 ? 62 + r(i + 50) * 30 : 110 + r(i + 50) * 260
    const size = far < 100 ? 12 + r(i + 9) * 8 : 18 + r(i + 9) * 34
    megastructure(decor, kinds[i % kinds.length], Math.sin(a) * (far + size), Math.cos(a) * (far + size), size, far < 100 ? 30 + r(i + 20) * 40 : 50 + r(i + 20) * 150, SKIN, n => r(i * 13 + n), 0.3)
  }

  // The line round it (for the map, and for where the ground is): the ring round the block, then up and over it.
  const route = [[0, 0, 17.5], [14, 0, 14], [21, 0, 0], [14, 0, -14], [0, 0, -17.5], [-14, 0, -14], [-21, 0, 0], [-14, 0, 14], [0, 0, 17.5], [-24, T, 25], [0, T, 26], [24, T, 25], [0, B, 0], [-24, T, -25], [0, T, -26], [24, T, -25]].map(([x, y, z]) => ({ at: v(x, y, z) }))
  return {
    geometry: b.finish(), decor: decor.finish(), props: decor.props, diamonds: [], checkpoints: YARD_SPAWNS, route, lights, zips,
    // No way out: the plane that ends a place is nowhere.
    finish: { z: -1e6, x0: 0, x1: 0, y: 0 },
  }
}
