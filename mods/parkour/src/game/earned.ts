/**
 * What this player has earned, as the pages ask it: the rules are game/earn.ts; this holds what they are
 * asked against (what the player has done, given by main.ts; the things that are theirs for good, kept on this
 * computer) and the names of things, for telling a player what a new level opened.
 */
import { camoLevels, earned, need, standing, wants, NOTHING, type Kind, type Progress } from './earn'
import { CLOTHES, SLOT_NAMES, type Slot } from '../look/clothes'
import { FINISHES } from './prefs'
import { TATTOOS } from '../look/tattoos'
import { EMOTES } from '../look/emotes'
import type { Prize } from './cases'
import { KNIVES } from './knives'
import { SHORY_ODDS } from './cases'
import { SPECIALS } from '../look/specials'

const KEY = 'runaway-owned'
let source: () => Progress = () => NOTHING
let owned: Set<string> | null = null
let camos: { key: string; name: string }[] = []
const mine = () => {
  if (owned) return owned
  try { const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; owned = new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []) } catch { owned = new Set() }
  return owned
}
const index = (kind: Kind, key: string) => kind === 'camo' ? camos.findIndex(c => c.key === key) : kind === 'tattoo' ? TATTOOS.findIndex(t => t.key === key) : -1

export const Earned = {
  /** Where what the player has done comes from. */
  from(progress: () => Progress) { source = progress },
  /** The camos as the game lists them (a camo's level goes by its place in the list). */
  camos(list: { key: string; name: string; level?: number }[]) { camos = list; camoLevels(list) },
  get progress() { return source() },
  get standing() { return standing(source()) },
  /** Has the list of things owned for good ever been written? (It has not, the first time earning is met.) */
  get begun() { try { return localStorage.getItem(KEY) !== null } catch { return true } },
  /** These are the player's for good, whatever they have done ("kind:key"). */
  own(things: string[]) { const o = mine(); for (const t of things) o.add(t); try { localStorage.setItem(KEY, JSON.stringify([...o])) } catch { /* not kept: they stay for this visit */ } },
  /** May the player use this thing? */
  has(kind: Kind, key: string) { return earned(need(kind, key, index(kind, key)), source(), mine().has(`${kind}:${key}`)) },
  /** What is still to do for it ("Level 12"), or '' if it is theirs. */
  wants(kind: Kind, key: string) { const n = need(kind, key, index(kind, key)); return !n || earned(n, source(), mine().has(`${kind}:${key}`)) ? '' : wants(n, source()) },
  /** Everything that can be earned and is not yet this player's, with its name and level (what a case can give). */
  prizes(): Prize[] {
    const out: Prize[] = [], p = source(), o = mine()
    const add = (kind: Kind, key: string, name: string, i = -1) => { const n = need(kind, key, i); if (n && !n.golds && !earned(n, p, o.has(`${kind}:${key}`))) out.push({ kind, key, name, level: n.level }) }
    for (const slot of Object.keys(CLOTHES) as Slot[]) for (const c of CLOTHES[slot]) add('wear', `${slot}-${c.key}`, `${c.name} (${SLOT_NAMES[slot].toLowerCase()})`)
    for (const [key, name] of [['glass', 'Runner of glass'], ['wire', 'Runner of wire'], ['chrome', 'Runner of chrome']]) add('style', key, name)
    for (const [key, name] of [['sparks', 'Sparks trail'], ['echo', 'Echoes trail']]) add('trail', key, name)
    for (const e of EMOTES) add('emote', e.key, `${e.name} emote`)
    for (const k of KNIVES) add('knife', k.key, `${k.name} knife`)
    add('runner', 'shory', 'S Hory (runner)')
    for (const x of out) if (x.kind === 'runner' && x.key === 'shory') x.odds = SHORY_ODDS
    for (const sp of SPECIALS) add('skin', sp.key, `${sp.name} skin`)
    for (const f of FINISHES) add('finish', f.key, `${f.name} finish`)
    TATTOOS.forEach((t, i) => add('tattoo', t.key, `${t.name} sleeve`, i))
    camos.forEach((c, i) => add('camo', c.key, `${c.name} camo`, i))
    return out
  },
  /** The names of what level `level` opens, the clothes first. */
  opens(level: number) {
    const out: string[] = []
    for (const slot of Object.keys(CLOTHES) as Slot[]) for (const p of CLOTHES[slot]) if (need('wear', `${slot}-${p.key}`)?.level === level) out.push(`${p.name} (${SLOT_NAMES[slot].toLowerCase()})`)
    for (const [key, name] of [['glass', 'a runner of glass'], ['wire', 'a runner of wire'], ['chrome', 'a runner of chrome']]) if (need('style', key)?.level === level) out.push(name)
    for (const [key, name] of [['sparks', 'the sparks trail'], ['echo', 'the echoes trail']]) if (need('trail', key)?.level === level) out.push(name)
    for (const e of EMOTES) if (need('emote', e.key)?.level === level) out.push(`the ${e.name} emote`)
    for (const f of FINISHES) if (need('finish', f.key)?.level === level) out.push(`${f.name} finish`)
    TATTOOS.forEach((t, i) => { if (need('tattoo', t.key, i)?.level === level) out.push(`${t.name} sleeve`) })
    const skins = camos.filter((c, i) => need('camo', c.key, i)?.level === level)
    if (skins.length) out.push(skins.length > 2 ? `${skins.length} camos` : skins.map(c => `${c.name} camo`).join(', '))
    return out
  },
}
