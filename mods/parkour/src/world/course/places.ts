import * as THREE from 'three'
import { Path, type Secret, type Swing, type Vent } from './path'
import type { Course } from './monolith'
import type { Skin } from './kit'

/**
 * The places after the Monolith Gate, each its own world with its own ground, walls, light and weather:
 * a city at night in the rain, a mountain plant in a whiteout, an industrial ruin in a hurricane, the inside of
 * the great works in blue fog, and old overgrown stone at sunset. Every one starts on a roof heading -z and ends at a rift to the next.
 */

export type Place = Course & { vents: Vent[]; swings?: Swing[]; secrets?: Secret[]; guards?: { at: THREE.Vector3; yaw: number }[] }

const MONO: Skin = { floor: 'courseFloor', panel: 'coursePanel', cast: 'courseCast', run: 'formPale', edge: 'lightStrip', lamp: 'lampWarm', mark: 'lampWarm', wall: 'formPale', slit: 'slitWarm', pool: 'poolWarm' }
const NEON: Skin = { floor: 'wetRoof', panel: 'formNight', cast: 'nightCast', run: 'formNight', edge: 'neonCyan', lamp: 'lampSodium', mark: 'neonPink', wall: 'formNight', slit: 'slitWarm', pool: 'poolDim' }
const FROST: Skin = { floor: 'snowDeck', panel: 'formCold', cast: 'coldCast', run: 'formCold', edge: 'iceStrip', lamp: 'lampCold', mark: 'iceStrip', wall: 'formCold', slit: 'slitCool', pool: 'poolCool' }
const STORM: Skin = { floor: 'stormDeck', panel: 'formStorm', cast: 'stormCast', run: 'formStorm', edge: 'warnStrip', lamp: 'lampSodium', mark: 'warnStrip', wall: 'formStorm', slit: 'slitWarm', pool: 'poolDim' }
const DEEP: Skin = { floor: 'deepFloor', panel: 'formDeep', cast: 'formDeep', run: 'formDeep', edge: 'iceStrip', lamp: 'lampWarm', mark: 'lampWarm', wall: 'formDeep', slit: 'slitWarm', pool: 'poolAmber' }
const EMBER: Skin = { floor: 'emberFloor', panel: 'formEmber', cast: 'emberCast', run: 'formEmber', edge: 'emberStrip', lamp: 'lampSodium', mark: 'emberStrip', wall: 'formEmber', slit: 'slitWarm', pool: 'poolEmber' }
const HARBOUR: Skin = { floor: 'harbourDeck', panel: 'boxBlue', cast: 'harbourSteel', run: 'boxRed', edge: 'dawnStrip', lamp: 'lampWarm', mark: 'craneMark', wall: 'harbourSteel', slit: 'slitWarm', pool: 'poolDawn' }
const BLUE: Skin = { floor: 'blueDeck', panel: 'glassTower', cast: 'whiteCast', run: 'glassRun', edge: 'iceStrip', lamp: 'lampCold', mark: 'lampWarm', wall: 'glassTower', slit: 'slitWarm', pool: 'poolBlue' }
const RUIN: Skin = { floor: 'ruinStone', panel: 'formWarm', cast: 'ruinCast', run: 'runMoss', edge: 'gold', lamp: 'gold', mark: 'gold', wall: 'formWarm', slit: 'slitWarm', pool: 'poolGold' }

/** The rift's frame at the end: two piers and a lintel round the way through. */
function frame(p: Path, finish: Course['finish'], pier: string, glow: string) {
  p.b.setFrame(null); p.decor.frame = null
  const x = (finish.x0 + finish.x1) / 2, y = finish.y, z = finish.z
  for (const s of [-1, 1]) {
    p.b.span(x + s * 7.2, x + s * 9.2, y, y + 15, z + 1.2, z - 1.2, { mat: pier, surface: 'concrete' })
    p.decor.span(glow, x + s * 7.18, x + s * 7.12, y + 0.3, y + 14.5, z + 0.3, z - 0.3)
  }
  p.decor.span(pier, x - 9.4, x + 9.4, y + 15, y + 17.5, z + 1.5, z - 1.5)
}

