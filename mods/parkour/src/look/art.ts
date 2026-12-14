/**
 * What a runner has made, small enough to send: for each piece with a design on it, and for the body if it is
 * tattooed, the picture shrunk to a JPEG. It rides the race beside the look (game/race.ts, message `art`), so
 * the others see your drawings and not only your colours. What comes in from someone else is checked before
 * it is used: only a known piece or the body, only a JPEG or PNG as a data URL, only so big, only so many.
 */
import * as THREE from 'three'
import { CLOTHES, SLOTS, type Slot } from './clothes'

/** The most one picture may be (characters of its data URL), and the most pictures a runner may have. */
export const ART_MOST = 64_000, ART_COUNT = 9
export type Art = Record<string, string>
export const artKey = (slot: Slot, piece: string) => `${slot}:${piece}`

/** A key and picture from someone else, made safe: the key as given if it is allowed, '' if not; the picture or ''. */
export function cleanArt(key: unknown, src: unknown): { key: string; src: string } {
  const k = String(key ?? ''), [slot, piece] = k.split(':')
  const known = k === 'body' || (slot !== 'hair' && (SLOTS as string[]).includes(slot) && CLOTHES[slot as Slot].some(p => p.key === piece) && k === `${slot}:${piece}`)
  if (!known) return { key: '', src: '' }
  const s = typeof src === 'string' && src.length <= ART_MOST && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(src) ? src : ''
  return { key: k, src: s }
}

/** A picture shrunk to send: a JPEG no bigger than `ART_MOST`, or '' if it cannot be made that small. */
export function shrink(canvas: HTMLCanvasElement, side: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  for (const [size, quality] of [[side, 0.74], [side, 0.55], [Math.round(side * 0.75), 0.6], [Math.round(side * 0.5), 0.6]] as const) {
    c.width = c.height = size; g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, size, size)
    const url = c.toDataURL('image/jpeg', quality)
    if (url.length <= ART_MOST) return url
  }
  return ''
}

const textures = new Map<string, THREE.Texture>()
/** A received picture as something to put on a piece or the skin (laid out as the game's own are). */
export function artTexture(src: string) {
  let t = textures.get(src)
  if (!t) {
    t = new THREE.TextureLoader().load(src); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4
    textures.set(src, t)
    // Not kept for ever: a few dozen at most.
    if (textures.size > 48) { const first = textures.keys().next().value as string; textures.get(first)?.dispose(); textures.delete(first) }
  }
  return t
}
