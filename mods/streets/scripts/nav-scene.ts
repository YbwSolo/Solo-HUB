// The compound exactly as Dead Ink plays it, for baking and checking the zombie navigation graph:
// the mission world's geometry, prepared the same way, with every door unlocked and open.
import * as THREE from 'three'
import { CollisionWorld } from '../src/player/collision'
import { createCompound } from '../src/world/compound'
import { createMissionWorld, prepareCompound } from '../src/game/world'
import { setDoorOpen } from '../src/world/doors'
import { CELL, type RaisedWays } from '../src/game/zombies/navgraph'
import { HELL, createHell } from '../src/game/zombies/hell'
import { DEAD_END, createCityBlock } from '../src/game/zombies/city'
import { CANAL, CANAL_GAP, createCanalSide } from '../src/game/zombies/canal'

export function buildNavScene() {
  const scene = new THREE.Scene()
  const compound = createCompound(), mission = createMissionWorld(compound)
  prepareCompound(compound)
  scene.add(compound, mission.root)
  // Solo Hub: Hell stands in the same world, south of the compound, and zombies walk in it too.
  scene.add(createHell().root)
  // And the city east of it, Dead End: the block, with its way in.
  scene.add(createCityBlock(DEAD_END, DEAD_END.gap, 'Dead End', CANAL_GAP))
  // ThaStreetsOfLondon: and Canal Side beyond it, out of Dead End's east side.
  scene.add(createCanalSide())
  const doors: THREE.Group[] = []
  scene.traverse(o => { if (o.userData.kind === 'door') doors.push(o as THREE.Group) })
  for (const door of doors) { door.userData.missionLocked = false; setDoorOpen(door, true, true) }
  const world = new CollisionWorld(scene)
  world.refresh()
  return { scene, world, doors, bounds: navBounds(mission.bounds), mission }
}

/**
 * The ways up for zombies: every ladder, as the player climbs it (PlayerActions.ladderPoint: the bottom
 * rung, level with the deck just outside it, then on the deck), and the zip line landings.
 */
export function raisedWays(scene: THREE.Object3D, world: CollisionWorld): RaisedWays {
  const ways: RaisedWays = { climbs: [], seeds: [] }
  scene.traverse(object => {
    const data = object.userData
    if (data.kind === 'ladder') {
      const bottom = object.localToWorld(new THREE.Vector3(0, data.bottomHeight + 0.025, 0.44))
      const outside = object.localToWorld(new THREE.Vector3(0, data.landingHeight + 0.025, 0.44))
      const top = object.localToWorld(new THREE.Vector3(0, data.landingHeight + 0.025, -data.landingDepth - 0.18))
      // Tank roofs slope up beyond the ladder; use the actual landing surface.
      const floor = world.floor(top, 0.7, 0.25)
      if (Number.isFinite(floor)) top.y = floor + 0.025
      outside.y = Math.max(outside.y, top.y)
      ways.climbs.push({ bottom, via: [outside], top })
      ways.seeds.push(top)
    }
    if (data.kind === 'zipline' && data.gameplay)
      for (const key of ['startLanding', 'endLanding']) ways.seeds.push(object.localToWorld(new THREE.Vector3().fromArray(data[key])))
  })
  return ways
}

/** The ground the walking graph covers: the compound's own, stretched south to take Hell in and east to take the city in. */
export function navBounds(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  // In whole cells from the compound's own edge, so every spot of the compound is where it always was: moved by
  // a fraction of a cell, the whole graph is sampled somewhere else and ways open and shut all over the map.
  return { ...bounds, minZ: bounds.minZ - Math.ceil((bounds.minZ - (HELL.z - HELL.wall - 6)) / CELL) * CELL,
    maxX: bounds.maxX + Math.ceil((CANAL.x + CANAL.length + 6 - bounds.maxX) / CELL) * CELL }
}