/** Lamps along the line, every so far, alternating colours. */
function lamps(p: Path, colours: number[], every = 45, power = 14) {
  let last = Infinity, n = 0
  for (const r of p.route) if (last - r.at.z > every) {
    last = r.at.z
    p.lights.push({ at: r.at.clone().setY(r.at.y + 3.2), colour: colours[n++ % colours.length], power })
  }
}

// ---- The Monolith Gate: the first place, a concrete city over a sea of cloud. It shows you each thing once, with
// room to spare: a strip that throws you forward, a gap with a frame over it, a wall across a chasm, a slide,
// a surf ramp, a zip line, a vent that throws you up, a curving walkway, and the gate.
function layMonolith() {
  const p = new Path(MONO)
  p.roof({ len: 40, w: 12, things: ['boost'], bonus: 'left' })
  p.roof({ gap: 4, dy: -0.5, len: 28, w: 12, hoop: true })
  p.wallrun(1, 14, { len: 30, w: 12 })
  p.checkpoint('The wall')
  p.surf(-1, 38, { len: 32, w: 12, things: ['boost'] })
  p.checkpoint('The ramp')
  p.turn(0.6)
  p.zip(28, 5, { len: 28, w: 12, arch: true })
  p.corridor(22, { things: ['beam'], over: 18 })
  p.roof({ len: 20, w: 12 })
  p.checkpoint('The line')
  p.launch(16, { dy: 4.6, len: 46, w: 12 })
  p.turn(-0.6)
  p.bridge(30, -6, { len: 28, w: 12 })
  p.checkpoint('The walkway')
  return p
}
export function buildMonolith(): Place {
  const p = layMonolith()
  if (!p.secret(2, 5, -1) || !p.secret(7, 9, 1)) throw new Error('Monolith: a secret line would climb')
  p.masts()
  const finish = p.end(40)
  // The gate: two monumental piers joined by beams branching up and in to a tower behind, the way through between.
  const x = (finish.x0 + finish.x1) / 2, y = finish.y, z = finish.z
  p.b.setFrame(null); p.decor.frame = null
  for (const s of [-1, 1]) {
    const px = x + s * 10.5
    p.b.span(px - 2.5, px + 2.5, y - 1.2, y + 60, z + 2, z - 2, { mat: 'coursePanel', surface: 'concrete' })
    p.decor.span('lampWarm', px - s * 2.52, px - s * 2.46, y + 0.3, y + 22, z + 0.3, z - 0.3)
    p.decor.rod('courseCast', new THREE.Vector3(px, y + 22, z), new THREE.Vector3(x, y + 44, z - 7), 1.0)
    p.decor.rod('courseCast', new THREE.Vector3(px, y + 34, z), new THREE.Vector3(x, y + 52, z - 7), 0.8)
  }
  p.decor.span('coursePanel', x - 3, x + 3, y + 16, y + 70, z - 5, z - 10)
  p.decor.span('courseCast', x - 13, x + 13, y + 14, y + 16.5, z + 2.2, z - 10)
  lamps(p, [0xffc080, 0xffe0b0], 45, 10)
  p.megastructures(120, ['monolith', 'drum', 'gate', 'monolith', 'slab', 'viaduct', 'drum'], { near: 30, far: 220, seed: 7 })
  p.megastructures(36, ['monolith', 'slab', 'drum', 'gate'], { near: 250, far: 620, seed: 8, low: 30, scale: 2.6 })
  return p.finish(finish)
}

