// Tag's rules: who is it after touches, the grace, a player leaving while it, the score, the round of the day.
// Run: tsx scripts/tag-checks.ts
import assert from 'node:assert/strict'
import { ARENAS, ROUNDS, TAG, TAG_POINTS, cleanArena, cleanRound, tagHeld, tagKept, tagLeft, tagOver, tagPlayed, tagResult, tagStart, tagTouch, type TagKept } from '../src/game/tag'
import { NOTHING, ledger, points } from '../src/game/earn'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }
const ids = [0, 1, 2]

check(tagStart(ids, 0).it === 0 && tagStart(ids, 0.5).it === 1 && tagStart(ids, 0.999).it === 2 && tagStart(ids, 1).it === 2, 'anyone in the room may be it at the start')
check(tagStart([2, 0], 0.6).it === 2 && tagStart([3], 0.2).it === 3, 'whoever they are')
{
  const s = tagStart(ids, 0)
  check(s.since === TAG.head && tagHeld(s, 0, 2) === 0 && tagHeld(s, 0, TAG.head + 3) === 3, 'the one who is it stands still at the start, and that is not counted against them')
  check(!tagTouch(s, 0, 1, TAG.head - 1, 0.5, ids), 'nobody is tagged before they may move')
  check(!tagTouch(s, 1, 2, 10, 0.5, ids), 'only the one who is it can tag')
  check(!tagTouch(s, 0, 0, 10, 0, ids) && !tagTouch(s, 0, 7, 10, 0.5, ids), 'not themselves, and not someone who is not here')
  check(!tagTouch(s, 0, 1, 10, TAG.claim + 0.5, ids) && !tagTouch(s, 0, 1, 10, NaN, ids), 'not from too far, as the host knows them')
  check(tagTouch(s, 0, 1, 10, 1.2, ids) && s.it === 1 && s.tags === 1, 'a touch passes it')
  check(tagHeld(s, 0, 30) === 10 - TAG.head && tagHeld(s, 1, 30) === 20 && tagHeld(s, 2, 30) === 0, 'each is counted for the time they were it')
  check(!tagTouch(s, 1, 0, 10 + TAG.grace - 0.1, 0.5, ids) && s.it === 1, 'no tagging straight back')
  check(!tagTouch(s, 1, 2, 10 + TAG.grace - 0.1, 0.5, ids), 'nor anyone else, for a moment')
  check(tagTouch(s, 1, 2, 10 + TAG.grace, 0.5, ids) && s.it === 2, 'and then they can')
  // The one who is it leaves.
  const now = 40
  check(!tagLeft(s, 0, [1, 2], now, 0.5) && s.it === 2, 'someone who is not it leaving changes nothing')
  check(tagLeft(s, 2, [0, 1], now, 0.9) && s.it === 1 && s.since === now, 'the one who is it leaving passes it to one of the others')
  check(!tagTouch(s, 1, 0, now + 1, 0.5, [0, 1]) && tagTouch(s, 1, 0, now + TAG.grace, 0.5, [0, 1]), 'who has a moment to get away')
  check(!tagLeft(s, 0, [], now + 10, 0.5), 'the last one left is left alone')
  // The end.
  check(!tagOver(TAG.round - 0.01) && tagOver(TAG.round), `a round is ${TAG.round} seconds`)
  check(!tagTouch(s, 0, 1, TAG.round, 0.5, [0, 1]), 'nobody is tagged after the end')
  const end = tagResult(s, [0, 1], TAG.round + 5)
  check(end[0].id === 1 && end[1].id === 0 && end[0].held < end[1].held, 'the least time as it wins')
  check(Math.abs(tagHeld(s, 0, TAG.round + 5) - tagHeld(s, 0, TAG.round)) < 1e-9, 'and the clock on the one who is it stops with the round')
  const all = [0, 1, 2].reduce((sum, id) => sum + tagHeld(s, id, TAG.round), 0)
  check(Math.abs(all - (TAG.round - TAG.head)) < 1e-6, 'someone is always it: the times add up to the round, less the still start')
}
check(tagResult(tagStart([0, 1, 2, 3], 0), [0, 1, 2, 3], 60).map(r => r.id).join() === '1,2,3,0', 'never it: level, in the order they came in; it all along: last')
// A longer round, if the host picks one: only the lengths there are.
{
  check(ROUNDS.includes(TAG.round) && ROUNDS.every(s => s >= 60 && s <= 600) && cleanRound(300) === 300 && cleanRound('180') === 180 && cleanRound(7) === TAG.round && cleanRound(undefined) === TAG.round && cleanRound(1e9) === TAG.round, 'a round is one of the lengths there are, or the usual')
  const s = tagStart([0, 1], 0, 300)
  check(s.round === 300 && tagStart([0, 1], 0).round === TAG.round && tagStart([0, 1], 0, 77).round === TAG.round, 'a round keeps its length')
  check(tagTouch(s, 0, 1, 200, 0.5, [0, 1]) && !tagOver(299, s.round) && tagOver(300, s.round) && !tagTouch(s, 1, 0, 300, 0.5, [0, 1]), 'a five minute round is played for five minutes and no longer')
  check(Math.abs(tagHeld(s, 1, 400) - 100) < 1e-9 && Math.abs(tagHeld(s, 0, 400) - (200 - TAG.head)) < 1e-9, 'and its clock stops with it')
}
// The round of the day.
{
  const kept: TagKept = {}
  check(!tagPlayed(kept, '2026-12-15', 1) && !kept.rounds, 'a round alone is not a round')
  check(tagPlayed(kept, '2026-12-15', 2) && kept.rounds === 1, 'the first whole round of a day counts')
  check(!tagPlayed(kept, '2026-12-15', 4) && kept.rounds === 1, 'the next one that day does not')
  check(tagPlayed(kept, '2026-12-16', 3) && kept.rounds === 2, 'the next day one does again')
  check(tagKept(JSON.stringify(kept)).rounds === 2 && tagKept(null).rounds === 0 && tagKept('nope').rounds === 0 && tagKept('[1]').rounds === 0 && tagKept('{"rounds":-3}').rounds === 0, 'what is kept reads back, and rubbish is nothing')
  const p = { ...NOTHING, tag: { rounds: 2 } }
  check(points(p) === 2 * TAG_POINTS && Math.floor(ledger(p).reduce((sum, row) => sum + row[2], 0)) === points(p), `two rounds of the day are ${2 * TAG_POINTS} points, and the ledger adds up`)
  check(TAG_POINTS <= 40, 'a round of tag is worth no more than a surf ride of the day')
}
// Where: an arena goes between players as a key, and only a key on the list gets through.
check(ARENAS.length === 1 && cleanArena('yard') === 'yard', 'The Yard is the one arena')
check(cleanArena('') === '' && cleanArena(undefined) === '' && cleanArena('Yard') === '' && cleanArena('<b>') === '' && cleanArena(9) === '' && cleanArena(['yard']) === '' && cleanArena({ key: 'yard' }) === '', 'anything else is no arena: one of the places')
console.log(`tag checks: ok (${passed})`)
