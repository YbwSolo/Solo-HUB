/**
 * Your runner: the figure the others see when you race, the shape your ghost takes, and what stands in your
 * photographs. Its look is yours to make in the Runner studio: two colours, what it is made of, what it wears
 * on its head, the trail it leaves at speed, how much it glows. It is only ever drawn: nobody collides with it.
 */
import { FIRST_EMOTE, cleanEmote, emoteEase, emoteOf } from './emotes'
import { cleanTitle } from '../game/titles'
import * as THREE from 'three'
import { PedRig, held, jookaHandsMaterial, figureMaterial, loadPed, pedReady, pedTemplate, type Who } from './ped'
import { Crow } from './crow'
import { bodyInk, hasBodyInk } from './bodyink'
import { ACTS } from './ghost'
import type { Mover } from '../movement/mover'
import { artTexture, type Art } from './art'
import { DEFAULT_DYE, DEFAULT_WEAR, SLOTS, cleanWear, type Slot } from './clothes'

export type RunnerLook = {
  body: number; trim: number
  /** A figure of light, or the ped: a real body in shorts (its skin is `skin`, its shorts `body`). */
  figure: 'light' | 'ped'
  /** With the ped: '' for the runner you dress, or a whole figure that comes as it is (look/ped.ts `Who`). */
  who: Who
  skin: number
  /** What the ped wears in each slot (a piece's key, '' for none) and the colour of each (look/clothes.ts). */
  wear: Record<Slot, string>
  dye: Record<Slot, number>
  /** What it is made of. */
  style: 'light' | 'glass' | 'wire' | 'chrome'
  head: 'bare' | 'hood' | 'cap'
  /** What it leaves behind it at speed. */
  trail: 'off' | 'ribbon' | 'sparks' | 'echo'
  trailColour: number
  /** How much light it gives off, 0 to 1. */
  aura: number
  /** The player's level (game/earn.ts), for the others in a race to see beside the name. Not kept: set as the look is sent. */
  level: number
  /** The title the player wears (game/titles.ts: a key, or '' for none), for the others to see under the name. Not kept here: set as the look is sent. */
  title: string
  /** What it does when a race or a round is over (look/emotes.ts: a key, or '' for nothing). */
  emote: string
}
// A slide is held at its lowest for as long as the slide lasts; a wall run and a swing go round softly.
// (Times are into Shay's clips: the slide is down from 0.3 s to 0.7 s; the wall run strides from 0.2 s to 0.72 s.)
const SLIDE = { from: 0.12, hold: 0.5 }, SLIDE_UNDER = { from: 0.4, hold: 0.5 }, WALL = { soft: true, from: 0.2, to: 0.72 }, SWING = { from: 0.1, hold: 0.7 }, STAND = { hold: 0.25 }, CROUCH = { from: 0.15, hold: 0.15 }, JUMP = { from: 0.05, hold: 0.52 }
export const SKIN_TONES = [0xf1c9a5, 0xe0ac86, 0xc68e6f, 0x9c6a4c, 0x6f4630, 0x4a2e20]
export const DEFAULT_LOOK: RunnerLook = { figure: 'light', who: '', skin: 0xc68e6f, wear: { ...DEFAULT_WEAR }, dye: { ...DEFAULT_DYE }, body: 0x8fe6ff, trim: 0xffffff, style: 'light', head: 'bare', trail: 'ribbon', trailColour: 0x8fe6ff, aura: 0.6, level: 0, title: '', emote: FIRST_EMOTE }
const STYLES = ['light', 'glass', 'wire', 'chrome'], HEADS = ['bare', 'hood', 'cap'], TRAILS = ['off', 'ribbon', 'sparks', 'echo']
const colour = (v: unknown, or: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(0xffffff, Math.round(n))) : or }
/** A look from anywhere (kept settings, another racer's message): only what is allowed gets through. */
export function cleanLook(x: unknown): RunnerLook {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, d = DEFAULT_LOOK
  return {
    figure: o.figure === 'ped' ? 'ped' : 'light', who: o.figure === 'ped' && (o.who === 'jooka' || o.who === 'shory') ? o.who : '', skin: colour(o.skin, d.skin),
    wear: Object.fromEntries(SLOTS.map(s => [s, cleanWear(s, (o.wear as Record<string, unknown> | undefined)?.[s] ?? (o as Record<string, unknown>)[s])])) as Record<Slot, string>,
    dye: Object.fromEntries(SLOTS.map(s => [s, colour((o.dye as Record<string, unknown> | undefined)?.[s], d.dye[s])])) as Record<Slot, number>,
    body: colour(o.body, d.body), trim: colour(o.trim, d.trim), trailColour: colour(o.trailColour, d.trailColour),
    style: (STYLES.includes(o.style as string) ? o.style : d.style) as RunnerLook['style'], head: (HEADS.includes(o.head as string) ? o.head : d.head) as RunnerLook['head'],
    trail: (TRAILS.includes(o.trail as string) ? o.trail : d.trail) as RunnerLook['trail'], aura: Math.max(0, Math.min(1, Number(o.aura ?? d.aura) || 0)),
    level: Math.max(0, Math.min(99, Math.round(Number(o.level) || 0))), title: cleanTitle(o.title),
    // (A look kept before there were emotes has the one everybody has.)
    emote: o.emote === undefined ? d.emote : cleanEmote(o.emote),
  }
}

