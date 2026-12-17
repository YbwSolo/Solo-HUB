// The career's rules, alone: no three, no page. scripts/rules-checks.ts holds them to what they promise.
import { DESIGNS, type Design } from './designs'

export type Machine = { id: string; name: string; price: number; steady: number; load: number; pull: number; note: string }
// steady: how much the hand is smoothed (0..1). load: how much ink a dip carries (metres of line). pull: how hard the needle is drawn to the stencil.
export const MACHINES: Machine[] = [
  { id: 'starter', name: 'Starter coil', price: 0, steady: 0.35, load: 1.6, pull: 0.35, note: 'Loud, a bit heavy. It works.' },
  { id: 'rotary', name: 'Rotary pen', price: 650, steady: 0.55, load: 2.4, pull: 0.5, note: 'Quieter, lighter, steadier lines.' },
  { id: 'wireless', name: 'Wireless pen', price: 1800, steady: 0.7, load: 3.4, pull: 0.6, note: 'No cord to fight. Holds more ink.' },
  { id: 'signature', name: 'Signature machine', price: 4800, steady: 0.82, load: 4.6, pull: 0.7, note: 'Hand-built. Lines like glass.' },
]

export type Upgrade = { id: string; name: string; price: number; level: number; rep: number; note: string }
export const UPGRADES: Upgrade[] = [
  { id: 'lamp', name: 'Daylight lamp', price: 220, level: 1, rep: 1, note: 'You see the stencil better: missed lines glow brighter.' },
  { id: 'chair', name: 'Hydraulic client chair', price: 900, level: 2, rep: 2, note: 'Clients sit happier and tip a little more.' },
  { id: 'autoclave', name: 'Autoclave', price: 1400, level: 3, rep: 2, note: 'Cleaning down takes half the time.' },
  { id: 'speakers', name: 'Shop speakers', price: 500, level: 2, rep: 1, note: 'Music in the shop. Clients wait longer.' },
  { id: 'plants', name: 'More plants', price: 300, level: 1, rep: 1, note: 'It feels nicer in here.' },
  { id: 'booth2', name: 'Second booth', price: 6000, level: 5, rep: 4, note: 'Open the unit next door: bigger pieces walk in.' },
  { id: 'neon', name: 'Neon sign', price: 1200, level: 4, rep: 3, note: 'People find you. More walk-ins.' },
]

export type Hygiene = { gloves: boolean; wrapped: boolean; newNeedle: boolean; skinCleaned: boolean; stationWiped: boolean }
export const CLEAN: Hygiene = { gloves: true, wrapped: true, newNeedle: true, skinCleaned: true, stationWiped: true }

// How a finished piece scores, each part 0..1.
// lines: share of the stencil covered by your line. wander: share of your line that strayed off it. fill: share of each fill shaded. bleed: shading outside the fills.
export type Work = { lines: number; wander: number; fill: number; bleed: number; minutes: number }

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

// A gentle score: nobody fails. Lines and fill matter most; a wobble costs little.
export function quality(w: Work): number {
  const line = clamp(w.lines) * (1 - 0.5 * clamp(w.wander))
  const fill = clamp(w.fill) * (1 - 0.5 * clamp(w.bleed))
  return clamp(0.55 * line + 0.45 * fill)
}

export function stars(q: number): number {
  return q >= 0.92 ? 5 : q >= 0.8 ? 4 : q >= 0.62 ? 3 : q >= 0.4 ? 2 : 1
}

export function hygieneScore(h: Hygiene): number {
  const parts = [h.gloves, h.wrapped, h.newNeedle, h.skinCleaned, h.stationWiped]
  return parts.filter(Boolean).length / parts.length
}

// The tip: a share of the price that grows with quality, care and the chair; never negative.
export function tip(price: number, q: number, h: Hygiene, chair: boolean): number {
  const share = Math.max(0, (q - 0.45) * 0.5) + (hygieneScore(h) === 1 ? 0.05 : 0) + (chair ? 0.03 : 0)
  return Math.round(price * share)
}

// Reputation moves with each piece: good work and clean hands build it slowly.
export function repChange(q: number, h: Hygiene): number {
  const s = stars(q)
  return (s - 3) * 2 + (hygieneScore(h) === 1 ? 1 : -2)
}

export function levelOf(rep: number): number {
  // 0, 10, 25, 45, 70, 100, 140, ... reputation for levels 1, 2, 3, ...
  let lvl = 1, need = 10, step = 15
  while (rep >= need) { lvl++; need += step; step += 5 }
  return lvl
}

export function designsFor(level: number): Design[] {
  return DESIGNS.filter(d => d.level <= level)
}

// --- Blood-borne illness ---
// About one client in twelve carries something you cannot see. Only a used needle or a dirty station passes it on.
export const CARRIER_CHANCE = 1 / 12

export type Risk = { reusedNeedle: boolean; dirtyStation: boolean; lastClientCarrier: boolean }
export function infects(r: Risk, roll: number): boolean {
  if (!r.lastClientCarrier) return false
  const p = (r.reusedNeedle ? 0.6 : 0) + (r.dirtyStation ? 0.15 : 0)
  return roll < p
}

// A client who caught it sues some days later.
export const SUIT_DELAY_DAYS = 3
export function suitCost(level: number): number {
  return 1500 + level * 750
}

export type Suit = { client: string; dueDay: number; cost: number }

// --- A day ---
export const DAY_START = 10 * 60, DAY_END = 19 * 60
export function clientsPerDay(level: number, neon: boolean): number {
  return Math.min(6, 2 + Math.floor(level / 2) + (neon ? 1 : 0))
}

export function price(d: Design, level: number): number {
  return Math.round(d.pay * (1 + 0.08 * (level - 1)))
}
