import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { Sharks, type BasinSpec } from '../setpieces'
export type { BasinSpec }
import { Decor } from './decor'

/**
 * Neo District: rooftops of a city at golden hour. Each function lays out one section of the endless run,
 * starting at the edge of the floor before it (`at`) and returning where its own last floor ends. The way on is
 * always -z. Every jump is sized for the movement at the section's difficulty (`d`, 0 easy to 1 hard), and each
 * section leaves `beats` saying how it is run (where to jump, where to slide, which wall to run): the checks
 * send a bot through with them to prove every stretch can be done.
 */

export type Socket = { x: number; y: number; z: number }
export type Beat = { z: number; act: 'jump' | 'slide' | 'stand' | 'wall' | 'walljump'; side?: number; sprint?: boolean }
export type Rng = () => number
/** `bias`: which way the run should head, to keep it between the street haze and the clouds (-1 down, 1 up). */
export type Ctx = { b: WorldBuilder; decor: Decor; beats: Beat[]; rng: Rng; d: number; sharks: BasinSpec[]; bias: number }
export type SectionKind = 'start' | 'run' | 'gap' | 'wall' | 'bridge' | 'drops' | 'climb' | 'garden' | 'crane' | 'sharks'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** How far you can jump at a jog and at a sprint, landing level, with a little in hand. */
export const REACH = { jog: 3.2, sprint: 5.4 }

// ------------------------------------------------------------------------------------------------ buildings

/**
 * A building whose roof you run on: the roof slab, the tower down into the haze, railings along both sides (so
 * the sides are safe: you only ever leave a roof by its ends), light strips along the ends you jump from.
 */
function building(c: Ctx, x: number, z0: number, z1: number, top: number, half: number, { rails = true, lights = true } = {}) {
  const { b, decor } = c
  b.span(x - half, x + half, top - 0.5, top, z0, z1, { mat: 'roof', surface: 'concrete' })
  const facade = c.rng() < 0.6 ? 'facade' : 'facadeDark'
  b.span(x - half, x + half, top - 6, top - 0.5, z0, z1, { mat: facade, surface: 'concrete' })
  b.span(x - half, x + half, top - 70, top - 6, z0, z1, { mat: facade, surface: 'concrete', coarse: true })
  if (rails) for (const side of [-1, 1]) {
    const edge = x + side * half
    // A low concrete upstand you see the city over, and above it a glass screen too tall to climb (2.7 m: higher
    // than any vault, climb or ledge catch), so a roof's sides are never a way off it.
    b.span(edge - side * 0.3, edge, top, top + 0.95, z0, z1, { mat: 'parapet', surface: 'concrete' })
    b.span(edge - side * 0.2, edge - side * 0.1, top + 0.95, top + 2.7, z0, z1, { mat: 'glassSolid', surface: 'glass' })
    decor.span('steel', edge - side * 0.22, edge - side * 0.08, top + 2.66, top + 2.74, z0, z1)
  }
  // A strip of light along each end you jump from or to, on the outside of the face, so edges read at a glance.
  if (lights) for (const [z, out] of [[z0, Math.sign(z0 - z1)], [z1, -Math.sign(z0 - z1)]]) decor.span('lightWarm', x - half + 0.3, x + half - 0.3, top - 0.12, top - 0.04, z, z + out * 0.06)
  // Roof clutter at the sides, out of the way: vents, a water tank, an antenna or two.
  const length = Math.abs(z1 - z0), r = c.rng
  for (let z = Math.max(z0, z1) - 4; z > Math.min(z0, z1) + 4; z -= 7 + r() * 8) {
    const side = r() < 0.5 ? -1 : 1, px = x + side * (half - 1.2)
    const pick = r()
    if (pick < 0.35) { b.box(px, top + 0.45, z, 1.2, 0.9, 1.6, { mat: 'metal', surface: 'metal' }); decor.box('dark', px, top + 0.91, z, 0.9, 0.02, 1.2) }
    else if (pick < 0.55 && half > 5.5) { decor.post('tank', px, top + 1.6, top + 3.6, z, 0.9); for (const a of [0, 2.1, 4.2]) decor.post('steel', px + Math.cos(a) * 0.7, top, top + 1.6, z + Math.sin(a) * 0.7, 0.06) }
    else if (pick < 0.75) { decor.post('steel', px, top, top + 4 + r() * 3, z, 0.05); decor.box('lightRed', px, top + 4.2 + r() * 2.6, z, 0.12, 0.12, 0.12) }
  }
  void length
}