// ---- Neon Downpour: rooftops at night in the rain. Ducts and AC units, a slide under a sign, a spire up
// between two towers, slabs, a steam vent, a rail between towers, the rift.
function layNeon() {
  const p = new Path(NEON)
  p.roof({ len: 44, things: ['boost'], walls: 'left', wallH: 26 })
  p.roof({ gap: 5, dy: -1, len: 24, hoop: true })
  p.surf(1, 44, { len: 34, things: ['boost', 'guard'] }).checkpoint('The wet roofs')
  p.turn(0.55)
  p.chain(-1, 3, { then: { len: 28 } })
  p.zip(30, 5, { len: 26, arch: true })
  p.checkpoint('Under the towers')
  p.corridor(30, { things: ['beam'], over: 22 })
  p.turn(-1.0)
  p.spire(1, 4, { rise: 4.4, then: { len: 34, things: ['boost', 'guard'] } })
  p.checkpoint('Top of the spire')
  p.slope(40, 11, { len: 26 })
  p.roof({ gap: 5, dy: -2, len: 28, hoop: true, walls: 'right', wallH: 24 })
  p.turn(0.45)
  p.swing(22, { things: ['boost', 'guard'], bonus: 'right' }).checkpoint('The vents')
  p.launch(15, { len: 46 })
  p.rail(24, { len: 30 })
  return p
}
export function buildNeon(): Place {
  const p = layNeon()
  // The secret lines (found with scripts/secret-scout.ts: scout again if the pieces above change).
  if (!p.secret(7, 9, -1)) throw new Error('Neon: a secret line would climb')
  if (!p.secret(8, 11, 1)) throw new Error('Neon: a secret line would climb')
  p.masts()
  const finish = p.end()
  frame(p, finish, 'nightCast', 'neonPink')
  lamps(p, [0xff2aa0, 0x2ad8ff, 0x9a5aff, 0xffb070], 22, 26)
  // The works at night: great concrete masses in the rain and haze, a slot lit here and there, a ring of
  // light on a stack, a line of it along a viaduct.
  p.megastructures(150, ['monolith', 'slab', 'drum', 'gate', 'stack', 'viaduct', 'monolith', 'cooling'], { near: 26, far: 230, seed: 12, low: 8, signs: 0.75 })
  return p.finish(finish)
}

// ---- Whiteout: a plant on a mountain in a blizzard. Pipe runs, a climb, a long rail through the snow, an ice
// wall over a chasm, a vent, an ice spire, slabs, the rift. The snow eases off and the sky clears as you go.
function layWhiteout() {
  const p = new Path(FROST)
  p.roof({ len: 40, things: ['boost'], walls: 'right', wallH: 24 })
  p.surf(-1, 46, { len: 34, things: ['boost', 'guard'] }).checkpoint('The pipe yard')
  p.roof({ gap: 5, dy: -1, len: 28, hoop: true, walls: 'both', wallH: 28 })
  p.turn(-0.6)
  p.launch(19, { dy: 6.6, len: 46 })
  p.checkpoint('Up the plant')
  p.rail(30, { len: 26, arch: true })
  p.zip(34, 7, { len: 26, things: ['boost'] })
  p.turn(0.9)
  p.chain(1, 3, { then: { len: 32, things: ['guard'] } })
  p.checkpoint('The ice wall')
  p.corridor(28, { things: ['duct'], over: 18 })
  p.roof({ len: 18 })
  p.spire(-1, 4, { rise: 4.4, then: { len: 28 } })
  p.checkpoint('Above the cloud')
  p.slope(44, 12, { len: 26, things: ['boost'] })
  p.turn(-0.3)
  p.roof({ gap: 5, dy: -1, len: 24, hoop: true })
  p.swing(22, { things: ['guard'], bonus: 'left' })
  return p
}
export function buildWhiteout(): Place {
  const p = layWhiteout()
  // The secret lines (found with scripts/secret-scout.ts: scout again if the pieces above change).
  if (!p.secret(0, 2, -1)) throw new Error('Whiteout: a secret line would climb')
  if (!p.secret(10, 13, -1)) throw new Error('Whiteout: a secret line would climb')
  p.masts()
  const finish = p.end()
  frame(p, finish, 'coldCast', 'iceStrip')
  lamps(p, [0xa8dcff, 0xe8f4ff], 50, 10)
  // The plant in the snow: cooling towers, stacks, drums and slabs fading into the white.
  p.megastructures(120, ['cooling', 'drum', 'stack', 'monolith', 'viaduct', 'slab', 'drum', 'gate'], { near: 28, far: 240, seed: 4, low: 6 })
  p.megastructures(30, ['cooling', 'monolith', 'stack', 'slab'], { near: 260, far: 640, seed: 41, low: 30, scale: 2.6 })
  return p.finish(finish)
}

