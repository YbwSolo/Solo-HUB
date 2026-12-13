import * as THREE from 'three'
import { WorldBuilder } from './builder'
import { buildSetpieces } from './setpieces'

/**
 * The movement gym: a lane for every move, then gaps, a wall-run, a chimney, a wall to run up, a ledge to catch,
 * and a flow line that chains them the way the game should feel. Colours say what a piece is for. You run
 * towards -z; the start is at the origin.
 */
export const COLOURS = {
  floor: 0x8b8e96, vault: 0xd9b23a, slide: 0xc8463c, ledge: 0x4a78c8, wall: 0x2fa8a0, chimney: 0x8a5ad0, flow: 0xe07a2f, trim: 0x5b5e66,
}

export type Spot = { name: string; at: THREE.Vector3; yaw: number }

/** Where each part of the gym starts: for the checks, and a key to jump to each in the game. */
export const SPOTS: Spot[] = [
  { name: 'Start', at: new THREE.Vector3(-3, 0, 8), yaw: 0 },
  { name: 'Hurdle lane', at: new THREE.Vector3(-7, 0, 4), yaw: 0 },
  { name: 'Slide lane', at: new THREE.Vector3(0, 0, 4), yaw: 0 },
  { name: 'Climb lane', at: new THREE.Vector3(7, 0, 4), yaw: 0 },
  { name: 'Gaps', at: new THREE.Vector3(-3, 0, -19), yaw: 0 },
  { name: 'Wall-run', at: new THREE.Vector3(2.4, 0, -44), yaw: 0 },
  { name: 'Chimney', at: new THREE.Vector3(4, 0, -71), yaw: 0 },
  { name: 'Run up', at: new THREE.Vector3(4, 0, -83), yaw: 0 },
  { name: 'Catch a ledge', at: new THREE.Vector3(4, 0, -89.6), yaw: 0 },
  { name: 'Flow line', at: new THREE.Vector3(-3.6, 0, -72), yaw: 0 },
  { name: 'Crane run', at: new THREE.Vector3(60, 4, 6), yaw: 0 },
  { name: 'Shark jump', at: new THREE.Vector3(60, 2, -66), yaw: 0 },
  { name: 'Surf ramp', at: new THREE.Vector3(-60, 6, 8), yaw: 0 },
]

export function buildGreybox() {
  const b = new WorldBuilder()
  const floor = { color: COLOURS.floor }
  const roof = (x0: number, x1: number, z0: number, z1: number, top = 0) => {
    b.span(x0, x1, top - 1, top, z0, z1, floor)
    // A low kerb round the edge, so a roof reads as a roof.
    b.span(x0, x1, top, top + 0.12, z0, z0 - 0.25, { color: COLOURS.trim }); b.span(x0, x1, top, top + 0.12, z1 + 0.25, z1, { color: COLOURS.trim })
  }

  // A: the start roof, with its three lanes.
  roof(-12, 12, 10, -24)
  const vault = { color: COLOURS.vault }
  // Hurdles to jump: nothing here is climbed or vaulted.
  b.span(-8.5, -5.5, 0, 0.6, -3.75, -4.25, vault)
  b.span(-8.5, -5.5, 0, 0.75, -10, -11, vault)
  b.span(-8.5, -5.5, 0, 0.85, -17.4, -18, { ...vault, surface: 'metal' })
  const slide = { color: COLOURS.slide, surface: 'metal' as const }
  for (const z of [-6, -14]) {
    b.span(-1.6, 1.6, 1.15, 1.55, z + 0.2, z - 0.2, slide)
    b.span(-1.8, -1.6, 0, 1.55, z + 0.2, z - 0.2, slide); b.span(1.6, 1.8, 0, 1.55, z + 0.2, z - 0.2, slide)
  }
  const ledge = { color: COLOURS.ledge }
  b.span(5.5, 8.5, 0, 1.5, -6, -9, ledge)
  b.span(5.5, 8.5, 0, 2.2, -14, -17, ledge)
  b.span(5.5, 8.5, 0, 3.3, -20, -23, ledge)

  // B and C: a 3 m gap, then a 5 m one (run and jump: a long jump).
  roof(-6, 6, -27, -38)
  roof(-6, 6, -43, -54)

  // D: across 16 m on the wall to the right.
  b.span(4, 5, -6, 6, -52, -69.5, { color: COLOURS.wall })
  roof(-7, 7, -70, -94)
  // On D's right: the chimney (two walls 3 m apart, climbed with wall jumps, onto the block that closes it), a
  // wall to run up and over, and a ledge to catch. The left is kept clear: it is the flow line's run-up.
  const chimney = { color: COLOURS.chimney }
  b.span(2, 2.5, 0, 8, -73, -79, chimney); b.span(5.5, 6, 0, 8, -73, -79, chimney)
  b.span(2, 6, 0, 6, -79, -82, chimney)
  b.span(2, 6, 0, 3.2, -86, -89, ledge)
  b.span(2, 6, 0, 2.35, -91, -94, ledge)

  // E: the flow line. Off the end of D onto the wall on the left, off the wall down onto F, a slide down the
  // ramp, and on across G: sprint, wall-run, jump off, land, slide, run.
  const flow = { color: COLOURS.flow }
  b.span(-5.5, -4.5, -7, 6, -93, -110, flow)
  roof(-7, 7, -110, -122, -2)
  b.ramp(0, 10, -122, -2, -134, -4.2, -6, floor)
  roof(-7, 7, -134, -152, -4.2)
  b.span(-3, 3, -4.2, -3.82, -142, -142.6, vault)
  // The far end: one more gap, and a pad to stop on.
  roof(-5, 5, -157, -166, -4.2)
  b.span(-5, 5, -4.2, 0, -166, -167, { color: COLOURS.trim })

  // Off to the side: the set-pieces (the crane run, the shark jump).
  // A surf ramp: off a high roof onto the face of a long wedge falling away ahead (hold into it), off its end
  // onto a long roof far below.
  b.span(-64, -56, 5.5, 6, 12, -4, { color: COLOURS.floor })
  b.surfRamp(-61.5, 1, -4.5, -64, 6.5, -2, 9, 1.05, { color: COLOURS.flow, surface: 'metal' })
  b.span(-68, -50, -7.5, -7, -65, -120, { color: COLOURS.floor })
  const { decor, sharks } = buildSetpieces(b)
  return { geometry: b.finish(), decor, sharks }
}
