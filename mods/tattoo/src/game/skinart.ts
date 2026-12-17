import * as THREE from 'three'
import { INKS, type Design } from './designs'

// Everything drawn on the client's skin: the transfer paper, the stencil it leaves, the ink, the excess ink, the redness.
// The canvas is a square patch of skin; `toPatch` (in the session) maps a point on the skin into it.
export const SIZE = 1024
const PAD = 0.1   // the design sits inside the patch with a margin all round

export class SkinArt {
  readonly art = document.createElement('canvas')      // what the shader shows over the skin
  readonly texture: THREE.CanvasTexture
  readonly red = document.createElement('canvas')      // irritation, low resolution
  readonly redTexture: THREE.CanvasTexture
  private stencil = document.createElement('canvas')
  private ink = document.createElement('canvas')
  private smudge = document.createElement('canvas')
  private paperCv = document.createElement('canvas')
  private lineMask: Uint8Array                          // stencil line pixels (0/1) at 256
  private covered: Uint8Array                           // which line cells have been inked
  private fillMasks: { ink: string; mask: Uint8Array; got: Float32Array }[] = []
  dist!: Float32Array                                   // distance (px) to the nearest stencil line, at full size
  near!: Int32Array                                     // index of that nearest line pixel
  linePixels = 0
  drawnPx = 0; strayPx = 0; bleedPx = 0
  paper = { placed: false, wet: 0, peel: 0, pressed: 0 }  // peel 0 = on, 1 = off
  stencilShown = 0
  private dirty = true
  private highlight = 0

  constructor(public design: Design) {
    for (const c of [this.art, this.stencil, this.ink, this.smudge, this.paperCv]) { c.width = c.height = SIZE }
    this.red.width = this.red.height = 256
    this.texture = new THREE.CanvasTexture(this.art); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8
    this.redTexture = new THREE.CanvasTexture(this.red)
    this.lineMask = new Uint8Array(256 * 256); this.covered = new Uint8Array(256 * 256)
    this.drawStencil()
    this.buildFills()
    this.drawPaper()
    this.compose()
  }

  // design space (0..100) to canvas pixels
  private tx(g: CanvasRenderingContext2D) { const s = SIZE * (1 - 2 * PAD) / 100; g.setTransform(s, 0, 0, s, SIZE * PAD, SIZE * PAD) }

