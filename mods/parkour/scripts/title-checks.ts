// The titles' rules: what each takes, which a player holds, and that only a known key is ever kept or sent.
// Run: tsx scripts/title-checks.ts
import assert from 'node:assert/strict'
import { TITLES, cleanTitle, holds, titleName, worn } from '../src/game/titles'
import { NOTHING, pointsFor, type Progress } from '../src/game/earn'
import { PAR } from '../src/game/medals'
import { SURF_PAR } from '../src/game/surf'
import { cleanLook } from '../src/look/runner'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }
const has = (p: Progress) => TITLES.filter(t => t.has(p)).map(t => t.key)

check(TITLES.length >= 14 && new Set(TITLES.map(t => t.key)).size === TITLES.length && new Set(TITLES.map(t => t.name)).size === TITLES.length, `there are ${TITLES.length} titles, each with a key and a name of its own`)
check(TITLES.every(t => /^[a-z]{3,16}$/.test(t.key) && t.name.length >= 3 && t.name.length <= 20 && t.how.length > 5 && !/[<>&]/.test(t.name)), 'a key is lowercase letters, a name is short and plain, and each says what it takes')
check(has(NOTHING).length === 0, 'a new player holds none')
// Levels: from diamonds alone (2 points each).
const atLevel = (n: number): Progress => ({ ...NOTHING, diamonds: Math.ceil(pointsFor(n) / 2) })
check(has(atLevel(1)).includes('newblood') && !has(atLevel(1)).includes('roofrat'), 'level 1 is New Blood and no more')
check(has(atLevel(5)).includes('roofrat') && has(atLevel(10)).includes('skyline') && has(atLevel(20)).includes('highwire') && has(atLevel(30)).includes('apex') && !has(atLevel(29)).includes('apex'), 'the level titles come at 5, 10, 20 and 30')
check(!has({ ...NOTHING, diamonds: 1999 }).includes('magpie') && has({ ...NOTHING, diamonds: 2000 }).includes('magpie'), 'Magpie at 2,000 diamonds')
check(has({ ...NOTHING, finished: 1 }).includes('finisher') && !has({ ...NOTHING, finished: 9 }).includes('ninelives') && has({ ...NOTHING, finished: 10 }).includes('ninelives'), 'a whole run, and ten of them')
// Medals: par itself is gold; 0.9 of par is diamond.
const golds = (n: number): Progress => ({ ...NOTHING, legs: PAR.map((par, i) => i < n ? par : par * 3) })
check(!has(golds(2)).includes('gilded') && has(golds(3)).includes('gilded') && !has(golds(8)).includes('goldrun') && has(golds(9)).includes('goldrun'), 'gold on three places, and on all nine')
check(!has(golds(9)).includes('cut') && has({ ...NOTHING, legs: [PAR[0] * 0.9] }).includes('cut'), 'a diamond on a place is its own')
check(!has(golds(9)).includes('crowsfriend') && !has(atLevel(20)).includes('crowsfriend') && has({ ...golds(9), diamonds: Math.ceil(pointsFor(20) / 2) }).includes('crowsfriend'), "Crow's Friend takes what Jooka takes: level 20 and gold on all nine")
// Surf.
const surf = (legs: (number | undefined)[]): Progress => ({ ...NOTHING, surf: { legs, rides: 0 } })
check(!has(surf([SURF_PAR[0] * 1.5, SURF_PAR[1] * 1.5])).includes('ramprider') && has(surf(SURF_PAR.map(p => p * 1.5))).includes('ramprider'), 'a medal on every surf map')
check(has(surf(SURF_PAR.slice(0, 5).map(p => p * 1.5))).includes('ramprider') && !has(surf(SURF_PAR.slice(0, 5).map(p => p * 1.5))).includes('waverider'), 'Ramp Rider at five surf maps (whoever held it with five still does), Wave Rider at six')
check(SURF_PAR.length < 6 || has(surf(SURF_PAR.slice(0, 6).map(p => p * 1.5))).includes('waverider'), 'a medal on six')
check(!has(surf(SURF_PAR.slice(0, 3))).includes('surfroyal') && has(surf(SURF_PAR.slice(0, 4))).includes('surfroyal'), 'gold on four surf maps')
// From 0.71.0: counts of what the game keeps.
for (const [key, field, at] of [['marathon', 'finished', 25], ['treasure', 'diamonds', 10000], ['longhaul', 'metres', 100000], ['riftwalker', 'rifts', 500], ['guardbreaker', 'takedowns', 250], ['partystarter', 'wins', 10]] as const)
  check(!has({ ...NOTHING, [field]: at - 1 }).includes(key) && has({ ...NOTHING, [field]: at }).includes(key), `${key} at ${at} ${field}`)
check(!has(surf(SURF_PAR.map(p => p * 1.5))).includes('slipstreamer') && has(surf([undefined, SURF_PAR[1]])).includes('slipstreamer'), 'gold on a surf map')
// With friends, and the challenges.
check(!has({ ...NOTHING, wins: 2 }).includes('frontrunner') && has({ ...NOTHING, wins: 3 }).includes('frontrunner'), 'three wins')
check(!has({ ...NOTHING, tag: { rounds: 2 } }).includes('untouchable') && has({ ...NOTHING, tag: { rounds: 3 } }).includes('untouchable'), 'tag on three days')
check(!has({ ...NOTHING, challenges: 990 }).includes('clockwork') && has({ ...NOTHING, challenges: 1000 }).includes('clockwork'), 'a thousand points of challenges')
// Every title can be held by someone.
const everything: Progress = { ...golds(9), legs: PAR.map(p => p * 0.9), diamonds: 40000, finished: 25, wins: 10, metres: 100000, rifts: 500, takedowns: 250, tag: { rounds: 3 }, challenges: 1000, surf: { legs: SURF_PAR.map(p => p * 0.9), rides: 0 } }
check(has(everything).length === TITLES.length, `every title can be held (${has(everything).length} of ${TITLES.length})`)
// Kept and sent: a known key or nothing; worn only if held.
check(cleanTitle('apex') === 'apex' && cleanTitle('Apex') === '' && cleanTitle('<b>hi</b>') === '' && cleanTitle(7) === '' && cleanTitle(undefined) === '' && cleanTitle('constructor') === '' && cleanTitle('__proto__') === '', 'only a known key is a title')
check(titleName('apex') === 'Apex' && titleName('nope') === '' && titleName('') === '', 'and only a known key has a name')
check(worn('apex', atLevel(30)) === 'apex' && worn('apex', atLevel(12)) === '' && worn('nope', everything) === '' && worn(undefined, everything) === '', 'a title is worn only while it is held')
check(holds('magpie', everything) && !holds('magpie', NOTHING) && !holds('nope', everything), 'held or not')
check(cleanLook({ title: 'apex' }).title === 'apex' && cleanLook({ title: '<img src=x>' }).title === '' && cleanLook({}).title === '' && cleanLook({ title: 'toString' }).title === '', 'a look from another player carries a known title or none')
console.log(`title checks: ok (${passed})`)