// ---- The Eye: a plant torn up by a hurricane, and over the middle of it the Eye itself, a ring of steel the
// height of a tower, lit from inside. A rail down into the wind, three lines to swing on round
// a bend (the middle one through the ring), a hall, walls to kick between, a spire up into the calm, and from
// its top a straight run down to the rift, in sight all the way.
const eye = { at: new THREE.Vector3(), yaw: 0 }
function layEye() {
  const p = new Path(STORM)
  p.roof({ len: 46, things: ['boost'], walls: 'left', wallH: 20 })
  p.grind(34, 7, { len: 26, things: ['guard'] }).checkpoint('In the wind')
  p.swing(22, { len: 16 })
  p.turn(0.45)
  p.swing(24, { len: 16 })
  eye.at.copy(p.swings[p.swings.length - 1].at); eye.yaw = p.yaw
  p.turn(0.45)
  p.swing(22, { len: 34, things: ['boost', 'guard'], bonus: 'right' }).checkpoint('Through the Eye')
  p.hall(48, { things: ['beam'], over: 20 })
  p.turn(-0.9)
  p.chain(1, 4, { then: { len: 30, things: ['boost'] } })
  p.zip(32, 7, { len: 26, arch: true }).checkpoint('Foot of the spire')
  p.spire(-1, 5, { rise: 4.4, then: { len: 32, things: ['guard'] } })
  p.checkpoint('The calm')
  p.slope(44, 12, { len: 26 })
  p.launch(15, { len: 46 })
  p.rail(26, { len: 28 })
  return p
}
export function buildEye(): Place {
  const p = layEye()
  // The secret lines (found with scripts/secret-scout.ts: scout again if the pieces above change).
  if (!p.secret(3, 6, -1)) throw new Error('Eye: a secret line would climb')
  if (!p.secret(11, 13, 1)) throw new Error('Eye: a secret line would climb')
  p.masts()
  const finish = p.end()
  frame(p, finish, 'stormCast', 'warnStrip')
  // The Eye: a ring standing across the way at the middle line, the hook hanging in its centre. It is drawn, not
  // solid: nothing of it is within reach of the swing.
  const R = 27, c = eye.at.clone().setY(eye.at.y - 5), right = new THREE.Vector3(Math.cos(eye.yaw), 0, -Math.sin(eye.yaw)), up = new THREE.Vector3(0, 1, 0)
  const on = (r: number, a: number, off = 0) => c.clone().addScaledVector(right, r * Math.cos(a)).addScaledVector(up, r * Math.sin(a)).addScaledVector(new THREE.Vector3(-Math.sin(eye.yaw), 0, -Math.cos(eye.yaw)), off)
  const N = 36
  for (let i = 0; i < N; i++) {
    const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2
    p.decor.rod('stormCast', on(R, a0), on(R, a1), 1.5)
    for (const off of [-1.1, 1.1]) p.decor.rod('formStorm', on(R + 1.9, a0, off), on(R + 1.9, a1, off), 0.55)
    if (i % 3 !== 1) p.decor.rod('warnStrip', on(R - 1.55, a0), on(R - 1.55, a1), 0.09)
    if (i % 4 === 0) p.decor.rod('stormCast', on(R + 1.9, a0, -1.1), on(R + 1.9, a0, 1.1), 0.4)
  }
  // What holds it up: two legs splayed from its lower quarters down into the haze.
  for (const s of [-1, 1]) p.decor.rod('stormCast', on(R, -Math.PI / 2 + s * 0.75), on(R + 30, -Math.PI / 2 + s * 0.5).setY(c.y - 110), 1.3)
  p.lights.push({ at: c.clone().setY(c.y + R - 3), colour: 0xffb040, power: 40 }, { at: c.clone().setY(c.y - 6), colour: 0xff7a20, power: 26 })
  lamps(p, [0xffb040, 0xff7a20], 30, 16)
  // The plant: stacks with lit rings, cooling towers, tanks, gantries and blocks, and viaducts striding off.
  p.megastructures(120, ['stack', 'cooling', 'monolith', 'gate', 'drum', 'viaduct', 'slab', 'stack'], { near: 34, far: 230, seed: 5, low: 6 })
  p.megastructures(28, ['stack', 'cooling', 'monolith', 'gate'], { near: 250, far: 520, seed: 51, low: 30, scale: 2.4 })
  return p.finish(finish)
}

