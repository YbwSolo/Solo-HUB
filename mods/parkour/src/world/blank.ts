import * as THREE from 'three'
import { WorldBuilder } from './builder'
import { Decor } from './endless/decor'
import type { Checkpoint, Course } from './course/monolith'

/**
 * The blank base: what a map of one's own starts from (game/edit.ts, `own`). A deck to stand on, ruled in
 * squares to build by, and nothing else: no way out, no diamonds, no models. Everything on it is the maker's.
 *
 * It is not one of the run's places and the run knows nothing of it: it is made on the editor's page, the first
 * time a map of one's own is opened (see `BLANK` in main.ts).
 */
export const BLANK = {
  /** Half the deck's side, and how far apart its ruled lines are (metres). */
  half: 10, grid: 2,
  /** How far below the lowest thing built a player may drop before being put back at the start. */
  drop: 15,
}
export const BLANK_START: Checkpoint = { at: new THREE.Vector3(0, 0.05, 6), yaw: 0, name: 'Start' }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export function buildBlank(): Course {
  const b = new WorldBuilder(), decor = new Decor(), H = BLANK.half
  b.span(-H, H, -0.5, 0, -H, H, { mat: 'formPale', surface: 'concrete' })
  // Ruled every two metres, a heavier line every ten and round the edge: something to line a first wall up with.
  for (let i = -H; i <= H; i += BLANK.grid) {
    const w = i % 10 === 0 ? 0.045 : 0.02
    decor.span('laneMark', i - w, i + w, 0.004, 0.012, -H, H)
    decor.span('laneMark', -H, H, 0.004, 0.012, i - w, i + w)
  }
  return {
    geometry: b.finish(), decor: decor.finish(), props: [], diamonds: [], checkpoints: [BLANK_START],
    route: [{ at: v(0, 0, 6) }, { at: v(0, 0, -6) }],
    lights: [{ at: v(0, 4.5, 0), colour: 0xffe6c8, power: 14 }],
    // No way out: the plane that ends a place is nowhere.
    finish: { z: -1e6, x0: 0, x1: 0, y: 0 },
  }
}
