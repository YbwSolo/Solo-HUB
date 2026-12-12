import * as THREE from 'three'
import type { CollisionWorld, Hit } from './collision'

/** What the movement asks of the world. One collision mesh answers it, or a stream of them (the endless world). */
export interface Space {
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, far: number): Hit | null
  resolve(a: THREE.Vector3, b: THREE.Vector3, r: number, contacts?: THREE.Vector3[], iterations?: number): THREE.Vector3
  fits(feet: THREE.Vector3, height: number, r: number, slack?: number): boolean
}

const ray = new THREE.Ray(), box = new THREE.Box3(), hitPoint = new THREE.Vector3()

/**
 * The endless world's collision: one CollisionWorld per section, each with its bounds. A question goes only to
 * the sections it could touch, so the world can be as long as it likes.
 */
export class Chunks implements Space {
  private list: { world: CollisionWorld; bounds: THREE.Box3 }[] = []

  add(world: CollisionWorld) {
    const bounds = new THREE.Box3()
    world.bvh.getBoundingBox(bounds)
    this.list.push({ world, bounds })
  }
  remove(world: CollisionWorld) { this.list = this.list.filter(c => c.world !== world) }

  raycast(origin: THREE.Vector3, dir: THREE.Vector3, far: number) {
    ray.origin.copy(origin); ray.direction.copy(dir)
    let best: Hit | null = null
    for (const c of this.list) {
      // From inside a section's bounds, always ask it (intersectBox then gives the exit point, not the entry).
      if (!c.bounds.containsPoint(origin)) {
        const at = ray.intersectBox(c.bounds, hitPoint)
        if (!at || at.distanceTo(origin) > far) continue
      }
      const hit = c.world.raycast(origin, dir, far)
      if (hit && (!best || hit.distance < best.distance)) best = hit
    }
    return best
  }

  resolve(a: THREE.Vector3, b: THREE.Vector3, r: number, contacts?: THREE.Vector3[], iterations = 3) {
    const start = a.clone()
    box.makeEmpty(); box.expandByPoint(a); box.expandByPoint(b); box.expandByScalar(r + 0.05)
    for (const c of this.list) if (c.bounds.intersectsBox(box)) c.world.resolve(a, b, r, contacts, iterations)
    return a.clone().sub(start)
  }

  fits(feet: THREE.Vector3, height: number, r: number, slack = 0.02) {
    box.min.set(feet.x - r, feet.y, feet.z - r); box.max.set(feet.x + r, feet.y + height, feet.z + r)
    for (const c of this.list) if (c.bounds.intersectsBox(box) && !c.world.fits(feet, height, r, slack)) return false
    return true
  }
}