// ---- The Deep: the inside of the great works, in still blue fog. Canyons between walls that go up out of
// sight, corridors through them, a bridge curving over the void on one pier, a climb up a shaft, a zip line.
function layDeep() {
  const p = new Path(DEEP)
  p.roof({ len: 44, things: ['boost'], walls: 'both', wallH: 40 })
  p.corridor(30, { things: ['beam'], over: 30 })
  p.surf(-1, 48, { len: 32, things: ['guard'], walls: 'right', wallH: 36 })
  p.checkpoint('The floor of the shaft')
  p.turn(0.6)
  p.roof({ gap: 4.5, dy: -1.5, len: 30, hoop: true, walls: 'both', wallH: 44 })
  p.bridge(30, 7, { len: 26, walls: 'right', wallH: 36 })
  p.chain(1, 3, { then: { len: 28, walls: 'left', wallH: 30 } })
  p.checkpoint('Over the void')
  p.spire(-1, 4, { rise: 4.4, then: { len: 30, walls: 'left', wallH: 30 } })
  p.checkpoint('Top of the shaft')
  p.zip(34, 8, { len: 36, things: ['boost', 'guard'], walls: 'both', wallH: 40 })
  p.turn(-1.1)
  p.corridor(28, { over: 26 })
  p.roof({ len: 40, things: ['boost', 'guard'], walls: 'left', wallH: 34, bonus: 'right' }).checkpoint('The long gallery')
  p.slope(44, 12, { len: 24, walls: 'both', wallH: 38 })
  p.turn(0.5)
  p.launch(15, { len: 46 })
  p.roof({ gap: 5, dy: -1, len: 24, hoop: true })
  p.rail(24, { len: 28, walls: 'right', wallH: 32 })
  return p
}
export function buildDeep(): Place {
  const p = layDeep()
  // The secret lines (found with scripts/secret-scout.ts: scout again if the pieces above change).
  if (!p.secret(2, 4, -1)) throw new Error('Deep: a secret line would climb')
  if (!p.secret(12, 14, -1)) throw new Error('Deep: a secret line would climb')
  p.masts()
  const finish = p.end()
  frame(p, finish, 'formDeep', 'lampWarm')
  lamps(p, [0xffb060, 0xffc890], 30, 18)
  // The works themselves: towers and slabs close on every side, tall enough to be lost in the fog.
  p.megastructures(130, ['monolith', 'slab', 'drum', 'gate', 'viaduct', 'monolith', 'slab'], { near: 24, far: 190, seed: 21, low: 26 })
  return p.finish(finish)
}

// ---- High Harbour: a quay in the sky at first light. Lines to swing on under the gantries, a rail, a surf
// ramp, walls of boxes to run, a zip line, a vent: the one place you can see for miles.
function layHarbour() {
  const p = new Path(HARBOUR)
  p.roof({ len: 42, things: ['boost'], walls: 'right', wallH: 13 })
  p.swing(22, { things: ['guard'] })
  p.checkpoint('The first line')
  p.grind(36, 6, { len: 30, things: ['boost'] })
  p.surf(-1, 44, { len: 32, things: ['boost'] })
  p.turn(0.5)
  p.chain(1, 3, { then: { len: 30, things: ['guard'] } })
  p.swing(22)
  p.checkpoint('The gantry')
  p.turn(-0.9)
  p.zip(34, 7, { len: 30, things: ['boost'], arch: true })
  p.launch(15, { len: 46 })
  p.swing(24, { things: ['guard'] })
  p.checkpoint('Over the water')
  p.turn(0.4)
  p.slope(40, 10, { len: 26 })
  p.roof({ gap: 5, dy: -1, len: 38, hoop: true, bonus: 'left' })
  return p
}
export function buildHarbour(): Place {
  const p = layHarbour()
  // The secret lines (found with scripts/secret-scout.ts: scout again if the pieces above change).
  if (!p.secret(5, 8, 1) || !p.secret(9, 12, -1)) throw new Error('Harbour: a secret line would climb')
  p.masts()
  const finish = p.end()
  frame(p, finish, 'harbourSteel', 'craneMark')
  lamps(p, [0xffd0a0, 0xffe0c0], 44, 10)
  // The quay: cranes with their booms out over the drop, stacks of boxes on their decks; far off, more of the same, huge.
  p.megastructures(120, ['crane', 'boxes', 'boxes', 'crane', 'boxes', 'viaduct', 'drum'], { near: 26, far: 230, seed: 41, low: 6 })
  p.megastructures(26, ['crane', 'monolith', 'boxes', 'slab'], { near: 250, far: 620, seed: 42, low: 30, scale: 2.4 })
  return p.finish(finish)
}

