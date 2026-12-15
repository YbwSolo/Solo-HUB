// The emotes' rules: which there are, what each takes, that each is a small turn of bones the runner has, and
// that only a known key is ever kept or sent.
// Run: tsx scripts/emote-checks.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EMOTES, FIRST_EMOTE, cleanEmote, emoteEase, emoteOf } from '../src/look/emotes'
import { LEVELS, NOTHING, earned, need, pointsFor, type Progress } from '../src/game/earn'
import { cleanLook, DEFAULT_LOOK } from '../src/look/runner'

let passed = 0
const check = (ok: unknown, what: string) => { assert(ok, what); passed++ }

check(EMOTES.length === 4 && new Set(EMOTES.map(e => e.key)).size === 4 && new Set(EMOTES.map(e => e.name)).size === 4, 'four emotes, each with a key and a name of its own')
check(EMOTES.every(e => /^[a-z]{3,12}$/.test(e.key) && e.name.length >= 3 && e.name.length <= 14 && !/[<>&]/.test(e.name)), 'a key is lowercase letters, a name is short and plain')
check(EMOTES.every(e => e.seconds >= 1.5 && e.seconds <= 3), 'each lasts two seconds or so')

// The bones are the runner's own (the names the clips are baked for).
const buf = readFileSync(new URL('../public/runner/clips.bin', import.meta.url))
const bones = new Set((JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString('utf8')) as { bones: string[] }).bones)
for (const e of EMOTES) {
  const full = e.pose(1, e.seconds / 2), none = e.pose(0, 0)
  check(full.length >= 3 && full.every(([bone]) => bones.has(bone)), `${e.name} turns bones the runner has`)
  check(new Set(full.map(([bone]) => bone)).size === full.length, `${e.name} turns a bone once`)
  check(none.every(([, x, y, z]) => x === 0 && y === 0 && z === 0), `${e.name} begins and ends in the standing pose`)
  let most = 0, numbers = true
  for (let t = 0; t <= e.seconds; t += 0.05) for (const [, x, y, z] of e.pose(emoteEase(t, e.seconds), t)) { numbers &&= Number.isFinite(x + y + z); most = Math.max(most, Math.abs(x), Math.abs(y), Math.abs(z)) }
  check(numbers, `${e.name} is numbers all the way through`)
  check(most > 0.5 && most < 2.6, `${e.name} moves, and no bone turns right round (${most.toFixed(2)} rad at most)`)
  check(!full.some(([bone]) => /Thigh|Calf|Foot|Pelvis|ROOT/i.test(bone)), `${e.name} leaves the legs standing`)
}
check(emoteEase(0, 2) === 0 && emoteEase(2, 2) === 0 && emoteEase(1, 2) === 1 && emoteEase(0.2, 2) > 0 && emoteEase(0.2, 2) < 1, 'eased in and out')

// What each takes: one is everybody's, the rest come with levels, each at its own; none is bought or needs anything else.
check(need('emote', FIRST_EMOTE) === null && emoteOf(FIRST_EMOTE) !== null, 'the first is free')
const rest = EMOTES.filter(e => e.key !== FIRST_EMOTE).map(e => need('emote', e.key))
check(rest.every(n => n && n.level >= 2 && n.level <= LEVELS && !n.golds), 'the others take a level and nothing else')
check(new Set(rest.map(n => n!.level)).size === rest.length, 'each at a level of its own')
check(EMOTES.map(e => need('emote', e.key)?.level ?? 0).every((l, i, a) => i === 0 || l > a[i - 1]), 'in the order they are shown')
const atLevel = (n: number): Progress => ({ ...NOTHING, diamonds: Math.ceil(pointsFor(n) / 2) })
check(EMOTES.filter(e => earned(need('emote', e.key), NOTHING)).length === 1, 'a new player has one')
check(EMOTES.every(e => earned(need('emote', e.key), atLevel(LEVELS))), 'the top level has them all')
const bow = need('emote', 'bow')!
check(!earned(bow, atLevel(bow.level - 1)) && earned(bow, atLevel(bow.level)), 'the bow at its level and not before')
check(need('emote', 'nothing-such') === null && emoteOf('nothing-such') === null, 'a key that is not an emote is nothing')

// Only a key from the list is kept or shown.
check(cleanEmote('bow') === 'bow' && cleanEmote('') === '' && cleanEmote('BOW') === '' && cleanEmote('<b>') === '' && cleanEmote(7) === '' && cleanEmote(null) === '' && cleanEmote({ key: 'bow' }) === '', 'cleanEmote lets through a known key and nothing else')
check(cleanLook({ figure: 'ped', emote: 'shrug' }).emote === 'shrug' && cleanLook({ figure: 'ped', emote: '' }).emote === '', "a look keeps its emote, and 'none' stays none")
check(cleanLook({ figure: 'ped', emote: 'dance<script>' }).emote === '' && cleanLook({ figure: 'ped', emote: ['bow'] }).emote === '', 'a look from another player with anything else has none')
check(cleanLook({ figure: 'ped' }).emote === FIRST_EMOTE && DEFAULT_LOOK.emote === FIRST_EMOTE, 'a look kept before there were emotes has the first')

console.log(`emote checks: ok (${passed})`)
