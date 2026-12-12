import * as THREE from 'three'
import type { WorldBuilder } from './builder'

/**
 * Set-pieces: the moments the endless world builds up to. Each has its solid part (added to the world's
 * geometry) and its looks and moving parts (drawn, not collided with). Moving things are driven by the game
 * clock, never by chance, so every player in a session sees them in the same place at the same time.
 */

// ------------------------------------------------------------------------------------------------ the crane run

export const CRANE = { x: 60, deck: 4, jibFrom: -9, jibTo: -46, mast: -15 } as const
const CRANE_YELLOW = 0xe2b021, ROOF = 0x8b8e96

/** A tower crane beside a roof: sprint off the roof along its jib, jump to the container hanging off the end. */
function crane(b: WorldBuilder, decor: THREE.Group) {
  const { x, deck, jibFrom, jibTo, mast } = CRANE
  // The roof you start on, level with the jib.
  b.span(x - 8, x + 8, deck - 1, deck, 8, jibFrom + 0.5, { color: ROOF })
  // The jib: a walkway of grating on top, the lattice under it drawn, not solid.
  b.span(x - 0.65, x + 0.65, deck - 0.12, deck, jibFrom, jibTo, { color: CRANE_YELLOW, surface: 'metal' })
  // The mast going down out of sight, and the cab on the side of it.
  b.span(x - 1.1, x + 1.1, -40, deck - 0.12, mast + 1.1, mast - 1.1, { color: CRANE_YELLOW, surface: 'metal' })
  b.span(x + 0.8, x + 3.2, deck - 2.6, deck + 0.4, mast + 1.2, mast - 1.4, { color: 0xd8d4c8, surface: 'metal' })
  // The container hanging off the end on its cables: a box to land on.
  b.span(x - 1.25, x + 1.25, 0.2, 2.8, jibTo - 4, jibTo - 10, { color: 0xb8442e, surface: 'metal' })
  // The roof after it, a little lower.
  b.span(x - 8, x + 8, 1, 2, jibTo - 14, jibTo - 32, { color: ROOF })

  const steel = new THREE.MeshStandardMaterial({ color: CRANE_YELLOW, roughness: 0.6, metalness: 0.3 })
  const cable = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.5, metalness: 0.6 })
  const bar = (a: THREE.Vector3, b2: THREE.Vector3, r: number, material: THREE.Material) => {
    const length = a.distanceTo(b2), mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 6), material)
    mesh.position.copy(a).add(b2).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b2.clone().sub(a).normalize())
    mesh.castShadow = true
    decor.add(mesh)
  }
  // The jib's lattice: two bottom chords and the zigzag between them and the walkway.
  const bottom = deck - 1.4
  for (const side of [-0.6, 0.6]) {
    bar(new THREE.Vector3(x + side, bottom, jibFrom), new THREE.Vector3(x + side, bottom, jibTo), 0.06, steel)
    for (let z = jibFrom, up = true; z > jibTo; z -= 1.6, up = !up)
      bar(new THREE.Vector3(x + side, up ? bottom : deck - 0.12, z), new THREE.Vector3(x + side, up ? deck - 0.12 : bottom, Math.max(jibTo, z - 1.6)), 0.04, steel)
  }
  // The top of the mast and its ties out to the jib's end and back over the roof.
  const peak = new THREE.Vector3(x, deck + 6, mast)
  bar(new THREE.Vector3(x - 0.8, deck, mast), peak, 0.12, steel); bar(new THREE.Vector3(x + 0.8, deck, mast), peak, 0.12, steel)
  bar(peak, new THREE.Vector3(x, deck, jibTo + 0.5), 0.035, cable)
  bar(peak, new THREE.Vector3(x, deck, jibFrom + 2), 0.035, cable)
  // The cables down to the container from the jib's tip.
  for (const dx of [-1, 1]) for (const dz of [-4.4, -9.6]) bar(new THREE.Vector3(x, deck - 0.1, jibTo + 0.2), new THREE.Vector3(x + dx, 2.8, jibTo + dz), 0.025, cable)
}

