/**
 * Earning: what there is to run for. Almost everything you can wear, hold or leave behind you has to be earned
 * by playing; a small starter set is everyone's from the first minute. The rules are all here and are only
 * rules (no drawing, nothing kept): `scripts/earn-checks.ts` checks them.
 *
 * - **Points** come from what the game already counts and keeps (game/stats.ts, the best times): diamonds,
 *   places crossed, runs finished, ground covered, takedowns, races won, and the medals held on each place and
 *   on the whole run. So everything a player did before earning existed counts from its first day.
 *   Surfing (game/surf.ts) gives points too: a medal on each surf map, and the first ride of a day on each.
 * - **Levels** come from points: level n takes 50 n (n + 1) of them (100, 300, 600 ... 46,500 at level 30).
 * - **A thing** is a kind and a key ("wear:top-puffer", "camo:glitch", "runner:jooka"). It is free, or needs a
 *   level, or (the rarest) needs medals as well. A thing a player already had on when earning came in is
 *   theirs for good (`owned`: main.ts keeps the list on their computer).
 */
import { MEDALS, PAR, RUN_PAR, medalFor, type Medal } from './medals'
import { RIDE_POINTS, surfMedals } from './surf'
import { TAG_POINTS } from './tag'

export type Kind = 'wear' | 'camo' | 'finish' | 'style' | 'trail' | 'tattoo' | 'runner' | 'emote' | 'knife' | 'skin'
/** What a player has done, as the game keeps it. `legs`: the best time on each place (undefined: never finished it). */
export type Progress = { diamonds: number; finished: number; metres: number; rifts: number; takedowns: number; wins: number; legs: (number | null | undefined)[]; run?: number; /** Feats done (`featId`). */ feats?: string[]; /** Surfing (game/surf.ts): the best time on each map, and the rides that counted (the first of a day on a map). */ surf?: { legs: (number | null | undefined)[]; rides: number }; /** Tag (game/tag.ts): the whole rounds that counted (the first of a day). */ tag?: { rounds: number }; /** Every point earned from challenges (game/challenges.ts). */ challenges?: number }
export const NOTHING: Progress = { diamonds: 0, finished: 0, metres: 0, rifts: 0, takedowns: 0, wins: 0, legs: [] }

const MEDAL_POINTS: Record<Medal['key'], number> = { bronze: 60, silver: 150, gold: 320, diamond: 600 }
/** The medal held on each place, best first in MEDALS, or null. */
export const medalsOf = (p: Progress) => PAR.map((par, i) => medalFor(p.legs[i] ?? undefined, par))
/** How many places are held at `key` or better. */
export function held(p: Progress, key: Medal['key']) {
  const least = MEDALS.findIndex(m => m.key === key)
  return medalsOf(p).filter(m => m && MEDALS.indexOf(m) <= least).length
}
/**
 * Feats: three things to do in each place, each worth points once. Through it without a fall (going back to a
 * checkpoint by hand counts as one); every diamond on the way in one go (not the bonus ones on the secret
 * lines); every guard down (only in a place that has guards). Never as Jooka, never in a race.
 */
export const FEATS = [
  { key: 'clean', name: 'Clean', what: 'Through it without a fall', points: 100 },
  { key: 'all', name: 'Every diamond', what: 'Every diamond on the way, in one go', points: 150 },
  { key: 'guards', name: 'No one standing', what: 'Every guard taken down', points: 100 },
] as const
export type FeatKey = typeof FEATS[number]['key']
export const featId = (key: FeatKey, place: number) => `${key}-${place}`
/** Which feats a go at a place earned. `diamonds` and `guards`: how many there were to get (the plain diamonds; the guards posted). */
export function featsOf(go: { falls: number; got: number; diamonds: number; downs: number; guards: number }): FeatKey[] {
  const out: FeatKey[] = []
  if (go.falls === 0) out.push('clean')
  if (go.diamonds > 0 && go.got >= go.diamonds) out.push('all')
  if (go.guards > 0 && go.downs >= go.guards) out.push('guards')
  return out
}
const featPoints = (p: Progress) => [...new Set(p.feats ?? [])].reduce((sum, id) => { const [key, place] = id.split('-'); const f = FEATS.find(f => f.key === key), n = Number(place); return sum + (f && Number.isInteger(n) && n >= 0 && n < PAR.length ? f.points : 0) }, 0)

