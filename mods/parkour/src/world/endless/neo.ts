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
export type Beat = { z: number; act: 'jump' | 'slide' | 'stand' | 'wall' | 'walljump' | 'surf'; side?: number; sprint?: boolean }
export type Rng = () => number
/** `bias`: which way the run should head, to keep it between the street haze and the clouds (-1 down, 1 up). */
export type Ctx = { b: WorldBuilder; decor: Decor; beats: Beat[]; rng: Rng; d: number; sharks: BasinSpec[]; bias: number; theme: Theme; line: LinePoint[]; sparks: Spark[]; beacons: Socket[] }
/** The line through a section a runner keeps to (x at z), for the checks' bot and the sparks. */
export type LinePoint = { z: number; x: number; y: number }
/** Something to collect, on the harder or higher line. */
export type Spark = { x: number; y: number; z: number }
/** A district's look: which materials its buildings use. */
export type Theme = 'neo' | 'glass' | 'yard'
export const THEMES: Record<Theme, { roof: string; facades: string[]; parapet: string }> = {
  neo: { roof: 'roofSand', facades: ['facadeRibbon', 'facadeWaffle', 'facadeSlits'], parapet: 'parapetSand' },
  glass: { roof: 'roofLight', facades: ['facadeGlass', 'facadeGlassBlue', 'facadeRibbon'], parapet: 'parapetLight' },
  yard: { roof: 'roofDark', facades: ['facadeDarkBrut', 'facadeBrick', 'facadeSlits'], parapet: 'parapetSand' },
}
export type SectionKind = 'start' | 'run' | 'gap' | 'wall' | 'bridge' | 'drops' | 'climb' | 'garden' | 'crane' | 'sharks' | 'surf' | 'terraces' | 'slideRoof'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** How far you can jump at a jog and at a sprint, landing level, with a little in hand. */
export const REACH = { jog: 3.2, sprint: 5.4 }

// ------------------------------------------------------------------------------------------------ buildings

/**
 * A building whose roof you run on: the roof slab, the tower down into the haze, railings along both sides (so
 * the sides are safe: you only ever leave a roof by its ends), light strips along the ends you jump from.
 */
function building(c: Ctx, x: number, z0: number, z1: number, top: number, half: number, { rails = true, lights = true } = {}) {
  const { b, decor } = c, look = THEMES[c.theme]
  b.span(x - half, x + half, top - 0.5, top, z0, z1, { mat: look.roof, surface: 'concrete' })
  const facade = look.facades[Math.floor(c.rng() * look.facades.length)]
  // Relief down the long sides, never in anyone's way: full-height fins, or a deep cornice and a slab band
  // every few floors. It is what makes the light and shadow read as architecture.
  const relief = c.rng(), mat = c.theme === 'glass' ? 'plaster' : 'wallSand'
  for (const side of [-1, 1]) {
    const face = x + side * half
    if (relief < 0.45) {
      for (let z = Math.max(z0, z1) - 1.2; z > Math.min(z0, z1) + 0.6; z -= 2.5) decor.span(mat, face, face + side * 0.55, top - 70, top - 0.6, z, z - 0.32)
    } else {
      decor.span(mat, face, face + side * 0.8, top - 1.1, top - 0.3, z0, z1)
      for (let y = top - 5; y > top - 70; y -= 8) decor.span(mat, face, face + side * 0.5, y - 0.6, y, z0, z1)
    }
  }
  b.span(x - half, x + half, top - 6, top - 0.5, z0, z1, { mat: facade, surface: 'concrete' })
  b.span(x - half, x + half, top - 70, top - 6, z0, z1, { mat: facade, surface: 'concrete', coarse: true })
  if (rails) for (const side of [-1, 1]) {
    const edge = x + side * half
    // A low concrete upstand you see the city over, and above it a glass screen too tall to climb (2.7 m: higher
    // than any vault, climb or ledge catch), so a roof's sides are never a way off it.
    b.span(edge - side * 0.3, edge, top, top + 0.95, z0, z1, { mat: look.parapet, surface: 'concrete' })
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
    if (pick < 0.2) { b.box(px, top + 0.45, z, 1.2, 0.9, 1.6, { mat: 'metal', surface: 'metal' }); decor.box('dark', px, top + 0.91, z, 0.9, 0.02, 1.2) }
    else if (pick < 0.35) {
      // Kit at the roof's edge, the district's own: crates and drums in the yards, bins and generators elsewhere.
      const kit = c.theme === 'yard' ? ['Barrel_01', 'plastic_crate_01', 'cardboard_box_01', 'portable_generator'] : ['metal_trash_can', 'portable_generator', 'potted_plant_02']
      decor.prop(kit[Math.floor(r() * kit.length)], px, top, z, r() * 6.28)
      if (r() < 0.5) decor.prop(kit[Math.floor(r() * kit.length)], px, top, z + 1.3, r() * 6.28)
    }
    else if (pick < 0.55 && half > 5.5) { decor.post('tank', px, top + 1.6, top + 3.6, z, 0.9); for (const a of [0, 2.1, 4.2]) decor.post('steel', px + Math.cos(a) * 0.7, top, top + 1.6, z + Math.sin(a) * 0.7, 0.06) }
    else if (pick < 0.75) { decor.post('steel', px, top, top + 4 + r() * 3, z, 0.05); decor.box('lightRed', px, top + 4.2 + r() * 2.6, z, 0.12, 0.12, 0.12) }
  }
  void length
}