// ---- Emberfall: the foundry of the works, over the pour. Rails to grind down, a surf ramp, the pour hall with
// its columns and shafts of light, walls over the fire, a spire, two more rails under a great arch.
function layEmber() {
  const p = new Path(EMBER)
  p.roof({ len: 42, things: ['boost'], walls: 'left', wallH: 28 })
  p.grind(34, 5, { len: 32, things: ['guard'] })
  p.checkpoint('The first rail')
  p.surf(1, 44, { len: 32, things: ['boost'] })
  p.turn(-0.6)
  p.hall(48, { things: ['guard'] })
  p.checkpoint('The pour hall')
  p.roof({ gap: 5, dy: -1, len: 28, hoop: true })
  p.chain(-1, 3, { then: { len: 30 } })
  p.turn(1.0)
  p.spire(1, 4, { rise: 4.4, then: { len: 34, things: ['boost', 'guard'] } })
  p.checkpoint('Over the fire')
  p.grind(40, 8, { len: 28 })
  p.grind(36, 6, { len: 32, arch: true })
  p.turn(-0.4)
  p.zip(32, 6, { len: 28, things: ['boost'] })
  p.launch(15, { len: 46 })
  p.roof({ gap: 5, dy: -1, len: 38, hoop: true, bonus: 'right' })
  return p
}
export function buildEmber(): Place {
  const p = layEmber()
  if (!p.secret(1, 4, 1) || !p.secret(10, 12, 1, 3.4)) throw new Error('Ember: a secret line would climb')
  p.masts()
  const finish = p.end()
  frame(p, finish, 'emberCast', 'emberStrip')
  lamps(p, [0xff8a3a, 0xffb060], 28, 18)
  // The foundry: stacks with rings of fire, cooling towers, drums and gates, close and tall; further out, giants.
  p.megastructures(130, ['stack', 'monolith', 'cooling', 'gate', 'drum', 'stack', 'slab', 'viaduct'], { near: 26, far: 220, seed: 31, low: 10 })
  p.megastructures(30, ['monolith', 'stack', 'slab', 'cooling'], { near: 240, far: 520, seed: 32, low: 40, scale: 2.4 })
  return p.finish(finish)
}