  private drawStencil() {
    const g = this.stencil.getContext('2d')!
    g.clearRect(0, 0, SIZE, SIZE); this.tx(g)
    g.lineCap = 'round'; g.lineJoin = 'round'
    g.strokeStyle = 'rgba(92, 40, 160, 0.85)'; g.lineWidth = 0.55
    for (const d of this.design.lines) g.stroke(new Path2D(d))
    g.setTransform(1, 0, 0, 1, 0, 0)
    // the distance field: lines rasterised at full size, then a two-pass chamfer
    const px = g.getImageData(0, 0, SIZE, SIZE).data
    const N = SIZE * SIZE, D = new Float32Array(N), I = new Int32Array(N)
    for (let i = 0; i < N; i++) { const on = px[i * 4 + 3] > 90; D[i] = on ? 0 : 1e9; I[i] = on ? i : -1 }
    const A = 1, Bd = Math.SQRT2
    const relax = (i: number, j: number, c: number) => { if (D[j] + c < D[i]) { D[i] = D[j] + c; I[i] = I[j] } }
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x
      if (x > 0) relax(i, i - 1, A); if (y > 0) { relax(i, i - SIZE, A); if (x > 0) relax(i, i - SIZE - 1, Bd); if (x < SIZE - 1) relax(i, i - SIZE + 1, Bd) }
    }
    for (let y = SIZE - 1; y >= 0; y--) for (let x = SIZE - 1; x >= 0; x--) {
      const i = y * SIZE + x
      if (x < SIZE - 1) relax(i, i + 1, A); if (y < SIZE - 1) { relax(i, i + SIZE, A); if (x < SIZE - 1) relax(i, i + SIZE + 1, Bd); if (x > 0) relax(i, i + SIZE - 1, Bd) }
    }
    this.dist = D; this.near = I
    // line cells at quarter size, for coverage
    let n = 0
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { if (D[(y * 4 + 2) * SIZE + x * 4 + 2] < 2.5) { this.lineMask[y * 256 + x] = 1; n++ } }
    this.linePixels = n
  }

  private buildFills() {
    const c = document.createElement('canvas'); c.width = c.height = 256
    const g = c.getContext('2d')!
    const byInk = new Map<string, string[]>()
    for (const f of this.design.fills) byInk.set(f.ink, [...(byInk.get(f.ink) ?? []), f.d])
    for (const [ink, ds] of byInk) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 256, 256)
      const s = 256 * (1 - 2 * PAD) / 100; g.setTransform(s, 0, 0, s, 256 * PAD, 256 * PAD)
      g.fillStyle = '#fff'; for (const d of ds) g.fill(new Path2D(d), 'evenodd')
      const px = g.getImageData(0, 0, 256, 256).data, mask = new Uint8Array(256 * 256)
      for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3] > 128 ? 1 : 0
      this.fillMasks.push({ ink, mask, got: new Float32Array(256 * 256) })
    }
  }
  inksNeeded() { return this.fillMasks.map(f => f.ink) }

  private drawPaper() {
    const g = this.paperCv.getContext('2d')!
    g.clearRect(0, 0, SIZE, SIZE)
    // thin hectograph paper: a faint lilac, half see-through, so the skin and the purple lines read through it
    g.fillStyle = 'rgba(214, 214, 228, 0.78)'
    const m = SIZE * 0.03; g.beginPath(); g.roundRect(m, m, SIZE - 2 * m, SIZE - 2 * m, 30); g.fill()
    // the carbon lines show through the paper, back to front
    g.save(); g.globalAlpha = 1; g.drawImage(this.stencil, 0, 0); g.drawImage(this.stencil, 0, 0); g.restore()
  }

  // --- the needle and the shader ---
  // A line of ink from a to b (patch pixels), with a needle of `width` px; `colour` an ink key; returns ink used (px).
  line(a: THREE.Vector2, b: THREE.Vector2, width: number, colour: string, mud = 0): number {
    const g = this.ink.getContext('2d')!
    const hex = INKS[colour]?.hex ?? '#111'
    const col = new THREE.Color(hex).lerp(new THREE.Color('#3a3530'), mud)
    g.lineCap = 'round'; g.lineJoin = 'round'
    g.strokeStyle = '#' + col.getHexString(); g.globalAlpha = 1; g.lineWidth = width
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.globalAlpha = 1
    // a little excess ink sits on the skin round the needle, to wipe away
    const s = this.smudge.getContext('2d')!
    s.fillStyle = 'rgba(20,18,22,0.05)'; s.beginPath(); s.arc(b.x + (Math.random() - 0.5) * 18, b.y + (Math.random() - 0.5) * 18, width * 2.6, 0, Math.PI * 2); s.fill()
    this.redden(b, width * 3, 0.06)
    const len = a.distanceTo(b)
    // score: line cells reached, and how much strayed
    const steps = Math.max(1, Math.ceil(len / 2))
    for (let k = 0; k <= steps; k++) {
      const x = a.x + (b.x - a.x) * k / steps, y = a.y + (b.y - a.y) * k / steps
      const ix = Math.round(x), iy = Math.round(y); if (ix < 0 || iy < 0 || ix >= SIZE || iy >= SIZE) continue
      const d = this.dist[iy * SIZE + ix]
      this.drawnPx++; if (d > width * 1.6 + 3) this.strayPx++
      const r = Math.ceil((width / 2 + 3) / 4), cx = ix >> 2, cy = iy >> 2
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) { const X = cx + ox, Y = cy + oy; if (X >= 0 && Y >= 0 && X < 256 && Y < 256 && this.lineMask[Y * 256 + X]) this.covered[Y * 256 + X] = 1 }
    }
    this.dirty = true
    return len
  }
  // A soft pass of shading: builds up with each pass.
  shade(p: THREE.Vector2, radius: number, colour: string, strength: number, mud = 0): number {
    const g = this.ink.getContext('2d')!
    const col = new THREE.Color(INKS[colour]?.hex ?? '#111').lerp(new THREE.Color('#3a3530'), mud)
    const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius)
    const c = `${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0}`
    grad.addColorStop(0, `rgba(${c},${0.22 * strength})`); grad.addColorStop(0.6, `rgba(${c},${0.12 * strength})`); grad.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = grad; g.beginPath(); g.arc(p.x, p.y, radius, 0, Math.PI * 2); g.fill()
    this.redden(p, radius * 1.4, 0.03 * strength)
    // count shading into the fill of this ink, or as bleed
    const cx = p.x / 4, cy = p.y / 4, r = radius / 4
    let inside = 0, outside = 0
    const fm = this.fillMasks.find(f => f.ink === colour)
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= 256 || y >= 256) continue
      const d = Math.hypot(x - cx, y - cy); if (d > r) continue
      const w = (1 - d / r) * 0.16 * strength, i = y * 256 + x
      let any = false
      for (const f of this.fillMasks) if (f.mask[i]) { any = true; if (f === fm) f.got[i] = Math.min(1, f.got[i] + w) }
      if (any && fm && fm.mask[i]) inside++; else if (!this.lineMask[i]) outside++
    }
    this.bleedPx += outside * 0.05 * strength
    this.dirty = true
    return radius * 0.02 * (inside + outside > 0 ? 1 : 0.2)
  }
  private redden(p: THREE.Vector2, r: number, a: number) {
    const g = this.red.getContext('2d')!
    const x = p.x / 4, y = p.y / 4, rr = r / 4
    const grad = g.createRadialGradient(x, y, 0, x, y, rr); grad.addColorStop(0, `rgba(255,255,255,${a})`); grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill()
    this.redTexture.needsUpdate = true
  }
  // The towel: lifts excess ink (and a little of the stencil) under it.
  wipe(p: THREE.Vector2, radius: number) {
    for (const [cv, k] of [[this.smudge, 0.35], [this.stencil, 0.04]] as const) {
      const g = cv.getContext('2d')!; g.globalCompositeOperation = 'destination-out'
      const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius); grad.addColorStop(0, `rgba(0,0,0,${k})`); grad.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = grad; g.beginPath(); g.arc(p.x, p.y, radius, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'
    }
    this.dirty = true
  }
  smudgeLeft(): number {
    const d = this.smudge.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data
    let s = 0; for (let i = 3; i < d.length; i += 64) s += d[i]; return s / (d.length / 64) / 255
  }

  // --- scores ---
  lineCoverage() { let n = 0; for (let i = 0; i < this.covered.length; i++) n += this.covered[i]; return this.linePixels ? n / this.linePixels : 1 }
  wander() { return this.drawnPx ? this.strayPx / this.drawnPx : 0 }
  fillCoverage(ink?: string) {
    let have = 0, need = 0
    for (const f of this.fillMasks) { if (ink && f.ink !== ink) continue; for (let i = 0; i < f.mask.length; i++) if (f.mask[i]) { need++; have += f.got[i] > 0.6 ? 1 : f.got[i] / 0.6 } }
    return need ? have / need : 1
  }
  bleed() { let need = 0; for (const f of this.fillMasks) for (let i = 0; i < f.mask.length; i++) need += f.mask[i]; return need ? Math.min(1, this.bleedPx / need) : 0 }
  // Missed lines glow while the helper key is held.
  setHighlight(v: number) { if (v !== this.highlight) { this.highlight = v; this.dirty = true } }

  // --- the paper ---
  place() { this.paper.placed = true; this.paper.peel = 0; this.dirty = true }
  spray(amount: number) { this.paper.wet = Math.min(1, this.paper.wet + amount); this.dirty = true }
  press(amount: number) { this.paper.pressed = Math.min(1, this.paper.pressed + amount); this.dirty = true }
  peelTo(v: number) {
    this.paper.peel = Math.max(this.paper.peel, Math.min(1, v))
    // what stays on the skin: the stencil, as strong as the paper was wet and pressed
    this.stencilShown = Math.min(1, 0.35 + 0.4 * this.paper.wet + 0.25 * this.paper.pressed)
    this.dirty = true
  }

  // Put the layers together for the shader. Cheap enough to do when something changed.
  compose(force = false) {
    if (!this.dirty && !force) return
    this.dirty = false
    const g = this.art.getContext('2d')!
    g.clearRect(0, 0, SIZE, SIZE)
    if (this.paper.peel > 0 || !this.paper.placed) {
      // the stencil shows where the paper has come away
      g.globalAlpha = this.paper.placed ? this.stencilShown : 0
      if (this.paper.placed && this.paper.peel < 1) { g.save(); g.beginPath(); this.peelPath(g, false); g.clip(); g.drawImage(this.stencil, 0, 0); g.restore() }
      else g.drawImage(this.stencil, 0, 0)
      g.globalAlpha = 1
    }
    if (this.highlight > 0) this.drawMissed(g)
    g.drawImage(this.ink, 0, 0)
    g.drawImage(this.smudge, 0, 0)
    if (this.paper.placed && this.paper.peel < 1) {
      g.save(); g.beginPath(); this.peelPath(g, true); g.clip()
      g.globalAlpha = 0.97 - this.paper.wet * 0.35
      g.drawImage(this.paperCv, 0, 0)
      // the lifted part: the paper's back, curling
      g.restore()
      if (this.paper.peel > 0) this.drawCurl(g)
    }
    this.texture.needsUpdate = true
  }
  // The paper comes off diagonally from the top-left corner.
  private peelPath(g: CanvasRenderingContext2D, onSkin: boolean) {
    // the fold is the line x + y = k; the paper still on the skin is beyond it
    const k = this.paper.peel * 2 * SIZE
    const poly = (pts: [number, number][]) => { g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath() }
    if (onSkin) {
      if (k <= SIZE) poly([[k, 0], [SIZE, 0], [SIZE, SIZE], [0, SIZE], [0, k]])
      else poly([[SIZE, k - SIZE], [SIZE, SIZE], [k - SIZE, SIZE]])
    } else {
      if (k <= SIZE) poly([[0, 0], [k, 0], [0, k]])
      else poly([[0, 0], [SIZE, 0], [SIZE, k - SIZE], [k - SIZE, SIZE], [0, SIZE]])
    }
  }
  private drawCurl(g: CanvasRenderingContext2D) {
    const k = this.paper.peel * 2 * SIZE, w = 60 + 40 * (1 - this.paper.peel)
    g.save(); g.globalAlpha = 0.85
    const a = { x: Math.min(SIZE, k), y: Math.max(0, k - SIZE) }, b = { x: Math.max(0, k - SIZE), y: Math.min(SIZE, k) }
    const grad = g.createLinearGradient(a.x, a.y, a.x - w, a.y - w); grad.addColorStop(0, 'rgba(235,232,225,1)'); grad.addColorStop(1, 'rgba(200,196,188,0)')
    g.fillStyle = grad; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x - w, b.y - w); g.lineTo(a.x - w, a.y - w); g.closePath(); g.fill()
    g.restore()
  }
  private drawMissed(g: CanvasRenderingContext2D) {
    g.save(); g.fillStyle = `rgba(80, 255, 200, ${0.55 * this.highlight})`
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = y * 256 + x; if (this.lineMask[i] && !this.covered[i]) g.fillRect(x * 4 - 1, y * 4 - 1, 6, 6) }
    g.restore()
  }
  // The finished piece on a card, for the photo at the end.
  photo(): HTMLCanvasElement {
    const c = document.createElement('canvas'); c.width = c.height = 512
    const g = c.getContext('2d')!; g.fillStyle = '#e2b89a'; g.fillRect(0, 0, 512, 512); g.drawImage(this.ink, 0, 0, 512, 512); return c
  }
}