let glowMap: THREE.Texture | null = null
const glow = () => glowMap ??= (() => {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
})()

const N = 22, SPARKS = 40, UP = new THREE.Vector3(0, 1, 0)
/** What a runner leaves behind: a ribbon, sparks off the heels, or echoes of itself. Lives in the world, not on the runner. */
class Trail {
  readonly group = new THREE.Group()
  private samples: THREE.Vector3[] = []
  private ribbon: THREE.Mesh
  private sparks: THREE.Points
  private echoes: THREE.Sprite[] = []
  private spark = Array.from({ length: SPARKS }, () => ({ at: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 }))
  private next = 0
  private kind: RunnerLook['trail'] = 'off'
  private tint = new THREE.Color()
  private level = 0

  constructor() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3))
    const index: number[] = []
    for (let i = 0; i < N - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    geo.setIndex(index)
    this.ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }))
    const pg = new THREE.BufferGeometry()
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3))
    this.sparks = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: glow() }))
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.set(1.1, 2.1, 1); this.echoes.push(s) }
    for (const o of [this.ribbon, this.sparks, ...this.echoes]) { o.frustumCulled = false; o.renderOrder = 4; this.group.add(o) }
  }

  set(kind: RunnerLook['trail'], colour: number) {
    this.kind = kind; this.tint.setHex(colour)
    this.ribbon.visible = kind === 'ribbon'; this.sparks.visible = kind === 'sparks'
    for (const e of this.echoes) { e.visible = kind === 'echo'; e.material.color.copy(this.tint) }
  }
  clear() { this.samples.length = 0; this.level = 0; for (const s of this.spark) s.life = 0; this.draw() }

  /** `chest`: where the runner is; `speed`: how fast; `drift`: for a runner running on the spot, the way the world goes by. */
  update(chest: THREE.Vector3, feetY: number, dt: number, speed: number, drift: THREE.Vector3 | null) {
    if (this.kind === 'off') return
    this.level += (Math.max(0, Math.min(1, (speed - 7) / 6)) - this.level) * Math.min(1, dt * 5)
    if (drift) { for (const s of this.samples) s.addScaledVector(drift, dt); for (const s of this.spark) if (s.life > 0) s.at.addScaledVector(drift, dt) }
    const last = this.samples[0]
    if (!last || last.distanceToSquared(chest) > 0.09) { this.samples.unshift(chest.clone()); if (this.samples.length > N) this.samples.pop() }
    if (this.kind === 'sparks') {
      let spawn = this.level * 46 * dt
      while (spawn > 0 && Math.random() < spawn--) { const s = this.spark[this.next++ % SPARKS]; s.at.set(chest.x + (Math.random() - 0.5) * 0.3, feetY + 0.08, chest.z + (Math.random() - 0.5) * 0.3); s.vel.set((Math.random() - 0.5) * 1.6, 1 + Math.random() * 2.4, (Math.random() - 0.5) * 1.6); s.life = 0.5 + Math.random() * 0.4 }
      for (const s of this.spark) if (s.life > 0) { s.life -= dt; s.vel.y -= 7 * dt; s.at.addScaledVector(s.vel, dt) }
    }
    this.draw(chest)
  }

  private draw(chest?: THREE.Vector3) {
    if (this.kind === 'ribbon') {
      const p = this.ribbon.geometry.attributes.position as THREE.BufferAttribute, c = this.ribbon.geometry.attributes.color as THREE.BufferAttribute
      for (let i = 0; i < N; i++) {
        const s = this.samples[Math.min(i, this.samples.length - 1)] ?? chest ?? UP, k = Math.max(0, 1 - i / (Math.max(2, this.samples.length) - 1)), w = 0.11 * k + 0.01, f = Math.pow(k, 1.5) * 0.8 * this.level * (this.samples.length > 1 ? 1 : 0)
        p.setXYZ(i * 2, s.x, s.y + w, s.z); p.setXYZ(i * 2 + 1, s.x, s.y - w, s.z)
        c.setXYZ(i * 2, this.tint.r * f, this.tint.g * f, this.tint.b * f); c.setXYZ(i * 2 + 1, this.tint.r * f * 0.35, this.tint.g * f * 0.35, this.tint.b * f * 0.35)
      }
      p.needsUpdate = true; c.needsUpdate = true
    } else if (this.kind === 'sparks') {
      const p = this.sparks.geometry.attributes.position as THREE.BufferAttribute, c = this.sparks.geometry.attributes.color as THREE.BufferAttribute
      this.spark.forEach((s, i) => { const f = Math.max(0, s.life) * 1.6; p.setXYZ(i, s.at.x, s.life > 0 ? s.at.y : -999, s.at.z); c.setXYZ(i, this.tint.r * f, this.tint.g * f, this.tint.b * f) })
      p.needsUpdate = true; c.needsUpdate = true
    } else if (this.kind === 'echo') {
      this.echoes.forEach((e, i) => { const s = this.samples[(i + 1) * 4]; e.visible = !!s && this.level > 0.02; if (s) { e.position.copy(s); e.material.opacity = this.level * 0.5 * (1 - i / 4) } })
    }
  }
}

