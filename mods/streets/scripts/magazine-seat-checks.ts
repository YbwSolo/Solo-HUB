import assert from 'node:assert/strict'
import * as THREE from 'three'
import { WEAPON_RULES } from '../src/game/balance'
import { createMissionGun } from '../src/game/weapon-models'

// Every gun's magazine is in its gun. The solid pieces of a gun are merged into one mesh, so boxes say nothing:
// this looks straight up from the top of the magazine instead. The top is either inside a solid piece of the
// gun (its well) or has one within a few millimetres above it (the underside of the receiver). The PDW's had
// neither: its receiver had been lifted and the magazine and well left behind, 35 mm of air between them,
// which is what a player saw as a magazine hanging under the gun.
const pen = /pen (edges|silhouette)/i
const up = new THREE.Vector3(0, 1, 0)
const ray = new THREE.Raycaster()

function seat(model: THREE.Object3D, magazine: THREE.Object3D) {
  model.updateMatrixWorld(true)
  const inside = new Set<THREE.Object3D>()
  magazine.traverse(object => inside.add(object))
  const own = new THREE.Box3(), body: THREE.Mesh[] = []
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.visible || pen.test(object.name)) return
    if (inside.has(object)) own.union(new THREE.Box3().setFromObject(object))
    else {
      for (const material of [object.material].flat()) material.side = THREE.DoubleSide
      body.push(object)
    }
  })
  if (own.isEmpty()) return null
  const centre = own.getCenter(new THREE.Vector3()), size = own.getSize(new THREE.Vector3())
  let best = Infinity
  // The top of the magazine, in the middle and a quarter of the way to each end.
  for (const along of [0, -0.25, 0.25]) {
    const from = new THREE.Vector3(centre.x, own.max.y - 0.001, centre.z + along * size.z)
    ray.set(from, up)
    ray.far = 0.5
    const hits = ray.intersectObjects(body, false)
    let entries = 0, exits = 0
    for (const hit of hits) {
      const normal = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld)
      if (normal.dot(up) > 0) exits++
      else entries++
    }
    // More ways out than in: the point is inside a solid piece. Otherwise, how far up the first piece is.
    best = Math.min(best, exits > entries ? 0 : hits[0]?.distance ?? Infinity)
  }
  return best
}

let seen = 0
for (const name of Object.keys(WEAPON_RULES) as (keyof typeof WEAPON_RULES)[]) {
  let model: THREE.Object3D
  try { model = createMissionGun(name) } catch { continue }
  const magazine = model.userData.parts?.magazine as THREE.Object3D | undefined
  if (!magazine) continue
  const gap = seat(model, magazine)
  if (gap === null) continue
  if (process.env.SEAT_DEBUG) console.log(name, (gap * 1000).toFixed(1))
  // Up to a centimetre: a slanted magazine's highest corner is not where its middle is.
  assert(gap < 0.01, `the ${name}'s magazine is in the gun, not hanging ${Number.isFinite(gap) ? (gap * 1000).toFixed(0) + ' mm' : 'clear'} under it`)
  seen++
}
assert(seen >= 6, `checked the guns with a magazine (${seen})`)
console.log(`magazine seats: ok (${seen} guns)`)
