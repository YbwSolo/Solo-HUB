import * as THREE from 'three'
import { FLAT_SIZES, IMAGE_SIDE, WORDS_COLOUR, cleanImage, cleanText, type FlatKind, type FontKey, type Vec } from '../game/edit'

/**
 * How the things to look at are drawn (game/edit.ts, `FLATS`): a flat sheet standing on its base, its front
 * facing +z, with a picture on it. Words are drawn to a canvas in one of the game's fonts; a picture (drawn in
 * the editor or brought in from a file) is the small PNG kept in the map, used only as a picture.
 *
 * Each is made once, when it is added or changed in the editor, and never while a map is being run.
 */
/** The fonts, by the names the editor gives them: the game's own Barlow (bundled, SIL Open Font License), and the computer's own plain ones. */
export const FONT_FACE: Record<FontKey, { name: string; weight: string; family: string }> = {
  runaway: { name: 'Runaway (bold, slanted)', weight: 'italic 800', family: '"Barlow Condensed", "Arial Narrow", Impact, sans-serif' },
  condensed: { name: 'Tall', weight: '600', family: '"Barlow Condensed", "Arial Narrow", sans-serif' },
  plain: { name: 'Plain', weight: '600', family: 'Barlow, system-ui, sans-serif' },
  mono: { name: 'Typewriter', weight: '700', family: 'ui-monospace, Menlo, Consolas, "Courier New", monospace' },
  serif: { name: 'Book', weight: '700', family: 'Georgia, "Times New Roman", serif' },
}
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`

/** Words on a canvas shaped as the sheet is (`w` by `h` metres), as big as they fit. */
export function drawWords(canvas: HTMLCanvasElement, text: string, font: FontKey, colour: number, w: number, h: number) {
  const ratio = Math.max(0.05, w / Math.max(0.05, h))
  let cw = 1024, ch = Math.round(1024 / ratio)
  if (ch > 1024) { ch = 1024; cw = Math.round(1024 * ratio) }
  canvas.width = Math.max(32, cw); canvas.height = Math.max(32, ch)
  const g = canvas.getContext('2d')!, face = FONT_FACE[font] ?? FONT_FACE.runaway, lines = cleanText(text).split('\n')
  g.clearRect(0, 0, canvas.width, canvas.height)
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = hex(colour)
  let px = canvas.height / lines.length * 0.78
  g.font = `${face.weight} ${px}px ${face.family}`
  const widest = Math.max(...lines.map(l => g.measureText(l).width), 1)
  if (widest > canvas.width * 0.94) { px *= canvas.width * 0.94 / widest; g.font = `${face.weight} ${px}px ${face.family}` }
  // (A thin dark edge under the letters, so that words read on a light wall as on a dark one.)
  g.lineJoin = 'round'; g.lineWidth = Math.max(2, px * 0.07); g.strokeStyle = 'rgba(0, 0, 0, 0.45)'
  lines.forEach((l, i) => g.strokeText(l, canvas.width / 2, canvas.height * (i + 0.5) / lines.length))
  lines.forEach((l, i) => g.fillText(l, canvas.width / 2, canvas.height * (i + 0.5) / lines.length))
  return `${face.weight} ${Math.round(px)}px ${face.family}`
}

export type FlatLike = { kind: FlatKind; size?: Vec; text?: string; font?: FontKey; colour?: number; image?: string; glow?: boolean }
/** A word or a picture, made: its foot's middle at its origin. `userData.dispose` lets its texture go. */
export function makeFlat(it: FlatLike): THREE.Group {
  const [w, h] = it.size ?? FLAT_SIZES[it.kind], group = new THREE.Group()
  const canvas = document.createElement('canvas'), texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
  if (it.kind === 'words') {
    const redraw = () => { drawWords(canvas, it.text ?? 'Words', it.font ?? 'runaway', it.colour ?? WORDS_COLOUR, w, h); texture.needsUpdate = true }
    redraw()
    // (A font that had not come yet when it was drawn: drawn again when it has.)
    const face = FONT_FACE[it.font ?? 'runaway']
    document.fonts?.load(`${face.weight} 64px ${face.family.split(',')[0]}`).then(got => { if (got.length) redraw() }, () => {})
  } else {
    canvas.width = canvas.height = 2
    const src = cleanImage(it.image)
    if (src) {
      const img = new Image()
      img.onload = () => { canvas.width = Math.min(IMAGE_SIDE, img.naturalWidth || 1); canvas.height = Math.min(IMAGE_SIDE, img.naturalHeight || 1); canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height); texture.needsUpdate = true }
      img.src = src
    }
  }
  const look = it.glow
    ? new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, toneMapped: false, depthWrite: false })
    : new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, depthWrite: false })
  // (Drawn a hair in front of a wall it is put against, and never fighting it for the same depth.)
  look.polygonOffset = true; look.polygonOffsetFactor = -2; look.polygonOffsetUnits = -2
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), look)
  sheet.renderOrder = 2
  group.add(sheet)
  group.userData.dispose = () => { texture.dispose(); look.dispose(); sheet.geometry.dispose() }
  return group
}

/** A quick fingerprint of a picture, to tell when it has changed. */
export function printOf(s: string | undefined) {
  if (!s) return ''
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return `${s.length}:${(h >>> 0).toString(36)}`
}

/**
 * A picture from a file of the maker's own (PNG or JPG): made small enough to keep in a map, as a PNG. Null if
 * it is not a picture, or cannot be made small enough.
 */
export async function pictureFrom(file: Blob): Promise<{ image: string; w: number; h: number } | null> {
  if (file.size > 25 * 1024 * 1024 || !/^image\/(png|jpeg)$/.test(file.type)) return null
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { return null }
  const got = shrink(bmp, bmp.width, bmp.height)
  bmp.close?.()
  return got
}
/** A picture (a canvas, an image) as a PNG no bigger than a map may keep: tried at smaller sizes until it fits. */
export function shrink(src: CanvasImageSource, width: number, height: number): { image: string; w: number; h: number } | null {
  if (!(width > 0 && height > 0)) return null
  for (const side of [IMAGE_SIDE, 192, 160, 128, 96, 64]) {
    const k = Math.min(1, side / Math.max(width, height)), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k))
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h)
    const image = cleanImage(c.toDataURL('image/png'))
    if (image) return { image, w, h }
  }
  return null
}