// ---- Golden Hour: overgrown ruins at sunset. Kerbs and fences, steps of slabs, a mossy wall, a climb, a
// spire of old walls, a vent, the last rift: the end of the run.
function layGolden() {
  const p = new Path(RUIN)
  p.roof({ len: 42, things: ['boost', 'guard'], walls: 'right', wallH: 16 })
  p.roof({ gap: 5, dy: -0.5, len: 22, hoop: true })
  p.slabs([[4, -1.2, 0.4, 12, 5], [4, 0, 0.6, 12, 5], [4, 1.2, -0.4, 12, 5]])
  p.turn(-0.5)
  p.roof({ gap: 4, dy: -1.5, len: 32, things: ['boost'], walls: 'both', wallH: 18 }).checkpoint('The terrace')
  p.chain(-1, 3, { then: { len: 26 } })
  p.launch(16, { dy: 4.6, len: 46 })
  p.checkpoint('The old walls')
  p.spire(1, 3, { rise: 4.4, then: { len: 32, things: ['guard'] } })
  p.turn(0.9)
  p.zip(34, 7, { len: 28, things: ['boost'], arch: true })
  p.slope(44, 12, { len: 26 }).checkpoint('The long light')
  p.hall(44, { over: 12 })
  p.turn(-0.4)
  p.launch(15, { len: 46 })
  p.surf(1, 46, { len: 34, things: ['boost', 'guard'] })
  p.roof({ gap: 5, dy: -0.5, len: 38, hoop: true, bonus: 'left' })
  return p
}
export function buildGolden(): Place {
  const p = layGolden()
  // The secret lines (found with scripts/secret-scout.ts: scout again if the pieces above change).
  if (!p.secret(6, 8, -1)) throw new Error('Golden: a secret line would climb')
  if (!p.secret(12, 14, 1)) throw new Error('Golden: a secret line would climb')
  p.masts()
  const finish = p.end(40)
  frame(p, finish, 'ruinWall', 'gold')
  lamps(p, [0xffc070, 0xffa050], 50, 10)
  // Old stone: ruined houses with empty windows, broken walls, colonnades, tall dark cypresses, ivy.
  p.scenery(130, (x, z, _n, r) => {
    const kind = r(1), base = -6 + r(14) * 6
    if (kind < 0.2) {
      return 0
    } else if (kind < 0.55) {
      if (!p.clear(x, z, 8)) return 0
      // A colonnade: a row of columns, a few fallen short, a lintel over the ones that stand.
      const n = 4 + Math.floor(r(2) * 5), h = 6 + r(3) * 5, turn = r(4) < 0.5
      for (let k = 0; k < n; k++) {
        const cx = x + (turn ? k * 3 : 0), cz = z + (turn ? 0 : k * 3), short = r(5 + k) < 0.3
        p.decor.post('ruinStone', cx, base - 20, base + (short ? h * r(20 + k) : h), cz, 0.55)
        if (!short) p.decor.span('ruinStone', cx - 0.8, cx + 0.8, base + h, base + h + 0.6, cz - 0.8, cz + 0.8)
      }
    } else if (kind < 0.85) {
      if (!p.clear(x, z, 3)) return 0
      // A cypress: tall, narrow, dark.
      const h = 9 + r(2) * 10
      p.decor.post('bark', x, base, base + 1.5, z, 0.25)
      for (let k = 0; k < 4; k++) p.decor.blob('cypress', x, base + 1.5 + h * (0.2 + k * 0.22), z, h * (0.24 - k * 0.04), h * 0.34, h * (0.24 - k * 0.04))
    } else {
      if (!p.clear(x, z, 6)) return 0
      p.decor.tree(x, base, z, 8 + r(3) * 8, r(4) < 0.3 ? 'leafGold' : 'leaf', r(5) * 100)
    }
    return 6
  }, { near: 22, far: 190, seed: 6 })
  p.megastructures(90, ['monolith', 'viaduct', 'gate', 'drum', 'slab', 'monolith'], { near: 30, far: 240, seed: 16, low: 4 })
  p.megastructures(30, ['monolith', 'drum', 'gate', 'slab'], { near: 260, far: 600, seed: 17, low: 30, scale: 2.6 })
  return p.finish(finish)
}

// ---- Blue Hour: glass towers at dusk, and the end of the run. A line to swing on, a canyon of glass, a hall,
// a spire up to the top of the big run: a long slope, a vent at its foot, and out over the drop.
function layBlueHour() {
  const p = new Path(BLUE)
  p.roof({ len: 42, things: ['boost'], walls: 'left', wallH: 30 })
  p.swing(22, { things: ['guard'] })
  p.checkpoint('The first line')
  p.surf(1, 44, { len: 30, things: ['boost'] })
  p.turn(-0.5)
  p.chain(-1, 3, { then: { len: 30 } })
  p.grind(38, 7, { len: 30, things: ['boost', 'guard'], arch: true })
  p.checkpoint('The glass canyon')
  p.hall(46, { over: 14 })
  p.turn(0.9)
  p.spire(1, 4, { rise: 4.4, then: { len: 34, things: ['guard'] } })
  p.checkpoint('The top of the run')
  p.skijump(72, 24, 14)
  p.checkpoint('The landing')
  p.turn(-0.4)
  p.swing(24)
  p.roof({ gap: 5, dy: -1, len: 38, hoop: true, bonus: 'right' })
  return p
}
export function buildBlueHour(): Place {
  const p = layBlueHour()
  // The secret lines (found with scripts/secret-scout.ts: scout again if the pieces above change).
  if (!p.secret(4, 6, -1) || !p.secret(10, 12, 1)) throw new Error('Blue Hour: a secret line would climb')
  p.masts()
  const finish = p.end(40)
  frame(p, finish, 'whiteCast', 'iceStrip')
  lamps(p, [0x9ac0ff, 0xffd0a0], 34, 16)
  // Towers of glass, close and tall, their windows just lit; white gates and viaducts between; giants far off.
  p.megastructures(130, ['monolith', 'slab', 'monolith', 'gate', 'slab', 'viaduct', 'drum'], { near: 26, far: 230, seed: 61, low: 14, signs: 0.3 })
  p.megastructures(30, ['monolith', 'slab', 'monolith'], { near: 250, far: 620, seed: 62, low: 40, scale: 2.5 })
  return p.finish(finish)
}