/** Something to vault (an air-con unit or a skylight), to climb on, or to slide under, across the middle. */
function obstacle(c: Ctx, at: Socket, z: number, half: number) {
  const { b, decor, rng, beats, d } = c
  const roll = rng(), x = at.x + (rng() - 0.5) * 2
  if (roll < 0.36) {
    const w = 2.6 + rng() * 1.6, h = 0.85 + rng() * 0.3, depth = 0.9 + rng() * 0.5
    b.box(x, at.y + h / 2, z, w, h, depth, { mat: 'metal', surface: 'metal' })
    decor.post('dark', x - w * 0.22, at.y + h, at.y + h + 0.03, z, depth * 0.36); decor.post('dark', x + w * 0.22, at.y + h, at.y + h + 0.03, z, depth * 0.36)
  } else if (roll < 0.58) {
    const w = 3 + rng() * 1.5, h = 0.55 + rng() * 0.15, depth = 1.8 + rng() * 0.6
    b.box(x, at.y + h / 2, z, w, h, depth, { mat: 'frame', surface: 'metal' })
    decor.box('glass', x, at.y + h + 0.01, z, w - 0.2, 0.02, depth - 0.2)
  } else if (roll < 0.78) {
    // A raised deck to run up onto (the run carries you) and off the far end.
    const h = 0.95 + rng() * 0.3, depth = 4 + rng() * 3
    b.span(at.x - half + 0.25, at.x + half - 0.25, at.y, at.y + h, z + depth / 2, z - depth / 2, { mat: 'deck', surface: 'wood' })
  } else if (d > 0.08) {
    // Ducting across at head height: slide under it.
    const bottom = at.y + 1.18
    b.span(at.x - half, at.x + half, bottom, bottom + 0.65, z + 0.4, z - 0.4, { mat: 'metal', surface: 'metal' })
    decor.span('dark', at.x - half, at.x + half, bottom - 0.02, bottom, z + 0.3, z - 0.3)
    beats.push({ z: z + 3.2, act: 'slide' }, { z: z - 1.2, act: 'stand' })
  } else {
    b.box(x, at.y + 0.45, z, 3, 0.9, 1, { mat: 'metal', surface: 'metal' })
  }
}

/** A roof from `at` for `length`, with obstacles spaced along it and a clear run-up at the far end. */
function roof(c: Ctx, at: Socket, length: number, half: number, obstacles = true): Socket {
  const z1 = at.z - length
  building(c, at.x, at.z, z1, at.y, half)
  // Nothing in the first 13 m: that is where you land, from a jump or off a wall, and get your feet back.
  if (obstacles) for (let z = at.z - 13 - c.rng() * 3; z > z1 + 10; z -= 9 + c.rng() * 7) obstacle(c, at, z, half)
  return { x: at.x, y: at.y, z: z1 }
}

// ------------------------------------------------------------------------------------------------ sections

export function start(c: Ctx, at: Socket): Socket {
  const end = roof(c, at, 34, 8, false)
  c.decor.tree(at.x - 5.5, at.y, at.z - 10, 3.4, 'blossom', 3)
  c.b.box(at.x - 5.5, at.y + 0.3, at.z - 10, 2.2, 0.6, 2.2, { mat: 'parapet' })
  c.decor.tree(at.x + 5.5, at.y, at.z - 22, 3.0, 'blossom', 5)
  c.b.box(at.x + 5.5, at.y + 0.3, at.z - 22, 2.2, 0.6, 2.2, { mat: 'parapet' })
  return end
}

export function run(c: Ctx, at: Socket): Socket {
  return roof(c, at, 30 + c.rng() * 24, 5 + c.rng() * 2)
}

