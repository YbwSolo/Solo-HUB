/**
 * What the ped can wear: Shay's own clothes, brought in from his FiveM pieces (ROADMAP: "The ped's clothes").
 * Each piece is a skinned mesh on the ped's own bones (`runner/clothes/<slot>-<key>.glb`) with one texture a
 * variant (`...-<variant>.jpg`). A look names a piece and a variant as "key:variant".
 */
export type Slot = 'top' | 'legs' | 'feet'
export type Piece = { key: string; name: string; variants: string[]; /** A colour to stand for each variant on its button. */ tints: number[] }
export const CLOTHES: Record<Slot, Piece[]> = {
  top: [{ key: 'hoodie', name: 'Hoodie', variants: ['a'], tints: [0x1c1c1e] }, { key: 'hoodie2', name: 'Pullover', variants: ['a', 'b', 'c'], tints: [0x3a2c45, 0x77767a, 0x141416] }, { key: 'settop', name: 'Zip top', variants: ['a', 'b', 'c'], tints: [0x77777a, 0x151517, 0x141a2a] }],
  legs: [{ key: 'sweats', name: 'Sweats', variants: ['a'], tints: [0xacadb3] }, { key: 'set', name: 'Joggers', variants: ['a', 'b', 'c'], tints: [0x6a6a6c, 0x151517, 0x141a2a] }, { key: 'chrome', name: 'Sweatpants', variants: ['a', 'b', 'c'], tints: [0x8a8a8c, 0xb01030, 0x16207a] }],
  feet: [{ key: 'lows', name: 'Lows', variants: ['a'], tints: [0x161616] }],
}
export const SLOTS: Slot[] = ['top', 'legs', 'feet']
/** The parts of the ped's own body (by material name) that a worn piece covers, and so are not drawn. */
export const COVERS: Record<Slot, string[]> = { top: ['RW_torso', 'RW_forearms'], legs: ['RW_legs'], feet: ['RW_feet'] }
export const DEFAULT_WEAR: Record<Slot, string> = { top: 'hoodie:a', legs: 'sweats:a', feet: 'lows:a' }
/** A wearable from anywhere, made safe: a piece and variant that exist, or the default. Never nothing. */
export function cleanWear(slot: Slot, v: unknown): string {
  const [key, variant] = String(v ?? '').split(':')
  const piece = CLOTHES[slot].find(p => p.key === key)
  return piece ? `${piece.key}:${piece.variants.includes(variant) ? variant : piece.variants[0]}` : DEFAULT_WEAR[slot]
}
