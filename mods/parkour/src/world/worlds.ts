import * as THREE from 'three'
import type { CollisionWorld, Hit } from './collision'

/**
 * What the player collides with: a world that stands still, and (from 0.60.0) pieces that move (an edit's
 * moving platforms). Each moving piece is a small collision world of its own, built once with the piece at its
 * own origin, and set where the piece is now (`at`) before each step, turned (from 0.63.0) by `yaw` about the
 * upright through `at` for a piece that spins: a query is put into its frame and the answer put back. Nothing is
 * rebuilt while a map is played. Asked the same three things a world is.
 */
export type Solid = Pick<CollisionWorld, 'raycast' | 'resolve' | 'fits'>
export type Part = { world: CollisionWorld; at: THREE.Vector3; yaw?: number }

/** Turn `v` about the upright by `t` (radians; three's own sense). */
const turn = (v: THREE.Vector3, t: number) => { if (t === 0) return v; const c = Math.cos(t), s = Math.sin(t), x = v.x; v.x = x * c + v.z * s; v.z = -x * s + v.z * c; return v }
/** Into a part's frame, and back out. */
export const intoPart = (p: Part, v: THREE.Vector3) => turn(v.sub(p.at), -(p.yaw ?? 0))
export const outOfPart = (p: Part, v: THREE.Vector3) => turn(v, p.yaw ?? 0).add(p.at)

const o = new THREE.Vector3(), d2 = new THREE.Vector3(), a2 = new THREE.Vector3(), b2 = new THREE.Vector3(), f2 = new THREE.Vector3()
export class Worlds implements Solid {
  constructor(readonly base: CollisionWorld, readonly parts: Part[]) {}
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, far: number): Hit | null {
    let best = this.base.raycast(origin, dir, far)
    for (const p of this.parts) {
      const hit = p.world.raycast(intoPart(p, o.copy(origin)), turn(d2.copy(dir), -(p.yaw ?? 0)), best ? best.distance : far)
      if (hit && (!best || hit.distance < best.distance)) { outOfPart(p, hit.point); turn(hit.normal, p.yaw ?? 0); best = hit }
    }
    return best
  }
  resolve(a: THREE.Vector3, b: THREE.Vector3, r: number, contacts?: THREE.Vector3[], iterations = 3) {
    const start = a.clone()
    this.base.resolve(a, b, r, contacts, iterations)
    for (const p of this.parts) {
      const had = contacts?.length ?? 0
      intoPart(p, a2.copy(a)); intoPart(p, b2.copy(b))
      p.world.resolve(a2, b2, r, contacts, iterations)
      a.copy(outOfPart(p, a2)); b.copy(outOfPart(p, b2))
      // (Its pushes were in its own frame.)
      if (contacts && p.yaw) for (let i = had; i < contacts.length; i++) turn(contacts[i], p.yaw)
    }
    return a.clone().sub(start)
  }
  fits(feet: THREE.Vector3, height: number, r: number, slack = 0.02) {
    if (!this.base.fits(feet, height, r, slack)) return false
    for (const p of this.parts) if (!p.world.fits(intoPart(p, f2.copy(feet)), height, r, slack)) return false
    return true
  }
}
