import { isOwnId, type Edit } from './edit'

/**
 * Times on one's own maps (from 0.56.0): the best time on each map of one's own, kept on this computer under
 * `TIMES_KEY` (a `runaway-edit` key: the editor's page writes nothing else). A time stands for the map as it was
 * when it was run: each is kept with a fingerprint of what the map is made of (`printOf`), and a map changed
 * since starts fresh. Its name and its sky are not in the fingerprint: they change nothing about running it.
 *
 * A map's time only counts when it has a start and a finish (`countable`). Nothing here goes on a board, to the
 * challenges or to the player's totals.
 */
export const TIMES_KEY = 'runaway-edit-times'
/** How many maps' times are kept (as many as there can be maps of one's own, and room to spare). */
export const TIMES_MOST = 100
/** A time is between these (seconds): anything else is no time. */
export const TIME_LEAST = 0.5, TIME_MOST = 36_000
export type MyTime = { t: number; f: string; at: number }
export type Times = Record<string, MyTime>
const PRINT = /^[0-9a-z]{1,8}:[0-9a-z]{1,8}$/

/** What a map is made of, as a short fingerprint: what is on it and how far it lets you fall. */
export function printOf(edit: Pick<Edit, 'added' | 'drop' | 'all'>) {
  // (Every diamond needed is a different race: written only when set, so a map without it keeps its fingerprint.)
  const s = JSON.stringify(edit.all ? [edit.added, edit.drop ?? 0, 1] : [edit.added, edit.drop ?? 0])
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return `${s.length.toString(36)}:${(h >>> 0).toString(36)}`
}
/** Does a time on this map count: has it a start and a finish? */
export const countable = (edit: Pick<Edit, 'added'>) => edit.added.some(a => a.kind === 'start') && edit.added.some(a => a.kind === 'finish')

/** Times from anywhere (the computer's storage, a file): only what each should be, for maps of one's own. */
export function cleanTimes(x: unknown): Times {
  const out: Times = {}
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out
  let n = 0
  for (const [id, v] of Object.entries(x as Record<string, unknown>)) {
    if (n >= TIMES_MOST) break
    if (!isOwnId(id) || !v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>, t = Number(o.t), at = Number(o.at)
    if (!Number.isFinite(t) || t < TIME_LEAST || t > TIME_MOST || typeof o.f !== 'string' || !PRINT.test(o.f)) continue
    out[id] = { t: Math.round(t * 1000) / 1000, f: o.f, at: Number.isFinite(at) && at > 0 ? Math.round(at) : 0 }
    n++
  }
  return out
}
export function readTimes(text: string | null): Times {
  try { return text ? cleanTimes(JSON.parse(text)) : {} } catch { return {} }
}
/** The best time on a map as it now is: null if there is none (or it was on the map before it changed). */
export function bestOn(times: Times, id: string, print: string) {
  const got = times[id]
  return got && got.f === print ? got.t : null
}
/**
 * A run of a map finished in `t` seconds: the times after it, whether it is the best, and the best before it.
 * A time on the map before it changed is forgotten.
 */
export function record(times: Times, id: string, print: string, t: number, now = Date.now()): { times: Times; best: boolean; was: number | null } {
  const was = bestOn(times, id, print)
  if (!isOwnId(id) || !(t >= TIME_LEAST && t <= TIME_MOST)) return { times, best: false, was }
  if (was !== null && was <= t) return { times, best: false, was }
  const next = cleanTimes({ ...times, [id]: { t, f: print, at: now } })
  // (Kept even when there are already as many maps as are kept: the oldest goes.)
  if (!next[id]) { const keep = Object.entries(times).sort((a, b) => b[1].at - a[1].at).slice(0, TIMES_MOST - 1); return { times: { ...Object.fromEntries(keep), [id]: { t: Math.round(t * 1000) / 1000, f: print, at: now } }, best: true, was } }
  return { times: next, best: true, was }
}