/** A gap to the next roof, at most what you can clear (a jog early on, a sprint later), maybe a floor or two down. */
export function gap(c: Ctx, at: Socket): Socket {
  const { rng, d } = c
  const width = Math.min(d < 0.2 ? REACH.jog : lerp(REACH.jog, REACH.sprint, d), lerp(2.2, 5.2, d) * (0.85 + rng() * 0.3))
  const roll = rng() + c.bias * 0.35
  const drop = roll < 0.45 ? -(0.6 + rng() * 2.4) : roll < 0.8 || width >= 3.4 ? 0 : 0.4 + rng() * 0.5
  c.beats.push({ z: at.z + 0.7, act: 'jump', sprint: width > REACH.jog - 0.2 })
  return roof(c, { x: at.x, y: at.y + drop, z: at.z - width }, 22 + rng() * 18, 5 + rng() * 2)
}

/** A gap with a building wall beside it: run along the wall across it. Later on, two walls to run between. */
export function wall(c: Ctx, at: Socket): Socket {
  const { b, decor, rng, d } = c
  const double = d > 0.45 && rng() < 0.5
  const length = double ? 17 + rng() * 6 : lerp(7, 14, d) + rng() * 2
  const side = rng() < 0.5 ? -1 : 1
  const wallAt = (s: number, z0: number, z1: number) => {
    const face = at.x + s * 1.55
    b.span(face, face + s * 8, at.y - 6, at.y + 7, z0, z1, { mat: 'runwall', surface: 'concrete' })
    b.span(face, face + s * 8, at.y - 70, at.y - 6, z0, z1, { mat: 'runwall', surface: 'concrete', coarse: true })
    // The chevrons along it at running height, pointing the way, and a red light strip above them.
    // (At the height you run along it: a wall-run carries you a couple of metres up.)
    decor.strip('chevron', face - s * 0.03, at.y + 1.6, at.y + 3.4, z0 - 0.5, z1 + 0.5, -s)
    decor.span('lightRed', face - s * 0.02, face - s * 0.06, at.y + 6.75, at.y + 6.8, z0 - 0.5, z1 + 0.5)
  }
  // Run up beside the wall (it starts on this roof), jump off the end, and you are on it.
  c.beats.push({ z: at.z + 7, act: 'wall', side }, { z: at.z + 0.7, act: 'jump', sprint: true })
  if (double) {
    wallAt(side, at.z + 8, at.z - length * 0.5 - 1)
    wallAt(-side, at.z - length * 0.5 + 1, at.z - length - 3)
    c.beats.push({ z: at.z - length * 0.5 + 1.5, act: 'walljump', side: -side })
  } else wallAt(side, at.z + 8, at.z - length - 3)
  return roof(c, { x: at.x, y: at.y - (rng() < 0.4 ? 1 : 0), z: at.z - length }, 20 + rng() * 14, 5 + rng())
}

/** A skybridge to the next tower: a narrow deck of grating, glass at the sides. */
export function bridge(c: Ctx, at: Socket): Socket {
  const { b, decor, rng } = c
  const length = 14 + rng() * 18, z1 = at.z - length, x = at.x, y = at.y
  b.span(x - 1.6, x + 1.6, y - 0.4, y, at.z, z1, { mat: 'grate', surface: 'metal' })
  for (const s of [-1, 1]) {
    b.span(x + s * 1.6, x + s * 1.75, y, y + 1.5, at.z, z1, { mat: 'glassSolid', surface: 'glass' })
    decor.span('steel', x + s * 1.62, x + s * 1.78, y + 1.5, y + 1.58, at.z, z1)
    decor.span('lightWarm', x + s * 1.5, x + s * 1.58, y + 0.02, y + 0.06, at.z, z1)
  }
  // The truss underneath.
  for (let z = at.z, up = true; z > z1; z -= 2.4, up = !up) for (const s of [-1.5, 1.5])
    decor.rod('steel', new THREE.Vector3(x + s, up ? y - 0.4 : y - 2.2, z), new THREE.Vector3(x + s, up ? y - 2.2 : y - 0.4, Math.max(z1, z - 2.4)), 0.05)
  decor.span('steel', x - 1.55, x - 1.45, y - 2.25, y - 2.15, at.z, z1); decor.span('steel', x + 1.45, x + 1.55, y - 2.25, y - 2.15, at.z, z1)
  return roof(c, { x, y, z: z1 }, 22 + rng() * 14, 5 + rng() * 2)
}