type Limb = { hip: THREE.Group; knee: THREE.Group; side: number; arm: boolean }
/** What your own hands are on (`Mover.grip`). */
type Grip = NonNullable<Mover['grip']>
const H1 = new THREE.Vector3(), H2 = new THREE.Vector3(), H3 = new THREE.Vector3(), H4 = new THREE.Vector3(), H5 = new THREE.Vector3()

export class RunnerFigure {
  /** Add this to the scene: the runner and its trail are both inside it. */
  readonly root = new THREE.Group()
  /** The runner itself: put it where it stands. */
  readonly pivot = new THREE.Group()
  look: RunnerLook
  private body = new THREE.Group()
  private torso = new THREE.Group()
  private limbs: Limb[] = []
  private skin: THREE.Mesh[] = []
  private bands: THREE.Mesh[] = []
  private hood = new THREE.Group()
  private cap = new THREE.Group()
  private halo: THREE.Sprite
  private trail = new Trail()
  private bodyMat: THREE.Material = new THREE.MeshBasicMaterial()
  private trimMat = new THREE.MeshBasicMaterial({ fog: false })
  private phase = 0
  private was = new THREE.Vector3()
  private heading = 0
  private seen = false
  private chest = new THREE.Vector3()
  private fade = 1
  /** Ghosts are fainter than racers. */
  dim = 1
  private ped: PedRig | null = null
  private crow: Crow | null = null
  private head = new THREE.Vector3()
  private pedMats: THREE.Material[] = []
  private noPed = false