/** Where the points come from, line by line (what, how many, the points they are worth): they add up to `points`. */
export function ledger(p: Progress): [string, string, number][] {
  const medals = medalsOf(p), medalPoints = medals.reduce((sum, m) => sum + (m ? MEDAL_POINTS[m.key] : 0), 0), whole = medalFor(p.run, RUN_PAR)
  const km = p.metres / 1000, rides = p.surf?.rides ?? 0, surfed = surfMedals(p.surf?.legs ?? []), tagRounds = Math.max(0, Math.floor(p.tag?.rounds ?? 0))
  return [
    ['Diamonds', `${p.diamonds} x 2`, p.diamonds * 2], ['Places crossed', `${p.rifts} x 20`, p.rifts * 20], ['Runs finished', `${p.finished} x 150`, p.finished * 150],
    ['Ground covered', `${km.toFixed(1)} km`, p.metres / 100], ['Takedowns', `${p.takedowns} x 5`, p.takedowns * 5], ['Races and tag won', `${p.wins} x 120`, p.wins * 120],
    ['Medals on places', `${medals.filter(m => m).length} of ${PAR.length}`, medalPoints], ['Medal on the whole run', whole ? whole.name : 'none yet', whole ? MEDAL_POINTS[whole.key] * 3 : 0],
    ['Feats', `${new Set(p.feats ?? []).size} done`, featPoints(p)],
    ['Surf maps ridden', `${rides} (one a day on each)`, rides * RIDE_POINTS], ['Medals on surf maps', `${surfed.filter(m => m).length} of ${surfed.length}`, surfed.reduce((sum, m) => sum + (m ? MEDAL_POINTS[m.key] : 0), 0)],
    ['Tag rounds played', `${tagRounds} (one a day)`, tagRounds * TAG_POINTS],
    ['Challenges done', 'daily and weekly', Math.max(0, Math.floor(p.challenges ?? 0))],
  ]
}
export function points(p: Progress) { return Math.floor(ledger(p).reduce((sum, row) => sum + row[2], 0)) }
export const LEVELS = 30
/** The points level `n` takes. */
export const pointsFor = (level: number) => 50 * level * (level + 1)
export function levelOf(pts: number) { let n = 0; while (n < LEVELS && pts >= pointsFor(n + 1)) n++; return n }
/** Where a player stands: their level, and how far through it they are (0 to 1; 1 at the top level). */
export function standing(p: Progress) {
  const pts = points(p), level = levelOf(pts), from = pointsFor(level), to = pointsFor(level + 1)
  return { points: pts, level, into: level >= LEVELS ? 1 : (pts - from) / (to - from), next: level >= LEVELS ? 0 : to - pts }
}

/** What a thing needs: a level, and for the rarest, gold (or better) on this many places. */
export type Need = { level: number; golds?: number; /** Only ever from a case (game/cases.ts), never by a level. */ caseOnly?: boolean }
// ---- The clothes, slot by slot (look/clothes.json keys). A key that is not here is free.
const WEAR: Record<string, Record<string, number>> = {
  hair: { curls: 2, top: 5, waves: 9, twists: 14 },
  top: { settop: 1, zipup: 2, sweater: 3, loosetee: 4, quarterzip: 5, jean: 6, global: 7, workshirt: 8, imback: 10, knuckles: 11, fitted: 12, track3: 13, track1: 14, vale: 15, track2: 16, dreanch: 17, puffer: 19 },
  legs: { set: 1, essentials: 3, jshorts: 4, flared: 6, chunky: 8, knees: 10, lost: 12, sagged: 14, chrome: 18 },
  feet: { highs: 2, loose: 5, mids: 9 },
  socks: { crew: 1 },
  mask: { ski: 7, skel: 13, demon: 20 },
  neck: { chromeset: 16 },
  wrist: { cast: 3, watch: 11 },
}
const FINISH: Record<string, number> = { candy: 4, chrome: 6, voltage: 8, 'black-chrome': 9, 'rose-gold': 12, magma: 13, gold: 15, phantom: 17, pearl: 18, royal: 21, oil: 22, solar: 25, void: 29 }
const STYLE: Record<string, number> = { glass: 5, wire: 9, chrome: 15 }
const TRAIL: Record<string, number> = { sparks: 3, echo: 10 }
/** Emotes (look/emotes.ts). The first is everybody's. */
const EMOTE: Record<string, number> = { point: 4, shrug: 9, bow: 15 }
/** Knives (game/knives.ts; from 0.78.0). The tactical is everybody's (from 0.88.0); the butterfly is only ever won from a case, the rarest thing in one. */
const KNIFE: Record<string, number> = { karambit: 12, kukri: 18 }
export const CASE_ONLY_LEVEL = 100
/** S Hory (from 0.89.0): only from a case, Epic (purple), and easy to win there (game/cases.ts `odds`). */
export const SHORY_LEVEL = 20
/** Special skins (look/specials.ts; from 0.81.0). */
const SKIN: Record<string, number> = { damascus: 5, molten: 8, circuit: 10, hologram: 14, nebula: 17, bloodline: 20, aurora: 24, plasma: 22, static: 12, prism: 28, frostfire: 18, venom: 16, 'violet-circuit': 14, redline: 18, 'gold-scan': 24, abyss: 20, 'ember-sky': 20, coldblood: 22, 'toxic-veins': 18 }
/**
 * Camos (from 0.90.0): every one is only ever won from a case; the knife as it comes (Factory red, '') is
 * everybody's. A camo's level is only its rarity in a case: given in camos.json (`level`), or else by its place in
 * the list as it was when camos were earned by levels (the first eight free, then a level every four), so that
 * what a player had then can be kept (main.ts, once).
 */
