/**
 * What the player has made on their clothes: for a piece, a picture painted and stuck on in the clothes studio
 * (the same painting as the tattoos, look/skinpaint.ts), kept on this computer under the piece's name. A piece
 * with nothing made on it is just its colour and has no picture at all.
 *
 * Only the player's own runner wears these (in the studio, in photographs, as their ghost and in replays): the
 * others in a race see the colours, which travel with the look; the pictures do not travel yet.
 */
import * as THREE from 'three'
import { SkinPaint } from './skinpaint'
import type { Slot } from './clothes'

const made = new Map<string, SkinPaint>()
const keyOf = (slot: Slot, piece: string) => `runaway-cloth-${slot}-${piece}`
/** A length to size brushes and images by on a piece of clothing (about a forearm, as on the arms). */
const UNIT = 0.27

/** Whether anything is kept for this piece. */
export function hasDesign(slot: Slot, piece: string) {
  const d = made.get(keyOf(slot, piece))
  if (d) return d.made
  try { return !!localStorage.getItem(keyOf(slot, piece)) } catch { return false }
}
/** The piece's picture, made ready if it is not yet (`geometry`: the piece as it rests on the ped). */
export function design(slot: Slot, piece: string, geometry: THREE.BufferGeometry, colour: number) {
  const key = keyOf(slot, piece)
  let d = made.get(key)
  if (!d) made.set(key, d = new SkinPaint({ geometry, unit: UNIT }, colour, { size: 1024, key, cloth: true }))
  d.setBase(colour)
  return d
}
/** The piece's picture as it now is, if it has one made ready and something is made on it (to send to the others). */
export function designCanvas(slot: Slot, piece: string) { const d = made.get(keyOf(slot, piece)); return d && d.made ? d.canvas : null }

/** Take everything off a piece: it is its plain colour again. */
export function clearDesign(slot: Slot, piece: string) {
  const key = keyOf(slot, piece), d = made.get(key)
  if (d) { d.stickers = []; d.clearPaint(); void d.restick().then(() => d.keep()) }
  try { localStorage.removeItem(key) } catch { /* nothing kept */ }
}
