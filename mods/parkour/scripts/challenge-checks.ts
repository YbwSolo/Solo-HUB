// The challenges' rules: the same three a day and one a week for everyone, counted from the day's and the week's
// beginning, done once, and points that never shrink. Run: tsx scripts/challenge-checks.ts
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { EVENTS, FRIEND_EVENTS, STATS, tellFriends, withFriends, board, daily, dayAt, dayEnds, progress, readBook, settle, tell, turn, weekEnds, weekOf, weekly, type Book, type Stat } from '../src/game/challenges'
import { NOTHING, ledger, points } from '../src/game/earn'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }
const ZERO = Object.fromEntries(STATS.map(s => [s, 0])) as Record<Stat, number>
const at = (iso: string) => Date.parse(iso)

// The calendar: UTC days, weeks from Monday.
check(dayAt(at('2026-12-15T00:00:00Z')) === dayAt(at('2026-12-15T23:59:59Z')) && dayAt(at('2026-12-16T00:00:00Z')) === dayAt(at('2026-12-15T12:00:00Z')) + 1, 'a day is a UTC day')
check(weekOf(dayAt(at('2026-12-14T00:00:00Z'))) === weekOf(dayAt(at('2026-12-20T23:59:59Z'))) && weekOf(dayAt(at('2026-12-21T00:00:00Z'))) === weekOf(dayAt(at('2026-12-14T00:00:00Z'))) + 1 && weekOf(dayAt(at('2026-12-13T23:00:00Z'))) === weekOf(dayAt(at('2026-12-14T00:00:00Z'))) - 1, 'a week runs Monday to Sunday')
check(dayEnds(at('2026-12-15T10:00:00Z')) === at('2026-12-16T00:00:00Z') && weekEnds(at('2026-12-15T10:00:00Z')) === at('2026-12-21T00:00:00Z'), 'and each says when it ends')

// The pick: the same for everyone, three different kinds a day, changing with the day; every kind comes up.
const seen = new Set<string>(), weeks = new Set<string>()
let changes = 0
for (let d = 20800; d < 21165; d++) {
  const a = daily(d), b = daily(d)
  if (JSON.stringify(a) !== JSON.stringify(b)) assert.fail('the same day must give the same three')
  if (a.length !== 3 || new Set(a.map(c => c.kind)).size !== 3) assert.fail(`day ${d}: three different kinds`)
  for (const c of a) { seen.add(c.kind); if (!(c.points >= 40 && c.points <= 80) || !(c.goal > 0) || !c.text) assert.fail(`day ${d}: a daily is worth 40 to 80`) }
  if (JSON.stringify(a) !== JSON.stringify(daily(d + 1))) changes++
  const w = weekly(weekOf(d)); weeks.add(w.kind)
  if (w.points !== 250) assert.fail('the weekly is worth 250')
}
passed += 3
check(changes > 355, `the three change from one day to the next (${changes} of 365)`)
check(seen.size === 11 && [...seen].every(k => (STATS as readonly string[]).includes(k) || (EVENTS as readonly string[]).includes(k)), `every kind of daily comes up in a year (${seen.size})`)
check(weeks.size >= 5, `and the weekly varies (${weeks.size} kinds in a year)`)
check(JSON.stringify(weekly(3000)) === JSON.stringify(weekly(3000)), 'the same week gives the same one')