/** Something to vault (an air-con unit or a skylight), to climb on, or to slide under, across the middle. */
function obstacle(c: Ctx, at: Socket, z: number, half: number) {
  const { b, decor, rng, beats, d } = c
  const roll = rng(), x = at.x + (rng() - 0.5) * 2
  // Low things to jump (no vaulting: a jump clears anything here) and high things to slide under. The beat says
  // where the checks' bot jumps or slides: a little sooner at a sprint than at a jog.
  const hurdle = (front: number) => beats.push({ z: front + (d < 0.15 ? 2.0 : 2.4), act: 'jump' })
  if (roll < 0.2) {
    // A pair of air-con units on a low steel plinth, right across the way.
    b.box(x, at.y + 0.05, z, 3.8, 0.1, 0.8, { mat: 'frame', surface: 'metal' })
    b.box(x, at.y + 0.45, z, 3.6, 0.75, 0.42, { mat: 'none', surface: 'metal' })
    decor.prop('exterior_aircon_unit', x - 0.9, at.y + 0.1, z, 0, 0.78); decor.prop('exterior_aircon_unit', x + 0.9, at.y + 0.1, z, 0, 0.78)
    hurdle(z + 0.4)
  } else if (roll < 0.38) {
    // Pipes across the roof on low stands.
    const h = 0.55 + rng() * 0.2
    b.span(at.x - half + 0.3, at.x + half - 0.3, at.y + h - 0.5, at.y + h, z + 0.25, z - 0.25, { mat: 'none', surface: 'metal' })
    for (const dy of [0.12, 0.38]) decor.rod('pipe', new THREE.Vector3(at.x - half + 0.3, at.y + h - dy, z), new THREE.Vector3(at.x + half - 0.3, at.y + h - dy, z), 0.13)
    for (let px = at.x - half + 1; px < at.x + half; px += 2.5) decor.box('frame', px, at.y + (h - 0.5) / 2, z, 0.12, h - 0.5, 0.4)
    hurdle(z + 0.25)
  } else if (roll < 0.55) {
    // A skylight: low and wide.
    const w = 3 + rng() * 1.5, h = 0.5 + rng() * 0.15, depth = 1.6 + rng() * 0.4
    b.box(x, at.y + h / 2, z, w, h, depth, { mat: 'frame', surface: 'metal' })
    decor.box('glass', x, at.y + h + 0.01, z, w - 0.2, 0.02, depth - 0.2)
    hurdle(z + depth / 2)
  } else if (roll < 0.7) {
    // Crates and drums in a row: jump them.
    const h = 0.7
    b.span(at.x - 2.6, at.x + 2.6, at.y, at.y + h, z + 0.45, z - 0.45, { mat: 'none', surface: 'wood' })
    for (let px = at.x - 2.2; px <= at.x + 2.2; px += 1.1) decor.prop(rng() < 0.5 ? 'plastic_crate_01' : 'Barrel_01', px, at.y, z, rng() * 6.28, 0.95)
    hurdle(z + 0.45)
  } else if (d > 0.06) {
    // Ducting or a sign gantry across at head height: slide under it.
    const bottom = at.y + 1.15 + rng() * 0.1
    b.span(at.x - half, at.x + half, bottom, bottom + 0.65, z + 0.4, z - 0.4, { mat: 'metal', surface: 'metal' })
    decor.span('dark', at.x - half, at.x + half, bottom - 0.02, bottom, z + 0.3, z - 0.3)
    for (const s of [-1, 1]) decor.box('frame', at.x + s * (half - 0.4), at.y + bottom / 2 - at.y / 2, z, 0.2, bottom - at.y, 0.2)
    beats.push({ z: z + 3.2, act: 'slide' }, { z: z - 1.2, act: 'stand' })
  } else {
    b.box(x, at.y + 0.3, z, 3, 0.6, 0.6, { mat: 'metal', surface: 'metal' })
    hurdle(z + 0.3)
  }
}

