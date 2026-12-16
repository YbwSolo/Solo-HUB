/**
 * Surf: the other way to play. Maps that are nothing but ramps (world/surf), each ridden on its own against the
 * clock from its first ramp to its way out. The rules that are only rules are here (`scripts/earn-checks.ts`
 * and `scripts/surf-checks.ts` check them): the maps' names and looks, their pars, what is kept of a player's
 * rides, and what a ride is worth.
 */
import { PLACES, type Place } from '../look/worlds'
import { medalFor } from './medals'

/**
 * The maps as they are laid now: a best time from an older layout is not one to race, and has no board. A new
 * map added at the end leaves the others' ramps as they were, so it does not change this.
 */
export const SURF_LAYOUT = 1
const look = (key: string) => { const p = PLACES.find(q => q.key === key)!; return { start: p.start, end: p.end } }
/** Each map: its own sky and weather (a place's, from look/worlds.ts) and the colour of its way out. */
export const SURF_MAPS: Place[] = [
  { key: 'slipstream', name: 'Slipstream', weather: 'Dusk, still air', rift: 0x7aa8ff, ...look('bluehour') },
  { key: 'afterburn', name: 'Afterburn', weather: 'Ash on a hot wind', rift: 0xff7a3a, ...look('ember') },
  { key: 'coldfront', name: 'Cold Front', weather: 'Snow coming in', rift: 0xbfe6ff, ...look('whiteout') },
  { key: 'nightshift', name: 'Night Shift', weather: 'Night, heavy rain', rift: 0xff5ac8, ...look('neon') },
  { key: 'updraft', name: 'Updraft', weather: 'Warm air at sundown', rift: 0xffb84a, ...look('golden') },
  { key: 'undertow', name: 'Undertow', weather: 'Blue fog, still air', rift: 0x6fc8ff, ...look('deep') },
]
/**
 * Each map's par. The checks' rider (a clean line through every ring, never a fall) is the diamond time, so the
 * par is its time over the diamond's share: gold is a clean ride, diamond is riding it like the machine.
 */
export const SURF_PAR = [39.5, 53, 53, 60, 69.5, 57]
/** What the first finished ride of a (UTC) day on a map is worth. */
export const RIDE_POINTS = 40

/** What is kept of a player's surfing: the best time on each map, the day each was last ridden for points, and how many such rides there have been. */
export type SurfKept = { layout?: number; legs?: (number | null)[]; days?: (string | null)[]; rides?: number; gems?: (number | null)[] }
export const SURF_KEY = 'runaway-surf'
export function surfKept(text: string | null): SurfKept {
  try {
    const k = JSON.parse(text ?? '{}') as SurfKept
    if (!k || typeof k !== 'object') return { layout: SURF_LAYOUT }
    // (A new layout: the times go, the rides made stay.)
    if (k.layout !== SURF_LAYOUT) return { layout: SURF_LAYOUT, rides: Number.isFinite(k.rides) ? k.rides : 0, days: Array.isArray(k.days) ? k.days : [] }
    return k
  } catch { return { layout: SURF_LAYOUT } }
}
/** The day, as rides are counted by it (UTC, the same for every player). */
export const dayOf = (at: Date) => at.toISOString().slice(0, 10)
/**
 * A map finished on `day` in `time`: the best time is kept, and the first finish of the day on that map counts
 * as a ride (worth points). Returns what changed.
 */
export function rode(kept: SurfKept, map: number, time: number, day: string) {
  kept.legs ??= []; kept.days ??= []
  const was = kept.legs[map] ?? undefined, record = was === undefined || time < was, counts = kept.days[map] !== day
  if (record) kept.legs[map] = time
  if (counts) { kept.days[map] = day; kept.rides = (kept.rides ?? 0) + 1 }
  return { record, counts, was }
}
/** What goes into a player's points from surfing (game/earn.ts). */
export const surfProgress = (kept: SurfKept) => ({ legs: SURF_PAR.map((_p, i) => kept.legs?.[i] ?? undefined), rides: Math.max(0, Math.floor(kept.rides ?? 0)) })
export const surfMedals = (legs: (number | null | undefined)[]) => SURF_PAR.map((par, i) => medalFor(legs[i] ?? undefined, par))