// The book: a day begins from the totals as they are; growth and happenings count; done once; points stay.
{
  const book: Book = { points: 0 }, totals = { ...ZERO, diamonds: 500, metres: 90000 }
  const t0 = at('2026-12-15T09:00:00Z')
  check(turn(book, t0, totals) && book.day!.id === dayAt(t0) && book.week!.id === weekOf(dayAt(t0)) && !turn(book, t0 + 3600000, totals), 'the day and the week begin once')
  const b0 = board(book, totals)
  check(b0.day.length === 3 && b0.week && b0.day.every(c => c.at === 0 && !c.done) && b0.week.at === 0, 'what was done before today does not count for today')
  const today = daily(book.day!.id)
  // Do each of today's three, whatever they are: grow its total or tell the book.
  const doIt = (c: typeof today[number], share: number) => { const n = Math.ceil(c.goal * share); if ((STATS as readonly string[]).includes(c.kind)) totals[c.kind as Stat] += n; else tell(book, c.kind as (typeof EVENTS)[number], n) }
  doIt(today[0], 0.5)
  check(settle(book, totals).length === 0 && progress(today[0], book.day, totals) >= today[0].goal * 0.5 && progress(today[0], book.day, totals) < today[0].goal, 'half done is not done')
  doIt(today[0], 0.5)
  const first = settle(book, totals)
  check(first.length >= 1 && first[0].kind === today[0].kind && book.points >= today[0].points && book.day!.done.includes(0), 'done, it is marked and its points are yours')
  const had = book.points
  doIt(today[0], 3)
  check(settle(book, totals).filter(c => c.kind === today[0].kind && c.goal === today[0].goal && c.points < 250).length === 0 && progress(today[0], book.day, totals) === today[0].goal, 'only once, and its count stops at its goal')
  check(book.points >= had, 'points never shrink')
  for (const c of today.slice(1)) doIt(c, 1)
  settle(book, totals)
  check(board(book, totals).day.every(c => c.done) && book.day!.done.length === 3, 'all three can be done in a day')
  // The next day: three new ones from nothing; the week's count carries on; the points are kept.
  const kept = book.points, weekAt = progress(weekly(book.week!.id), book.week, totals)
  check(turn(book, t0 + 86400000, totals) && book.day!.done.length === 0 && board(book, totals).day.every(c => c.at === 0), 'the next day begins from nothing')
  check(book.points === kept && progress(weekly(book.week!.id), book.week, totals) === weekAt, 'the points and the week carry over')
  // The next week.
  check(turn(book, at('2026-12-21T00:00:01Z'), totals) && book.week!.done.length === 0 && board(book, totals).week!.at === 0 && book.points === kept, 'the next week begins from nothing, and the points are kept')
  // Kept and read back; rubbish is an empty book.
  const back = readBook(JSON.stringify(book))
  check(back.points === book.points && back.day!.id === book.day!.id && back.week!.id === book.week!.id, 'the book reads back')
  check(readBook(null).points === 0 && readBook('nope').points === 0 && readBook('{"points":-5,"day":7}').points === 0 && readBook('{"day":{"id":3}}').day!.done.length === 0, 'and rubbish is an empty book')
}
// Speed is the most it has been, not a sum.
{
  const book: Book = { points: 0 }
  turn(book, at('2026-12-15T09:00:00Z'), ZERO)
  tell(book, 'speed', 20); tell(book, 'speed', 31); tell(book, 'speed', 12)
  check(book.day!.ev.speed === 31 && book.week!.ev.speed === 31, 'the fastest you have been is the most, not the sum')
  tell(book, 'rings'); tell(book, 'rings', 2)
  check(book.day!.ev.rings === 3, 'and things that happen add up')
}
// The weekly is done once and is worth its 250.
{
  const book: Book = { points: 0 }, totals = { ...ZERO }, t0 = at('2026-12-15T09:00:00Z')
  turn(book, t0, totals)
  const w = weekly(book.week!.id)
  if ((STATS as readonly string[]).includes(w.kind)) totals[w.kind as Stat] += w.goal; else tell(book, w.kind as (typeof EVENTS)[number], w.goal)
  const got = settle(book, totals)
  check(got.some(c => c.points === 250) && book.week!.done.includes(0) && settle(book, totals).length === 0, 'the weekly is done once')
}
// ---- With friends: one more a day, optional, apart from the three.
// The three (and the week's) are what they were before it came (0.48.0), day for day: sixty days and ten weeks.
{
  const days: unknown[] = [], wks: unknown[] = []
  for (let d = 20800; d < 20860; d++) days.push(daily(d))
  for (let w = 2971; w < 2981; w++) wks.push(weekly(w))
  const sum = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16)
  check(sum(days) === 'a929a5d637650af2' && sum(wks) === '0de49a59f95255c8', 'the three of the day and the one of the week are as they were, for sixty days and ten weeks')
}
{
  const kinds = new Set<string>()
  let most = 0, turns = 0
  for (let d = 20800; d < 21165; d++) {
    const f = withFriends(d)
    if (JSON.stringify(f) !== JSON.stringify(withFriends(d))) assert.fail('the same day must give the same one with friends')
    if (!(FRIEND_EVENTS as readonly string[]).includes(f.kind) || f.goal !== 1 || !f.text || /[<>&]/.test(f.text)) assert.fail(`day ${d}: one thing done with friends, once`)
    kinds.add(f.kind); most = Math.max(most, f.points)
    if (f.kind !== withFriends(d + 1).kind) turns++
  }
  passed += 2
  check(kinds.size === FRIEND_EVENTS.length, `every kind with friends comes up in a year (${kinds.size})`)
  check(most <= 50 && most <= Math.max(...Array.from({ length: 60 }, (_x, i) => Math.max(...daily(20800 + i).map(c => c.points)))), `it is never worth more than a solo one of the day (${most} at most)`)
  check(turns > 200, `and it changes from day to day (${turns} of 365)`)
  // The book: nothing done alone counts (nothing is told); told, it is done once; a missed day costs nothing.
  const book: Book = { points: 0 }, totals = { ...ZERO }, t0 = at('2026-12-15T09:00:00Z')
  turn(book, t0, totals)
  const f = withFriends(book.friend!.id), b0 = board(book, totals)
  check(b0.friend && b0.friend.kind === f.kind && b0.friend.at === 0 && !b0.friend.done && b0.day.length === 3, 'the card has the three, and the one with friends apart, not done')
  const other = FRIEND_EVENTS.find(k => k !== f.kind)!
  tellFriends(book, other)
  check(settle(book, totals).length === 0 && !board(book, totals).friend!.done && book.points === 0, 'something else done with friends is not today\'s')
  tellFriends(book, f.kind); tellFriends(book, f.kind)
  const got = settle(book, totals)
  check(got.length === 1 && got[0].kind === f.kind && book.points === f.points && book.friend!.done && board(book, totals).friend!.at === 1, 'today\'s, done with friends, is done and its points are yours')
  tellFriends(book, f.kind)
  check(settle(book, totals).length === 0 && book.points === f.points, 'once')
  check(book.day!.done.length === 0 && board(book, totals).day.every(c => c.at === 0 && !c.done), 'and the three solo ones are untouched by it')
  // Kept and read back; the next day a new one, the points kept; a day missed takes nothing.
  const back = readBook(JSON.stringify(book))
  check(back.friend!.id === book.friend!.id && back.friend!.done && back.friend!.ev[f.kind] === 3 && back.points === f.points, 'it reads back')
  check(turn(book, t0 + 86400000, totals) && !book.friend!.done && Object.keys(book.friend!.ev).length === 0 && book.points === f.points, 'the next day there is a new one, and the points are kept')
  check(turn(book, t0 + 3 * 86400000, totals) && book.points === f.points && settle(book, totals).length === 0, 'a day missed costs nothing')
  // A book from before it came (no friend key) reads cleanly and gets today's on the first turn; rubbish under the key is dropped.
  const old = readBook('{"day":{"id":20802,"base":{},"ev":{},"done":[1]},"week":{"id":2972,"base":{},"ev":{},"done":[]},"points":120}')
  check(old.friend === undefined && old.points === 120 && old.day!.done.length === 1, 'a book from before reads as it was')
  check(turn(old, at('2026-12-15T09:00:00Z'), totals) && old.friend!.id === 20802 && old.day!.done.length === 1 && old.points === 120, 'and gets today\'s one with friends without losing the day')
  check(readBook('{"friend":7,"points":5}').friend === undefined && readBook('{"friend":{"id":"x"},"points":5}').friend === undefined && readBook('{"friend":{"id":3,"done":"yes"}}').friend!.done === false, 'rubbish under its key is no friend period')
}
// Points: one line in the ledger, from the book's count.
check(points({ ...NOTHING, challenges: 390 }) === 390 && Math.floor(ledger({ ...NOTHING, challenges: 390 }).reduce((sum, row) => sum + row[2], 0)) === 390 && ledger(NOTHING).every(row => row[2] === 0), 'challenge points are points, and the ledger adds up')
console.log(`challenge checks: ok (${passed})`)
