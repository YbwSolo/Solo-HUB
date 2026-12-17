/**
 * Cases (from 0.76.0): earned by playing, never sold. One to start with and one for every level reached. Opening
 * one gives a thing the player has not earned yet (a camo, a finish, clothes, a sleeve, a trail, an emote, what the
 * runner is made of), theirs for good from then on (game/earned.ts `own`). The rarer the thing, the higher the
 * level it would otherwise take. From 0.78.0 a case may give a boost instead (game/boosts.ts `BOOST_SHARE`), and always
 * does once there is nothing else left in it. From 0.88.0 cases also come from golds, feats, challenges, surfing and
 * tag (`caseSources`), and the butterfly knife is in them alone, Mythic, rarer than anything.
 *
 * Rules alone: scripts/case-checks.ts runs them.
 */
import { held, type Kind, type Progress } from './earn'

export const CASE_KEY = 'runaway-cases'
/** S Hory's own chance in a case (about one in eight) while he is still to win. */
export const SHORY_ODDS = 0.12
/** A thing a case can give: something to earn for good, or a boost (game/boosts.ts), used up when used. */
export type Prize = { kind: Kind | 'boost'; key: string; name: string; level: number; /** Its own chance in every case while it is still to win, before the rest are rolled (S Hory's). */ odds?: number }
export type Book = { opened: number; won: string[] }
export const EMPTY_BOOK: Book = { opened: 0, won: [] }

/**
 * Where a player's cases come from, each with how many it has given: one to start, one for every level, one for
 * every place held at gold or better, one for every three feats, one for every 300 points of challenges, one for
 * every eight surf rides that counted and one for every eight rounds of tag that counted. All from what the game
 * already keeps (game/earn.ts `Progress`), so nothing new can be gamed.
 */
export function caseSources(level: number, p: Progress | null) {
  const n = (v: unknown, per: number) => Math.max(0, Math.floor((Number(v) || 0) / per))
  return [
    { name: 'To start', how: 'One for everyone', count: 1 },
    { name: 'Levels', how: 'One for every level', count: n(level, 1) },
    { name: 'Gold medals', how: 'One for every place at gold or better', count: p ? held(p, 'gold') : 0 },
    { name: 'Feats', how: 'One for every three feats', count: n(new Set(p?.feats ?? []).size, 3) },
    { name: 'Challenges', how: 'One for every 300 challenge points', count: n(p?.challenges, 300) },
    { name: 'Surfing', how: 'One for every eight surf rides', count: n(p?.surf?.rides, 8) },
    { name: 'Tag', how: 'One for every eight rounds of tag', count: n(p?.tag?.rounds, 8) },
  ]
}
/** How many cases a player has earned in all. */
export const casesEarned = (level: number, p: Progress | null = null) => caseSources(level, p).reduce((s, x) => s + x.count, 0)
/** How many are waiting to be opened. */
export const casesLeft = (book: Book, level: number, p: Progress | null = null) => Math.max(0, casesEarned(level, p) - book.opened)

export const RARITY = [
  { key: 'common', name: 'Common', colour: 0x8fe6ff, weight: 60, upTo: 9 },
  { key: 'rare', name: 'Rare', colour: 0x4a7dff, weight: 27, upTo: 16 },
  { key: 'epic', name: 'Epic', colour: 0xb26bff, weight: 10, upTo: 23 },
  { key: 'legendary', name: 'Legendary', colour: 0xffd36a, weight: 3, upTo: 99 },
  // The butterfly knife alone (game/earn.ts CASE_ONLY_LEVEL): about one case in 170 while it is still to win.
  { key: 'mythic', name: 'Mythic', colour: 0xff2a55, weight: 0.6, upTo: Infinity },
] as const
export type Rarity = (typeof RARITY)[number]
export const rarityOf = (level: number): Rarity => RARITY.find(r => level <= r.upTo) ?? RARITY[RARITY.length - 1]

/**
 * What a case gives from `pool` (the things not yet earned): a rarity by its weight among the rarities the pool
 * still holds, then one thing of that rarity. `a`, `b`: two rolls from 0 to 1.
 */
export function pick(pool: Prize[], a: number, b: number): Prize | null {
  const tiers = RARITY.filter(r => pool.some(p => rarityOf(p.level) === r))
  if (!tiers.length) return null
  const total = tiers.reduce((s, r) => s + r.weight, 0)
  let at = Math.min(0.999999, Math.max(0, a)) * total, tier: Rarity = tiers[tiers.length - 1]
  for (const r of tiers) { if (at < r.weight) { tier = r; break } at -= r.weight }
  const some = pool.filter(p => rarityOf(p.level) === tier)
  return some[Math.min(some.length - 1, Math.floor(Math.min(0.999999, Math.max(0, b)) * some.length))]
}

/** The book as kept on this computer, checked. */
export function cleanBook(raw: unknown): Book {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_BOOK, won: [] }
  const o = raw as Record<string, unknown>
  const opened = Math.max(0, Math.min(1000, Math.floor(Number(o.opened) || 0)))
  const won = Array.isArray(o.won) ? o.won.filter((x): x is string => typeof x === 'string' && x.length < 80).slice(-200) : []
  return { opened, won }
}

/** What a case gives: a boost `BOOST_SHARE` of the time (or whenever `things` is empty), else one of `things`. */
export function open(things: Prize[], boosts: Prize[], share: number, a: number, b: number, c: number, d = 1): Prize | null {
  // A thing with odds of its own comes first, that often.
  let at = d
  for (const p of things) { if (p.odds && at < p.odds) return p; at -= p.odds ?? 0 }
  return (things.length && a >= share ? pick(things, b, c) : null) ?? pick(boosts, b, c)
}