// ------------------------------------------------------------------------------------------------ the shark jump

/** The basin: water, and the pontoons across it. Sharks leap across the gaps between pontoons, in turn. */
export const BASIN = { x0: 48, x1: 72, z0: -78, z1: -126, water: -3 } as const
/** Pontoons 3 m deep with 3.5 m of water between them: an easy jump at a jog, if the sharks let you. */
export const PONTOONS = [-83.5, -90, -96.5, -103, -109.5, -116]
const DOCK = BASIN.z1 + 5.5
export const PONTOON = { half: 1.7, depth: 3, top: -1.2 }

function basin(b: WorldBuilder, decor: THREE.Group) {
  const { x0, x1, z0, z1, water } = BASIN, cx = (x0 + x1) / 2
  // The basin's walls and floor (well under the water: you never reach it, the water has you first).
  const concrete = { color: 0x74777f }
  b.span(x0 - 1, x0, water - 6, -0.5, z0, z1, concrete); b.span(x1, x1 + 1, water - 6, -0.5, z0, z1, concrete)
  b.span(x0 - 1, x1 + 1, water - 7, water - 6, z0, z1, concrete)
  // Pontoons: floating decks of boards.
  for (const z of PONTOONS) b.span(cx - PONTOON.half, cx + PONTOON.half, PONTOON.top - 0.5, PONTOON.top, z + PONTOON.depth / 2, z - PONTOON.depth / 2, { color: 0x9a7b55, surface: 'wood' })
  // The dock on the far side: climb out onto it.
  b.span(x0 - 1, x1 + 1, -1, 0, DOCK, z1 - 10, { color: ROOF })

  const surface = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z0 - z1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x1f6e8c, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.86 }))
  surface.rotation.x = -Math.PI / 2
  surface.position.set(cx, water, (z0 + z1) / 2)
  surface.receiveShadow = true
  decor.add(surface)
}

/** A shark, drawn: a long body, its fins and tail, a pale belly, a dark mouth. Points along +x. */
function sharkMesh() {
  const group = new THREE.Group()
  const skin = new THREE.MeshStandardMaterial({ color: 0x5c6b78, roughness: 0.55 }), belly = new THREE.MeshStandardMaterial({ color: 0xd6dbe0, roughness: 0.6 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.8 })
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin); body.scale.set(1.55, 0.42, 0.45)
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), belly); under.scale.set(1.4, 0.3, 0.4); under.position.y = -0.12
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4), skin); fin.position.set(0.1, 0.55, 0); fin.rotation.z = -0.35; fin.scale.z = 0.25
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), skin); tail.position.set(-1.75, 0.1, 0); tail.rotation.z = Math.PI / 2 + 0.3; tail.scale.z = 0.2
  const fins = [1, -1].map(side => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 3), skin); f.position.set(0.45, -0.2, side * 0.4); f.rotation.set(side * 1.1, 0, -0.8); return f })
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6), dark); mouth.scale.set(1.2, 0.5, 1.4); mouth.position.set(1.25, -0.12, 0)
  const eyes = [1, -1].map(side => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), dark); e.position.set(1.15, 0.08, side * 0.24); return e })
  group.add(body, under, fin, tail, ...fins, mouth, ...eyes)
  group.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
  return group
}

/** One leap across a gap: out of the water on one side, over the line you jump along, back in on the other. */
type Leap = { z: number; dir: 1 | -1; offset: number; mesh: THREE.Group }
/** A basin anywhere: its walls (x), its length (z0 near, z1 far), its water's height, its pontoons, its dock. */
export type BasinSpec = { x0: number; x1: number; z0: number; z1: number; water: number; pontoons: readonly number[]; pontoonTop: number; pontoonDepth: number; dock: number; leapsFrom?: number }
export const GYM_BASIN: BasinSpec = { ...BASIN, pontoons: PONTOONS, pontoonTop: PONTOON.top, pontoonDepth: PONTOON.depth, dock: DOCK }
export const SHARK = { period: 3.4, leap: 1.35, apex: 1.6, reach: 9, bite: 0.6 } as const

