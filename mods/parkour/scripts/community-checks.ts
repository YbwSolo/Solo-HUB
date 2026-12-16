// Community maps' rules (src/game/community.ts), which the game and the relay both keep: what may be posted,
// what a list may show, what a download becomes. Run: tsx scripts/community-checks.ts
import { cleanEdit } from '../src/game/edit'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { deflateSync } from 'node:zlib'
import { MAP_MOST, MAKER_KEY, THUMB_W, THUMB_H, cleanListing, cleanPost, cleanReason, cleanThumb, installed, cleanQuery, cleanSort, matches, sortMaps, QUERY_MOST, mapStats, cleanStats } from '../src/game/community'
import { BLANK_MAP, add, newOwn, readEdit, rename, writeEdit } from '../src/game/edit'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }
const crcTable = Array.from({ length: 256 }, (_x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type: string, data: Buffer) => { const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, sum]) }
const png = (w: number, h: number) => { const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6; return 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.alloc((w * 4 + 1) * h))), chunk('IEND', Buffer.alloc(0))]).toString('base64') }

// The relay runs this very code.
execFileSync('node', ['scripts/relay-clean.mjs', '--check'], { stdio: 'pipe' })
check(true, 'relay/maps-clean.mjs is what the game\'s rules make')

const pic = png(THUMB_W, THUMB_H)
check(cleanThumb(pic) === pic && cleanThumb(png(THUMB_W + 1, 10)) === null && cleanThumb(png(10, THUMB_H + 1)) === null && cleanThumb('data:image/jpeg;base64,AAAA') === null, `a map's picture: a PNG of ${THUMB_W} by ${THUMB_H} at most`)
let mine = newOwn('abc12345', 'Rooftop <b>Dash</b>', 'neon')
mine = add(mine, { kind: 'start', at: [0, 0.05, 6], turn: 0, scale: 1 })!.edit
const got = cleanPost({ edit: writeEdit(mine), name: 'Up <and> over', pic }, 'q2w3e4r5t6')
check(typeof got === 'object' && got.edit.own!.id === 'q2w3e4r5t6' && got.name === 'Up and over' && got.edit.own!.name === 'Up and over' && got.edit.added.length === 1 && got.pic === pic, 'posted: cleaned, under the id it is given there, named as posted')
check(typeof got === 'object' && !writeEdit(got.edit).includes('abc12345'), 'and nothing of the maker\'s own id goes with it')
check(cleanPost({ edit: writeEdit(mine), pic: null }, 'q2w3e4r5t6') === 'no_picture' && cleanPost({ edit: '{', pic }, 'q2w3e4r5t6') === 'not_a_map' && cleanPost({ edit: writeEdit({ map: 'neon', version: 1, next: 1, added: [], moved: [], hidden: [] }), pic }, 'q2w3e4r5t6') === 'not_a_map', 'no picture, or not a map of one\'s own: refused')
check(cleanPost({ edit: 'x'.repeat(MAP_MOST + 1), pic }, 'q2w3e4r5t6') === 'too_big', `more than ${MAP_MOST} characters: too big`)
if (typeof got !== 'object') throw new Error(String(got))
const theirs = installed(writeEdit(got.edit), 'q2w3e4r5t6', 'Shay <img>', 'zz112233')!
check(theirs.own!.id === 'zz112233' && theirs.own!.from === 'q2w3e4r5t6' && theirs.own!.by === 'Shay img' && theirs.added.length === 1, 'downloaded: a map of one\'s own on this computer, marked as from the community, by whom')
check(cleanPost({ edit: writeEdit(theirs), pic }, 'q2w3e4r5t6') === 'from_community', 'and it cannot be posted again')
check(rename(theirs, 'Mine now').own!.from === 'q2w3e4r5t6' && writeEdit(readEdit(writeEdit(theirs), BLANK_MAP)!) === writeEdit(theirs), 'renamed, it is still from the community; it is kept as it is')
check(readEdit(writeEdit(mine), BLANK_MAP)!.own!.from === undefined && !writeEdit(mine).includes('"from"'), 'a map made here says nothing of it')
check(installed('not json', 'q2w3e4r5t6', 'x', 'zz112233') === null && installed(writeEdit(mine), '../x', 'x', 'zz112233') === null && installed(writeEdit(mine), 'q2w3e4r5t6', 'x', 'BAD') === null && installed('{"map":"neon","version":1,"added":[]}', 'q2w3e4r5t6', 'x', 'zz112233') === null, 'nothing else is installed')
const listed = cleanListing([{ id: 'q2w3e4r5t6', name: '<b>Hi</b>', by: 'Shay"', pic, size: 1234.6, at: 5, downloads: -3, mine: 'yes', maker: 'secret' }, { id: 'BAD ID' }, 'x', null, { id: 'a1b2c3d4e5', pic: 'javascript:alert(1)' }])
check(listed.length === 2 && listed[0].name === 'b Hi /b' && listed[0].by === 'Shay' && listed[0].size === 1235 && listed[0].downloads === 0 && listed[0].mine === false && !('maker' in listed[0]) && listed[1].pic === null, 'a list from the relay is cleaned: names, numbers, and only a picture that is one')
check(cleanReason('rude <script>words</script>') === 'rude script words /script' && MAKER_KEY.test('a'.repeat(32)) && !MAKER_KEY.test('short'), 'a report\'s reason, and a maker\'s key')
// Search and sort (0.67.0): what is typed is cleaned; every word must be in the name or the maker's name; two orders.
check(cleanQuery('  Sky <b>LANE</b>!! ') === 'sky b lane b' && cleanQuery(42) === '' && cleanQuery('x'.repeat(99)).length === QUERY_MOST && cleanQuery('Café 2') === 'café 2', 'what is typed: lower case, letters and numbers, short')
check(cleanSort('top') === 'top' && cleanSort('evil') === 'new' && cleanSort(undefined) === 'new', 'an order there is, or the newest')
check(matches({ name: 'Sky Lane', by: 'Shay' }, 'sky') && matches({ name: 'Sky Lane', by: 'Shay' }, 'lane shay') && !matches({ name: 'Sky Lane', by: 'Shay' }, 'sky jooka') && matches({ name: 'x', by: 'y' }, ''), 'every word, in the name or the maker')
const rows = [{ id: 'a', at: 1, downloads: 5 }, { id: 'b', at: 3, downloads: 1 }, { id: 'c', at: 2, downloads: 5 }]
check(sortMaps(rows, 'new').map(r => r.id).join() === 'b,c,a' && sortMaps(rows, 'top').map(r => r.id).join() === 'c,a,b' && rows[0].id === 'a', 'newest first; most downloaded, then newest; the list itself left as it was')
// A map's own page (0.72.0): what is on it, counted; and what comes back from the relay cleaned.
{
  const e = cleanEdit({ map: 'blank', version: 1, next: 9, all: true, own: { id: 'stat1234', name: 'Stats', look: 'neon' }, added: [
    { id: 'a1', kind: 'start', at: [0, 0, 0], turn: 0, scale: 1 }, { id: 'a2', kind: 'finish', at: [0, 0, -9], turn: 0, scale: 1 },
    { id: 'a3', kind: 'box', at: [0, 0, -3], turn: 0, scale: 1, size: [2, 1, 2], go: [0, 0, 4] }, { id: 'a4', kind: 'floor', at: [0, 0, -5], turn: 0, scale: 1, size: [4, 0.2, 4], spin: 30, deadly: true },
    { id: 'a5', kind: 'diamond', at: [0, 1, -2], turn: 0, scale: 1 }, { id: 'a6', kind: 'diamond', at: [0, 1, -4], turn: 0, scale: 1 }, { id: 'a7', kind: 'checkpoint', at: [0, 0, -6], turn: 0, scale: 1 }, { id: 'a8', kind: 'bounce', at: [2, 0, -6], turn: 0, scale: 1 },
  ], moved: [], hidden: [] }, 'blank')!
  const st = mapStats(e)
  check(st.things === 8 && st.pieces === 2 && st.moving === 1 && st.spinning === 1 && st.deadly === 1 && st.diamonds === 2 && st.checkpoints === 1 && st.bounces === 1 && st.portals === 0 && st.start && st.finish && st.all && st.look === 'neon', 'what is on a map, counted: ' + JSON.stringify(st))
  const back = cleanStats({ ...st, pieces: -4, moving: 1e9, deadly: 'many', look: '<b>', finish: 'yes', evil: 1 })!
  check(back.pieces === 0 && back.moving === 2000 && back.deadly === 0 && back.look === '' && back.finish === false && !('evil' in back) && back.diamonds === 2 && cleanStats(null) === null && cleanStats('x') === null, 'what comes back is cleaned: numbers in bounds, yes only as true, a look only as letters')
}
console.log(`community checks: ok (${passed})`)
