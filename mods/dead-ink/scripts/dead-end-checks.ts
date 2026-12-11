import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { NavGraph, type NavData } from '../src/game/zombies/navgraph'
import { DEAD_END, DEAD_END_ROAD } from '../src/game/zombies/city'
import { ZONE_GATES, gateSegment } from '../src/game/zombies/zones'
import { PORTAL_PLACE } from '../src/game/zombies/hell'

// Dead End, the city east of the compound, is part of the zombies' ground: with its gate open you can walk
// from where the game starts, out of the compound's exit and down the road, to every corner of the block; with
// its gate shut nothing gets in or out of it, by the road or through its walls. (The open land outside the
// compound's own walls is zombies' ground by design: they come in from the road through the mess hall's
// windows. The city and its road are closed to it: the road is fenced, the block closed in by its buildings.)
const graph = () => NavGraph.fromData(JSON.parse(readFileSync('public/nav/compound.json', 'utf8')) as NavData)
const START = new THREE.Vector3(-40, 0, -62.3)
const v = (x: number, z: number) => new THREE.Vector3(x, 0, z)
const reach = (g: NavGraph, from: THREE.Vector3, to: THREE.Vector3) => { g.flow([from]); const spot = g.nearest(to, 3); return spot >= 0 && Number.isFinite(g.distance(spot)) }
const fence = (g: NavGraph) => { for (const run of DEAD_END_ROAD) g.closeGap({ x: run[0][0], z: run[0][1] }, { x: run[1][0], z: run[1][1] }) }
const gate = ZONE_GATES.find(spec => spec.id === 'city')!
assert(gate && gate.cost >= 1500, 'the city has its gate, and it is not cheap')
const places = [[0, 6], [-34, -22], [34, -22], [-34, 22], [34, 22], [-20, -9], [20, 9], [0, -24], [30, 0]].map(([x, z]) => v(DEAD_END.x + x, DEAD_END.z + z))
const outside = [v(DEAD_END.x, DEAD_END.z - DEAD_END.halfDepth - 12), v(DEAD_END.x, DEAD_END.z + DEAD_END.halfDepth + 12), v(175, -30), v(150, 60)]

const open = graph()
fence(open)
for (const place of places) assert(reach(open, START, place), `with the gate open, the players can walk from the start to ${place.x.toFixed(0)}, ${place.z.toFixed(0)} in the city`)
assert(reach(open, START, v(...PORTAL_PLACE)), 'and to where the portal opens, by the fountain')

const shut = graph()
fence(shut)
const [a, b] = gateSegment(gate)
shut.closeGap({ x: a.x, z: a.z }, { x: b.x, z: b.z })
for (const place of places) assert(!reach(shut, START, place), `with the gate shut, nothing walks into the city (${place.x.toFixed(0)}, ${place.z.toFixed(0)})`)
assert(!reach(shut, places[0], START), 'and nothing walks out of it')
for (const place of outside) assert(!reach(shut, places[0], place), `nor through its walls or the road's fences to the land outside (${place.x.toFixed(0)}, ${place.z.toFixed(0)})`)
assert(reach(shut, places[0], new THREE.Vector3(168.5, 0, DEAD_END.z)), 'the road as far as the gate is the city side')
console.log(`dead end: ok (${places.length} places in the city)`)
