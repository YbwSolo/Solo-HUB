import type * as THREE from 'three'
import type { Prop } from '../endless/decor'

/**
 * What a place on the run is made of: the ground you run on, what stands on it, the diamonds, the checkpoints,
 * the line a good run takes, the lamps, and where the way out is. The places themselves are in places.ts.
 */
export type RouteAct = 'jump' | 'slide' | 'stand' | 'wall' | 'walljump' | 'wallup' | 'surf'
export type RoutePoint = { at: THREE.Vector3; act?: RouteAct; side?: number }
/** `go`: on a surf map, the speed you are put back on the ramp with. `quiet`: reached without a word. */
export type Checkpoint = { at: THREE.Vector3; yaw: number; name: string; go?: number; quiet?: boolean }

export type Course = {
  geometry: THREE.BufferGeometry
  decor: Map<string, THREE.BufferGeometry>
  props: Prop[]
  /** `bonus`: off the main line, on a harder one beside it. */
  /** `aside`: on a way the route does not take (a lane of a branch, path.ts `branch`). */
  diamonds: { at: THREE.Vector3; rare: boolean; bonus?: boolean; aside?: boolean }[]
  checkpoints: Checkpoint[]
  /** Past this plane (z below it, inside the gate) the run is finished. */
  finish: { z: number; x0: number; x1: number; y: number }
  route: RoutePoint[]
  lights: { at: THREE.Vector3; colour: number; power: number }[]
}
