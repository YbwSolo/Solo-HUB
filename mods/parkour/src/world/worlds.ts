import * as THREE from 'three'
import type { CollisionWorld, Hit } from './collision'

/**
 * What the player collides with: a world that stands still, and (from 0.60.0) pieces that move (an edit's
 * moving platforms). Each moving piece is a small collision world of its own, built once with the piece at its
 * own origin, and set where the piece is now (`at`) before each step: a query is shifted into its frame and the
 * answer shifted back. Nothing is rebuilt while a map is played. Asked the same three things a world is.
 */
export type Solid = Pick<CollisionWorld, 'raycast' | 'resolve' | 'fits'>
export type Part = { world: CollisionWorld; at: THREE.Vector3 }

const o = new THREE.Vector3(), a2 = new THREE.Vector3(), b2 = new THREE.Vector3(), f2 = new THREE.Vector3()
export class Worlds implements Solid {
  constructor(readonly base: CollisionWorld, readonly parts: Part[]) {}
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, far: number): Hit | null {
    let best = this.base.raycast(origin, dir, far)
    for (const p of this.parts) {
      const hit = p.world.raycast(o.copy(origin).sub(p.at), dir, best ? best.distance : far)
      if (hit && (!best || hit.distance < best.distance)) { hit.point.add(p.at); best = hit }
    }
    return best
  }
  resolve(a: THREE.Vector3, b: THREE.Vector3, r: number, contacts?: THREE.Vector3[], iterations = 3) {
    const start = a.clone()
    this.base.resolve(a, b, r, contacts, iterations)
    for (const p of this.parts) {
      a2.copy(a).sub(p.at); b2.copy(b).sub(p.at)
      p.world.resolve(a2, b2, r, contacts, iterations)
      a.copy(a2).add(p.at); b.copy(b2).add(p.at)
    }
    return a.clone().sub(start)
  }
  fits(feet: THREE.Vector3, height: number, r: number, slack = 0.02) {
    if (!this.base.fits(feet, height, r, slack)) return false
    for (const p of this.parts) if (!p.world.fits(f2.copy(feet).sub(p.at), height, r, slack)) return false
    return true
  }
}
