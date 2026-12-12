// Canal Side, on the baked walking graph: scripts/check-player.mjs scripts/canal-checks.ts
// Everything it names can be walked to from Dead End, and the district is closed in: from the High Road nobody
// walks out into the empty ground round it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { NavGraph, type NavData } from '../src/game/zombies/navgraph'
import { DEAD_END } from '../src/game/zombies/city'
import { CANAL, CANAL_PLACES, SHOP_ROOM, SHOP_ROOMS, createCanalSide } from '../src/game/zombies/canal'

const graph = NavGraph.fromData(JSON.parse(readFileSync('public/nav/compound.json', 'utf8')) as NavData)
const here = (x: number, z: number) => new THREE.Vector3(DEAD_END.x + x, 0, DEAD_END.z + z)
const start = graph.nearest(here(-37, 0), 3)
assert(start >= 0, 'Dead End’s way in is on the graph')

// Walk out from the High Road, never back through Dead End's west gap, and see where that gets to.
const from = graph.nearest(here(...CANAL_PLACES.parade), 3)
assert(from >= 0, 'the High Road is on the graph')
const seen = new Uint8Array(graph.size), queue = [from], around: number[] = [], at = new THREE.Vector3()
seen[from] = 1
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, northOfRoad = 0, count = 0
for (let head = 0; head < queue.length; head++) {
  const spot = queue[head]
  graph.point(spot, at)
  count++
  minX = Math.min(minX, at.x); maxX = Math.max(maxX, at.x); minZ = Math.min(minZ, at.z); maxZ = Math.max(maxZ, at.z)
  if (at.x > CANAL.x + 1 && at.z < CANAL.z + CANAL.north - 0.35 - SHOP_ROOM.depth - 0.3) northOfRoad++
  around.length = 0
  for (const next of graph.neighbours(spot, around)) {
    if (seen[next]) continue
    graph.point(next, at)
    if (at.x < DEAD_END.x - DEAD_END.halfWidth) continue
    seen[next] = 1
    queue.push(next)
  }
}
const reached = (name: keyof typeof CANAL_PLACES) => { const spot = graph.nearest(here(...CANAL_PLACES[name]), 3); return spot >= 0 && seen[spot] === 1 }
for (const name of Object.keys(CANAL_PLACES) as (keyof typeof CANAL_PLACES)[]) assert(reached(name), `${name} can be walked to from the High Road`)
assert(seen[graph.nearest(here(19, 15), 3)] === 1 && seen[graph.nearest(here(-25, -11), 3)] === 1, 'and so can Dead End, through its east side')
assert(maxX < CANAL.x + CANAL.length + 0.5, `nobody gets past the far end (${maxX.toFixed(1)})`)
assert(maxZ < CANAL.z + CANAL.south + 0.5, `or south of the wharf's wall (${maxZ.toFixed(1)})`)
assert(minZ > DEAD_END.z - DEAD_END.halfDepth - 2 - 7.5, `or north of Dead End, further back than its flats go (${minZ.toFixed(1)})`)
assert.equal(northOfRoad, 0, 'or behind the High Road’s north side, further back than its shops go')
{ const spot = graph.nearest(here(-27, -18), 1.2); assert(spot >= 0 && seen[spot] === 1, 'Dead End’s corner shop can be walked into') }
for (const [x, what] of [[-14, 'the first flat'], [0, 'the block lobby'], [15, 'the second flat']] as const) { const spot = graph.nearest(here(x, -33.5), 1.2); assert(spot >= 0 && seen[spot] === 1, `Dead End’s ${what} can be walked into`) }
// The shops on the north side have insides, and every one of them can be walked into from the street.
createCanalSide()
assert(SHOP_ROOMS.length >= 18, `the High Road has its shops to go into (${SHOP_ROOMS.length})`)
for (const room of SHOP_ROOMS) {
  const spot = graph.nearest(new THREE.Vector3(CANAL.x + room.x, 0, CANAL.z + room.z), 1.2)
  assert(spot >= 0 && seen[spot] === 1, `${room.title} can be walked into`)
}
// The canal is not walked on, and the far bank west of the railway is not reached.
for (const x of [20, 80, 150, 210]) { const spot = graph.nearest(new THREE.Vector3(CANAL.x + x, 0, CANAL.z + 22), 0, 0.9); assert(spot < 0 || !seen[spot], `nobody walks on the water (at ${x} m)`) }
{ const spot = graph.nearest(new THREE.Vector3(CANAL.x + 60, 0, CANAL.z + 40), 1, 1.5); assert(spot < 0 || !seen[spot], 'the far bank west of the railway is out of reach') }
// The office in the warehouse has a way in.
{ const spot = graph.nearest(new THREE.Vector3(CANAL.x + 146.5, 0, CANAL.z + 53.5), 2, 2); assert(spot >= 0 && seen[spot] === 1, 'the counting office can be walked into') }
console.log(`canal checks: ok (${count} spots between x ${minX.toFixed(0)} and ${maxX.toFixed(0)}, z ${minZ.toFixed(0)} and ${maxZ.toFixed(0)})`)
