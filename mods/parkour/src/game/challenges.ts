/**
 * Challenges: three a day and one a week, the same for every player (drawn from the UTC day and week, not from
 * the player), each worth points once. Nothing is lost by missing a day: there is no streak, only today's and
 * this week's. The rules are all here and are only rules (`scripts/challenge-checks.ts` checks them); main.ts
 * keeps the book on the player's computer and tells it what happens.
 *
 * A challenge counts one of two kinds of thing: a total the game already keeps (game/stats.ts), as how much it
 * has grown since the day or week began; or something that happens (a place finished without a fall, a surf
 * map ridden), which the game tells the book as it happens.
 *
 * And one more a day, apart from those and optional: something done with friends in a room (`FRIENDS`). It is
 * drawn by itself, so the three are the same three whether or not it is there; it is kept under a key of its
 * own in the book; a day without friends about costs nothing.
 */
/** Totals of game/stats.ts a challenge can count the growth of. */
export const STATS = ['diamonds', 'rifts', 'wallMetres', 'takedowns', 'metres', 'doubleJumps', 'finished'] as const
export type Stat = typeof STATS[number]
/** Things that happen, told to the book: a place finished without a fall, a place finished at silver or better, a surf map ridden, a ring gone through on a surf map; and the fastest you have been (the most, not a count). */
export const EVENTS = ['clean', 'medal', 'surf', 'rings', 'speed'] as const
export type Event = typeof EVENTS[number]
export type Kind = Stat | Event
export type Challenge = { kind: Kind; goal: number; points: number; text: string }

type Row = { kind: Kind; goals: number[]; points: number[]; text: (n: number) => string }
const DAILY: Row[] = [
  { kind: 'diamonds', goals: [60, 100, 150], points: [40, 50, 60], text: n => `Pick up ${n} diamonds` },
  { kind: 'rifts', goals: [3, 5], points: [40, 60], text: n => `Go through ${n} rifts` },
  { kind: 'wallMetres', goals: [150, 300], points: [40, 60], text: n => `Run ${n} m on walls` },
  { kind: 'takedowns', goals: [4, 8], points: [40, 60], text: n => `Take down ${n} guards` },
  { kind: 'metres', goals: [2000, 4000], points: [40, 60], text: n => `Cover ${n / 1000} km` },
  { kind: 'doubleJumps', goals: [20, 40], points: [40, 50], text: n => `Double jump ${n} times` },
  { kind: 'clean', goals: [1, 2], points: [50, 80], text: n => n === 1 ? 'Finish a place without a fall' : `Finish ${n} places without a fall` },
  { kind: 'medal', goals: [1, 2], points: [50, 80], text: n => n === 1 ? 'Finish a place at silver or better' : `Finish ${n} places at silver or better` },
  { kind: 'surf', goals: [1, 2], points: [50, 70], text: n => n === 1 ? 'Ride a surf map to its end' : `Ride ${n} surf maps to their ends` },
  { kind: 'rings', goals: [3, 5], points: [50, 70], text: n => `Go through ${n} rings on the surf maps` },
  { kind: 'speed', goals: [30, 36], points: [40, 70], text: n => `Reach ${n} m/s` },
]
const WEEKLY: Row[] = [
  { kind: 'diamonds', goals: [600], points: [250], text: n => `Pick up ${n} diamonds` },
  { kind: 'finished', goals: [2], points: [250], text: n => `Finish the whole run ${n} times` },
  { kind: 'rifts', goals: [25], points: [250], text: n => `Go through ${n} rifts` },
  { kind: 'surf', goals: [6], points: [250], text: n => `Ride surf maps to their ends ${n} times` },
  { kind: 'clean', goals: [8], points: [250], text: n => `Finish ${n} places without a fall` },
  { kind: 'metres', goals: [15000], points: [250], text: n => `Cover ${n / 1000} km` },
]

/** Things done with friends in a room of two or more: a race finished, a whole round of tag played (not one the host ended early), a race or a whole round won, a race finished on a surf map, a whole round of tag in The Yard. */
export const FRIEND_EVENTS = ['raced', 'tagged', 'won', 'surfraced', 'yard'] as const
export type FriendEvent = typeof FRIEND_EVENTS[number]
export type FriendChallenge = { kind: FriendEvent; goal: 1; points: number; text: string }
/** No more than a day's solo challenge is worth, any of them. */
const FRIENDS: FriendChallenge[] = [
  { kind: 'raced', goal: 1, points: 40, text: 'Finish a race with a friend' },
  { kind: 'tagged', goal: 1, points: 40, text: 'Play a whole round of tag' },
  { kind: 'won', goal: 1, points: 50, text: 'Win a race or a round of tag' },
  { kind: 'surfraced', goal: 1, points: 40, text: 'Finish a race on a surf map' },
  { kind: 'yard', goal: 1, points: 40, text: 'Play a whole round of tag in The Yard' },
]

const DAY = 86400000
/** The UTC day a moment is in (days since 1970), and the week that day is in (weeks begin on Monday). */
export const dayAt = (ms: number) => Math.floor(ms / DAY)
export const weekOf = (day: number) => Math.floor((day + 3) / 7)
/** When the day and the week a moment is in end (ms). */
export const dayEnds = (ms: number) => (dayAt(ms) + 1) * DAY
export const weekEnds = (ms: number) => ((weekOf(dayAt(ms)) + 1) * 7 - 3) * DAY

