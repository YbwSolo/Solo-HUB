import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'

/** What a surface is made of: footsteps, slides and landings sound like it (and later, rain on it). */
export const SURFACES = ['concrete', 'metal', 'glass', 'wood', 'grass', 'rock'] as const
export type Surface = (typeof SURFACES)[number]

export type Hit = { point: THREE.Vector3; normal: THREE.Vector3; distance: number; surface: Surface }

const ray = new THREE.Ray(), segment = new THREE.Line3(), box = new THREE.Box3()
const onTriangle = new THREE.Vector3(), onSegment = new THREE.Vector3(), push = new THREE.Vector3()

/**
 * Everything solid in the world, as one triangle soup with a BVH over it. The movement code asks it three things:
 * where does a ray hit, would a capsule fit here, and how far must a capsule be pushed to be out of the walls.
 * Built from `geometry` (positions, an index, and a per-vertex `surface` attribute giving SURFACES' index).
 */
export class CollisionWorld {
  readonly bvh: MeshBVH
  private surface: THREE.BufferAttribute
  private index: THREE.BufferAttribute

  constructor(readonly geometry: THREE.BufferGeometry) {
    if (!geometry.index) throw new Error('collision geometry must be indexed')
    this.bvh = new MeshBVH(geometry, { targetLeafSize: 8 } as never)
    this.surface = geometry.getAttribute('surface') as THREE.BufferAttribute
    this.index = geometry.index
  }

  private surfaceOf(face: number): Surface {
    if (!this.surface) return 'concrete'
    return SURFACES[Math.round(this.surface.getX(this.index.getX(face * 3)))] ?? 'concrete'
  }

  /** The first thing a ray from `origin` along `dir` (unit) hits within `far`, front or back face. */
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, far: number): Hit | null {
    ray.origin.copy(origin); ray.direction.copy(dir)
    const hit = this.bvh.raycastFirst(ray, THREE.DoubleSide, 0, far)
    if (!hit || !hit.face) return null
    const normal = hit.face.normal.clone()
    // Always the side facing the ray, so "the wall's normal" points back at whoever asked.
    if (normal.dot(dir) > 0) normal.negate()
    return { point: hit.point.clone(), normal, distance: hit.distance, surface: this.surfaceOf(hit.faceIndex ?? 0) }
  }

  /**
   * Push a capsule (the segment `a`-`b`, radius `r`) out of everything it overlaps. Moves `a` and `b` in place and
   * returns the push. `contacts` gets each push direction (the surface's normal, roughly), for telling ground
   * from wall from ceiling.
   */
  resolve(a: THREE.Vector3, b: THREE.Vector3, r: number, contacts?: THREE.Vector3[], iterations = 3) {
    const start = a.clone()
    for (let pass = 0; pass < iterations; pass++) {
      let moved = false
      segment.start.copy(a); segment.end.copy(b)
      box.makeEmpty(); box.expandByPoint(a); box.expandByPoint(b); box.expandByScalar(r)
      this.bvh.shapecast({
        intersectsBounds: bounds => bounds.intersectsBox(box),
        intersectsTriangle: triangle => {
          const distance = triangle.closestPointToSegment(segment, onTriangle, onSegment)
          if (distance >= r) return
          const depth = r - distance
          push.subVectors(onSegment, onTriangle)
          // Exactly on the triangle: out along its face.
          if (push.lengthSq() < 1e-10) triangle.getNormal(push); else push.normalize()
          segment.start.addScaledVector(push, depth)
          segment.end.addScaledVector(push, depth)
          contacts?.push(push.clone())
          moved = true
        },
      })
      a.copy(segment.start); b.copy(segment.end)
      if (!moved) break
    }
    return a.clone().sub(start)
  }

  /** Would a capsule standing at `feet`, `height` tall, radius `r`, be clear of everything (with a little slack)? */
  fits(feet: THREE.Vector3, height: number, r: number, slack = 0.02) {
    const a = feet.clone().setY(feet.y + r + slack), b = feet.clone().setY(feet.y + height - r)
    segment.start.copy(a); segment.end.copy(b)
    box.makeEmpty(); box.expandByPoint(a); box.expandByPoint(b); box.expandByScalar(r)
    let clear = true
    this.bvh.shapecast({
      intersectsBounds: bounds => bounds.intersectsBox(box),
      intersectsTriangle: triangle => {
        if (triangle.closestPointToSegment(segment, onTriangle, onSegment) < r - slack) { clear = false; return true }
      },
    })
    return clear
  }
}