// ---- The Crossing (from 0.84.0): the tenth place, the run's finale, over a city in a thunderstorm at night. Huge:
// a launch, a long slope, then a roof as wide as three ways and a choice: the wall runs on the left, the big jumps
// down the middle, or the climb and the cable on the right; they meet again on one roof. Then a spire up into the
// storm, the longest drop of the run, a line to swing on, a rail and out. `main`: the way the route follows (the
// checks ride all three).
function layCrossing(main = 1) {
  const p = new Path(NEON)
  p.roof({ len: 46, things: ['boost'], walls: 'right', wallH: 34 })
  p.launch(15, { len: 30, things: ['guard'] })
  p.checkpoint('The roof of the storm')
  p.turn(0.5)
  p.roof({ gap: 6, dy: -1, len: 28, hoop: true })
  p.slope(40, 5, { len: 22 })
  // The split: one roof, as wide as three ways.
  p.roof({ gap: 3, len: 20, w: 46 })
  p.checkpoint('The three ways')
  const { low, mid } = p.branch([
    // Left: wall runs, side to side, over the gaps.
    q => { q.roof({ len: 12, w: 10 }); q.wallrun(-1, 14, { len: 28 }); q.wallrun(1, 14, { len: 28 }); q.wallrun(-1, 14, { len: 24 }) },
    // The middle: big jumps, each a little lower.
    q => { q.roof({ gap: 8, dy: -2, len: 16, w: 10 }); q.roof({ gap: 8.5, dy: -2, len: 16, hoop: true }); q.roof({ gap: 9, dy: -2.5, len: 16 }); q.roof({ gap: 8.5, dy: -2, len: 18 }) },
    // Right: up the ledges, and down a cable.
    q => { q.roof({ len: 10, w: 10 }); q.climb([2.2, 2.4, 2.4], { len: 14 }); q.zip(40, 12, { len: 18 }) },
  ], { apart: 16, main })
  // Together again: one wide roof, a little lower than every lane's end.
  p.roof({ gap: 4, dx: mid - p.x, dy: low - 2 - p.y, len: 30, w: 46 })
  p.checkpoint('Together again')
  p.roof({ len: 16, things: ['crates'] })
  p.chain(-1, 3, { then: { len: 26, things: ['boost'] } })
  p.turn(-0.7)
  p.spire(1, 4, { rise: 4.4, then: { len: 28, things: ['guard'] } })
  p.checkpoint('The top of the storm')
  p.skijump(80, 26, 15)
  p.checkpoint('The long drop')
  p.turn(0.2)
  p.swing(24, { len: 26 })
  p.grind(40, 8, { len: 28, things: ['boost'] })
  p.checkpoint('The last hall')
  p.hall(44, { over: 16 })
  p.launch(16, { len: 26, things: ['guard'] })
  p.zip(36, 5, { len: 24 })
  p.roof({ gap: 6, dy: -1, len: 34, hoop: true })
  return p
}
export function buildCrossing(main = 1): Place {
  const p = layCrossing(main)
  p.masts()
  const finish = p.end(40)
  frame(p, finish, 'nightCast', 'neonPink')
  lamps(p, [0xff4aa0, 0x8fe6ff, 0xffb060], 32, 18)
  p.megastructures(150, ['monolith', 'slab', 'gate', 'monolith', 'drum', 'viaduct', 'slab'], { near: 30, far: 260, seed: 91, low: 10, signs: 0.5 })
  p.megastructures(36, ['monolith', 'slab', 'monolith'], { near: 280, far: 680, seed: 92, low: 40, scale: 2.8, signs: 0.3 })
  return p.finish(finish)
}

/** Each place's pieces as laid, before its end and scenery (for the checks and the secret-line scout). */
export const LAYOUTS = { monolith: layMonolith, neon: layNeon, whiteout: layWhiteout, eye: layEye, harbour: layHarbour, deep: layDeep, ember: layEmber, golden: layGolden, bluehour: layBlueHour, crossing: () => layCrossing() }
/** Every place of the run, in order. */
export const BUILDERS = [buildMonolith, buildNeon, buildWhiteout, buildEye, buildHarbour, buildDeep, buildEmber, buildGolden, buildBlueHour, () => buildCrossing()]
