/**
 * Tag: a game in a race's room (game/race.ts). One place, joined end to start (through the rift you are at its
 * beginning again), two minutes. One of you is it: touch someone and they are it. Whoever was it for the least
 * time wins. The rules that are only rules are here (`scripts/tag-checks.ts` checks them); the host keeps the
 * state, and everyone is told it.
 *
 * Times are seconds since GO.
 */
export const TAG = {
  /** How long a round is, unless the host picks another of `ROUNDS`. */
  round: 120,
  /** How near is a touch, as the one who is it sees it; and how near the host must find them, by what it last heard of both (it hears twelve times a second, and they are running). */
  reach: 1.8, claim: 5.5,
  /** After a tag nobody can be tagged for this long (no tagging straight back); and at the start the one who is it stands still this long. */
  grace: 2.5, head: 4,
}
/** The lengths a host may pick for a round (seconds). */
export const ROUNDS = [120, 180, 300]
/** Where tag can be played besides one of the run's places: an arena made for it (world/arena). */
export const ARENAS = ['yard']
/** An arena's key as it may be kept or sent: itself if there is such an arena, or none (one of the run's places). */
export const cleanArena = (key: unknown) => typeof key === 'string' && ARENAS.includes(key) ? key : ''
/** A round's length as it may be kept or sent: one of `ROUNDS`, or the usual. */
export const cleanRound = (seconds: unknown) => ROUNDS.includes(Number(seconds)) ? Number(seconds) : TAG.round
export type Tag = { /** How long this round is. */ round: number; it: number; /** Since when. */ since: number; /** Nobody can be tagged before this. */ safe: number; /** Seconds each has been it, not counting the one who is it now. */ held: Record<number, number>; /** How many tags there have been. */ tags: number }

/** A round begins: one of `ids` is it (`pick`: 0 to 1, a random number). The clock on them starts when they may move. */
export function tagStart(ids: number[], pick: number, round = TAG.round): Tag {
  const sorted = [...ids].sort((a, b) => a - b)
  return { round: cleanRound(round), it: sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(pick * sorted.length)))] ?? 0, since: TAG.head, safe: TAG.head, held: {}, tags: 0 }
}
/** `from` touches `to` at `now`, `dist` metres apart as the host knows them: true if `to` is it now. */
export function tagTouch(s: Tag, from: number, to: number, now: number, dist: number, ids: number[]) {
  if (from !== s.it || to === from || !ids.includes(to) || !ids.includes(from) || now < s.safe || now >= s.round || !(dist <= TAG.claim)) return false
  s.held[from] = (s.held[from] ?? 0) + Math.max(0, now - s.since)
  s.it = to; s.since = now; s.safe = now + TAG.grace; s.tags++
  return true
}
/** `id` left the room; `ids` are still in it. If they were it, one of the others is (`pick`: 0 to 1). True if who is it changed. */
export function tagLeft(s: Tag, id: number, ids: number[], now: number, pick: number) {
  if (s.it !== id || !ids.length) return false
  s.held[id] = (s.held[id] ?? 0) + Math.max(0, now - s.since)
  const sorted = [...ids].sort((a, b) => a - b)
  s.it = sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(pick * sorted.length)))]
  s.since = Math.max(now, TAG.head); s.safe = s.since + TAG.grace
  return true
}
/** How long `id` has been it, at `now`. */
export function tagHeld(s: Tag, id: number, now: number) {
  return (s.held[id] ?? 0) + (s.it === id ? Math.max(0, Math.min(now, s.round) - s.since) : 0)
}
export const tagOver = (now: number, round = TAG.round) => now >= round
/** Everyone in order: the least time as it first (ties by who joined first). */
export function tagResult(s: Tag, ids: number[], now: number) {
  return ids.map(id => ({ id, held: Math.round(tagHeld(s, id, now) * 100) / 100 })).sort((a, b) => a.held - b.held || a.id - b.id)
}

/** What a whole round played is worth, once a (UTC) day (game/earn.ts). */
export const TAG_POINTS = 30
export const TAG_KEY = 'runaway-tag'
export type TagKept = { rounds?: number; day?: string }
export function tagKept(text: string | null): TagKept {
  try { const k = JSON.parse(text ?? '{}') as TagKept; return k && typeof k === 'object' && !Array.isArray(k) ? { rounds: Math.max(0, Math.floor(Number(k.rounds) || 0)), day: typeof k.day === 'string' ? k.day : undefined } : { rounds: 0 } } catch { return { rounds: 0 } }
}
/** A whole round was played on `day` with `players` in it: true if it is the round of the day (and so counted). */
export function tagPlayed(kept: TagKept, day: string, players: number) {
  if (players < 2 || kept.day === day) return false
  kept.day = day; kept.rounds = (kept.rounds ?? 0) + 1
  return true
}
