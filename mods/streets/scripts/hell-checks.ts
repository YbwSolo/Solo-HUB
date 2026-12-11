import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { NavGraph, type NavData } from '../src/game/zombies/navgraph'
import { HELL, PORTAL_PLACE, SEAL_PLACES, createHell, devilRise, hellArrivals, hellGap, inHell } from '../src/game/zombies/hell'

// Hell is in the zombies' walking graph, and cut off from the rest of it. As baked it is joined to the map
// through the one missing slab of its wall (the bake drops ground that is joined to nothing); with the gap
// closed, as the game closes it, whatever is in Hell can reach all of its floor and nothing else, and nothing
// outside can reach in. The seals and the portal are on ground the players can walk to.
const graph = () => NavGraph.fromData(JSON.parse(readFileSync('public/nav/compound.json', 'utf8')) as NavData)
const START = new THREE.Vector3(-40, 0, -62.3)
const floor = [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(HELL.x + Math.sin(i / 8 * Math.PI * 2) * (HELL.floor - 4), 0, HELL.z + Math.cos(i / 8 * Math.PI * 2) * (HELL.floor - 4)))
const reach = (g: NavGraph, from: THREE.Vector3, to: THREE.Vector3) => { g.flow([from]); const spot = g.nearest(to, 3); return spot >= 0 && Number.isFinite(g.distance(spot)) }

const open = graph()
for (const place of [...floor, devilRise(), ...hellArrivals()]) assert(open.nearest(place, 3) >= 0, `the bake has ground in Hell at ${place.x.toFixed(0)}, ${place.z.toFixed(0)}`)
assert(reach(open, START, floor[0]), 'as baked, Hell is joined to the map through the gap in its wall')

const shut = graph()
assert(shut.closeGap(...hellGap()) !== undefined, 'the gap can be closed')
for (const place of floor) assert(!reach(shut, START, place), `with the gap closed nothing walks from the compound into Hell (${place.x.toFixed(0)}, ${place.z.toFixed(0)})`)
const arrivals = hellArrivals()
for (const place of [...floor, devilRise()]) assert(reach(shut, arrivals[0], place), `from where you land, all of Hell's floor can be walked (${place.x.toFixed(0)}, ${place.z.toFixed(0)})`)
assert(!reach(shut, arrivals[0], START), 'and nothing walks out of Hell')
for (const [x, z] of [...SEAL_PLACES, PORTAL_PLACE]) {
  const at = new THREE.Vector3(x, 0, z), spot = shut.nearest(at, 6)
  assert(spot >= 0 && shut.point(spot).distanceTo(at) < 12, `there is ground by ${x}, ${z}`)
  shut.flow([START])
  assert(Number.isFinite(shut.distance(spot)), `and the players can walk there (${x}, ${z})`)
}
// The crater itself: solid walls all the way round once the plug is in, and the things to tell where you are.
const hell = createHell()
assert(hell.plug && !hell.plug.parent, 'the plug is handed over, not built in')
let solid = 0
hell.root.traverse(object => { let skip = false; for (let p: THREE.Object3D | null = object; p; p = p.parent) if (p.userData.noCollision) skip = true; if (!skip && object instanceof THREE.Mesh) solid++ })
assert(solid === 15 + 18 + 4, `fifteen slabs of wall, six pillars (three plates each) and four low slabs are solid (${solid})`)
assert(inHell(arrivals[0]) && inHell(devilRise()) && !inHell(START), 'the game can tell Hell from the compound')
hell.update(0.016)
console.log('hell: ok')