/** Down a few lower roofs, a short gap and a drop each. */
export function drops(c: Ctx, at: Socket): Socket {
  let here = at
  const n = 2 + Math.floor(c.rng() * 2)
  for (let i = 0; i < n; i++) {
    const width = 1.5 + c.rng() * 1.2, drop = 2 + c.rng() * 1.2
    c.beats.push({ z: here.z + 0.6, act: 'jump' })
    here = roof(c, { x: here.x, y: here.y - drop, z: here.z - width }, 11 + c.rng() * 5, 5.5, false)
  }
  return roof(c, here, 16 + c.rng() * 8, 5.5)
}

/** Up a wall onto a higher roof: jump at it and climb (a step first, early on). */
export function climb(c: Ctx, at: Socket): Socket {
  const { b, rng, d } = c
  const runIn = roof(c, at, 14, 5.5, false)
  const height = d < 0.3 ? 2.2 : 2.2 + rng() * 1.0
  if (d < 0.3) {
    // A crate against the wall to climb by: up onto it on the run, then up the rest with a jump.
    b.span(at.x - 1.5, at.x + 1.5, at.y, at.y + 1.1, runIn.z + 2.4, runIn.z, { mat: 'deck', surface: 'wood' })
    c.beats.push({ z: runIn.z + 0.9, act: 'jump' })
  } else c.beats.push({ z: runIn.z + 1.6, act: 'jump' })
  return roof(c, { x: at.x, y: at.y + height, z: runIn.z }, 20 + rng() * 10, 5.5)
}

/** A roof garden to stop on: trees in blossom, benches, lamps, and the view. No hurry. */
export function garden(c: Ctx, at: Socket): Socket {
  const { b, decor, rng } = c
  const length = 36, half = 9, x = at.x, y = at.y
  building(c, x, at.z, at.z - length, y, half)
  for (let z = at.z - 6, i = 0; z > at.z - length + 5; z -= 8, i++) {
    for (const s of [-1, 1]) {
      b.box(x + s * 6.3, y + 0.3, z, 2.4, 0.6, 2.4, { mat: 'parapet', surface: 'concrete' })
      decor.box('soil', x + s * 6.3, y + 0.61, z, 2.1, 0.02, 2.1)
      decor.tree(x + s * 6.3, y + 0.6, z, 3 + rng() * 1.2, 'blossom', i * 2 + (s > 0 ? 1 : 0))
    }
    b.box(x - 3.6, y + 0.22, z - 4, 2, 0.44, 0.55, { mat: 'deck', surface: 'wood' })
    decor.post('steel', x + 3.6, y, y + 3.2, z - 4, 0.05); decor.blob('lightWarm', x + 3.6, y + 3.25, z - 4, 0.3, 0.3, 0.3)
  }
  return { x, y, z: at.z - length }
}

