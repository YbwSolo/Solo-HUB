/**
 * Titles: a line under a player's name that the others see (in a race's or a tag's room, over their runner,
 * and by their own level on the front page). Each is earned by something the game already knows the player has
 * done; none can be bought, and a player wears one of those they hold, or none. The rules are all here
 * (`scripts/title-checks.ts` checks them). A title travels between players as its key, never as words.
 */
import { JOOKA, held, levelOf, points, type Progress } from './earn'
import { surfMedals } from './surf'
import { MEDALS } from './medals'

export type Title = { key: string; name: string; /** What it takes, as the page says it. */ how: string; has: (p: Progress) => boolean }
const level = (p: Progress) => levelOf(points(p))
const surfAt = (p: Progress, key: 'gold' | 'bronze') => surfMedals(p.surf?.legs ?? []).filter(m => m && MEDALS.indexOf(m) <= MEDALS.findIndex(q => q.key === key)).length
export const TITLES: Title[] = [
  { key: 'newblood', name: 'New Blood', how: 'Reach level 1', has: p => level(p) >= 1 },
  { key: 'roofrat', name: 'Roof Rat', how: 'Reach level 5', has: p => level(p) >= 5 },
  { key: 'skyline', name: 'Skyline Regular', how: 'Reach level 10', has: p => level(p) >= 10 },
  { key: 'highwire', name: 'High Wire', how: 'Reach level 20', has: p => level(p) >= 20 },
  { key: 'apex', name: 'Apex', how: 'Reach level 30', has: p => level(p) >= 30 },
  { key: 'finisher', name: 'Finisher', how: 'Finish the whole run', has: p => p.finished >= 1 },
  { key: 'ninelives', name: 'Nine Lives', how: 'Finish the whole run 10 times', has: p => p.finished >= 10 },
  { key: 'magpie', name: 'Magpie', how: 'Pick up 2,000 diamonds', has: p => p.diamonds >= 2000 },
  { key: 'gilded', name: 'Gilded', how: 'Gold or better on 3 places', has: p => held(p, 'gold') >= 3 },
  { key: 'goldrun', name: 'All That Glitters', how: 'Gold or better on all nine places', has: p => held(p, 'gold') >= JOOKA.golds! },
  { key: 'cut', name: 'Cut Diamond', how: 'A diamond medal on a place', has: p => held(p, 'diamond') >= 1 },
  // (Five, not "every": it was every map when there were five, and a sixth map must not take it from anyone who held it. A count, so a new map never does.)
  { key: 'ramprider', name: 'Ramp Rider', how: 'A medal on five surf maps', has: p => surfAt(p, 'bronze') >= 5 },
  { key: 'slipstreamer', name: 'Slipstreamer', how: 'Gold or better on a surf map', has: p => surfAt(p, 'gold') >= 1 },
  { key: 'frontrunner', name: 'Front Runner', how: 'Win 3 races or rounds of tag', has: p => p.wins >= 3 },
  { key: 'untouchable', name: 'Untouchable', how: 'Play tag on 3 different days', has: p => (p.tag?.rounds ?? 0) >= 3 },
  { key: 'clockwork', name: 'Clockwork', how: 'Earn 1,000 points from challenges', has: p => (p.challenges ?? 0) >= 1000 },
  // From 0.71.0: more to earn, each a count of something the game already keeps.
  { key: 'waverider', name: 'Wave Rider', how: 'A medal on six surf maps', has: p => surfAt(p, 'bronze') >= 6 },
  { key: 'surfroyal', name: 'Crest', how: 'Gold or better on four surf maps', has: p => surfAt(p, 'gold') >= 4 },
  { key: 'marathon', name: 'Marathon', how: 'Finish the whole run 25 times', has: p => p.finished >= 25 },
  { key: 'treasure', name: 'Treasure Hunter', how: 'Pick up 10,000 diamonds', has: p => p.diamonds >= 10000 },
  { key: 'longhaul', name: 'Long Haul', how: 'Cover 100 km', has: p => p.metres >= 100000 },
  { key: 'riftwalker', name: 'Rift Walker', how: 'Go through 500 rifts', has: p => p.rifts >= 500 },
  { key: 'guardbreaker', name: 'Guard Breaker', how: 'Take down 250 guards', has: p => p.takedowns >= 250 },
  { key: 'partystarter', name: 'Party Starter', how: 'Win 10 races or rounds of tag', has: p => p.wins >= 10 },
  { key: 'crowsfriend', name: "Crow's Friend", how: 'Earn Jooka', has: p => level(p) >= JOOKA.level && held(p, 'gold') >= (JOOKA.golds ?? 0) },
]
const BY = new Map(TITLES.map(t => [t.key, t]))
/** A title's key as it may be kept or sent: itself if there is such a title, or none. */
export const cleanTitle = (key: unknown) => typeof key === 'string' && BY.has(key) ? key : ''
/** What a title says ('' for none or an unknown one). */
export const titleName = (key: string) => BY.get(key)?.name ?? ''
export const holds = (key: string, p: Progress) => BY.get(key)?.has(p) === true
/** The title a player wears: the one they chose, if they hold it; otherwise none. */
export const worn = (chosen: unknown, p: Progress) => { const key = cleanTitle(chosen); return key && holds(key, p) ? key : '' }