/** A roof from `at` for `length`, with obstacles spaced along it and a clear run-up at the far end. */
function roof(c: Ctx, at: Socket, length: number, half: number, obstacles = true, clear = 13): Socket {
  const z1 = at.z - length
  building(c, at.x, at.z, z1, at.y, half)
  c.line.push({ z: at.z, x: at.x, y: at.y }, { z: z1, x: at.x, y: at.y })
  // Nothing in the first 13 m: that is where you land, from a jump or off a wall, and get your feet back.
  if (obstacles) for (let z = at.z - clear - c.rng() * 3; z > z1 + 10; z -= 9 + c.rng() * 7) obstacle(c, at, z, half)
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
  // Later on the next roof can sit a little to one side: a jump on the diagonal (no longer than a straight one).
  const shift = d > 0.08 && rng() < 0.6 ? (rng() < 0.5 ? -1 : 1) * Math.min(width * 0.6, 1 + rng() * 2.5) : 0
  const along = Math.sqrt(Math.max(1.5, width * width - shift * shift))
  c.beats.push({ z: at.z + 0.7, act: 'jump', sprint: width > REACH.jog - 0.2 })
  c.sparks.push({ x: at.x + shift / 2, y: at.y + Math.max(0, drop) + 1.6, z: at.z - along / 2 })
  return roof(c, { x: at.x + shift, y: at.y + drop, z: at.z - along }, 22 + rng() * 18, 5 + rng() * 2)
}

/** A gap with a building wall beside it: run along the wall across it. Later on, two walls to run between. */
export function wall(c: Ctx, at: Socket): Socket {
  const { b, decor, rng, d } = c
  // One wall early on; later, two to four, left and right in turn across a chasm: run one, kick off it to the
  // next. Now and then, one long run along a tower's face.
  const count = d < 0.25 ? 1 : d < 0.55 ? (rng() < 0.5 ? 1 : 2) : 2 + Math.floor(rng() * 3)
  const long = count === 1 && d > 0.35 && rng() < 0.35
  const each = count === 1 ? (long ? 18 + rng() * 6 : lerp(8, 15, d) + rng() * 2) : 10 + rng() * 1.5
  const length = count === 1 ? each : each * count - 1
  let side = rng() < 0.5 ? -1 : 1
  const wallAt = (s: number, z0: number, z1: number) => {
    const face = at.x + s * 1.55
    b.span(face, face + s * 8, at.y - 6, at.y + 7, z0, z1, { mat: 'runwall', surface: 'concrete' })
    b.span(face, face + s * 8, at.y - 70, at.y - 6, z0, z1, { mat: 'runwall', surface: 'concrete', coarse: true })
    // The chevrons along it at running height, pointing the way, and a light strip along the top.
    decor.strip('chevron', face - s * 0.03, at.y + 1.6, at.y + 3.4, z0 - 0.5, z1 + 0.5, -s)
    decor.span('lightRed', face - s * 0.02, face - s * 0.06, at.y + 6.75, at.y + 6.8, z0 - 0.5, z1 + 0.5)
  }
  // Run up beside the first wall (it starts on this roof), jump off the end, and you are on it.
  c.beats.push({ z: at.z + 7, act: 'wall', side }, { z: at.z + 0.7, act: 'jump', sprint: true })
  let z = at.z
  for (let i = 0; i < count; i++) {
    const z0 = i === 0 ? at.z + 8 : z + 1.5, z1 = i === count - 1 ? at.z - length - 3 : z - each + 0.5
    wallAt(side, z0, z1)
    for (let k = 1; k < 3; k++) c.sparks.push({ x: at.x + side * 0.9, y: at.y + 2.6, z: z - each * k / 3 })
    if (i < count - 1) c.beats.push({ z: z - each + 2.5, act: 'walljump', side: -side })
    z -= each
    side = -side
  }
  // A long clear landing: off the end of a wall at speed you fly a long way.
  return roof(c, { x: at.x, y: at.y - (rng() < 0.4 ? 1 : 0), z: at.z - length }, 28 + rng() * 14, 5 + rng(), true, 24)
}