  /** `mine`: the player's own runner, which wears what they have made on their clothes (look/designs.ts). */
  /** `art`: for another runner, the pictures they sent of what they made (look/art.ts). */
  constructor(look: RunnerLook = DEFAULT_LOOK, private mine = false, private art: Art | null = null) {
    const part = (geo: THREE.BufferGeometry, into: THREE.Object3D, y = 0, trim = false) => { const m = new THREE.Mesh(geo, trim ? this.trimMat : this.bodyMat); m.position.y = y; m.renderOrder = 5; (trim ? this.bands : this.skin).push(m); into.add(m); return m }
    this.torso.position.y = 0.96; this.body.add(this.torso)
    // Hips, a chest that widens to the shoulders, a neck and a head.
    part(new THREE.CylinderGeometry(0.15, 0.13, 0.2, 12), this.torso, 0.08)
    part(new THREE.CylinderGeometry(0.2, 0.14, 0.4, 12), this.torso, 0.38)
    part(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), this.torso, 0.62)
    part(new THREE.SphereGeometry(0.12, 14, 12), this.torso, 0.77)
    part(new THREE.CylinderGeometry(0.203, 0.19, 0.05, 12), this.torso, 0.5, true)
    part(new THREE.CylinderGeometry(0.152, 0.15, 0.04, 12), this.torso, 0.16, true)
    // A hood up over the head, or a cap with its peak forward.
    this.hood.position.y = 0.77; this.torso.add(this.hood)
    const hoodBack = part(new THREE.SphereGeometry(0.155, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), this.hood, 0.01); hoodBack.rotation.x = 0.35
    part(new THREE.CylinderGeometry(0.1, 0.19, 0.16, 12), this.hood, -0.16)
    this.cap.position.y = 0.77; this.torso.add(this.cap)
    part(new THREE.SphereGeometry(0.127, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), this.cap, 0.015)
    const peak = part(new THREE.BoxGeometry(0.17, 0.014, 0.13), this.cap, 0.05, true); peak.position.z = -0.16
    const limb = (x: number, y: number, into: THREE.Object3D, upper: number, lower: number, r: number, side: number, arm: boolean) => {
      const hip = new THREE.Group(); hip.position.set(x, y, 0); into.add(hip)
      part(new THREE.SphereGeometry(r * 1.15, 10, 8), hip)
      part(new THREE.CapsuleGeometry(r, upper - r * 2, 2, 8), hip, -upper / 2)
      const knee = new THREE.Group(); knee.position.y = -upper; hip.add(knee)
      part(new THREE.CapsuleGeometry(r * 0.82, lower - r * 2, 2, 8), knee, -lower / 2)
      part(new THREE.CylinderGeometry(r * 0.9, r * 0.86, 0.05, 10), knee, -lower * 0.62, true)
      // A hand, or a foot with its toe forward.
      if (arm) part(new THREE.SphereGeometry(r * 1.05, 8, 8), knee, -lower - r * 0.4)
      else { const foot = part(new THREE.BoxGeometry(r * 1.7, 0.07, 0.24), knee, -lower - 0.02); foot.position.z = -0.06 }
      this.limbs.push({ hip, knee, side, arm })
    }
    for (const s of [-1, 1]) { limb(s * 0.09, 0.96, this.body, 0.44, 0.46, 0.072, s, false); limb(s * 0.235, 0.53, this.torso, 0.29, 0.27, 0.05, s, true) }
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    this.halo.scale.set(2.2, 2.9, 1); this.halo.position.y = 1.0; this.halo.renderOrder = 4
    this.pivot.add(this.body, this.halo)
    this.root.add(this.pivot, this.trail.group)
    this.root.visible = false
    this.look = look
    this.apply(look)
  }

  get colour() { return this.look.body }

  /** Take a look on: its colours, what it is made of, its head, its trail. */
  apply(look: RunnerLook) {
    this.look = look
    const c = new THREE.Color(look.body)
    this.bodyMat.dispose()
    this.bodyMat = look.style === 'chrome' ? new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: 0.14, emissive: c, emissiveIntensity: 0.18, envMapIntensity: 1.6, fog: false })
      : look.style === 'glass' ? new THREE.MeshStandardMaterial({ color: c, metalness: 0.2, roughness: 0.05, emissive: c, emissiveIntensity: 0.25, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 2, fog: false })
      : look.style === 'wire' ? new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.95, fog: false })
      : new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.78, depthWrite: false, fog: false })
    for (const m of this.skin) m.material = this.bodyMat
    this.trimMat.color.setHex(look.trim)
    this.hood.visible = look.head === 'hood'; this.cap.visible = look.head === 'cap'
    this.halo.material.color.copy(c)
    this.trail.set(look.trail, look.trailColour)
    // The ped, once its file is here; the figure of light until then (and for good if it cannot be had).
    const ped = look.figure === 'ped', who: Who = ped ? look.who : ''
    // (Another body altogether: the one that was there goes.)
    if (this.ped && ped && this.ped.who !== who) { this.pivot.remove(this.ped.root); this.ped = null; this.noPed = false }
    if (ped && !this.ped && !this.noPed) { if (pedReady(who)) { this.ped = new PedRig(who); this.pivot.add(this.ped.root); this.ped.animate(this.phase, 0, false) } else void loadPed(who).then(t => { if (!t) this.noPed = true; if (this.look.figure === 'ped' && !this.ped) this.apply(this.look) }) }
    if (who === 'jooka' && !this.crow) { this.crow = new Crow(); this.root.add(this.crow.root) }
    if (this.ped) {
      this.ped.root.visible = ped
      if (ped) {
        for (const m of this.pedMats) m.dispose()
        // Of light: as it is, skin and clothes. Of anything else: all of it made of that.
        const plain = look.style === 'light', lit = (hex: number, rough: number) => new THREE.MeshStandardMaterial({ color: held(hex), roughness: rough, metalness: 0, envMapIntensity: 0.3 })
        // The player's own runner wears the tattoos made on it (the full body half of the tattoo studio).
        const inked = plain && this.mine && hasBodyInk() && pedTemplate() ? new THREE.MeshStandardMaterial({ map: bodyInk(pedTemplate()!, look.skin).texture, roughness: 0.62, metalness: 0, envMapIntensity: 0.3 }) : null
        const theirs = plain && !inked && this.art?.body ? new THREE.MeshStandardMaterial({ map: artTexture(this.art.body), roughness: 0.62, metalness: 0, envMapIntensity: 0.3 }) : null
        // (A whole figure comes in its own picture.)
        const own = this.ped.who && plain ? figureMaterial(this.ped.who) : null
        const hands = own ? this.ped.who === 'jooka' ? jookaHandsMaterial() : own : null
        const parts = own ? { skin: own, eye: own, hands: hands! } : plain ? { skin: inked ?? theirs ?? lit(look.skin, 0.62), eye: lit(0x1d1512, 0.25) } : { skin: this.bodyMat, eye: this.bodyMat }
        this.pedMats = own ? [own, hands!] : plain ? [parts.skin, parts.eye] : []
        this.ped.wear(parts)
        this.ped.dress(look.wear, look.dye, plain ? null : this.bodyMat, () => this.showFigure(), this.mine, this.art)
      }
    }
    this.showFigure()
  }
  /**
   * Which figure is drawn. The ped only once every piece is on (never half dressed); while its files are on
   * their way nothing stands in for it; the figure of light only if the ped cannot be had at all.
   */
  private showFigure() {
    const ped = this.look.figure === 'ped', lost = this.noPed || !!this.ped?.broken
    if (this.ped) this.ped.root.visible = ped && !lost && this.ped.dressed
    this.body.visible = !ped || lost
    this.shade()
  }
  /** There is something of it being drawn: it is shown, and if it is a body with clothes, they are all on. */
  get drawn() { return this.root.visible && (this.look.figure !== 'ped' || !!this.ped?.root.visible) }
  private shade() {
    const k = this.fade * this.dim, m = this.bodyMat as THREE.MeshBasicMaterial
    if (this.look.style !== 'chrome') m.opacity = (this.look.style === 'light' ? 0.78 : this.look.style === 'glass' ? 0.5 : 0.95) * k
    this.trimMat.transparent = k < 1; this.trimMat.opacity = k
    this.halo.material.opacity = (this.look.figure === 'ped' && this.look.style === 'light' ? (this.look.who ? 0.06 : 0.16) : 0.3) * this.look.aura * k
    for (const p of [...this.pedMats, ...(this.ped?.cloths ?? [])]) { p.transparent = k < 0.999; p.opacity = k; p.depthWrite = k >= 0.999 }
  }

  hide() { this.root.visible = false; this.seen = false; this.trail.clear(); this.gripK = 0; this.handsOut = false; this.crow?.update(this.head, 0, 0, 0, false) }
  /** Jooka's crow keeps over his head (not over your own, from inside: it would only ever be out of sight). */
  private fly(speed: number, dt: number) {
    if (!this.crow) return
    const on = this.look.figure === 'ped' && this.look.who === 'jooka' && !this.under && !!this.ped && this.ped.root.visible && this.root.visible
    if (on) this.head.copy(this.pivot.position).setY(this.pivot.position.y + 1.86)
    this.crow.update(this.head, this.pivot.rotation.y, speed, dt, on, this.fade * this.dim)
  }
  /** The shape of what the ped wears in a slot, as it rests (for the clothes studio); null until it is on. */
  clothGeometry(slot: Slot) { return this.ped?.wornGeometry(slot) ?? null }

  // What the ped is doing, worked out from how it moves (and, where the caller knows, said outright).
  private airTime = 0
  private act = ''
  private fresh = false
  private was_ = ''
  /** An emote being done (look/emotes.ts), and how far into it. */
  private emoting: { key: string; t: number; wait: number } | null = null
  /**
   * Do an emote where it stands (a figure of light has no bones for one, and does nothing). It begins when the
   * runner has come to a stand (it waits a few seconds for that), and stops when done or when the runner moves off.
   */
  cheer(key: string) { this.emoting = emoteOf(key) && this.look.figure === 'ped' ? { key, t: 0, wait: 8 } : null }
  /** How many emotes it has begun (stood and started the move), ever. */
  cheers = 0
  get cheering() { return !!this.emoting }
  /** Play a move once, whatever it is doing (a flip, a slide...); it goes back to running when the clip ends. */
  show(move: string) { this.act = move; this.fresh = true }
  /**
   * `act`: what it is doing, where the tape or the race says (an index into ACTS; -1 when all there is to go on
   * is how it moves).
   */
  private animate(moved: number, speed: number, air: boolean, dt = moved > 0 && speed > 0 ? moved / speed : 1 / 60, act = -1) {
    const run = Math.min(1, speed / 9)
    this.phase += moved * 2.1
    if (this.ped && this.look.figure === 'ped' && !this.ped.broken) {
      const ped = this.ped, doing = act >= 0 ? ACTS[act] ?? 'ground' : air ? 'air' : 'ground'
      // An emote: standing, with its turns laid over the standing pose. Moving off ends it.
      if (this.emoting) {
        const em = emoteOf(this.emoting.key)!
        // (Its clock goes on by a tenth of a second a frame at most: a long frame, such as the one a racer's
        // finish can bring, must not swallow the whole move, or the wait for it.)
        const moving = speed > 2.5 || doing !== 'ground', step = Math.min(dt, 0.1)
        if (moving && this.emoting.t === 0 && (this.emoting.wait -= step) > 0) { /* not standing yet */ }
        else if (moving) this.emoting = null
        else {
          if (this.emoting.t === 0) this.cheers++
          if ((this.emoting.t += step) >= em.seconds) this.emoting = null
          else if (ped.move('start-walk', dt, 1, 0.25, STAND)) { const u = emoteEase(this.emoting.t, em.seconds); for (const [bone, x, y, z] of em.pose(u, this.emoting.t)) ped.nudge(bone, x, y, z); return }
        }
      }
      // A long fall ends in a roll if it is moving, a heavy landing if not.
      if (doing === 'air') this.airTime += dt
      else { if (this.airTime > 0.9 && !this.act && !this.under && (doing === 'ground' || doing === 'slide')) this.act = speed > 4 ? 'land-roll' : 'land'; this.airTime = 0 }
      // A flip and a vault are played once through, whatever comes after.
      if (doing === 'flip' && this.act !== 'flip') { this.act = 'flip'; this.fresh = true }
      if (doing === 'vault' && this.act !== 'vault' && this.was_ !== 'vault') { this.act = 'vault'; this.fresh = true }
      this.was_ = doing
      let done = false
      if (this.act) {
        if (this.fresh && ped.playing === this.act) ped.restart()
        this.fresh = false
        done = ped.move(this.act, dt, this.act === 'land' ? 1.5 : this.act === 'vault' ? 1.5 : 1.15)
        // Back to what it is doing when the clip is out, or sooner if a landing is cut short by something else.
        if (!done || ped.over || ((this.act === 'land' || this.act === 'land-roll') && doing !== 'ground' && doing !== 'air')) this.act = ''
        // Still running: out of the roll as soon as it is round (the clip goes on to stand up), and no waiting in a heavy landing.
        else if (this.act === 'land-roll' && ped.at > 1.12 && speed > 3.4) this.act = ''
        else if (this.act === 'land' && ped.at > 0.5 && speed > 3.4) this.act = ''
      }
      // (Your own slide starts further in: the first moments bring a knee up through where your eyes are.)
      else if (doing === 'slide') done = ped.move('slide', dt, 1, 0.14, this.under ? SLIDE_UNDER : SLIDE)
      else if (doing === 'wall-l' || doing === 'wall-r') done = ped.move(doing, dt, 1, 0.14, WALL)
      // (From inside, a hang's tucked knees and a crouch's bent back fill your view: your own legs hang as in a fall,
      // and stand on a rail or a slope.)
      else if (this.under && (doing === 'climb' || doing === 'hang' || doing === 'zip')) done = ped.move('fall', dt, 1, 0.22)
      else if (this.under && (doing === 'grind' || doing === 'surf')) done = ped.move('start-walk', dt, 1, 0.2, STAND)
      else if (doing === 'climb' || doing === 'hang' || doing === 'zip') done = ped.move('hang', dt, 1, 0.2)
      else if (doing === 'swing') done = ped.move('swing', dt, 1, 0.2, SWING)
      // On a rail or down a slope: feet planted, knees bent, arms out ahead (the roll's first moment, held).
      else if (doing === 'grind' || doing === 'surf') done = ped.move('land-roll', dt, 1, 0.18, CROUCH)
      // Off the ground: the running jump from its take-off, held near its end until the feet are down; a long
      // fall goes over to the fall.
      else if (doing === 'air') done = this.airTime < 0.95 && ped.move('jump', dt, 1, 0.1, JUMP) || ped.move('fall', dt, 1, 0.3)
      else if (speed < 0.4) { done = ped.move('start-walk', dt, 1, 0.3, STAND); if (done) ped.breathe(dt) }
      else if (speed < 3.4) done = ped.move('walk', dt, Math.max(0.7, speed / 1.75), 0.2)
      else done = ped.move('run', dt, Math.max(0.9, Math.min(1.45, speed / 6.2)), 0.2)
      if (!done) ped.animate(this.phase, run, air)
      return
    }
    this.body.rotation.x = -(0.1 + 0.2 * run)
    this.torso.rotation.y = Math.sin(this.phase) * 0.22 * run
    for (const l of this.limbs) {
      const swing = Math.sin(this.phase + (l.side > 0 ? 0 : Math.PI) + (l.arm ? Math.PI : 0)) * run
      if (l.arm) { l.hip.rotation.x = air ? 0.7 + l.side * 0.3 : swing * 1.0; l.hip.rotation.z = l.side * 0.12; l.knee.rotation.x = 0.9 + 0.5 * run }
      else { l.hip.rotation.x = air ? 0.9 + l.side * 0.25 : swing * 1.05; l.knee.rotation.x = -(air ? 1.5 : Math.max(0, -Math.sin(this.phase + (l.side > 0 ? 0 : Math.PI) - 0.9)) * 1.5 * run + 0.1) }
    }
  }

  /** Stand it at `feet`, facing where it goes next; `eye` is you (it fades as it comes close, so it never blocks your view). */
  set(feet: THREE.Vector3, ahead: THREE.Vector3, dt: number, eye: THREE.Vector3 | null, act = -1) {
    const moved = this.seen ? feet.distanceTo(this.was) : 0, flat = Math.hypot(ahead.x - feet.x, ahead.z - feet.z)
    const speed = dt > 0 ? moved / dt : 0, rise = dt > 0 && this.seen ? (feet.y - this.was.y) / dt : 0
    if (flat > 0.05) { const to = Math.atan2(-(ahead.x - feet.x), -(ahead.z - feet.z)); this.heading += Math.atan2(Math.sin(to - this.heading), Math.cos(to - this.heading)) * (this.seen ? Math.min(1, dt * 10) : 1) }
    this.pivot.position.copy(feet); this.pivot.rotation.y = this.heading
    if (moved > 12) this.trail.clear()
    this.was.copy(feet); this.seen = true; this.root.visible = true
    this.animate(moved, speed, Math.abs(rise) > 3.5, dt, act)
    this.trail.update(this.chest.copy(feet).setY(feet.y + 1.05), feet.y, dt, speed, null)
    this.fly(speed, dt)
    const fade = eye ? Math.min(1, Math.max(0, (feet.distanceTo(eye) - 1.5) / 5)) : 1
    if (fade !== this.fade) { this.fade = fade; this.shade() }
  }

  /** This figure is your own body under your own eyes (see `own`). */
  private under = false
  /**
   * Your own body, under your own eyes: at your feet, facing the way you look, doing what you are doing. It
   * stands a little behind your eyes, and further the steeper you look down (as your head comes forward when
   * you look at your own feet). The head and arms are folded away and the back held straight
   * (`PedRig.firstPerson`). It never rolls or flips: the camera does not, and a body turning over round a
   * camera that stays level is not what you would see.
   */
  own(feet: THREE.Vector3, yaw: number, pitch: number, speed: number, dt: number, act: number, grip: Grip | null = null) {
    this.under = true
    // Hands on something: the body squares up to it (you may look round; your chest stays to the wall).
    this.gripK += ((grip ? 1 : 0) - this.gripK) * Math.min(1, dt * (grip ? 14 : 9))
    if (grip) { this.gripYaw = Math.atan2(grip.normal.x, grip.normal.z); this.gripKind = grip.kind; this.gripAt.copy(grip.at); this.gripNormal.copy(grip.normal) }
    // (A hand trailing on the wall you run along is the one case where the body stays as it runs.)
    const trail = this.gripKind === 'wall', k = trail ? 0 : this.gripK, face = k > 0.02 ? yaw + Math.atan2(Math.sin(this.gripYaw - yaw), Math.cos(this.gripYaw - yaw)) * k : yaw
    // (With your hands on something your shoulders are nearly under your eyes, so the arms reach it; no nearer,
    // or a thick jacket's collar comes into the bottom of your view. Looking down, the body stands back as ever.)
    const down = Math.max(0, Math.min(1, (-pitch - 0.9) / 0.6)), usual = 0.24 + 0.24 * down * down * (3 - 2 * down)
    const low = Math.max(0, Math.min(1, (-pitch - 0.25) / 0.45)), held = this.gripKind === 'hang' ? 0.08 : 0.05
    // (Trailing a hand on a wall: a little nearer your eyes, so the hand is at the edge of your view and not behind it.)
    const back = trail ? usual + (0.1 - usual) * (1 - low) * this.gripK : usual + (held + (usual - held) * low - usual) * k
    this.pivot.position.set(feet.x + Math.sin(face) * back, feet.y, feet.z + Math.cos(face) * back); this.pivot.rotation.y = face; this.heading = face
    this.was.copy(feet); this.seen = true; this.root.visible = true
    this.animate(speed * dt, speed, false, dt, ACTS[act] === 'flip' ? ACTS.indexOf('air') : act)
    const hands = this.gripK > 0.02 && !!this.ped && this.look.figure === 'ped'
    this.ped?.firstPerson(hands ? (trail ? 'L' : true) : false)
    if (hands) this.hands(feet, dt, yaw)
    else this.handsOut = false
  }

  private gripK = 0
  private gripYaw = 0
  private gripKind: Grip['kind'] = 'hang'
  private gripAt = new THREE.Vector3()
  private gripNormal = new THREE.Vector3()
  private handsOut = false
  private handAt = [new THREE.Vector3(), new THREE.Vector3()]
  private climbPhase = 0
  /** How far your hands are out on what they hold: 0 none, 1 there (the knife arms are put away by as much). */
  /** For the checks: how far each hand's place is from its shoulder, in arm lengths. */
  get reached() { return this.ped?.reached ?? [0, 0] }
  get gripping() { return this.root.visible && this.look.figure === 'ped' && !!this.ped && !this.ped.broken ? this.gripK : 0 }
  /** Only the left hand is out (trailing on a wall): the knife arm stays where it is. */
  get leftOnly() { return this.gripKind === 'wall' }
  /**
   * Your own hands, where they are: on the edge you hang from, pressing on it as you come up over it, or one
   * after the other up the wall you climb. They come up from below your view and go back down there.
   */
  private hands(feet: THREE.Vector3, dt: number, yaw: number) {
    const ped = this.ped!, n = this.gripNormal, k = this.gripK
    const rx = n.z, rz = -n.x   // to your right, facing the wall
    this.climbPhase += dt * 9
    this.root.updateWorldMatrix(true, true)
    if (this.gripKind === 'wall') {
      // Along the wall the way you look, and the left hand flat on it a little ahead of the shoulder.
      let fx = -Math.sin(yaw), fz = -Math.cos(yaw)
      const into = fx * n.x + fz * n.z; fx -= n.x * into; fz -= n.z * into
      const len = Math.hypot(fx, fz) || 1; fx /= len; fz /= len
      const want = H1.set(this.gripAt.x + n.x * 0.03 + fx * 0.3, feet.y + 1.34 + Math.sin(this.climbPhase * 0.7) * 0.025, this.gripAt.z + n.z * 0.03 + fz * 0.3)
      const low = H2.set(feet.x + fx * 0.15 - n.x * 0.1, feet.y + 0.95, feet.z + fz * 0.15 - n.z * 0.1)
      want.lerp(low, 1 - k)
      const at = this.handAt[0]
      if (!this.handsOut) at.copy(low); else at.lerp(want, Math.min(1, dt * 26))
      H3.set(fx * 0.85 - n.x * 0.1, 0.5, fz * 0.85 - n.z * 0.1); H4.set(-n.x, -0.3, -n.z); H5.set(n.x * 0.5 - fx * 0.5, -1, n.z * 0.5 - fz * 0.5)
      ped.reach('L', at, H3, H4, H5)
      this.handsOut = true
      return
    }
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1, want = H1, low = H2
      // Where it comes from and goes back to: low in front of the hip, out of sight.
      low.set(feet.x - n.x * 0.2 + rx * s * 0.2, feet.y + 0.95, feet.z - n.z * 0.2 + rz * s * 0.2)
      if (this.gripKind === 'rope') {
        // On a swing's line: both hands round it, one above the other, the line running up between them.
        want.set(this.gripAt.x + rx * s * 0.035, this.gripAt.y + (i ? -0.1 : 0.06), this.gripAt.z + rz * s * 0.035)
      } else if (this.gripKind === 'climb') {
        // Up the wall, hand over hand: each reaches up, takes hold and comes down past your face as you go up.
        const u = (this.climbPhase / (Math.PI * 2) + (i ? 0.5 : 0)) % 1, lift = u < 0.3 ? u / 0.3 : 1 - (u - 0.3) / 0.7
        want.set(this.gripAt.x + n.x * (0.05 + 0.1 * (u < 0.3 ? Math.sin(u / 0.3 * Math.PI) : 0)) + rx * s * 0.2, feet.y + 1.5 + 0.48 * lift, this.gripAt.z + n.z * (0.05 + 0.1 * (u < 0.3 ? Math.sin(u / 0.3 * Math.PI) : 0)) + rz * s * 0.2)
      } else {
        // On the edge: the wrist just short of it, the fingers over the top.
        want.set(this.gripAt.x + n.x * 0.09 + rx * s * 0.24, this.gripAt.y + 0.01, this.gripAt.z + n.z * 0.09 + rz * s * 0.24)
      }
      want.lerp(low, 1 - k)
      const at = this.handAt[i]
      if (!this.handsOut) at.copy(low)
      else if (this.gripKind === 'climb') at.lerp(want, Math.min(1, dt * 22))
      else at.copy(want)
      const climb = this.gripKind === 'climb', rope = this.gripKind === 'rope'
      if (rope) {
        H3.set(-rx * s, 0.15, -rz * s)                                                       // the fingers: round the line
        H4.set(-n.x * 0.3 - rx * s * 0.7, 0, -n.z * 0.3 - rz * s * 0.7)                       // the palm: on it, from the side
        H5.set(rx * s * 0.8 + n.x * 0.4, -1, rz * s * 0.8 + n.z * 0.4)                        // the elbow: down and out
      } else {
      H3.set(climb ? -n.x * 0.25 : -n.x, climb ? 1 : 0.5, climb ? -n.z * 0.25 : -n.z)       // the fingers: over the edge, or up the wall
      H4.set(climb ? -n.x : 0, climb ? -0.1 : -1, climb ? -n.z : 0)                           // the palm: down on the edge, or flat to the wall
      H5.set(rx * s * 0.9 + n.x * 0.35, -1, rz * s * 0.9 + n.z * 0.35)                        // the elbow: down and out
      }
      ped.reach(i === 0 ? 'L' : 'R', at, H3, H4, H5)
    }
    this.handsOut = true
  }

  /** Run on the spot (the studio): the legs go, and the trail streams off behind as if the ground went by. */
  run(dt: number, speed: number, drift: THREE.Vector3) {
    this.root.visible = true
    this.animate(speed * dt, speed, false, dt)
    this.trail.update(this.pivot.getWorldPosition(this.chest).setY(this.chest.y + 1.05), this.chest.y - 1.05, dt, speed, drift)
    this.fly(speed, dt)
  }

  /** Stand it somewhere, caught mid-stride (a photograph). */
  pose(feet: THREE.Vector3, yaw: number, stride = 1.9) {
    this.pivot.position.copy(feet); this.pivot.rotation.y = yaw
    this.root.visible = true; this.phase = stride; this.trail.clear()
    this.act = ''; this.animate(0, 9, false, 0)
    // Mid-stride: a quarter of the way round the run.
    if (this.ped && this.look.figure === 'ped') { this.ped.move('run', 0.16 * stride, 1, 0.0001); this.ped.move('run', 0, 1, 0.0001) }
    this.fly(0, 0)
  }
}
