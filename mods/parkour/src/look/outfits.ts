/**
 * Whole outfits the player has saved: what is worn in each of the Clothes slots and the colour of each (hair and
 * skin stay with the body). Kept on this computer, like the saved tattoos. A piece's own design is kept with the
 * piece (look/designs.ts), so an outfit that has a designed piece in it brings the design back with it.
 */
import { BARE, CLOTHES, WORN, cleanWear, type Slot } from './clothes'

export type Outfit = { wear: Partial<Record<Slot, string>>; dye: Partial<Record<Slot, number>>; /** Whose it was, if it was kept from a race. */ from?: string }
const KEY = 'runaway-outfits'
export const OUTFITS_MOST = 10

const clean = (o: unknown): Outfit | null => {
  if (!o || typeof o !== 'object') return null
  const from = o as { wear?: Record<string, unknown>; dye?: Record<string, unknown>; from?: unknown }, out: Outfit = { wear: {}, dye: {} }
  const whose = typeof from.from === 'string' ? from.from.replace(/[<>&"'`]/g, '').trim().slice(0, 16) : ''
  if (whose) out.from = whose
  for (const slot of WORN) {
    out.wear[slot] = cleanWear(slot, from.wear?.[slot] ?? '')
    const c = Number(from.dye?.[slot]); out.dye[slot] = Number.isFinite(c) ? Math.max(0, Math.min(0xffffff, Math.round(c))) : 0xffffff
  }
  return out
}
export function outfits(): Outfit[] {
  try { const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown[]; return Array.isArray(list) ? list.map(clean).filter((o): o is Outfit => !!o).slice(0, OUTFITS_MOST) : [] } catch { return [] }
}
const keep = (list: Outfit[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* not allowed: nothing is kept */ } }
const same = (a: Outfit, b: Outfit) => WORN.every(s => a.wear[s] === b.wear[s] && (!a.wear[s] || a.dye[s] === b.dye[s]))
/** Which saved outfit this is, or -1. */
export function outfitIs(wear: Record<Slot, string>, dye: Record<Slot, number>) { const now = clean({ wear, dye })!; return outfits().findIndex(o => same(o, now)) }
/** Save what is worn now (the newest first), or what another runner wore in a race (`from`: their name; only the pieces and colours, never what they drew); false if it is already there or the shelf is full. */
export function saveOutfit(wear: Record<Slot, string>, dye: Record<Slot, number>, from = '') {
  const list = outfits(), now = clean({ wear, dye, from })!
  if (list.length >= OUTFITS_MOST || list.some(o => same(o, now))) return false
  keep([now, ...list]); return true
}
export function removeOutfit(i: number) { const list = outfits(); list.splice(i, 1); keep(list) }

const NEUTRAL = [0xffffff, 0xc9ccd1, 0x6c7078, 0x17181b], ACCENT = [0xb01030, 0xff7a2a, 0xffd36a, 0x2f8f4e, 0x1f6fff, 0x16207a, 0x7a3cff, 0xff5cc0, 0x6b4a2f]
/** Something to start from: a piece in every slot that must have one, some of the others, in one quiet colour and one loud. `can`: only pieces the player may wear. */
export function randomOutfit(rand: () => number = Math.random, can: (slot: Slot, key: string) => boolean = () => true): Outfit {
  const of = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
  const quiet = of(NEUTRAL), loud = of(ACCENT), out: Outfit = { wear: {}, dye: {} }
  for (const slot of WORN) {
    out.wear[slot] = BARE[slot] && rand() < 0.6 ? '' : of(CLOTHES[slot].filter(p => can(slot, p.key)))?.key ?? ''
    const metal = CLOTHES[slot].find(p => p.key === out.wear[slot])?.metal
    out.dye[slot] = metal ? of([0xc9ccd1, 0xffd36a]) : slot === 'top' ? (rand() < 0.6 ? loud : quiet) : slot === 'legs' ? (rand() < 0.75 ? quiet : loud) : slot === 'feet' ? of([0xffffff, 0x17181b, loud]) : rand() < 0.5 ? quiet : loud
  }
  return out
}

/**
 * An outfit as a short code to give to a friend: the pieces and colours of the Clothes slots, nothing else (a
 * design is a picture and stays with whoever drew it). "RW1." and then, slot by slot, the piece's place in the
 * list and its colour; read back with the same care as anything from outside (`clean`).
 */
export function outfitCode(wear: Record<Slot, string>, dye: Record<Slot, number>) {
  const now = clean({ wear, dye })!
  return 'RW1.' + WORN.map(slot => `${now.wear[slot] || '-'}~${(now.dye[slot] ?? 0xffffff).toString(36)}`).join('.')
}
/** The outfit a code holds, or null if it is not one of ours. Pieces this game does not have come out as the slot's usual one. */
export function outfitFrom(code: string): Outfit | null {
  const parts = code.trim().split('.')
  if (parts[0] !== 'RW1' || parts.length !== WORN.length + 1) return null
  const wear: Record<string, string> = {}, dye: Record<string, number> = {}
  for (const [i, slot] of WORN.entries()) {
    const [key, colour] = parts[i + 1].split('~')
    if (!/^[a-z0-9-]{1,24}$/.test(key ?? '') || !/^[0-9a-z]{1,5}$/.test(colour ?? '')) return null
    wear[slot] = key === '-' ? '' : key; dye[slot] = parseInt(colour, 36)
  }
  return clean({ wear, dye })
}

