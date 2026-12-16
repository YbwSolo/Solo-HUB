import type { Skin } from '../course/kit'
import { Line, type SurfMap } from './line'

/**
 * The surf maps. Each starts on a deck heading -z, is ramps all the way down, and ends on a deck with the way
 * out on it. They are laid by hand and tried by the checks' rider (scripts/surf-checks.ts), which must get
 * down each of them, and down the rest of each from every ramp.
 */
const GLASS: Skin = { floor: 'blueDeck', panel: 'glassTower', cast: 'whiteCast', run: 'surfBlue', edge: 'iceStrip', lamp: 'lampCold', mark: 'lampWarm', wall: 'glassTower', slit: 'slitWarm', pool: 'poolBlue' }

/** Slipstream: the first one. Long straight ramps, face about, two wide bends, a kicker and a plunge. */
function laySlipstream() {
  const l = new Line(GLASS, 186)
  l.ramp({ len: 70, fall: 9, side: 1, gap: 3, down: 3.6, name: 'The first ramp', go: 12 })
  l.ramp({ len: 80, fall: 11, side: -1, gap: 12, down: 7 })
  l.ramp({ len: 120, fall: 15, side: -1, turn: 0.9, gap: 14, down: 8, name: 'The long left' })
  l.ramp({ len: 120, fall: 15, side: 1, turn: -0.9, gap: 14, down: 8.5, go: 26 })
  l.ramp({ len: 70, fall: 10, side: -1, gap: 14, down: 9, kick: 16, lift: 3, name: 'The kicker', go: 28 })
  l.ramp({ len: 110, fall: 30, side: 1, gap: 24, down: 9, hoop: [0.5, 5.5], name: 'The plunge' })
  l.ramp({ len: 80, fall: 8, side: -1, gap: 16, down: 9, over: -4 })
  l.ramp({ len: 80, fall: 8, side: 1, gap: 16, down: 9, over: 4 })
  return l
}
export function buildSlipstream(): SurfMap {
  const l = laySlipstream()
  const finish = l.land()
  l.towers(90, ['monolith', 'slab', 'monolith', 'gate', 'drum'], { seed: 11 })
  return l.finish(finish)
}

const EMBER: Skin = { floor: 'emberFloor', panel: 'formEmber', cast: 'emberCast', run: 'surfEmber', edge: 'emberStrip', lamp: 'lampSodium', mark: 'lampWarm', wall: 'formEmber', slit: 'slitWarm', pool: 'poolEmber' }
const FROST: Skin = { floor: 'snowDeck', panel: 'formCold', cast: 'coldCast', run: 'surfIce', edge: 'iceStrip', lamp: 'lampCold', mark: 'lampWarm', wall: 'formCold', slit: 'slitCool', pool: 'poolCool' }

/** Afterburn: kickers thrown one to the next through rings, a carousel right round and back, a plunge, a long jump. */
function layAfterburn() {
  const l = new Line(EMBER, 268)
  l.ramp({ len: 60, fall: 10, side: -1, gap: 3, down: 3.6, name: 'Light the fuse', go: 12 })
  l.ramp({ len: 60, fall: 9, side: 1, gap: 12, down: 7, kick: 14, lift: 3.5, go: 28 })
  l.ramp({ len: 60, fall: 9, side: -1, gap: 20, down: 11, hoop: [0.5, 6.6], kick: 14, lift: 3.5, name: 'The stairs', go: 28 })
  l.ramp({ len: 60, fall: 9, side: 1, gap: 20, down: 11, hoop: [0.5, 6.7] })
  l.ramp({ len: 150, fall: 20, side: -1, turn: Math.PI / 2, single: true, gap: 14, down: 8, name: 'The carousel' })
  l.ramp({ len: 260, fall: 34, side: 1, turn: -Math.PI, single: true, gap: 14, down: 8 })
  l.ramp({ len: 150, fall: 20, side: -1, turn: Math.PI / 2, gap: 14, down: 8 })
  l.ramp({ len: 90, fall: 30, side: 1, gap: 16, down: 10, name: 'Burn', go: 26 })
  l.ramp({ len: 80, fall: 12, side: -1, gap: 14, down: 9, kick: 18, lift: 4.5, go: 33 })
  l.ramp({ len: 100, fall: 12, side: 1, gap: 30, down: 18, hoop: [0.5, 11.2], name: 'The long jump' })
  return l
}
export function buildAfterburn(): SurfMap {
  const l = layAfterburn()
  const finish = l.land()
  l.towers(110, ['stack', 'monolith', 'cooling', 'slab', 'stack', 'gate'], { seed: 23 })
  return l.finish(finish)
}