export const CAMOS_FREE = 8
export const camoLevel = (index: number) => index < CAMOS_FREE ? 0 : Math.min(LEVELS - 2, 1 + Math.floor((index - CAMOS_FREE) / 4))
const CAMO_LEVEL = new Map<string, number>()
/** The camos as listed (camos.json): their rarities. */
export function camoLevels(list: { key: string; level?: number }[]) { CAMO_LEVEL.clear(); list.forEach((c, i) => CAMO_LEVEL.set(c.key, Math.max(1, Math.floor(Number(c.level) || camoLevel(i) || 3)))) }
/** The special skins' levels when they were earned by levels (before 0.90.0), kept for keeping what was had. */
export const OLD_SKIN: Record<string, number> = { damascus: 5, molten: 8, circuit: 10, hologram: 14, nebula: 17, bloodline: 20 }
/** Ready-made sleeves: the first two are free, then one every three levels. `index`: its place in TATTOOS. */
const tattooLevel = (index: number) => index < 2 ? 0 : 2 + (index - 2) * 3
/** Jooka: the rarest thing in the game. Gold or better on nine places (the first nine there were; from 0.84.0 any nine of ten), and level 20. */
export const JOOKA: Need = { level: 20, golds: 9 }

/**
 * What a thing needs, or null if it is free. `index`: for a camo or a ready-made tattoo, its place in its list
 * (a camo's key alone does not say; 'steel' and '' are the knife as it comes).
 */
export function need(kind: Kind, key: string, index = -1): Need | null {
  const at = (level: number | undefined) => level ? { level } : null
  switch (kind) {
    case 'wear': { const [slot, piece] = key.split('-', 2); return at(WEAR[slot]?.[piece]) }
    case 'finish': return at(FINISH[key])
    case 'style': return at(STYLE[key])
    case 'trail': return at(TRAIL[key])
    case 'emote': return at(EMOTE[key])
    case 'knife': return key === 'butterfly' ? { level: CASE_ONLY_LEVEL, caseOnly: true } : at(KNIFE[key])
    case 'skin': return SKIN[key] ? { level: SKIN[key], caseOnly: true } : null
    case 'camo': return key === '' ? null : { level: key === 'steel' ? 2 : CAMO_LEVEL.get(key) ?? Math.max(1, index >= 0 ? camoLevel(index) : 5), caseOnly: true }
    case 'tattoo': return key === '' || index < 0 ? null : at(tattooLevel(index))
    case 'runner': return key === 'jooka' ? JOOKA : key === 'shory' ? { level: SHORY_LEVEL, caseOnly: true } : null
  }
}
/** Has this player earned it? `owned`: things that are theirs whatever they have done since ("kind:key"). */
export function earned(n: Need | null, p: Progress, isOwned = false) {
  if (!n || isOwned) return true
  if (n.caseOnly) return false
  return standing(p).level >= n.level && (!n.golds || held(p, 'gold') >= n.golds)
}
/** What is still to do for it, in a line ("Level 12", "Level 20 and gold on nine places (3 of 9)"). */
export function wants(n: Need, p: Progress) {
  if (n.caseOnly) return 'Only from a case'
  if (!n.golds) return `Level ${n.level}`
  const have = held(p, 'gold')
  return `Level ${n.level} and gold on nine places (${have} of ${n.golds})`
}
