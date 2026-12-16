import type { Tape } from '../look/ghost'

/**
 * The ghost of your best run on a map of your own (from 0.64.0): the tape of the run that set the best time,
 * kept on your computer beside the map under `runaway-edit-ghost-<id>`, with the fingerprint of the map as it
 * was (`printOf` in game/mytimes.ts). A changed map has no ghost until a new best is set on it, as its times
 * start fresh. Rules alone: what is kept is read back only if it is a tape and nothing more.
 */
export const ghostKey = (id: string) => `runaway-edit-ghost-${id}`
/** The most a kept ghost may be (characters): about ten minutes of running. */
export const GHOST_MOST = 200000
/** The layout number a ghost of one's own map is written with (the map's own fingerprint is what counts). */
export const OWN_LAYOUT = 1

export function writeGhost(tape: Tape, print: string): string | null {
  const text = JSON.stringify({ print, tape: { layout: OWN_LAYOUT, time: tape.time, places: tape.places.map(p => p ?? []), n: tape.n ?? 4 } })
  return text.length <= GHOST_MOST ? text : null
}
/** A kept ghost, if it is one, of this map as it is now. */
export function readGhost(text: string | null, print: string): Tape | null {
  if (!text || text.length > GHOST_MOST) return null
  let o: unknown
  try { o = JSON.parse(text) } catch { return null }
  const g = o as { print?: unknown; tape?: { time?: unknown; places?: unknown; n?: unknown } }
  if (!g || typeof g !== 'object' || g.print !== print || !g.tape || typeof g.tape !== 'object') return null
  const { time, places, n } = g.tape
  if (typeof time !== 'number' || !Number.isFinite(time) || time <= 0 || !Array.isArray(places) || places.length > 64 || (n !== 4 && n !== 5)) return null
  const clean: number[][] = []
  for (const p of places) {
    if (p === null) { clean.push([]); continue }
    if (!Array.isArray(p) || p.length % n !== 0 || !p.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6)) return null
    clean.push(p as number[])
  }
  return { layout: OWN_LAYOUT, time, places: clean, n }
}
