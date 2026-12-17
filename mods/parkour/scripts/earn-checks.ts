// The earning rules: points, levels, what is free and what the rarest thing takes. Run: npm test.
import assert from 'node:assert/strict'
import { FEATS, JOOKA, LEVELS, NOTHING, earned, featId, featsOf, held, ledger, levelOf, need, points, pointsFor, standing, wants, type Progress } from '../src/game/earn'
import { MEDALS, PAR } from '../src/game/medals'
import { RIDE_POINTS, SURF_LAYOUT, SURF_PAR, dayOf, rode, surfKept, surfProgress, type SurfKept } from '../src/game/surf'
import clothes from '../src/look/clothes.json' with { type: 'json' }
import { DEFAULT_WEAR } from '../src/look/clothes'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }

// A new player: nothing done, level 0, and the starter set is theirs.
check(points(NOTHING) === 0 && standing(NOTHING).level === 0, 'nothing done is level 0')
for (const [slot, key] of Object.entries(DEFAULT_WEAR)) if (key) check(need('wear', `${slot}-${key}`) === null, `the first outfit's ${slot} is free`)
for (const [slot, list] of Object.entries(clothes as Record<string, { key: string }[]>)) {
  const free = list.filter(p => !need('wear', `${slot}-${p.key}`)).length
  check(free >= 1 || slot === 'neck' || slot === 'socks' || slot === 'mask' || slot === 'wrist', `something to wear in ${slot} from the start (${free} free of ${list.length})`)
  for (const p of list) { const n = need('wear', `${slot}-${p.key}`); check(!n || (n.level >= 1 && n.level <= LEVELS), `${slot}-${p.key} can be reached`) }
}
check(need('camo', '') === null && need('camo', 'steel')?.caseOnly === true && need('camo', 'x', 0)?.caseOnly === true && need('camo', 'x', 108)?.caseOnly === true, 'Factory red is everybody\'s; every other camo only from a case')
check(!earned(need('camo', 'x', 3), { ...NOTHING, legs: [], diamonds: 1e6 }) && earned(need('camo', 'x', 3), NOTHING, true), 'a camo is never had by levels, only when owned')
check(need('knife', 'tactical') === null && need('knife', 'butterfly')?.caseOnly === true && !earned(need('knife', 'butterfly'), { ...NOTHING, legs: [], challenges: 1e9, diamonds: 1e6, finished: 1e5 }) && earned(need('knife', 'butterfly'), NOTHING, true), 'the tactical is everybody\'s; the butterfly only from a case, never by a level')
check(need('style', 'light') === null && need('trail', 'ribbon') === null && need('trail', 'off') === null && need('finish', 'factory') === null, 'a plain runner and a plain knife are free')
// The finishes lit from inside (0.40.0) are all earned, each at its own level, the last near the top.
{
  const lit = ['voltage', 'magma', 'phantom', 'royal', 'solar', 'void'].map(k => need('finish', k)?.level ?? 0)
  check(lit.every((l, i) => l > 0 && l <= LEVELS && (i === 0 || l > lit[i - 1])) && lit[5] >= LEVELS - 2, `the lit finishes are earned in turn (levels ${lit.join(', ')})`)
}

// Levels: each takes more than the last, and the top one is a long way off but not out of reach.
for (let n = 1; n <= LEVELS; n++) check(pointsFor(n) > pointsFor(n - 1) && levelOf(pointsFor(n)) === n && levelOf(pointsFor(n) - 1) === n - 1, `level ${n} starts at ${pointsFor(n)} points`)
check(levelOf(10 ** 9) === LEVELS, 'and there is a top level')
// One clean run of the nine places: about 200 diamonds, eight rifts, three and a half kilometres.
const run: Progress = { ...NOTHING, diamonds: 200, rifts: 8, finished: 1, metres: 3500 }
const first = points(run)
check(first > 600 && first < 1000 && standing(run).level >= 2 && standing(run).level <= 4, `a first run is worth ${first} points (level ${standing(run).level})`)
const many = (n: number): Progress => ({ ...NOTHING, diamonds: 200 * n, rifts: 8 * n, finished: n, metres: 3500 * n })
check(standing(many(10)).level >= 9 && standing(many(10)).level <= 13, `ten runs is level ${standing(many(10)).level}`)
check(standing(many(70)).level >= 28, `seventy runs is level ${standing(many(70)).level}: the top is some hours of play`)

// Medals count, and what was done before earning existed counts as much as what is done after.
const gold: Progress = { ...many(3), legs: PAR.map(p => p * 1.0) }
check(held(gold, 'gold') === PAR.length && held(gold, 'diamond') === 0 && points(gold) > points(many(3)) + 2000, 'gold on every place is worth a lot of points')
const some: Progress = { ...many(3), legs: PAR.map((p, i) => i < 4 ? p : p * 1.5) }
check(held(some, 'gold') === 4 && held(some, 'bronze') === PAR.length, 'four golds, bronze or better everywhere')