export class Sharks {
  readonly leaps: Leap[] = []
  constructor(decor: THREE.Group, readonly basin: BasinSpec = GYM_BASIN) {
    // A shark in each gap: between the roof and the first pontoon, between pontoons, and before the dock.
    const edges = [basin.leapsFrom ?? basin.z0, ...basin.pontoons, basin.dock]
    for (let i = 0; i < edges.length - 1; i++) {
      const half = basin.pontoonDepth / 2, a = i === 0 ? edges[0] : edges[i] - half, b = i === edges.length - 2 ? edges[i + 1] : edges[i + 1] + half
      const mesh = sharkMesh()
      decor.add(mesh)
      this.leaps.push({ z: (a + b) / 2, dir: i % 2 ? -1 : 1, offset: (i * 0.53) % 1, mesh })
    }
  }

  /** Where a leap's shark is at time `t`: on its arc, or under the water. */
  private place(leap: Leap, t: number, out = new THREE.Vector3()) {
    const cycle = ((t / SHARK.period + leap.offset) % 1) * SHARK.period
    const b = this.basin, k = cycle / SHARK.leap, cx = (b.x0 + b.x1) / 2
    if (k > 1) return null
    // The apex is measured from the pontoons: the sharks clear them by the same height wherever the basin is.
    const apex = b.pontoonTop + SHARK.apex + 1.2
    out.set(cx + leap.dir * SHARK.reach * (k - 0.5) * 2, b.water - 0.8 + (apex - b.water + 0.8) * Math.sin(Math.PI * k), leap.z)
    return { at: out, k }
  }

  /** Move the sharks to where they are at time `t` (the game clock). */
  update(t: number) {
    for (const leap of this.leaps) {
      const here = this.place(leap, t)
      leap.mesh.visible = !!here
      if (!here) continue
      leap.mesh.position.copy(here.at)
      // Nose along the arc: up on the way out, down on the way back in.
      const apex = this.basin.pontoonTop + SHARK.apex + 1.2
      const slope = Math.cos(Math.PI * here.k) * Math.PI * (apex - this.basin.water + 0.8) / (SHARK.reach * 2)
      leap.mesh.rotation.set(0, leap.dir > 0 ? 0 : Math.PI, Math.atan(slope))
    }
  }

  /** Does a shark have the body standing at `feet` (capsule `height` tall, radius `r`) at time `t`? */
  bites(t: number, feet: THREE.Vector3, height: number, r: number) {
    const a = feet.clone().setY(feet.y + r), b = feet.clone().setY(feet.y + height - r), segment = new THREE.Line3(a, b), point = new THREE.Vector3()
    for (const leap of this.leaps) {
      if (Math.abs(leap.z - feet.z) > 3) continue
      const here = this.place(leap, t)
      if (!here || here.at.y < this.basin.water) continue
      // The head and the front of the body bite; the tail only knocks.
      for (const along of [1.2, 0.4, -0.5]) {
        const p = here.at.clone().add(new THREE.Vector3(leap.dir * along, 0, 0))
        segment.closestPointToPoint(p, true, point)
        if (point.distanceTo(p) < r + SHARK.bite) return true
      }
    }
    return false
  }

  /** In this basin's water (feet under the surface, inside its walls). */
  inWater(feet: THREE.Vector3) {
    const b = this.basin
    return feet.x > b.x0 && feet.x < b.x1 && feet.z < b.z0 && feet.z > b.z1 && feet.y < b.water + 0.05
  }
}

/** In the gym basin's water. */
export function inWater(feet: THREE.Vector3) {
  return feet.x > BASIN.x0 && feet.x < BASIN.x1 && feet.z < BASIN.z0 && feet.z > BASIN.z1 && feet.y < BASIN.water + 0.05
}

/** Add the set-pieces' solid parts to the world, and return their looks and their sharks. */
export function buildSetpieces(b: WorldBuilder) {
  const decor = new THREE.Group()
  decor.name = 'set-pieces'
  crane(b, decor)
  basin(b, decor)
  return { decor, sharks: new Sharks(decor) }
}