/** The crane run: off the roof along a tower crane's jib, onto the container hanging off its end, on to the next roof. */
export function crane(c: Ctx, at: Socket): Socket {
  const { b, decor, rng } = c
  const runIn = roof(c, at, 16, 6, false)
  const x = at.x, deck = at.y, from = runIn.z, to = from - 28 - rng() * 8, mast = from - 5
  b.span(x - 0.65, x + 0.65, deck - 0.12, deck, from, to, { mat: 'crane', surface: 'metal' })
  b.span(x - 1.1, x + 1.1, deck - 70, deck - 0.12, mast + 1.1, mast - 1.1, { mat: 'crane', surface: 'metal', coarse: true })
  b.span(x + 0.8, x + 3.2, deck - 2.6, deck + 0.4, mast + 1.2, mast - 1.4, { mat: 'cab', surface: 'metal' })
  const boxTop = deck - 1.2
  b.span(x - 1.25, x + 1.25, boxTop - 2.6, boxTop, to - 4, to - 10, { mat: 'container', surface: 'metal' })
  const bottom = deck - 1.4
  for (const s of [-0.6, 0.6]) {
    decor.rod('crane', new THREE.Vector3(x + s, bottom, from), new THREE.Vector3(x + s, bottom, to), 0.06)
    for (let z = from, up = true; z > to; z -= 1.6, up = !up)
      decor.rod('crane', new THREE.Vector3(x + s, up ? bottom : deck - 0.12, z), new THREE.Vector3(x + s, up ? deck - 0.12 : bottom, Math.max(to, z - 1.6)), 0.04)
  }
  const peak = new THREE.Vector3(x, deck + 6, mast)
  decor.rod('crane', new THREE.Vector3(x - 0.8, deck, mast), peak, 0.12); decor.rod('crane', new THREE.Vector3(x + 0.8, deck, mast), peak, 0.12)
  decor.rod('cable', peak, new THREE.Vector3(x, deck, to + 0.5), 0.035); decor.rod('cable', peak, new THREE.Vector3(x, deck, from + 2), 0.035)
  for (const dx of [-1, 1]) for (const dz of [-4.4, -9.6]) decor.rod('cable', new THREE.Vector3(x, deck - 0.1, to + 0.2), new THREE.Vector3(x + dx, boxTop, to + dz), 0.025)
  decor.box('lightRed', x, deck + 6.2, mast, 0.2, 0.2, 0.2)
  c.beats.push({ z: to + 0.8, act: 'jump', sprint: true }, { z: to - 9.3, act: 'jump', sprint: true })
  return roof(c, { x, y: deck - 2, z: to - 14 }, 22 + rng() * 10, 6)
}

/**
 * The harbour basin: off the roof onto a long jetty at the water (long enough to land a sprinting drop on), then
 * pontoon to pontoon with sharks leaping across the gaps, and up onto the dock.
 */
export function sharks(c: Ctx, at: Socket): Socket {
  const { b, decor } = c
  const x = at.x, y = at.y, half = 12
  const runIn = roof(c, at, 14, 6, false)
  const water = y - 5, pontoonTop = y - 3.2, depth = 4.4, spacing = 7.6
  const jetty = { from: runIn.z - 3.6, to: runIn.z - 14 }
  const pontoons = [0, 1, 2, 3, 4].map(i => jetty.to - 3.2 - depth / 2 - i * spacing)
  const last = pontoons[pontoons.length - 1] - depth / 2, dock = last - 3, z1 = dock - 12
  // The basin's walls and floor, the water, the jetty on its piles, the pontoons.
  b.span(x - half - 1, x - half, water - 6, y - 2.5, runIn.z, dock, { mat: 'parapet' }); b.span(x + half, x + half + 1, water - 6, y - 2.5, runIn.z, dock, { mat: 'parapet' })
  b.span(x - half - 1, x + half + 1, water - 7, water - 6, runIn.z, dock, { mat: 'parapet' })
  b.span(x - 2.2, x + 2.2, pontoonTop - 0.5, pontoonTop, jetty.from, jetty.to, { mat: 'deck', surface: 'wood' })
  for (let z = jetty.from - 1; z > jetty.to; z -= 3) for (const s of [-1.9, 1.9]) decor.post('bark', x + s, water - 1, pontoonTop - 0.5, z, 0.16)
  for (const z of pontoons) b.span(x - 1.8, x + 1.8, pontoonTop - 0.5, pontoonTop, z + depth / 2, z - depth / 2, { mat: 'deck', surface: 'wood' })
  decor.span('water', x - half, x + half, water - 0.02, water, runIn.z, dock)
  // Down onto the jetty, then a jump at the end of it and of each pontoon, the last up onto the dock.
  c.beats.push({ z: runIn.z + 0.6, act: 'jump' }, { z: jetty.to + 0.6, act: 'jump' })
  for (const z of pontoons) c.beats.push({ z: z - depth / 2 + 0.6, act: 'jump' })
  c.sharks.push({ x0: x - half, x1: x + half, z0: runIn.z, leapsFrom: jetty.to, z1: dock, water, pontoons, pontoonTop, pontoonDepth: depth, dock })
  return roof(c, { x, y: y - 2, z: dock }, Math.abs(z1 - dock) + 10, 6)
}

export const SECTIONS: Record<SectionKind, (c: Ctx, at: Socket) => Socket> = { start, run, gap, wall, bridge, drops, climb, garden, crane, sharks }
export { Sharks }