/** Numbers that look random and are the same for everyone, from a seed. */
function dice(seed: number) {
  let a = (seed * 2654435761) >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const make = (row: Row, r: number): Challenge => { const i = Math.min(row.goals.length - 1, Math.floor(r * row.goals.length)); return { kind: row.kind, goal: row.goals[i], points: row.points[i], text: row.text(row.goals[i]) } }
/** Today's three: three different kinds, the same for everyone. */
export function daily(day: number): Challenge[] {
  const r = dice(day + 1), rows = [...DAILY]
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]] }
  return rows.slice(0, 3).map(row => make(row, r()))
}
/** Today's one for playing with friends: the same for everyone, and drawn apart from the three (which it never changes). */
export function withFriends(day: number): FriendChallenge {
  return FRIENDS[Math.floor(dice(day * 13 + 500009)() * FRIENDS.length)]
}
/** This week's one. */
export function weekly(week: number): Challenge {
  const r = dice(week * 7 + 100003)
  return make(WEEKLY[Math.floor(r() * WEEKLY.length)], r())
}

/** One day's or one week's counting: what the totals were when it began, what has happened in it, which of its challenges are done. */
export type Period = { id: number; base: Partial<Record<Stat, number>>; ev: Partial<Record<Event, number>>; done: number[] }
/** Today's one with friends: what has happened towards it, and whether it is done. */
export type FriendPeriod = { id: number; ev: Partial<Record<FriendEvent, number>>; done: boolean }
/** What is kept: today, this week, today's one with friends, and every point ever earned from challenges (it never shrinks). */
export type Book = { day?: Period; week?: Period; friend?: FriendPeriod; points: number }
export const CHALLENGE_KEY = 'runaway-challenges'
const period = (p: unknown): Period | undefined => {
  const q = p as Period | undefined
  if (!q || typeof q !== 'object' || !Number.isInteger(q.id)) return undefined
  return { id: q.id, base: q.base && typeof q.base === 'object' ? q.base : {}, ev: q.ev && typeof q.ev === 'object' ? q.ev : {}, done: Array.isArray(q.done) ? q.done.filter(n => Number.isInteger(n)) : [] }
}
const friendPeriod = (p: unknown): FriendPeriod | undefined => {
  const q = p as FriendPeriod | undefined
  if (!q || typeof q !== 'object' || !Number.isInteger(q.id)) return undefined
  return { id: q.id, ev: q.ev && typeof q.ev === 'object' ? q.ev : {}, done: q.done === true }
}
export function readBook(text: string | null): Book {
  try { const b = JSON.parse(text ?? '{}') as Book; return b && typeof b === 'object' && !Array.isArray(b) ? { day: period(b.day), week: period(b.week), friend: friendPeriod(b.friend), points: Math.max(0, Math.floor(Number(b.points) || 0)) } : { points: 0 } } catch { return { points: 0 } }
}
const fresh = (id: number, totals: Record<Stat, number>): Period => ({ id, base: Object.fromEntries(STATS.map(s => [s, totals[s] ?? 0])), ev: {}, done: [] })
/** The book at `ms`: a new day (or week) begins a new count from the totals as they are now. True if anything began. */
export function turn(book: Book, ms: number, totals: Record<Stat, number>) {
  const day = dayAt(ms), week = weekOf(day)
  let began = false
  if (book.day?.id !== day) { book.day = fresh(day, totals); began = true }
  if (book.week?.id !== week) { book.week = fresh(week, totals); began = true }
  if (book.friend?.id !== day) { book.friend = { id: day, ev: {}, done: false }; began = true }
  return began
}
/** Something happened (see EVENTS): counted for today and for this week. `speed` is the most it has been. */
export function tell(book: Book, what: Event, by = 1) {
  for (const p of [book.day, book.week]) if (p) p.ev[what] = what === 'speed' ? Math.max(p.ev[what] ?? 0, by) : (p.ev[what] ?? 0) + by
}
/** Something was done with friends (see FRIEND_EVENTS): counted for today's one. */
export function tellFriends(book: Book, what: FriendEvent) { if (book.friend) book.friend.ev[what] = (book.friend.ev[what] ?? 0) + 1 }
/** How far a challenge has got in its period (never more than its goal). */
export function progress(c: Challenge, p: Period | undefined, totals: Record<Stat, number>) {
  if (!p) return 0
  const n = (STATS as readonly string[]).includes(c.kind) ? (totals[c.kind as Stat] ?? 0) - (p.base[c.kind as Stat] ?? 0) : p.ev[c.kind as Event] ?? 0
  return Math.max(0, Math.min(c.goal, n))
}
/** Today's and this week's as they stand. */
export function board(book: Book, totals: Record<Stat, number>) {
  const day = book.day ? daily(book.day.id).map((c, i) => ({ ...c, at: progress(c, book.day, totals), done: book.day!.done.includes(i) })) : []
  const w = book.week ? weekly(book.week.id) : null
  const f = book.friend ? withFriends(book.friend.id) : null
  return { day, week: w ? { ...w, at: progress(w, book.week, totals), done: book.week!.done.includes(0) } : null, friend: f ? { ...f, at: Math.min(1, book.friend!.ev[f.kind] ?? 0), done: book.friend!.done } : null }
}
/** Whatever has just been finished is marked done and its points are the player's: returns those, once each. */
export function settle(book: Book, totals: Record<Stat, number>): (Challenge | FriendChallenge)[] {
  const out: (Challenge | FriendChallenge)[] = []
  if (book.day) daily(book.day.id).forEach((c, i) => { if (!book.day!.done.includes(i) && progress(c, book.day, totals) >= c.goal) { book.day!.done.push(i); book.points += c.points; out.push(c) } })
  if (book.week) { const c = weekly(book.week.id); if (!book.week.done.includes(0) && progress(c, book.week, totals) >= c.goal) { book.week.done.push(0); book.points += c.points; out.push(c) } }
  if (book.friend && !book.friend.done) { const c = withFriends(book.friend.id); if ((book.friend.ev[c.kind] ?? 0) >= 1) { book.friend.done = true; book.points += c.points; out.push(c) } }
  return out
}