// The shader patch: puts the art and the redness onto the client's skin through a projector matrix.
export function skinPatch(art: SkinArt, project: THREE.Matrix4) {
  const u = { artMap: { value: art.texture }, redMap: { value: art.redTexture }, patchM: { value: project }, artOn: { value: 1 } }
  const hook = (sh: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 patchM; varying vec3 vPatch; varying vec3 vPatchN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPatch = (patchM * modelMatrix * vec4(transformed, 1.0)).xyz; vPatchN = normalize((patchM * modelMatrix * vec4(objectNormal, 0.0)).xyz);')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D artMap, redMap; uniform float artOn; varying vec3 vPatch; varying vec3 vPatchN;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (artOn > 0.5 && vPatch.x > 0.0 && vPatch.x < 1.0 && vPatch.y > 0.0 && vPatch.y < 1.0 && abs(vPatch.z) < 0.5 && vPatchN.z > 0.0) {
        vec2 st = vec2(vPatch.x, 1.0 - vPatch.y);
        float r = texture2D(redMap, st).a;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, 0.74, 0.72), clamp(r * 1.6, 0.0, 0.75));
        vec4 a = texture2D(artMap, st);
        diffuseColor.rgb = mix(diffuseColor.rgb, a.rgb * 0.92, min(1.0, a.a * 1.2));
        roughnessFactor = mix(roughnessFactor, 0.35, r * 0.6);
      }`)
  }
  return { u, hook }
}
