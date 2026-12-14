/**
 * What the ped can wear: Shay's own pieces, brought in from his FiveM clothes as plain models (ROADMAP: "The
 * ped's clothes"). None of their textures come with them: every piece starts white and the player makes it
 * theirs. A piece is a skinned mesh on the ped's own bones, `runner/clothes/<slot>-<key>.glb`.
 */
import list from './clothes.json'

export type Slot = 'hair' | 'top' | 'legs' | 'feet' | 'socks' | 'mask' | 'neck' | 'wrist'
/** `covers`: the parts of the ped's own body (by material name) the piece hides, worked out from where its cloth reaches. */
export type Piece = { key: string; name: string; covers: string[]; /** Metal, not cloth (a chain, a watch). */ metal?: boolean; /** 'front': drawn one-sided (a piece with an inner layer on the same points as its outer). */ side?: string; /** Its armpits are eased so that it does not break with the arms overhead (`soften` in ped.ts). */ pit?: boolean }
export const SLOTS: Slot[] = ['hair', 'top', 'legs', 'feet', 'socks', 'mask', 'neck', 'wrist']
/** The slots on the Runner page's Clothes part, in its order (hair is with the body). */
export const WORN: Slot[] = ['top', 'legs', 'feet', 'socks', 'mask', 'neck', 'wrist']
export const SLOT_NAMES: Record<Slot, string> = { hair: 'Hair', top: 'Top', legs: 'Trousers', feet: 'Shoes', socks: 'Socks', mask: 'Mask', neck: 'Chains', wrist: 'Wrist' }
export const CLOTHES = list as Record<Slot, Piece[]>
export const piece = (slot: Slot, key: string) => CLOTHES[slot].find(p => p.key === key)
export const covers = (slot: Slot, key: string) => piece(slot, key)?.covers ?? []
/** Slots that may be left empty. The others always have something on: the body under them is never shown. */
export const BARE: Record<Slot, boolean> = { hair: true, top: false, legs: false, feet: false, socks: true, mask: true, neck: true, wrist: true }
export const DEFAULT_WEAR: Record<Slot, string> = { hair: CLOTHES.hair[0]?.key ?? '', top: 'hoodie', legs: 'sweats', feet: 'lows', socks: '', mask: '', neck: '', wrist: '' }
export const DEFAULT_DYE: Record<Slot, number> = { hair: 0x1a1512, top: 0xffffff, legs: 0xffffff, feet: 0xffffff, socks: 0xffffff, mask: 0x17181b, neck: 0xc9ccd1, wrist: 0xc9ccd1 }
/** A piece's key from anywhere, made safe: one that exists, or the default ('' only where the slot may be bare). */
export function cleanWear(slot: Slot, v: unknown): string {
  const key = String(v ?? '').split(':')[0]
  if (key === '' && BARE[slot] && v === '') return ''
  return CLOTHES[slot].some(p => p.key === key) ? key : DEFAULT_WEAR[slot]
}