/** A skybridge to the next tower: a narrow deck of grating, glass at the sides. */
export function bridge(c: Ctx, at: Socket): Socket {
  const { b, decor, rng } = c
  const length = 14 + rng() * 18, z1 = at.z - length, x = at.x, y = at.y
  b.span(x - 1.6, x + 1.6, y - 0.4, y, at.z, z1, { mat: 'grate', surface: 'metal' })
  for (const s of [-1, 1]) {
    b.span(x + s * 1.6, x + s * 1.75, y, y + 1.5, at.z, z1, { mat: 'glassSolid', surface: 'glass' })
    decor.span('steel', x + s * 1.62, x + s * 1.78, y + 1.5, y + 1.58, at.z, z1)
    decor.span('lightStrip', x + s * 1.5, x + s * 1.56, y + 0.02, y + 0.05, at.z, z1)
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
    b.span(at.x - 1.5, at.x + 1.5, at.y, at.y + 0.9, runIn.z + 2.4, runIn.z, { mat: 'deck', surface: 'wood' })
    c.beats.push({ z: runIn.z + 4.6, act: 'jump' }, { z: runIn.z + 0.9, act: 'jump' })
  } else c.beats.push({ z: runIn.z + 1.6, act: 'jump' })
  return roof(c, { x: at.x, y: at.y + height, z: runIn.z }, 20 + rng() * 10, 5.5)
}

