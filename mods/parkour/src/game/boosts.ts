/**
 * Boosts (from 0.78.0): won from cases, used up one at a time. G injects the one picked (B picks the next): the
 * arms put the syringe to the forearm, and when it goes in the boost begins. A run that has had a boost counts
 * for nothing but itself (no best time, no board), as Jooka's do. In a room everyone may use theirs.
 *
 * `level`: how rare it is, by the same rarity as the things in cases (game/cases.ts `rarityOf`).
 * Rules alone; the game does what each one does (main.ts), and scripts/case-checks.ts runs these.
 */
export const BOOST_KEY = 'runaway-boosts'
export type Boost = { key: string; name: string; line: string; seconds: number; level: number }

export const BOOSTS: Boost[] = [
  { key: 'rush', name: 'Adrenaline', line: 'Faster for 8 seconds', seconds: 8, level: 4 },
  { key: 'double', name: 'Double Diamonds', line: 'Every diamond is worth twice the points for 20 seconds', seconds: 20, level: 5 },
  { key: 'glide', name: 'Glider', line: 'Fall slowly for 12 seconds: drift over the gaps', seconds: 12, level: 7 },
  { key: 'magnet', name: 'Magnet', line: 'Diamonds come to you for 15 seconds', seconds: 15, level: 6 },
  { key: 'feather', name: 'Featherweight', line: 'Higher jumps for 12 seconds', seconds: 12, level: 11 },
  { key: 'airwalk', name: 'Air Walker', line: 'Three more jumps in the air for 12 seconds', seconds: 12, level: 12 },
  { key: 'secondwind', name: 'Second Wind', line: 'Your next fall in 30 seconds puts you back where you stood', seconds: 30, level: 13 },
  { key: 'reaper', name: 'Reaper', line: 'Guards drop as you pass them, for 12 seconds', seconds: 12, level: 19 },
  { key: 'slowmo', name: 'Bullet Time', line: 'Everything at half speed for 6 seconds: time to line up the hard jump', seconds: 6, level: 22 },
  { key: 'blink', name: 'Blink', line: 'Through to twenty metres further along the way, at once', seconds: 0.5, level: 24 },
  { key: 'charge', name: 'Shoulder Charge', line: 'Slide into another runner to knock them flying, for 10 seconds', seconds: 10, level: 21 },
  { key: 'perfect', name: 'Perfect Run', line: 'Top speed for 10 seconds, and no fall costs you anything', seconds: 10, level: 27 },
  // 0.91.0 (Shay, 18 December 2026: more boosts in the cases)
  { key: 'dash', name: 'Dash', line: 'A burst forward the moment it goes in', seconds: 0.5, level: 6 },
  { key: 'triple', name: 'Triple Diamonds', line: 'Every diamond is worth three times the points for 15 seconds', seconds: 15, level: 9 },
  { key: 'rocket', name: 'Rocket Jump', line: 'Your next jump in 15 seconds goes sky high', seconds: 15, level: 10 },
  { key: 'moon', name: 'Moon Gravity', line: 'Half the pull of the ground for 10 seconds: long, floaty jumps', seconds: 10, level: 15 },
  { key: 'flow', name: 'Flow State', line: 'Your speed never bleeds away for 15 seconds', seconds: 15, level: 17 },
  { key: 'storm', name: 'Diamond Storm', line: 'Diamonds fly to you from far off and count twice, for 12 seconds', seconds: 12, level: 23 },
]
export const boostOf = (key: unknown) => BOOSTS.find(b => b.key === key) ?? null

export type BoostBook = Record<string, number>
/** The book as kept on this computer, checked: a count for each boost known, nothing else. */
export function cleanBoosts(raw: unknown): BoostBook {
  const out: BoostBook = {}
  if (!raw || typeof raw !== 'object') return out
  for (const b of BOOSTS) { const n = Math.floor(Number((raw as Record<string, unknown>)[b.key]) || 0); if (n > 0) out[b.key] = Math.min(99, n) }
  return out
}
/** The boosts held, in the list's order. */
export const held = (book: BoostBook) => BOOSTS.filter(b => (book[b.key] ?? 0) > 0)
/** The one after `key` among those held (B), or the first. */
export function nextBoost(book: BoostBook, key: string) {
  const h = held(book); if (!h.length) return ''
  const i = h.findIndex(b => b.key === key)
  return h[(i + 1) % h.length].key
}
/** A case gives a boost this often (out of 1), or always once there is nothing else left in it. */
export const BOOST_SHARE = 0.4
