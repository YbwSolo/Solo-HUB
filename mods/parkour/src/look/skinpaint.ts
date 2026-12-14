import * as THREE from 'three'
import type { Tattoo } from './tattoos'

/**
 * The arms' skin as something you can draw on. For every texel of the skin's picture that lies on an arm it knows
 * where on the arm that is (in the arms' rest pose), so a brush is a ball in space, not a blot on the flat
 * picture: a stroke carries on over the picture's seams, and a pasted image is thrown onto the arm like a
 * projector's slide. Layers, bottom to top: the skin itself, a ready-made sleeve (look/tattoos.ts), what the
 * player painted, the images they placed. Glowing ink also goes into a second picture, the skin's emissive map.
 */
export const SKIN_SIZE = 2048
/**
 * The same painting on anything else with a picture laid over it (a piece of clothing, the runner's body):
 * its shape as it rests, and a length to size brushes and images by where the arms use a forearm.
 */
export type Surface = { geometry: THREE.BufferGeometry; unit: number }
export type PaintOptions = { size?: number; key?: string; /** Cloth: paint lies on it opaque, over a plain colour that can be changed. */ cloth?: boolean; /** The runner's body: a plain skin colour that can be changed, and ink that sits in it as on the arms. */ body?: boolean }
/** A colour held under the bloom, as the game's cloth and skin are (look/ped.ts `held`), for a picture's own texels. */
const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
function heldInto(o: Uint8ClampedArray, k: number, r: number, g: number, b: number) {
  const lum = 0.2126 * LIN[r | 0] + 0.7152 * LIN[g | 0] + 0.0722 * LIN[b | 0]
  const f = (0.72 * Math.min(1, (0.32 / Math.max(lum, 0.01)) ** 0.9)) ** (1 / 2.2)
  o[k] = r * f; o[k + 1] = g * f; o[k + 2] = b * f
}

export type Sticker = {
  id: string
  /** The picture, as a data URL. */
  src: string
  /** Where it is centred, the way it faces, and which way is its top: in the arms' rest pose. */
  p: [number, number, number]; n: [number, number, number]; t: [number, number, number]
  /** How big across, in forearm lengths. */
  size: number
  /** Turned by this much (radians). */
  rot: number
  alpha: number
  /** As ink: the picture's dark parts become ink of `tint` and its light parts bare skin. Otherwise its own colours. */
  ink: boolean
  tint: [number, number, number]
  glow: boolean
}
export type Brush = { colour: [number, number, number]; radius: number; opacity: number; hardness: number; erase: boolean; glow: boolean }
type Saved = { v: 1; paint: string; glow: string; stickers: Sticker[] }
const KEY = 'runaway-ink'
const INK: [number, number, number] = [22, 30, 38]

const FLAT = { u: 0, v: 0 }

export class SkinPaint {
  readonly canvas = document.createElement('canvas')
  readonly glowCanvas = document.createElement('canvas')
  readonly texture: THREE.CanvasTexture
  readonly glowTexture: THREE.CanvasTexture
  /** The arms in their rest pose, for the studio to show and to aim at. */
  readonly geometry = new THREE.BufferGeometry()
  /** A forearm's length: the measure brushes and images are sized by. */
  forearm = 1
  /** The picture's side, in texels. */
  readonly S: number
  private key: string
  private cloth: boolean
  /** Over a plain colour (cloth, the body) and not a picture of skin. */
  private plain: boolean
  private baseColour: [number, number, number] = [255, 255, 255]
  /** The middle of each forearm and hand, to look at. */
  readonly focus: { left: THREE.Vector3; right: THREE.Vector3 } = { left: new THREE.Vector3(), right: new THREE.Vector3() }
  stickers: Sticker[] = []
  /** Called when something the player made has changed (after it is kept). */
  onChange: () => void = () => {}

  private g = this.canvas.getContext('2d', { willReadFrequently: true })!
  private gg = this.glowCanvas.getContext('2d', { willReadFrequently: true })!
  private out!: ImageData
  private glowOut!: ImageData
  private count = 0
  private texel!: Uint32Array
  private pos!: Float32Array
  private nor!: Float32Array
  private armU!: Float32Array
  private armV!: Float32Array
  private base!: Uint8Array
  private sleeve!: Uint8Array
  private paint!: Uint8Array
  private glow!: Uint8Array
  private stick!: Uint8Array
  private stickGlow!: Uint8Array
  private cellStart!: Uint32Array
  private cellItems!: Uint32Array
  private gridMin = new THREE.Vector3()
  private gridN = [1, 1, 1]
  private cell = 1
  private mirrorAt = new THREE.Vector3()
  private mirrorAxis = new THREE.Vector3(1, 0, 0)
  private dirty: [number, number, number, number] | null = null
  private glowDirty = false
  private hasGlow = false
  private images = new Map<string, ImageData>()
  private undos: { paint: Uint8Array; glow: Uint8Array }[] = []
  private redos: { paint: Uint8Array; glow: Uint8Array }[] = []
  private cover: Float32Array | null = null
  private before: { paint: Uint8Array; glow: Uint8Array } | null = null
  private touched = false
  private keepTimer = 0