/** Cold Front: steep from the first, a slalom from side to side, a long S between the towers, and the white drop. */
function layColdFront() {
  const l = new Line(FROST, 339)
  l.ramp({ len: 60, fall: 14, side: 1, gap: 3, down: 3.6, name: 'The cornice', go: 12 })
  l.ramp({ len: 100, fall: 30, side: -1, gap: 12, down: 8 })
  l.ramp({ len: 50, fall: 7, side: 1, gap: 16, down: 9, over: 5, name: 'The slalom' })
  l.ramp({ len: 50, fall: 7, side: -1, gap: 16, down: 9, over: -5 })
  l.ramp({ len: 50, fall: 7, side: 1, gap: 16, down: 9, over: 5 })
  l.ramp({ len: 50, fall: 7, side: -1, gap: 16, down: 9, over: -5 })
  l.ramp({ len: 160, fall: 22, side: -1, turn: 1.2, gap: 14, down: 8, name: 'Between the towers' })
  l.ramp({ len: 200, fall: 28, side: 1, turn: -2, gap: 14, down: 8 })
  l.ramp({ len: 120, fall: 16, side: -1, turn: 0.8, gap: 14, down: 8 })
  l.ramp({ len: 70, fall: 8, side: 1, gap: 14, down: 8, kick: 18, lift: 5 })
  l.ramp({ len: 140, fall: 40, side: -1, gap: 30, down: 40, hoop: [0.5, 20.4], name: 'The white drop' })
  l.ramp({ len: 90, fall: 8, side: 1, gap: 18, down: 10 })
  return l
}
export function buildColdFront(): SurfMap {
  const l = layColdFront()
  const finish = l.land()
  l.towers(110, ['monolith', 'drum', 'slab', 'monolith', 'cooling', 'gate'], { seed: 37 })
  return l.finish(finish)
}

const NIGHT: Skin = { floor: 'wetRoof', panel: 'formNight', cast: 'nightCast', run: 'surfNight', edge: 'neonCyan', lamp: 'lampSodium', mark: 'neonPink', wall: 'formNight', slit: 'slitWarm', pool: 'poolDim' }

/**
 * Night Shift: the long one, at night in the rain. Switchbacks (short one-faced ramps with a lip, close together,
 * facing about each time), a long way round to the right, kickers two in a row, round again to the left, a
 * climb that takes your speed away, the steep way down that gives it back, and two rings in the last gap.
 */
function layNightShift() {
  const l = new Line(NIGHT, 302)
  l.ramp({ len: 60, fall: 9, side: -1, gap: 3, down: 3.6, name: 'Clock in', go: 12 })
  l.ramp({ len: 70, fall: 11, side: 1, gap: 12, down: 7 })
  l.ramp({ len: 40, fall: 6, side: -1, single: true, gap: 10, down: 6.5, name: 'The switchbacks' })
  l.ramp({ len: 40, fall: 6, side: 1, single: true, gap: 9, down: 6 })
  l.ramp({ len: 40, fall: 6, side: -1, single: true, gap: 9, down: 6 })
  l.ramp({ len: 40, fall: 6, side: 1, single: true, gap: 9, down: 6 })
  l.ramp({ len: 180, fall: 24, side: 1, turn: -1.3, gap: 14, down: 8, name: 'The long way round' })
  l.ramp({ len: 60, fall: 9, side: -1, gap: 14, down: 8, kick: 14, lift: 3.5, go: 28, name: 'Double time' })
  l.ramp({ len: 50, fall: 7, side: 1, gap: 20, down: 11, hoop: [0.5, 7.2], kick: 14, lift: 3.5, go: 28 })
  l.ramp({ len: 70, fall: 10, side: -1, gap: 20, down: 11, hoop: [0.5, 7.1] })
  l.ramp({ len: 180, fall: 24, side: -1, turn: 1.3, gap: 14, down: 8 })
  l.ramp({ len: 90, fall: -6, side: 1, gap: 14, down: 8, name: 'The climb', go: 26 })
  l.ramp({ len: 120, fall: 38, side: -1, gap: 12, down: 9, name: 'Knock off' })
  l.ramp({ len: 70, fall: 8, side: 1, gap: 16, down: 9, kick: 16, lift: 4, go: 32 })
  l.ramp({ len: 100, fall: 12, side: -1, gap: 30, down: 16, hoops: [[0.3, 6.4], [0.7, 10]] })
  return l
}
export function buildNightShift(): SurfMap {
  const l = layNightShift()
  const finish = l.land()
  l.towers(120, ['monolith', 'slab', 'monolith', 'gate', 'drum', 'viaduct'], { seed: 53 })
  return l.finish(finish)
}

const GOLD: Skin = { floor: 'ruinStone', panel: 'formWarm', cast: 'ruinCast', run: 'surfGold', edge: 'gold', lamp: 'gold', mark: 'gold', wall: 'formWarm', slit: 'slitWarm', pool: 'poolGold' }

/**
 * Updraft: the one that climbs. A plunge and then a ramp that rises and spends what the plunge gave; a long S;
 * three short one-faced ramps in a row, about-face each time; the S again the other way; a plunge and a rise
 * again, a short steep ramp with a kicker on its end that throws you through two rings; and the long fall to
 * the deck.
 */