/** A roof garden to stop on: trees in blossom, benches, lamps, and the view. No hurry. */
export function garden(c: Ctx, at: Socket): Socket {
  const { b, decor, rng } = c
  const length = 36, half = 9, x = at.x, y = at.y
  building(c, x, at.z, at.z - length, y, half)
  c.line.push({ z: at.z, x, y }, { z: at.z - length, x, y })
  // The beacon: a column of light in the middle of the garden, seen from far off. Run through it to light it.
  c.beacons.push({ x, y, z: at.z - 18 })
  decor.post('steel', x, y, y + 0.12, at.z - 18, 1.6)
  decor.post('lightWarm', x, y + 0.12, y + 0.16, at.z - 18, 1.3)
  for (let z = at.z - 6, i = 0; z > at.z - length + 5; z -= 8, i++) {
    for (const s of [-1, 1]) {
      b.box(x + s * 6.3, y + 0.3, z, 2.4, 0.6, 2.4, { mat: 'parapet', surface: 'concrete' })
      decor.box('soil', x + s * 6.3, y + 0.61, z, 2.1, 0.02, 2.1)
      decor.tree(x + s * 6.3, y + 0.6, z, 3 + rng() * 1.2, 'blossom', i * 2 + (s > 0 ? 1 : 0))
    }
    if (Math.abs(z - 4 - (at.z - 18)) < 3) continue
    b.box(x - 3.6, y + 0.25, z - 4, 1.7, 0.5, 0.6, { mat: 'none', surface: 'wood' })
    decor.prop('painted_wooden_bench', x - 3.6, y, z - 4, Math.PI / 2)
    decor.prop('potted_plant_02', x - 2.2, y, z - 4.3, rng() * 6.28)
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
  for (let k = 1; k < 5; k++) c.sparks.push({ x, y: deck + 1.1, z: from - (from - to) * k / 5 })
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

/**
 * Surf: off the roof onto the steep face of a long ramp falling away ahead; hold into it and ride, faster and
 * faster; later on, off the end of one and onto the next; then down onto a long roof below.
 */
export function surf(c: Ctx, at: Socket): Socket {
  const { b, decor, rng, d } = c
  const runIn = roof(c, at, 14 + rng() * 6, 6, false)
  const ramps = d > 0.3 && rng() < 0.6 ? 2 : 1
  const side = rng() < 0.5 ? -1 : 1
  let z = runIn.z - 1, top = at.y + 1.2
  c.beats.push({ z: runIn.z + 0.7, act: 'jump', sprint: true })
  let end = z, endTop = top
  for (let i = 0; i < ramps; i++) {
    const length = 40 + rng() * 18, fall = length * (0.11 + rng() * 0.06), ridge = at.x - side * 1.5
    b.surfRamp(ridge, side, z, z - length, top, top - fall, 9, 1.05, { mat: 'surf', surface: 'metal' })
    // A light along the ridge, so you can read the ramp from far off.
    decor.rod('lightCool', new THREE.Vector3(ridge, top + 1.73, z), new THREE.Vector3(ridge, top - fall + 1.73, z - length), 0.05)
    c.beats.push({ z: z - 0.5, act: 'surf', side: -side })
    c.line.push({ z, x: at.x, y: top - 2.6 }, { z: z - length, x: at.x, y: top - fall - 2.6 })
    for (let k = 1; k < 4; k++) c.sparks.push({ x: at.x, y: top - fall * k / 4 - 1.7, z: z - length * k / 4 })
    end = z - length; endTop = top - fall
    // On to the next: a gap, and a lower one in line with it (you fly off one and onto the next).
    z -= length + 6 + rng() * 2
    top = top - fall - 2.5
  }
  // Off the last one, whatever height you left it at, down onto a steep run-out that takes your speed on (a
  // landing on a slope is soft), and onto a long roof.
  const catchTop = endTop - 9.6, catchLength = 16, catchDrop = catchLength * Math.tan(0.5)
  b.ramp(at.x, 12, end - 0.3, catchTop, end - 0.3 - catchLength, catchTop - catchDrop, catchTop - catchDrop - 60, { mat: THEMES[c.theme].roof, surface: 'concrete' })
  c.line.push({ z: end - 0.3, x: at.x, y: catchTop }, { z: end - 0.3 - catchLength, x: at.x, y: catchTop - catchDrop })
  return roof(c, { x: at.x, y: catchTop - catchDrop, z: end - 0.3 - catchLength }, 40 + rng() * 10, 6, true, 18)
}

/**
 * Terraces: up the outside of a stepped building, wall after wall, each one run at and run up (low enough to
 * climb with a jog early on, up to a full wall later), a floor or more higher each time.
 */
export function terraces(c: Ctx, at: Socket): Socket {
  const { b, rng, d } = c
  let here = roof(c, at, 12, 6, false)
  // Later on, sometimes a real wall: narrow ledges a storey apart, straight up the face of a tower.
  const ledges = d > 0.3 && rng() < 0.45
  const steps = ledges ? 4 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * (2 + d * 2))
  for (let i = 0; i < steps; i++) {
    const h = ledges ? 2.6 + rng() * 0.4 : d < 0.25 ? 1.9 + rng() * 0.4 : 2.2 + rng() * (0.6 + d * 0.5)
    const depth = ledges ? 1.8 + rng() * 0.4 : 8 + rng() * 4
    c.beats.push({ z: here.z + 1.6, act: 'jump' })
    const next = { x: here.x, y: here.y + h, z: here.z }
    if (i === steps - 1) return roof(c, next, 26 + rng() * 12, 6)
    here = roof(c, next, depth, 6 - i * 0.2, false)
    if (!ledges) {
      // Planters on the terraces, out at the sides.
      b.box(here.x - 4, next.y + 0.3, next.z - depth / 2, 1.6, 0.6, depth * 0.6, { mat: THEMES[c.theme].parapet })
      c.decor.box('hedge', here.x - 4, next.y + 0.75, next.z - depth / 2, 1.4, 0.4, depth * 0.55)
      c.decor.prop('potted_plant_02', here.x + 4.2, next.y, next.z - 1.5, rng() * 6.28)
    }
    c.sparks.push({ x: here.x, y: next.y + 1.2, z: next.z - depth * 0.6 })
  }
  return here
}

/** A long glass roof falling away: slide down it and come off the bottom quicker than you went on. */
export function slideRoof(c: Ctx, at: Socket): Socket {
  const { b, decor, rng } = c
  const runIn = roof(c, at, 14, 6, false)
  const drop = 5 + rng() * 5, length = drop / Math.tan(0.36), x = at.x
  b.ramp(x, 9, runIn.z, at.y, runIn.z - length, at.y - drop, at.y - drop - 60, { mat: 'glassRoof', surface: 'glass' })
  for (let k = 0; k <= length; k += 3) decor.span('steel', x - 4.5, x + 4.5, at.y - drop * k / length + 0.01, at.y - drop * k / length + 0.05, runIn.z - k - 0.05, runIn.z - k + 0.05)
  c.beats.push({ z: runIn.z - 0.5, act: 'slide' }, { z: runIn.z - length - 8, act: 'stand' })
  c.line.push({ z: runIn.z, x, y: at.y }, { z: runIn.z - length, x, y: at.y - drop })
  c.sparks.push({ x, y: at.y - drop / 2 + 1.0, z: runIn.z - length / 2 })
  return roof(c, { x, y: at.y - drop, z: runIn.z - length }, 30 + rng() * 10, 6, true, 18)
}

export const SECTIONS: Record<SectionKind, (c: Ctx, at: Socket) => Socket> = { start, run, gap, wall, bridge, drops, climb, garden, crane, sharks, surf, terraces, slideRoof }
export { Sharks }