  /**
   * On the arms: their skinned mesh and the skin's own picture. On anything else: its shape at rest and the
   * plain colour it starts as.
   */
  constructor(on: THREE.SkinnedMesh | Surface, own: HTMLCanvasElement | number, options: PaintOptions = {}) {
    const S = this.S = options.size ?? SKIN_SIZE
    this.key = options.key ?? KEY; this.cloth = !!options.cloth; this.plain = this.cloth || !!options.body
    for (const c of [this.canvas, this.glowCanvas]) { c.width = S; c.height = S }
    this.g.imageSmoothingQuality = 'high'
    if (typeof own === 'number') { this.baseColour = [(own >> 16) & 255, (own >> 8) & 255, own & 255]; this.g.fillStyle = `rgb(${this.baseColour.join(',')})`; this.g.fillRect(0, 0, S, S) }
    else this.g.drawImage(own, 0, 0, S, S)
    this.out = this.g.getImageData(0, 0, S, S)
    this.gg.fillStyle = '#000'; this.gg.fillRect(0, 0, S, S)
    this.glowOut = this.gg.getImageData(0, 0, S, S)
    const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t }
    this.texture = tex(this.canvas); this.glowTexture = tex(this.glowCanvas)
    this.bake(on)
    if (this.plain) { const o = this.out.data, c = this.baseColour; for (let k = 0; k < o.length; k += 4) heldInto(o, k, c[0], c[1], c[2]); this.composeAll(); this.dirty = [0, 0, S - 1, S - 1]; this.flush() }
    this.load()
  }

  /** The plain colour under the paint (cloth only). */
  setBase(colour: number) {
    const c: [number, number, number] = [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255]
    if (c[0] === this.baseColour[0] && c[1] === this.baseColour[1] && c[2] === this.baseColour[2]) return
    this.baseColour = c
    for (let i = 0; i < this.count; i++) { this.base[i * 3] = c[0]; this.base[i * 3 + 1] = c[1]; this.base[i * 3 + 2] = c[2] }
    // The gaps between the picture's islands too, so no other colour is dragged in at a seam.
    const o = this.out.data
    for (let k = 0; k < o.length; k += 4) heldInto(o, k, c[0], c[1], c[2])
    this.composeAll(); this.dirty = [0, 0, this.S - 1, this.S - 1]; this.flush()
  }
  /** Whether anything has been made on it: paint, or an image placed. */
  get made() { return this.stickers.length > 0 || this.painted }

  // ---- The map from the picture to the arm.

  private bake(on: THREE.SkinnedMesh | Surface) {
    const S = this.S
    const mesh = (on as THREE.SkinnedMesh).isSkinnedMesh ? on as THREE.SkinnedMesh : null, plain = mesh ? null : on as Surface
    const src = mesh ? mesh.geometry : plain!.geometry, pos = src.getAttribute('position'), nor = src.getAttribute('normal'), uv = src.getAttribute('uv'), skinIndex = src.getAttribute('skinIndex'), index = src.getIndex()
    const bones = mesh ? mesh.skeleton.bones : [], inverses = mesh ? mesh.skeleton.boneInverses : []
    const at = (name: string) => { const i = bones.findIndex(b => b.name === name); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(inverses[i].clone().invert()) }
    const arm = (side: 'Left' | 'Right') => {
      const elbow = at(`mixamorig${side}ForeArm`) ?? new THREE.Vector3(side === 'Left' ? 0.3 : -0.3, 0, 0), wrist = at(`mixamorig${side}Hand`) ?? new THREE.Vector3(side === 'Left' ? 0.55 : -0.55, 0, 0)
      const axis = wrist.clone().sub(elbow), len = axis.length()
      axis.divideScalar(len)
      const n = new THREE.Vector3(0, 1, 0).cross(axis)
      if (n.lengthSq() < 1e-4) n.set(1, 0, 0).cross(axis)
      n.normalize()
      return { elbow, wrist, axis, len, n, b: axis.clone().cross(n) }
    }
    const L = arm('Left'), R = arm('Right')
    this.forearm = plain ? plain.unit : (L.len + R.len) / 2
    this.focus.left.copy(L.elbow).lerp(L.wrist, 0.8); this.focus.right.copy(R.elbow).lerp(R.wrist, 0.8)
    this.mirrorAt.copy(L.elbow).add(R.elbow).multiplyScalar(0.5)
    this.mirrorAxis.copy(L.elbow).sub(R.elbow).normalize()
    if (plain) {
      // Looked at from its middle; mirrored left to right.
      src.computeBoundingBox(); src.boundingBox!.getCenter(this.focus.left); this.focus.right.copy(this.focus.left)
      this.mirrorAt.copy(this.focus.left); this.mirrorAxis.set(1, 0, 0)
    }

    // The arms as they rest: positions and normals through the bind matrix.
    const count = pos.count, P = new Float32Array(count * 3), N = new Float32Array(count * 3), right = new Uint8Array(count)
    const v = new THREE.Vector3(), bind = mesh ? mesh.bindMatrix : new THREE.Matrix4(), nm = new THREE.Matrix3().getNormalMatrix(bind)
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(bind); P.set([v.x, v.y, v.z], i * 3)
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], i * 3)
      right[i] = mesh && (bones[skinIndex.getX(i)]?.name ?? '').includes('Right') ? 1 : 0
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(P, 3))
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(N, 3))
    this.geometry.setAttribute('uv', uv.clone())
    if (index) this.geometry.setIndex(index.clone())
    this.geometry.computeBoundingBox(); this.geometry.computeBoundingSphere()

    // Which triangle owns each texel: one it is inside, or failing that one it is within a couple of texels of
    // (so the picture's filtering never drags bare skin in across a seam).
    const owner = new Int32Array(S * S).fill(-1), inside = new Uint8Array(S * S)
    const tris = index ? index.count : count
    const corner = (t: number, k: number) => index ? index.getX(t + k) : t + k
    for (let t = 0; t < tris; t += 3) {
      const ia = corner(t, 0), ib = corner(t, 1), ic = corner(t, 2)
      // (A piece of clothing may lay an island outside the square: it is brought back into it, as the picture repeats.)
      const ox = Math.floor(Math.min(uv.getX(ia), uv.getX(ib), uv.getX(ic)) + 1e-6), oy = Math.floor(Math.min(uv.getY(ia), uv.getY(ib), uv.getY(ic)) + 1e-6)
      const ax = (uv.getX(ia) - ox) * S, ay = (uv.getY(ia) - oy) * S, bx = (uv.getX(ib) - ox) * S, by = (uv.getY(ib) - oy) * S, cx = (uv.getX(ic) - ox) * S, cy = (uv.getY(ic) - oy) * S
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (Math.abs(area) < 1e-6) continue
      // A texel's distance outside an edge is its (negative) weight times the area over that edge's length.
      const ea = Math.hypot(cx - bx, cy - by), eb = Math.hypot(ax - cx, ay - cy), ec = Math.hypot(bx - ax, by - ay), A = Math.abs(area), skirt = 2.5
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - skirt)), x1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx) + skirt))
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - skirt)), y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by, cy) + skirt))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5
        const wa = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, wb = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, wc = 1 - wa - wb
        const k = y * S + x
        if (wa >= 0 && wb >= 0 && wc >= 0) { owner[k] = t; inside[k] = 1; continue }
        if (inside[k] || owner[k] >= 0) continue
        if (wa * A / ea > -skirt && wb * A / eb > -skirt && wc * A / ec > -skirt) owner[k] = t
      }
    }
    let n = 0
    for (let k = 0; k < S * S; k++) if (owner[k] >= 0) n++
    this.count = n
    this.texel = new Uint32Array(n); this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3)
    this.armU = new Float32Array(n); this.armV = new Float32Array(n)
    this.base = new Uint8Array(n * 3); this.sleeve = new Uint8Array(n)
    this.paint = new Uint8Array(n * 4); this.glow = new Uint8Array(n); this.stick = new Uint8Array(n * 4); this.stickGlow = new Uint8Array(n)
    const q = new THREE.Vector3()
    const where = (i: number) => {
      const s = right[i] ? R : L
      q.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(s.elbow)
      const along = q.dot(s.axis)
      q.addScaledVector(s.axis, -along)
      return { u: Math.atan2(q.dot(s.b), q.dot(s.n)) / (Math.PI * 2) + 0.5, v: along / s.len }
    }
    const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity)
    let i = 0
    const d = this.out.data
    for (let k = 0; k < S * S; k++) {
      const t = owner[k]
      if (t < 0) continue
      const ia = corner(t, 0), ib = corner(t, 1), ic = corner(t, 2)
      // (A piece of clothing may lay an island outside the square: it is brought back into it, as the picture repeats.)
      const ox = Math.floor(Math.min(uv.getX(ia), uv.getX(ib), uv.getX(ic)) + 1e-6), oy = Math.floor(Math.min(uv.getY(ia), uv.getY(ib), uv.getY(ic)) + 1e-6)
      const ax = (uv.getX(ia) - ox) * S, ay = (uv.getY(ia) - oy) * S, bx = (uv.getX(ib) - ox) * S, by = (uv.getY(ib) - oy) * S, cx = (uv.getX(ic) - ox) * S, cy = (uv.getY(ic) - oy) * S
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay), px = (k % S) + 0.5, py = Math.floor(k / S) + 0.5
      let wa = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, wb = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, wc = 1 - wa - wb
      // A texel in the skirt lies just outside its triangle: it takes the nearest place on it. (Carried on outwards
      // instead, a sliver of a triangle threw its skirt kilometres away, and the grid below could not be made.)
      if (wa < 0 || wb < 0 || wc < 0) { wa = Math.max(0, wa); wb = Math.max(0, wb); wc = Math.max(0, wc); const sum = wa + wb + wc || 1; wa /= sum; wb /= sum; wc /= sum }
      for (let c = 0; c < 3; c++) {
        this.pos[i * 3 + c] = wa * P[ia * 3 + c] + wb * P[ib * 3 + c] + wc * P[ic * 3 + c]
        this.nor[i * 3 + c] = wa * N[ia * 3 + c] + wb * N[ib * 3 + c] + wc * N[ic * 3 + c]
      }
      const nl = Math.hypot(this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]) || 1
      for (let c = 0; c < 3; c++) this.nor[i * 3 + c] /= nl
      // Round the arm and down it, for the ready-made sleeves; a triangle across the seam at the back is unwrapped.
      const A_ = plain ? FLAT : where(ia), B_ = plain ? FLAT : where(ib), C_ = plain ? FLAT : where(ic), top = Math.max(A_.u, B_.u, C_.u)
      for (const w of [A_, B_, C_]) if (top - w.u > 0.5) w.u += 1
      let uu = (wa * A_.u + wb * B_.u + wc * C_.u) % 1
      if (uu < 0) uu += 1
      this.armU[i] = right[ia] ? 1 - uu : uu
      this.armV[i] = wa * A_.v + wb * B_.v + wc * C_.v
      this.texel[i] = k
      if (this.plain) { this.base[i * 3] = this.baseColour[0]; this.base[i * 3 + 1] = this.baseColour[1]; this.base[i * 3 + 2] = this.baseColour[2] }
      else { this.base[i * 3] = d[k * 4]; this.base[i * 3 + 1] = d[k * 4 + 1]; this.base[i * 3 + 2] = d[k * 4 + 2] }
      min.min(q.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2])); max.max(q)
      i++
    }
    // A grid of boxes over the arms, each with the texels in it: what a brush asks for those near it.
    this.cell = this.forearm / 22
    this.gridMin.copy(min).subScalar(this.cell * 0.5)
    this.gridN = [0, 1, 2].map(c => Math.max(1, Math.ceil((max.getComponent(c) - this.gridMin.getComponent(c)) / this.cell) + 1))
    const cells = this.gridN[0] * this.gridN[1] * this.gridN[2]
    const of = new Uint32Array(n)
    this.cellStart = new Uint32Array(cells + 1)
    for (let j = 0; j < n; j++) { const c = this.cellOf(this.pos[j * 3], this.pos[j * 3 + 1], this.pos[j * 3 + 2]); of[j] = c; this.cellStart[c + 1]++ }
    for (let c = 0; c < cells; c++) this.cellStart[c + 1] += this.cellStart[c]
    const fill = this.cellStart.slice(0, cells)
    this.cellItems = new Uint32Array(n)
    for (let j = 0; j < n; j++) this.cellItems[fill[of[j]]++] = j
  }

  private cellOf(x: number, y: number, z: number) {
    const c = this.cell, [nx, ny, nz] = this.gridN
    const ix = Math.min(nx - 1, Math.max(0, Math.floor((x - this.gridMin.x) / c))), iy = Math.min(ny - 1, Math.max(0, Math.floor((y - this.gridMin.y) / c))), iz = Math.min(nz - 1, Math.max(0, Math.floor((z - this.gridMin.z) / c)))
    return ix + nx * (iy + ny * iz)
  }

  /** Every texel within `r` of `p`. */
  private near(p: THREE.Vector3, r: number, each: (i: number, dist: number) => void) {
    const c = this.cell, [nx, ny, nz] = this.gridN, m = this.gridMin
    const x0 = Math.max(0, Math.floor((p.x - r - m.x) / c)), x1 = Math.min(nx - 1, Math.floor((p.x + r - m.x) / c))
    const y0 = Math.max(0, Math.floor((p.y - r - m.y) / c)), y1 = Math.min(ny - 1, Math.floor((p.y + r - m.y) / c))
    const z0 = Math.max(0, Math.floor((p.z - r - m.z) / c)), z1 = Math.min(nz - 1, Math.floor((p.z + r - m.z) / c))
    const r2 = r * r, P = this.pos
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const cell = x + nx * (y + ny * z)
      for (let k = this.cellStart[cell], e = this.cellStart[cell + 1]; k < e; k++) {
        const i = this.cellItems[k], dx = P[i * 3] - p.x, dy = P[i * 3 + 1] - p.y, dz = P[i * 3 + 2] - p.z, d2 = dx * dx + dy * dy + dz * dz
        if (d2 < r2) each(i, Math.sqrt(d2))
      }
    }
  }

  /** The same place on the other arm. */
  mirror(p: THREE.Vector3, n: THREE.Vector3) {
    const a = this.mirrorAxis
    return { p: p.clone().addScaledVector(a, -2 * p.clone().sub(this.mirrorAt).dot(a)), n: n.clone().addScaledVector(a, -2 * n.dot(a)) }
  }

  // ---- Putting the layers together.

  private mark(i: number) {
    const k = this.texel[i], x = k % this.S, y = (k - x) / this.S, d = this.dirty
    if (!d) this.dirty = [x, y, x, y]
    else { if (x < d[0]) d[0] = x; if (y < d[1]) d[1] = y; if (x > d[2]) d[2] = x; if (y > d[3]) d[3] = y }
  }

  private compose(i: number) {
    const b = this.base, o = this.out.data, k = this.texel[i] * 4
    let r = b[i * 3], g = b[i * 3 + 1], bl = b[i * 3 + 2]
    // Ink sits under the skin: never quite opaque, and a touch of the skin's own light and shade stays in it.
    const shade = this.cloth ? 1 : 0.72 + 0.28 * Math.min(1, (r * 0.3 + g * 0.5 + bl * 0.2) / 200), most = this.cloth ? 1 : 0.93
    const s = this.sleeve[i] / 255 * 0.86
    if (s > 0) { r = r * (1 - s) + INK[0] * s; g = g * (1 - s) + INK[1] * s; bl = bl * (1 - s) + INK[2] * s }
    let er = 0, eg = 0, eb = 0
    for (const [layer, glow] of [[this.paint, this.glow], [this.stick, this.stickGlow]] as const) {
      const a = layer[i * 4 + 3] / 255 * most
      if (a <= 0) continue
      const lr = layer[i * 4], lg = layer[i * 4 + 1], lb = layer[i * 4 + 2], gl = glow[i] / 255
      const sh = shade + (1 - shade) * gl
      r = r * (1 - a) + lr * sh * a; g = g * (1 - a) + lg * sh * a; bl = bl * (1 - a) + lb * sh * a
      if (gl > 0) { const e = gl * a; er = Math.max(er * (1 - a), lr * e); eg = Math.max(eg * (1 - a), lg * e); eb = Math.max(eb * (1 - a), lb * e) } else { er *= 1 - a; eg *= 1 - a; eb *= 1 - a }
    }
    if (this.plain) heldInto(o, k, r, g, bl); else { o[k] = r; o[k + 1] = g; o[k + 2] = bl }
    const e = this.glowOut.data
    if (er + eg + eb > 0 || e[k] + e[k + 1] + e[k + 2] > 0) { e[k] = er; e[k + 1] = eg; e[k + 2] = eb; this.glowDirty = true; if (er + eg + eb > 0) this.hasGlow = true }
    this.mark(i)
  }

  private composeAll() { for (let i = 0; i < this.count; i++) this.compose(i) }

  /** Send what has changed to the pictures. Call once a frame while drawing; cheap when nothing has. */
  flush() {
    const d = this.dirty
    if (!d) return
    const w = d[2] - d[0] + 1, h = d[3] - d[1] + 1
    this.g.putImageData(this.out, 0, 0, d[0], d[1], w, h)
    this.texture.needsUpdate = true
    if (this.glowDirty) { this.gg.putImageData(this.glowOut, 0, 0, d[0], d[1], w, h); this.glowTexture.needsUpdate = true; this.glowDirty = false }
    this.dirty = null
  }

  /** Whether anything on the arms glows (the skin's material only needs its emissive map then). */
  get glows() { return this.hasGlow }
  get painted() { for (let i = 3; i < this.paint.length; i += 4) if (this.paint[i]) return true; return false }

  // ---- The ready-made sleeves.

  setSleeve(tattoo: Tattoo | null) {
    this.sleeve.fill(0)
    if (tattoo) {
      const SW = 512, SH = 1024, sheet = document.createElement('canvas')
      sheet.width = SW; sheet.height = SH
      const sg = sheet.getContext('2d', { willReadFrequently: true })!
      tattoo.draw(sg, SW, SH)
      const ink = sg.getImageData(0, 0, SW, SH).data
      for (let i = 0; i < this.count; i++) {
        const su = this.armU[i], sv = this.armV[i]
        if (sv < 0.25 || sv > 1.5) continue
        // The sheet's forearm (its top two thirds) goes on the part of the forearm you can see: the wrist end.
        const down = sv < 1 ? (sv - 0.25) / 0.75 * 0.66 : 0.66 + (sv - 1) / 0.5 * 0.34
        const tx = Math.min(SW - 1, Math.floor(su * SW)), ty = Math.min(SH - 1, Math.floor(down * SH))
        this.sleeve[i] = ink[(ty * SW + tx) * 4 + 3]
      }
    }
    this.composeAll(); this.flush()
  }

  // ---- Painting.

  beginStroke() {
    this.before = { paint: this.paint.slice(), glow: this.glow.slice() }
    this.cover = new Float32Array(this.count)
    this.touched = false
  }

  /** One dab of the brush: a ball at `p` on skin facing `n`. Within a stroke, dabs build up to the brush's opacity, not past it. */
  stamp(p: THREE.Vector3, n: THREE.Vector3, brush: Brush) {
    const cover = this.cover, before = this.before
    if (!cover || !before) return
    const r = brush.radius, N = this.nor, hard = Math.min(0.98, brush.hardness), [cr, cg, cb] = brush.colour
    this.near(p, r, (i, dist) => {
      // Only skin facing the brush: not the far side of a finger.
      if (N[i * 3] * n.x + N[i * 3 + 1] * n.y + N[i * 3 + 2] * n.z < 0.05) return
      const f = dist / r, fall = f <= hard ? 1 : 1 - (f - hard) / (1 - hard), a = brush.opacity * fall * fall * (3 - 2 * fall)
      if (a <= cover[i]) return
      cover[i] = a
      const pa = before.paint[i * 4 + 3] / 255, o = i * 4
      if (brush.erase) {
        this.paint[o + 3] = Math.round(pa * (1 - a) * 255); this.glow[i] = Math.round(before.glow[i] * (1 - a))
      } else {
        const oa = a + pa * (1 - a)
        this.paint[o] = (cr * a + before.paint[o] * pa * (1 - a)) / oa
        this.paint[o + 1] = (cg * a + before.paint[o + 1] * pa * (1 - a)) / oa
        this.paint[o + 2] = (cb * a + before.paint[o + 2] * pa * (1 - a)) / oa
        this.paint[o + 3] = Math.round(oa * 255)
        this.glow[i] = Math.round(brush.glow ? before.glow[i] + (255 - before.glow[i]) * a : before.glow[i] * (1 - a))
      }
      this.touched = true
      this.compose(i)
    })
  }

  endStroke() {
    if (this.touched && this.before) { this.undos.push(this.before); if (this.undos.length > 24) this.undos.shift(); this.redos.length = 0; this.keepSoon() }
    this.before = null; this.cover = null
  }

  get canUndo() { return this.undos.length > 0 }
  get canRedo() { return this.redos.length > 0 }
  undo() { this.swap(this.undos, this.redos) }
  redo() { this.swap(this.redos, this.undos) }
  private swap(from: { paint: Uint8Array; glow: Uint8Array }[], to: { paint: Uint8Array; glow: Uint8Array }[]) {
    const was = from.pop()
    if (!was) return
    to.push({ paint: this.paint, glow: this.glow })
    this.paint = was.paint; this.glow = was.glow
    this.recount(); this.keepSoon()
  }

  /** Wipe what was painted (it can be undone). */
  clearPaint() {
    if (!this.painted) return
    this.undos.push({ paint: this.paint, glow: this.glow }); this.redos.length = 0
    this.paint = new Uint8Array(this.count * 4); this.glow = new Uint8Array(this.count)
    this.recount(); this.keepSoon()
  }

  private recount() {
    this.hasGlow = false
    this.glowOut.data.fill(0); for (let k = 3; k < this.glowOut.data.length; k += 4) this.glowOut.data[k] = 255
    this.glowDirty = true
    this.composeAll(); this.dirty = [0, 0, this.S - 1, this.S - 1]; this.flush()
  }

  // ---- Images thrown onto the arm.

  /** Read a picture file into a sticker's `src`: no bigger than it needs to be. */
  static async prepare(file: Blob): Promise<string> {
    const url = URL.createObjectURL(file)
    try {
      const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('not a picture')); i.src = url })
      const k = Math.min(1, 384 / Math.max(img.width, img.height)), c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      return c.toDataURL('image/png')
    } finally { URL.revokeObjectURL(url) }
  }

  private async image(s: Sticker) {
    const had = this.images.get(s.src)
    if (had) return had
    const img = await new Promise<HTMLImageElement | null>(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = s.src })
    if (!img) return null
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0)
    const data = g.getImageData(0, 0, c.width, c.height)
    this.images.set(s.src, data)
    return data
  }

  /** Whether a picture has see-through parts already (then it is better placed in its own colours). */
  async hasAlpha(src: string) {
    const d = await this.image({ src } as Sticker)
    if (!d) return false
    let clear = 0
    for (let i = 3; i < d.data.length; i += 16) if (d.data[i] < 128) clear++
    return clear > d.data.length / 16 * 0.05
  }

  /** Lay every placed image (and `ghost`, one being positioned) onto the arm again. */
  async restick(ghost: Sticker | null = null) {
    const list = ghost ? [...this.stickers.filter(s => s.id !== ghost.id), ghost] : this.stickers
    const pictures = await Promise.all(list.map(s => this.image(s)))
    this.stick.fill(0); this.stickGlow.fill(0)
    const p = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3()
    list.forEach((s, li) => {
      const img = pictures[li]
      if (!img) return
      p.fromArray(s.p); n.fromArray(s.n).normalize()
      // The picture's top, square to the way it faces, then turned.
      t.fromArray(s.t).addScaledVector(n, -t.fromArray(s.t).dot(n)).normalize().applyAxisAngle(n, s.rot)
      b.crossVectors(n, t)
      const aspect = img.width / img.height, half = s.size * this.forearm / 2, hx = aspect >= 1 ? half : half * aspect, hy = aspect >= 1 ? half / aspect : half
      const P = this.pos, N = this.nor, d = img.data, W = img.width, H = img.height
      this.near(p, Math.hypot(hx, hy) * 1.15, i => {
        const facing = N[i * 3] * n.x + N[i * 3 + 1] * n.y + N[i * 3 + 2] * n.z
        if (facing < 0.12) return
        q.set(P[i * 3] - p.x, P[i * 3 + 1] - p.y, P[i * 3 + 2] - p.z)
        const x = -q.dot(b) / hx, y = q.dot(t) / hy
        if (x < -1 || x > 1 || y < -1 || y > 1 || Math.abs(q.dot(n)) > half * 1.3) return
        // Bilinear from the picture.
        const fx = (x * 0.5 + 0.5) * (W - 1), fy = (0.5 - y * 0.5) * (H - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), tx = fx - x0, ty = fy - y0
        const at = (c: number) => (d[(y0 * W + x0) * 4 + c] * (1 - tx) + d[(y0 * W + x1) * 4 + c] * tx) * (1 - ty) + (d[(y1 * W + x0) * 4 + c] * (1 - tx) + d[(y1 * W + x1) * 4 + c] * tx) * ty
        let r = at(0), g = at(1), bl = at(2), a = at(3) / 255
        if (s.ink) {
          // Dark is ink, light is skin: paper white and a scan's grey both drop out.
          const dark = 1 - (r * 0.3 + g * 0.5 + bl * 0.2) / 255, k = Math.min(1, Math.max(0, (dark - 0.12) / 0.5))
          a *= k * k * (3 - 2 * k); r = s.tint[0]; g = s.tint[1]; bl = s.tint[2]
        }
        // Fade where the arm turns away, so the picture does not smear round the side.
        a *= s.alpha * Math.min(1, (facing - 0.12) / 0.25)
        if (a <= 0.004) return
        const o = i * 4, pa = this.stick[o + 3] / 255, oa = a + pa * (1 - a)
        this.stick[o] = (r * a + this.stick[o] * pa * (1 - a)) / oa; this.stick[o + 1] = (g * a + this.stick[o + 1] * pa * (1 - a)) / oa; this.stick[o + 2] = (bl * a + this.stick[o + 2] * pa * (1 - a)) / oa
        this.stick[o + 3] = Math.round(oa * 255)
        this.stickGlow[i] = Math.round(s.glow ? this.stickGlow[i] + (255 - this.stickGlow[i]) * a : this.stickGlow[i] * (1 - a))
      })
    })
    this.recount()
  }

  /**
   * Lift what is drawn round `p` (on skin facing `n`, `top` being up, `half` the reach) off as a picture of
   * itself, so it can be kept and put somewhere else: on the other arm, or on the body. '' if nothing is there.
   */
  lift(p: THREE.Vector3, n: THREE.Vector3, top: THREE.Vector3, half: number) {
    const R = 256, c = document.createElement('canvas'); c.width = c.height = R
    const g = c.getContext('2d')!, img = g.createImageData(R, R), d = img.data
    const t = top.clone().addScaledVector(n, -top.dot(n)).normalize(), b = new THREE.Vector3().crossVectors(n, t), q = new THREE.Vector3()
    const P = this.pos, N = this.nor
    let any = 0
    this.near(p, half * 1.45, i => {
      if (N[i * 3] * n.x + N[i * 3 + 1] * n.y + N[i * 3 + 2] * n.z < 0.1) return
      q.set(P[i * 3] - p.x, P[i * 3 + 1] - p.y, P[i * 3 + 2] - p.z)
      const x = -q.dot(b) / half, y = q.dot(t) / half
      if (x < -1 || x > 1 || y < -1 || y > 1 || Math.abs(q.dot(n)) > half) return
      // The paint, then the images over it, as they lie.
      let r = 0, gr = 0, bl = 0, a = 0
      for (const layer of [this.paint, this.stick]) {
        const la = layer[i * 4 + 3] / 255
        if (la <= 0) continue
        const oa = la + a * (1 - la)
        r = (layer[i * 4] * la + r * a * (1 - la)) / oa; gr = (layer[i * 4 + 1] * la + gr * a * (1 - la)) / oa; bl = (layer[i * 4 + 2] * la + bl * a * (1 - la)) / oa; a = oa
      }
      if (a <= 0.02) return
      const k = (Math.round((0.5 - y * 0.5) * (R - 1)) * R + Math.round((x * 0.5 + 0.5) * (R - 1))) * 4
      if (a * 255 > d[k + 3]) { d[k] = r; d[k + 1] = gr; d[k + 2] = bl; d[k + 3] = a * 255; any++ }
    })
    if (any < 12) return ''
    // The picture's points are closer together than the skin's: the gaps between are filled from their neighbours.
    for (let pass = 0; pass < 2; pass++) {
      const from = d.slice()
      for (let y = 1; y < R - 1; y++) for (let x = 1; x < R - 1; x++) {
        const k = (y * R + x) * 4
        if (from[k + 3]) continue
        let r = 0, gr = 0, bl = 0, a = 0, m = 0
        for (const o of [-4, 4, -R * 4, R * 4]) { const w = from[k + o + 3]; if (w) { r += from[k + o]; gr += from[k + o + 1]; bl += from[k + o + 2]; a += w; m++ } }
        if (m >= 2) { d[k] = r / m; d[k + 1] = gr / m; d[k + 2] = bl / m; d[k + 3] = a / m }
      }
    }
    g.putImageData(img, 0, 0)
    return c.toDataURL('image/png')
  }

  /** Keep the placed images as they now are. */
  commitStickers() { this.keepSoon() }

  // ---- Keeping it.

  private keepSoon() {
    clearTimeout(this.keepTimer)
    this.keepTimer = window.setTimeout(() => { this.keep(); this.onChange() }, 900)
  }

  private layerUrl(rgba: (i: number, o: Uint8ClampedArray, k: number) => boolean) {
    const S = this.S, c = document.createElement('canvas'); c.width = S; c.height = S
    const g = c.getContext('2d')!, img = g.createImageData(S, S)
    let any = false
    for (let i = 0; i < this.count; i++) if (rgba(i, img.data, this.texel[i] * 4)) any = true
    if (!any) return ''
    g.putImageData(img, 0, 0)
    return c.toDataURL('image/png')
  }

  keep() {
    const paint = this.layerUrl((i, o, k) => { const a = this.paint[i * 4 + 3]; if (!a) return false; o[k] = this.paint[i * 4]; o[k + 1] = this.paint[i * 4 + 1]; o[k + 2] = this.paint[i * 4 + 2]; o[k + 3] = a; return true })
    const glow = this.layerUrl((i, o, k) => { const a = this.glow[i]; if (!a) return false; o[k] = o[k + 1] = o[k + 2] = 255; o[k + 3] = a; return true })
    const saved: Saved = { v: 1, paint, glow, stickers: this.stickers }
    try { if (this.plain && !this.made) localStorage.removeItem(this.key); else localStorage.setItem(this.key, JSON.stringify(saved)); return true } catch { return false }
  }

  private load() {
    let saved: Saved | null = null
    try { saved = JSON.parse(localStorage.getItem(this.key) ?? 'null') } catch { /* nothing kept */ }
    if (!saved || saved.v !== 1) return
    this.stickers = Array.isArray(saved.stickers) ? saved.stickers : []
    const read = (url: string) => new Promise<Uint8ClampedArray | null>(ok => {
      if (!url) { ok(null); return }
      const img = new Image()
      img.onload = () => { const S = this.S, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0, S, S); ok(g.getImageData(0, 0, S, S).data) }
      img.onerror = () => ok(null)
      img.src = url
    })
    Promise.all([read(saved.paint), read(saved.glow)]).then(([paint, glow]) => {
      for (let i = 0; i < this.count; i++) {
        const k = this.texel[i] * 4
        if (paint) { this.paint[i * 4] = paint[k]; this.paint[i * 4 + 1] = paint[k + 1]; this.paint[i * 4 + 2] = paint[k + 2]; this.paint[i * 4 + 3] = paint[k + 3] }
        if (glow) this.glow[i] = glow[k + 3]
      }
      return this.restick()
    }).then(() => this.onChange())
  }
}