function layUpdraft() {
  const l = new Line(GOLD, 355)
  l.ramp({ len: 60, fall: 10, side: 1, gap: 3, down: 3.6, name: 'Lift off', go: 12 })
  l.ramp({ len: 110, fall: 32, side: -1, gap: 12, down: 8, name: 'The first plunge', go: 24 })
  l.ramp({ len: 90, fall: -10, side: 1, gap: 14, down: 7, name: 'The updraft', go: 35 })
  l.ramp({ len: 120, fall: 16, side: -1, turn: 1.0, gap: 14, down: 8, name: 'The S' })
  l.ramp({ len: 120, fall: 16, side: 1, turn: -1.0, gap: 14, down: 8 })
  l.ramp({ len: 40, fall: 6, side: -1, single: true, gap: 10, down: 6.5, name: 'Three steps' })
  l.ramp({ len: 40, fall: 6, side: 1, single: true, gap: 9, down: 6 })
  l.ramp({ len: 40, fall: 6, side: -1, single: true, gap: 9, down: 6 })
  l.ramp({ len: 120, fall: 16, side: 1, turn: -1.0, gap: 14, down: 8, name: 'The S again' })
  l.ramp({ len: 120, fall: 16, side: -1, turn: 1.0, gap: 14, down: 8 })
  l.ramp({ len: 100, fall: 30, side: 1, gap: 12, down: 8, name: 'The last plunge' })
  l.ramp({ len: 80, fall: -8, side: -1, gap: 14, down: 7, name: 'Up again', go: 35 })
  l.ramp({ len: 80, fall: 22, side: 1, gap: 14, down: 8, kick: 16, lift: 4, go: 32, name: 'Thrown' })
  l.ramp({ len: 100, fall: 12, side: -1, gap: 30, down: 16, hoops: [[0.3, 6.4], [0.7, 10]] })
  l.ramp({ len: 140, fall: 36, side: 1, gap: 14, down: 8, name: 'The long fall' })
  l.ramp({ len: 80, fall: 8, side: -1, gap: 16, down: 9 })
  return l
}
export function buildUpdraft(): SurfMap {
  const l = layUpdraft()
  const finish = l.land()
  l.towers(110, ['monolith', 'gate', 'slab', 'drum', 'monolith', 'viaduct'], { seed: 71 })
  return l.finish(finish)
}

const DEEP: Skin = { floor: 'blueDeck', panel: 'glassTower', cast: 'coldCast', run: 'surfBlue', edge: 'neonCyan', lamp: 'lampCold', mark: 'neonCyan', wall: 'glassTower', slit: 'slitCool', pool: 'poolCool' }

/**
 * Undertow (from 0.70.0): in the blue fog of the great works. A dive, then the swell: ramps that rise and fall
 * in turn, each rise spending what the fall before gave; a long bend to the left, the pull (two kickers and their
 * rings, close together), a long bend back, and the last dive to the deck.
 */
function layUndertow() {
  const l = new Line(DEEP, 293)
  l.ramp({ len: 60, fall: 10, side: -1, gap: 3, down: 3.6, name: 'Under', go: 12 })
  l.ramp({ len: 110, fall: 30, side: 1, gap: 12, down: 8, name: 'The dive', go: 24 })
  l.ramp({ len: 70, fall: -6, side: -1, gap: 14, down: 7, name: 'The swell', go: 34 })
  l.ramp({ len: 70, fall: 16, side: 1, gap: 12, down: 8 })
  l.ramp({ len: 70, fall: -6, side: -1, gap: 14, down: 7, go: 34 })
  l.ramp({ len: 70, fall: 16, side: 1, gap: 12, down: 8 })
  l.ramp({ len: 160, fall: 22, side: 1, turn: -1.2, gap: 14, down: 8, name: 'The long bend' })
  l.ramp({ len: 60, fall: 9, side: -1, gap: 14, down: 8, kick: 14, lift: 3.5, go: 28, name: 'The pull' })
  l.ramp({ len: 50, fall: 7, side: 1, gap: 20, down: 11, hoop: [0.5, 7.2], kick: 14, lift: 3.5, go: 28 })
  l.ramp({ len: 70, fall: 10, side: -1, gap: 20, down: 11, hoop: [0.5, 7.1] })
  l.ramp({ len: 160, fall: 22, side: -1, turn: 1.2, gap: 14, down: 8, name: 'Back round' })
  l.ramp({ len: 120, fall: 34, side: 1, gap: 12, down: 8, name: 'The last dive' })
  l.ramp({ len: 80, fall: 8, side: -1, gap: 16, down: 9 })
  return l
}
export function buildUndertow(): SurfMap {
  const l = layUndertow()
  const finish = l.land()
  l.towers(110, ['monolith', 'drum', 'slab', 'viaduct', 'gate', 'monolith'], { seed: 89 })
  return l.finish(finish)
}

/** What each map is laid from, before its end and what stands round it (for the checks). */
export const SURF_LAYS = [laySlipstream, layAfterburn, layColdFront, layNightShift, layUpdraft, layUndertow]
/** Every surf map, in order. */
export const SURF_BUILDERS = [buildSlipstream, buildAfterburn, buildColdFront, buildNightShift, buildUpdraft, buildUndertow]
