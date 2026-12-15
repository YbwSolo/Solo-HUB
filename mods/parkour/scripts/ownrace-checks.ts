// Racing a map of one's own with friends (src/game/ownrace.ts): what a room may name as its map, and a map sent
// through the room in pieces and put together again. Run: tsx scripts/ownrace-checks.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PIECE, Pieces, ROOM_MAP_MOST, cleanOwnRace, piecesOf } from '../src/game/ownrace'
import { installed } from '../src/game/community'
import { printOf } from '../src/game/mytimes'
import { add, newOwn, writeEdit } from '../src/game/edit'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }
const MAX_FRAME = Number(/MAX_FRAME = (\d+)/.exec(readFileSync(new URL('../../../relay/src/room-core.js', import.meta.url), 'utf8'))?.[1])
check(MAX_FRAME >= 300_000 && PIECE + 2_000 < MAX_FRAME, `a piece (${PIECE} characters and its wrapping) fits in one of the relay's frames (${MAX_FRAME})`)

let map = newOwn('host1234', 'Sky <b>Lane</b>', 'golden')
map = add(map, { kind: 'start', at: [0, 0.05, 6], turn: 0, scale: 1 })!.edit
map = add(map, { kind: 'finish', at: [0, 0, -5], turn: 0, scale: 1 })!.edit
const text = writeEdit(map), own = { id: 'host1234', name: 'Sky Lane', print: printOf(map), size: text.length }
check(JSON.stringify(cleanOwnRace(own)) === JSON.stringify(own), 'a room\'s map: its id, name, fingerprint and length')
check(cleanOwnRace({ ...own, id: '../x' }) === null && cleanOwnRace({ ...own, print: '<b>' }) === null && cleanOwnRace({ ...own, size: ROOM_MAP_MOST + 1 }) === null && cleanOwnRace({ ...own, size: 0 }) === null && cleanOwnRace(null) === null && cleanOwnRace({ ...own, name: '<i>x</i>' })!.name === 'i x /i', 'and nothing else; its name as plain words')

// A big map (sixteen pictures' worth) in pieces, out of order, and put together again.
const big = 'x'.repeat(1_300_000), parts = piecesOf(big)
check(parts.length === 7 && parts.every(p => p.length <= PIECE) && parts.join('') === big, 'a map of 1.3 million characters goes in seven pieces')
const p = new Pieces({ ...own, size: big.length })
let whole: string | null = null
for (const i of [3, 0, 6, 1, 5, 2]) check(p.add(i, parts.length, parts[i]) === null, `piece ${i}: not yet whole`)
whole = p.add(4, parts.length, parts[4])
check(whole === big, 'the last piece: whole again')
const q = new Pieces(own)
check(q.add(0, 1, text.slice(0, -1)) === null && q.add(5, 1, 'x') === null && q.add(0, 999, 'x') === null && q.add(0, 1, 7) === null && q.add(0, 1, text) === text, 'a piece that is no piece, or a map not as long as it said, is not taken')

// The guest's copy: cleaned as a download is, made by the host, the same map (so the same fingerprint) under an id of the guest's own.
const theirs = installed(text, own.id, 'Shay', 'guest123')!
check(theirs.own!.id === 'guest123' && theirs.own!.from === 'host1234' && theirs.own!.by === 'Shay' && printOf(theirs) === own.print, 'the guest\'s copy: theirs, made by the host, the same map')
console.log(`own race checks: ok (${passed})`)