// Jooka: the rarest. Level and gold everywhere, both; or his already.
check(need('runner', 'jooka') === JOOKA && JOOKA.golds === 9 && PAR.length >= 9, 'Jooka needs gold on nine places (the nine there were before The Crossing)')
check(!earned(JOOKA, many(70)), 'level alone does not earn him')
check(!earned(JOOKA, gold), `gold everywhere at level ${standing(gold).level} does not earn him yet`)
const both: Progress = { ...many(40), legs: PAR.map(p => p * 1.02) }
check(standing(both).level >= JOOKA.level && earned(JOOKA, both), 'level 20 and gold everywhere does')
check(earned(JOOKA, NOTHING, true), 'and what is already yours stays yours')
check(wants(JOOKA, some) === 'Level 20 and gold on nine places (4 of 9)' && wants(need('wear', 'top-puffer')!, NOTHING) === 'Level 19', 'what is still to do is said plainly')
check(earned(need('wear', 'top-settop'), run) && !earned(need('wear', 'top-puffer'), run), 'a first run opens the first things and not the last')

// Feats: each is worth its points once, and only a real one counts.
check(featsOf({ falls: 0, got: 30, diamonds: 30, downs: 2, guards: 2 }).join() === 'clean,all,guards', 'a perfect go at a place is all three feats')
check(featsOf({ falls: 1, got: 29, diamonds: 30, downs: 0, guards: 0 }).length === 0, 'a fall, a diamond missed and no guards to take down is none')
check(featsOf({ falls: 0, got: 0, diamonds: 0, downs: 0, guards: 0 }).join() === 'clean', 'a place with no guards has no guards feat')
const feats: Progress = { ...run, feats: [featId('clean', 0), featId('clean', 0), featId('all', 3), 'clean-99', 'nonsense-1', featId('guards', 8)] }
check(points(feats) === points(run) + 100 + 150 + 100, 'feats add their points once each, and made-up ones add none')
check(FEATS.every(f => f.points >= 50 && f.points <= 200), 'a feat is worth less than a gold medal')
check(Math.floor(ledger(feats).reduce((sum, row) => sum + row[2], 0)) === points(feats) && ledger(NOTHING).every(row => row[2] === 0), 'the ledger adds up to the points')

// Surfing (game/surf.ts): a medal on each map by its best time, and the first finished ride of a day on each.
{
  const kept: SurfKept = { layout: SURF_LAYOUT }
  const first = rode(kept, 0, SURF_PAR[0] * 1.5, '2026-12-14')
  check(first.record && first.counts && kept.rides === 1 && kept.legs![0] === SURF_PAR[0] * 1.5, 'the first ride of a map is its best and counts')
  const again = rode(kept, 0, SURF_PAR[0] * 1.0, '2026-12-14')
  check(again.record && !again.counts && again.was === SURF_PAR[0] * 1.5 && kept.rides === 1 && kept.legs![0] === SURF_PAR[0], 'a quicker one the same day is the new best but not another ride')
  const slow = rode(kept, 0, SURF_PAR[0] * 2, '2026-12-15')
  check(!slow.record && slow.counts && kept.rides === 2 && kept.legs![0] === SURF_PAR[0], 'the next day a ride counts again, and a slower time changes nothing')
  check(rode(kept, 1, SURF_PAR[1] * 3, '2026-12-15').counts && kept.rides === 3, 'each map has its own ride of the day')
  check(dayOf(new Date('2026-12-14T23:59:59Z')) === '2026-12-14' && dayOf(new Date('2026-12-15T00:00:01Z')) === '2026-12-15', 'the day turns at midnight UTC, for everyone')
  const p = surfProgress(kept)
  check(p.rides === 3 && p.legs.length === SURF_PAR.length && p.legs[0] === SURF_PAR[0] && p.legs[2] === undefined, 'what counts for points is the rides and each map\'s best')
  const withSurf: Progress = { ...NOTHING, surf: p }
  // (Par itself is gold, not diamond; three times par is no medal.)
  check(points(withSurf) === 3 * RIDE_POINTS + 320, `three rides and one gold are ${3 * RIDE_POINTS + 320} points`)
  check(points({ ...NOTHING, surf: { legs: SURF_PAR.map(par => par * MEDALS[0].factor), rides: 0 } }) === 600 * SURF_PAR.length, 'a diamond on every surf map is worth what one is on a place')
  check(Math.floor(ledger(withSurf).reduce((sum, row) => sum + row[2], 0)) === points(withSurf), 'and the ledger still adds up')
  check(held(withSurf, 'gold') === 0, 'a surf medal is not a medal on a place (Jooka still takes gold on the nine)')
  // What is kept: read back as it was; an older layout keeps the rides made and drops the times.
  check(surfKept(JSON.stringify(kept)).legs![0] === SURF_PAR[0] && surfKept(JSON.stringify(kept)).rides === 3, 'what is kept reads back')
  const old = surfKept(JSON.stringify({ ...kept, layout: SURF_LAYOUT - 1 }))
  check(old.layout === SURF_LAYOUT && old.rides === 3 && !old.legs, 'a new layout of the maps keeps the rides made and forgets the times')
  check(surfKept(null).layout === SURF_LAYOUT && surfKept('not json').layout === SURF_LAYOUT && surfProgress(surfKept('[]')).rides === 0, 'nothing kept, or rubbish, is nothing done')
  check(RIDE_POINTS < 150, 'a ride of the day is worth less than finishing the run')
}

console.log(`earning checks: ok (${passed})`)
