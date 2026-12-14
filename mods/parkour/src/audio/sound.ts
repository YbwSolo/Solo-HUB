/**
 * Every sound in the game, made here from oscillators and noise: there are no sound files. Footsteps, landings,
 * the wind at speed, the diamonds' rising chime, rails, vents, rifts, the knife, the menu, and a quiet pad of
 * music under it all. Nothing plays until the first key or click (browsers do not allow it before).
 *
 * Laid out as: one-shot sounds (`play.*`), loops whose loudness follows what you are doing (`update`), and four
 * volumes (master, effects, ambience, music) kept with the player's other choices.
 */
import type { MoveEvent, MoveState } from '../movement/mover'

export type Volumes = { master: number; sfx: number; air: number; music: number; move: number }
export const DEFAULT_VOLUMES: Volumes = { master: 0.8, sfx: 1, air: 0.8, music: 0.45, move: 0.7 }

/** What the loops follow, given each frame. */
export type Frame = {
  dt: number; state: MoveState; speed: number; grinding: boolean; side: number; rush: number
  /** Time is running slow (locked onto a guard). */
  slow: boolean
  /** The menu is up. */
  paused: boolean
  /** The weather and the place: 0 to 1 each, wind in m/s. */
  rain: number; snow: number; wind: number; embers: number; works: number
}
type Surface = 'concrete' | 'snow' | 'wet' | 'metal'

type Bus = 'sfx' | 'ui' | 'air' | 'move'
type Tone = { wave?: OscillatorType; f: number; to?: number; glide?: number; at?: number; a?: number; d: number; gain: number; pan?: number; wet?: number; lp?: number; bus?: Bus }
type Hiss = { pink?: boolean; type?: BiquadFilterType; f: number; to?: number; q?: number; at?: number; a?: number; d: number; gain: number; pan?: number; wet?: number; bus?: Bus }
type Loop = { gain: GainNode; filter: BiquadFilterNode }

/** The diamonds climb this scale as you chain them (E minor pentatonic, E5 up). */
const SCALE = [659.26, 783.99, 880, 987.77, 1174.66, 1318.51, 1567.98, 1760]
/** The pad's chords, low to high: slow, open, nothing that asks for attention. */
const CHORDS = [
  [110, 164.81, 220, 261.63, 329.63, 493.88], [87.31, 130.81, 174.61, 220, 329.63, 392],
  [130.81, 196, 261.63, 329.63, 392, 587.33], [98, 146.83, 196, 246.94, 293.66, 440],
]
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

export class Sound {
  ctx: BaseAudioContext | null = null
  volumes: Volumes
  /** The last output stage, for the checks to listen at. */
  master: GainNode | null = null
  private sfx!: GainNode; private air!: GainNode; private ui!: GainNode; private music!: GainNode
  /** Your own feet, the slide under you and the air going past: one volume of their own. */
  private move!: GainNode
  private world!: BiquadFilterNode; private send!: GainNode
  private white!: AudioBuffer; private pink!: AudioBuffer
  private loops: Record<string, Loop> = {}
  private zipTone: OscillatorNode | null = null
  private hum: GainNode | null = null
  private gust: GainNode | null = null
  /** How much lower everything is pitched while time runs slow. */
  private rate = 1
  private stride = 0; private foot = 1
  private combo = 0; private comboAt = -10
  private nextChord = 0; private chord = 0
  private beatAt = 0; private wasSlow = false; private wasPaused = true
  private lastTick = 0; private surface: Surface = 'concrete'

  constructor(volumes: Volumes) { this.volumes = volumes }

  /** On the first key or click: start the sound (or wake it, if the browser has put it to sleep). */
  unlock() {
    if (this.ctx) { const c = this.ctx as AudioContext; if (c.state === 'suspended') void c.resume?.(); return }
    const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    try { this.build(new AC({ latencyHint: 'interactive' })) } catch { this.ctx = null }
  }

  /** Wire everything up on a context (a live one, or an offline one for the checks). */
  build(ctx: BaseAudioContext) {
    this.ctx = ctx
    const squash = ctx.createDynamicsCompressor()
    squash.threshold.value = -15; squash.knee.value = 12; squash.ratio.value = 5; squash.attack.value = 0.003; squash.release.value = 0.18
    const master = this.master = ctx.createGain()
    squash.connect(master).connect(ctx.destination)
    // Everything in the world goes through one filter, so it can be muffled (slow time, the menu).
    this.world = ctx.createBiquadFilter(); this.world.type = 'lowpass'; this.world.frequency.value = 20000; this.world.Q.value = 0.3
    this.world.connect(squash)
    this.sfx = ctx.createGain(); this.air = ctx.createGain(); this.ui = ctx.createGain(); this.music = ctx.createGain()
    this.move = ctx.createGain()
    this.sfx.connect(this.world); this.air.connect(this.world); this.move.connect(this.world); this.ui.connect(squash)
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1300; soft.Q.value = 0.2
    this.music.connect(soft).connect(squash)
    this.white = this.noise(2, false); this.pink = this.noise(4, true)
    // A little room round everything: the sound of big open works.
    const room = ctx.createConvolver(); room.buffer = this.impulse(2.4)
    const wet = ctx.createGain(); wet.gain.value = 0.55
    this.send = ctx.createGain(); this.send.connect(room).connect(wet).connect(this.world)
    this.music.connect(this.send)

    // The loops: silent until what you are doing turns them up.
    const loop = (name: string, pink: boolean, type: BiquadFilterType, f: number, q: number, bus: GainNode, rate = 1) => {
      const src = ctx.createBufferSource(); src.buffer = pink ? this.pink : this.white; src.loop = true; src.playbackRate.value = rate
      const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = f; filter.Q.value = q
      const gain = ctx.createGain(); gain.gain.value = 0
      src.connect(filter).connect(gain).connect(bus); src.start()
      this.loops[name] = { gain, filter }
      return this.loops[name]
    }
    loop('wind', true, 'bandpass', 220, 0.45, this.move, 0.7)
    loop('rushing', true, 'bandpass', 900, 0.6, this.move, 1.3)
    loop('slide', true, 'bandpass', 420, 1.2, this.move, 0.9)
    loop('surf', true, 'bandpass', 500, 0.7, this.move, 1.1)
    loop('scuff', true, 'bandpass', 1100, 1, this.move, 1.5)
    loop('grind', false, 'bandpass', 3300, 5, this.sfx)
    loop('grindHigh', false, 'bandpass', 5200, 9, this.sfx, 1.1)
    loop('zip', false, 'bandpass', 2400, 2.5, this.sfx, 0.6)
    loop('boosted', true, 'bandpass', 1500, 0.8, this.sfx, 1.4)
    const bed = loop('bed', true, 'lowpass', 380, 0.3, this.air, 0.8)
    loop('rain', false, 'highpass', 2600, 0.3, this.air)
    loop('rainLow', true, 'lowpass', 900, 0.3, this.air, 1.1)
    loop('fire', true, 'lowpass', 240, 0.4, this.air, 0.7)
    // The wind comes and goes.
    const slowly = ctx.createOscillator(); slowly.frequency.value = 0.11
    this.gust = ctx.createGain(); this.gust.gain.value = 0
    slowly.connect(this.gust).connect(bed.gain); slowly.start()
    // A zip line's whirr: a tone under the hiss, higher the faster you go.
    this.zipTone = ctx.createOscillator(); this.zipTone.type = 'sawtooth'; this.zipTone.frequency.value = 120
    const zf = ctx.createBiquadFilter(); zf.type = 'bandpass'; zf.frequency.value = 700; zf.Q.value = 1.5
    const zg = ctx.createGain(); zg.gain.value = 0
    this.zipTone.connect(zf).connect(zg).connect(this.sfx); this.zipTone.start()
    this.loops.zipTone = { gain: zg, filter: zf }
    // Inside the great works: a low hum, two tones beating slowly.
    this.hum = ctx.createGain(); this.hum.gain.value = 0; this.hum.connect(this.air)
    for (const f of [55, 82.6, 110.4]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); g.gain.value = f < 60 ? 1 : 0.4; o.connect(g).connect(this.hum); o.start() }
    this.setVolumes(this.volumes)
    this.nextChord = ctx.currentTime + 0.3
  }

  setVolumes(v: Volumes) {
    this.volumes = v
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master!.gain.setTargetAtTime(v.master, t, 0.03)
    this.sfx.gain.setTargetAtTime(v.sfx * 0.9, t, 0.03)
    this.ui.gain.setTargetAtTime(v.sfx * 0.8, t, 0.03)
    this.air.gain.setTargetAtTime(v.air, t, 0.03)
    this.move.gain.setTargetAtTime(v.move ?? 0.7, t, 0.03)
    this.music.gain.setTargetAtTime(v.music * (this.wasPaused ? 1 : 0.55), t, 0.4)
  }

  private noise(seconds: number, pink: boolean) {
    const ctx = this.ctx!, n = Math.floor(seconds * ctx.sampleRate), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1
      if (!pink) { d[i] = w; continue }
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926
    }
    // The end runs into the start, so the loop has no seam.
    const fade = Math.floor(0.05 * ctx.sampleRate)
    for (let i = 0; i < fade; i++) { const k = i / fade; d[n - fade + i] = d[n - fade + i] * (1 - k) + d[i] * k }
    return buffer
  }

  private impulse(seconds: number) {
    const ctx = this.ctx!, n = Math.floor(seconds * ctx.sampleRate), buffer = ctx.createBuffer(2, n, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = buffer.getChannelData(c)
      let low = 0
      for (let i = 0; i < n; i++) {
        const t = i / n, w = Math.random() * 2 - 1
        // Darker as it dies away, the way a big hard space sounds.
        const k = 0.5 - 0.42 * t
        low += (w - low) * k
        d[i] = low * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1) * 0.6
      }
    }
    return buffer
  }

  private out(node: AudioNode, o: { pan?: number; wet?: number; bus?: Bus }) {
    const ctx = this.ctx!
    let last = node
    if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); last.connect(p); last = p }
    last.connect(o.bus === 'ui' ? this.ui : o.bus === 'air' ? this.air : o.bus === 'move' ? this.move : this.sfx)
    if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; last.connect(w).connect(this.send) }
  }
  private shape(g: GainNode, t: number, o: { a?: number; d: number; gain: number }) {
    const a = o.a ?? 0.003
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.gain, t + a); g.gain.setTargetAtTime(0, t + a, o.d / 4)
    return t + a + o.d * 1.6
  }
  /** A pitched sound: a wave that may slide to another pitch, with a soft start and a fading end. */
  private tone(o: Tone) {
    const ctx = this.ctx; if (!ctx) return
    const t = ctx.currentTime + (o.at ?? 0), osc = ctx.createOscillator(), g = ctx.createGain()
    const slowed = o.bus === 'ui' ? 1 : this.rate
    osc.type = o.wave ?? 'sine'; osc.frequency.setValueAtTime(o.f * slowed, t)
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * slowed, t + (o.glide ?? o.d))
    let node: AudioNode = osc
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f }
    node.connect(g)
    const end = this.shape(g, t, o)
    this.out(g, o); osc.start(t); osc.stop(end)
  }
  /** A breath of noise through a filter that may sweep: air, cloth, grit, steel. */
  private hiss(o: Hiss) {
    const ctx = this.ctx; if (!ctx) return
    const t = ctx.currentTime + (o.at ?? 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    const buffer = o.pink ? this.pink : this.white
    src.buffer = buffer; src.loop = true; src.playbackRate.value = this.rate
    f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1; f.frequency.setValueAtTime(o.f * this.rate, t)
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to * this.rate, t + (o.a ?? 0.003) + o.d * 0.8)
    src.connect(f).connect(g)
    const end = this.shape(g, t, o)
    this.out(g, o); src.start(t, Math.random() * (buffer.duration - 0.2)); src.stop(end)
  }

  // ---- What you do.

  /** A footfall: a soft thump and the grit of whatever is underfoot. */
  step(speed: number, wall = 0) {
    this.foot = -this.foot
    // A tap, not a breath: a short knock of the sole with a little body under it, quiet, and quieter still at a walk.
    const level = clamp(0.042 + speed * 0.005, 0.045, 0.125), pan = wall ? wall * 0.35 : this.foot * 0.12, s = wall ? 'concrete' : this.surface, b = 'move' as const
    const pitch = (wall ? 1.25 : 1) * rand(0.92, 1.08)
    this.tone({ f: 150 * pitch, to: 92 * pitch, glide: 0.035, a: 0.002, d: 0.05, gain: level * 0.55, pan, bus: b })
    this.tone({ wave: 'triangle', f: 310 * pitch, to: 240 * pitch, glide: 0.02, a: 0.001, d: 0.028, gain: level * 0.14, pan, bus: b })
    this.hiss({ type: 'highpass', f: 2200, a: 0.001, d: 0.012, gain: level * 0.2, pan, bus: b })
    if (s === 'snow') this.hiss({ f: rand(2000, 2600), q: 0.7, d: 0.07, a: 0.004, gain: level * 0.45, pan, bus: b })
    if (s === 'wet') this.hiss({ type: 'highpass', f: 3600, d: 0.03, a: 0.002, gain: level * 0.22, pan, bus: b })
    if (s === 'metal') this.tone({ wave: 'triangle', f: rand(380, 450), d: 0.07, gain: level * 0.1, pan, wet: 0.2, bus: b })
  }

  /** What the mover did this frame. */
  moves(events: MoveEvent[]) {
    if (!this.ctx) return
    for (const e of events) {
      const s = e.strength ?? 0
      switch (e.type) {
        case 'jump': case 'longjump':
          this.tone({ f: 135, to: 215, glide: 0.07, d: 0.08, gain: 0.07, bus: 'move' }); this.hiss({ pink: true, f: 420, d: 0.05, a: 0.004, gain: e.type === 'longjump' ? 0.05 : 0.035, bus: 'move' }); break
        case 'doublejump':
          this.hiss({ f: 480, to: 3200, q: 1.2, d: 0.26, a: 0.015, gain: 0.16, wet: 0.3 })
          this.tone({ wave: 'triangle', f: 392, to: 784, glide: 0.12, d: 0.22, gain: 0.07, wet: 0.5 }); this.tone({ f: 1567.98, d: 0.3, at: 0.06, gain: 0.03, wet: 0.6 }); break
        case 'walljump':
          this.tone({ f: 175, to: 105, glide: 0.06, d: 0.09, gain: 0.13, bus: 'move' }); this.hiss({ pink: true, f: 600, d: 0.05, a: 0.004, gain: 0.04, bus: 'move' }); break
        case 'land': case 'hardland': case 'dive': {
          const k = clamp(s / 14, 0.25, 1), hard = e.type === 'hardland'
          this.tone({ f: 118, to: 42, glide: 0.1, d: 0.16 + 0.1 * k, gain: 0.22 + 0.3 * k }); this.hiss({ pink: true, type: 'lowpass', f: 700, d: 0.12, gain: 0.08 + 0.2 * k })
          if (this.surface === 'snow') this.hiss({ f: 2400, q: 0.6, d: 0.2, a: 0.01, gain: 0.1 * k })
          if (hard) { this.hiss({ f: 1700, q: 0.8, d: 0.08, gain: 0.12 }); this.tone({ f: 62, to: 30, d: 0.35, gain: 0.32 }) }
          break
        }
        case 'roll': {
          // Two soft thumps and the scuff of cloth: shoulder, then feet.
          const k = clamp(s / 18, 0.3, 1)
          this.tone({ f: 104, to: 48, glide: 0.09, d: 0.14, gain: 0.16 + 0.16 * k }); this.hiss({ pink: true, type: 'lowpass', f: 900, to: 380, d: 0.42, a: 0.03, gain: 0.1 + 0.08 * k })
          this.tone({ f: 92, to: 44, glide: 0.08, d: 0.12, at: 0.4, gain: 0.14 }); this.hiss({ pink: true, type: 'lowpass', f: 650, d: 0.08, at: 0.4, gain: 0.07 })
          break
        }
        case 'slide': this.tone({ f: 110, to: 70, glide: 0.08, d: 0.1, gain: 0.08, bus: 'move' }); this.hiss({ pink: true, f: 500, to: 320, d: 0.14, a: 0.008, gain: 0.05, bus: 'move' }); break
        case 'wallrun': this.step(8, e.side ?? 0); break
        case 'wallclimb': this.hiss({ pink: true, f: 900, d: 0.1, gain: 0.1 }); break
        case 'vault': this.hiss({ f: 700, to: 3600, d: 0.2, a: 0.02, gain: 0.2 }); break
        case 'mantle': this.hiss({ pink: true, f: 520, d: 0.16, a: 0.01, gain: 0.13 }); this.tone({ f: 150, to: 90, d: 0.07, gain: 0.1 }); break
        case 'hang': this.hiss({ f: 1200, d: 0.05, gain: 0.13 }); this.tone({ f: 150, to: 95, d: 0.06, gain: 0.12 }); break
        case 'surf': this.hiss({ pink: true, f: 800, d: 0.2, a: 0.02, gain: 0.13 }); break
        case 'launch':
          this.hiss({ pink: true, type: 'lowpass', f: 2600, to: 400, d: 0.7, a: 0.02, gain: 0.38, wet: 0.25 }); this.tone({ f: 70, to: 140, glide: 0.3, d: 0.5, gain: 0.28 })
          this.hiss({ type: 'highpass', f: 3000, d: 0.4, a: 0.05, gain: 0.05 }); break
        case 'boost':
          this.hiss({ f: 400, to: 3400, d: 0.32, a: 0.03, gain: 0.2, wet: 0.2 }); this.tone({ wave: 'sawtooth', f: 110, to: 330, glide: 0.25, d: 0.3, gain: 0.06, lp: 1200 })
          this.tone({ f: 58, d: 0.25, gain: 0.28 }); this.tone({ f: 880, to: 1320, glide: 0.2, d: 0.25, gain: 0.035, wet: 0.5 }); break
        case 'hoop':
          this.hiss({ f: 1800, to: 500, d: 0.25, a: 0.01, gain: 0.15 }); this.tone({ f: 1174.66, d: 0.4, gain: 0.06, wet: 0.6 }); this.tone({ f: 1760, d: 0.4, at: 0.05, gain: 0.045, wet: 0.6 }); break
        case 'zip':
          this.tone({ wave: 'triangle', f: 2300, d: 0.12, gain: 0.05, wet: 0.3 }); this.hiss({ f: 3000, d: 0.05, gain: 0.1 }); this.tone({ f: 140, to: 80, d: 0.06, gain: 0.12 }); break
        case 'swing':
          this.tone({ wave: 'triangle', f: 196, to: 147, glide: 0.3, d: 0.35, gain: 0.09, wet: 0.3 }); this.hiss({ f: 2600, d: 0.05, gain: 0.1 }); this.hiss({ pink: true, f: 500, to: 1600, d: 0.5, a: 0.12, gain: 0.16 }); break
        case 'swingEnd':
          this.hiss({ f: 900, to: 3800, d: 0.3, a: 0.02, gain: 0.2, wet: 0.2 }); this.tone({ f: 660, to: 990, glide: 0.15, d: 0.2, gain: 0.035, wet: 0.5 }); break
        case 'zipEnd': this.hiss({ f: 2400, to: 900, d: 0.14, gain: 0.09 }); break
        case 'rush':
          this.hiss({ f: 300, to: 5000, d: 0.5, a: 0.25, gain: 0.22, wet: 0.3 }); this.tone({ wave: 'sawtooth', f: 55, to: 220, glide: 0.3, a: 0.05, d: 0.5, gain: 0.09, lp: 900 })
          this.tone({ f: 48, at: 0.28, d: 0.5, gain: 0.4 }); this.tone({ f: 1318.51, at: 0.3, d: 0.6, gain: 0.04, wet: 0.7 }); this.tone({ f: 1975.53, at: 0.36, d: 0.6, gain: 0.03, wet: 0.7 }); break
        case 'takedown': this.hiss({ f: 600, to: 4200, d: 0.16, a: 0.02, gain: 0.2 }); break
        case 'shove': this.tone({ f: 110, to: 60, d: 0.2, gain: 0.42 }); this.hiss({ pink: true, type: 'lowpass', f: 900, d: 0.15, gain: 0.25 }); break
        case 'respawn': case 'splash': case 'bitten':
          this.tone({ f: 440, to: 110, glide: 0.4, d: 0.5, gain: 0.11, wet: 0.5 }); this.hiss({ pink: true, type: 'lowpass', f: 800, d: 0.4, a: 0.1, gain: 0.1 }); break
      }
    }
  }

  /** A diamond: each one in a chain rings a note higher. */
  diamond(kind: 'plain' | 'rare' | 'bonus' = 'plain') {
    const ctx = this.ctx; if (!ctx) return
    const now = ctx.currentTime
    this.combo = now - this.comboAt > 2.4 ? 0 : this.combo + 1; this.comboAt = now
    const top = SCALE.length - 1, f = SCALE[this.combo <= top ? this.combo : top - 2 + (this.combo % 3)]
    this.tone({ f, d: 0.55, gain: 0.1, wet: 0.5 }); this.tone({ f: f * 2, d: 0.3, gain: 0.03 }); this.tone({ wave: 'triangle', f: f * 1.5, at: 0.045, d: 0.4, gain: 0.028, wet: 0.5 })
    this.hiss({ type: 'highpass', f: 7000, d: 0.05, gain: 0.025 })
    if (kind === 'rare') this.tone({ f: f * 2, at: 0.09, d: 0.6, gain: 0.05, wet: 0.7 })
    if (kind === 'bonus') [1, 1.25, 1.5, 2].forEach((m, i) => this.tone({ wave: 'triangle', f: 783.99 * m, at: 0.08 + i * 0.07, d: 0.6, gain: 0.06, wet: 0.7 }))
  }
  checkpoint() { this.tone({ wave: 'triangle', f: 587.33, d: 0.5, gain: 0.085, wet: 0.6 }); this.tone({ wave: 'triangle', f: 880, at: 0.11, d: 0.7, gain: 0.085, wet: 0.6 }); this.tone({ f: 110, d: 0.3, gain: 0.14 }) }
  /** Through a rift: the air falls away and the next place rings in. */
  rift() {
    this.tone({ f: 196, to: 49, glide: 0.6, d: 1.1, gain: 0.36 }); this.hiss({ f: 3000, to: 300, d: 0.9, a: 0.02, gain: 0.2, wet: 0.6 })
    ;[523.25, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => this.tone({ f, at: 0.06 + i * 0.05, a: 0.02, d: 1.6, gain: 0.032, wet: 0.9 }))
  }
  rushReady() { [783.99, 1174.66, 1567.98].forEach((f, i) => this.tone({ f, at: i * 0.07, d: 0.5, gain: 0.055, wet: 0.6 })) }
  secret() { [659.26, 987.77, 1318.51, 1975.53].forEach((f, i) => this.tone({ wave: 'triangle', f, at: i * 0.06, d: 0.7, gain: 0.05, wet: 0.8 })) }
  /** The run is over: a rising chord, and more of it for a new best. */
  finish(record: boolean) {
    ;[523.25, 659.26, 783.99, 1046.5].forEach((f, i) => this.tone({ wave: 'triangle', f, at: i * 0.12, a: 0.01, d: 1.3, gain: 0.085, wet: 0.7, bus: 'ui' }))
    ;[130.81, 196].forEach(f => this.tone({ f, a: 0.05, d: 2.2, gain: 0.1, bus: 'ui' }))
    if (record) [1318.51, 1567.98, 2093].forEach((f, i) => this.tone({ f, at: 0.5 + i * 0.1, d: 1.4, gain: 0.05, wet: 0.9, bus: 'ui' }))
  }
  /** The knife: a cut through the air, the handles clicking as it turns, the blade coming out. */
  swish() { this.hiss({ f: 2200, to: 6000, q: 1.6, d: 0.11, a: 0.015, gain: 0.26, pan: 0.25 }); this.hiss({ pink: true, f: 700, to: 1600, d: 0.1, a: 0.02, gain: 0.1, pan: 0.25 }) }
  flips(count: number, over: number) {
    for (let i = 0; i < count; i++) {
      const at = (i + rand(0.2, 0.8)) * over / count
      this.tone({ wave: 'triangle', f: rand(2400, 3800), d: 0.03, at, gain: 0.04, pan: 0.3 }); this.hiss({ type: 'highpass', f: 5000, d: 0.02, at, gain: 0.05, pan: 0.3 })
    }
  }
  drawKnife() { this.hiss({ f: 4200, q: 6, d: 0.25, a: 0.01, gain: 0.16, pan: 0.2 }); this.tone({ f: 3100, d: 0.3, gain: 0.018, wet: 0.4, pan: 0.2 }); this.flips(2, 0.4) }
  /** A takedown's blow landing. */
  hit() {
    this.tone({ f: 160, to: 38, glide: 0.09, a: 0.001, d: 0.22, gain: 0.62, wet: 0.15 }); this.hiss({ f: 1500, q: 0.8, a: 0.001, d: 0.07, gain: 0.36 })
    this.hiss({ pink: true, type: 'lowpass', f: 400, d: 0.25, gain: 0.28 }); this.tone({ wave: 'square', f: 90, to: 45, d: 0.08, gain: 0.1, lp: 600 })
  }
  /** Far thunder, after the flash. */
  thunder() {
    this.hiss({ pink: true, type: 'lowpass', f: 170, d: 2.6, a: 0.08, at: rand(0.3, 1.1), gain: 0.5, wet: 0.6, bus: 'air' })
    this.hiss({ pink: true, type: 'lowpass', f: 480, d: 0.5, a: 0.01, at: rand(0.3, 0.6), gain: 0.2, wet: 0.4, bus: 'air' })
  }
  /** The menu: small, soft, never sharp. */
  menu(kind: 'hover' | 'click' | 'tab' | 'play' | 'back' | 'on' | 'off' | 'tick') {
    const b = 'ui' as const
    if (kind === 'hover') this.tone({ f: 1500, d: 0.03, gain: 0.03, bus: b })
    if (kind === 'tick') this.tone({ f: 1100, d: 0.015, gain: 0.022, bus: b })
    if (kind === 'click') { this.tone({ f: 660, to: 440, glide: 0.05, d: 0.07, gain: 0.085, bus: b }); this.hiss({ type: 'highpass', f: 4000, d: 0.012, gain: 0.04, bus: b }) }
    if (kind === 'tab') { this.tone({ wave: 'triangle', f: 523.25, d: 0.06, gain: 0.065, bus: b }); this.tone({ wave: 'triangle', f: 783.99, at: 0.04, d: 0.09, gain: 0.055, bus: b }) }
    if (kind === 'back') this.tone({ f: 440, to: 330, glide: 0.06, d: 0.09, gain: 0.07, bus: b })
    if (kind === 'on') this.tone({ f: 660, to: 880, glide: 0.05, d: 0.08, gain: 0.07, bus: b })
    if (kind === 'off') this.tone({ f: 880, to: 660, glide: 0.05, d: 0.08, gain: 0.07, bus: b })
    if (kind === 'play') { [392, 587.33, 783.99].forEach((f, i) => this.tone({ wave: 'triangle', f, at: i * 0.06, d: 0.3, gain: 0.075, wet: 0.4, bus: b })); this.tone({ f: 98, d: 0.25, gain: 0.18, bus: b }) }
  }
  /** The menu's buttons, switches and sliders speak for themselves. */
  bindUi(root: Document = document) {
    let over: Element | null = null
    const hit = (t: EventTarget | null) => (t as Element | null)?.closest?.('button, .switch-row, input[type=range], [role=button]') ?? null
    root.addEventListener('pointerover', e => { const b = hit(e.target); if (b && b !== over && !(b as HTMLButtonElement).disabled) this.menu('hover'); over = b })
    root.addEventListener('click', e => {
      const b = hit(e.target) as HTMLElement | null
      if (!b || b.matches('input')) return
      if (b.matches('.switch-row')) return
      this.menu(b.matches('[data-act="play"], [data-act="again"], .go, #place-go') ? 'play' : b.dataset.tab ? 'tab' : b.matches('.quiet, [data-act="close"], .back') ? 'back' : 'click')
    })
    root.addEventListener('change', e => { const t = e.target as HTMLInputElement; if (t.type === 'checkbox') this.menu(t.checked ? 'on' : 'off') })
    root.addEventListener('input', e => { const t = e.target as HTMLInputElement, now = performance.now(); if (t.type === 'range' && now - this.lastTick > 45) { this.lastTick = now; this.menu('tick') } })
  }

  /** Each frame: the loops follow what you are doing, your feet fall, the music moves on. */
  update(f: Frame) {
    const ctx = this.ctx; if (!ctx) return
    const now = ctx.currentTime, live = !f.paused
    const set = (name: string, gain: number, freq?: number, over = 0.07) => { const l = this.loops[name]; l.gain.gain.setTargetAtTime(gain, now, over); if (freq) l.filter.frequency.setTargetAtTime(freq, now, 0.1) }
    this.surface = f.snow > 0.4 ? 'snow' : f.rain > 0.4 ? 'wet' : f.embers > 0.5 || f.works > 0.5 ? 'metal' : 'concrete'
    // Slow time: everything drops in pitch and goes dull, and you hear your heart.
    this.rate += ((f.slow && live ? 0.72 : 1) - this.rate) * Math.min(1, f.dt * 8)
    this.world.frequency.setTargetAtTime(f.paused ? 900 : f.slow ? 850 : 20000, now, f.slow || f.paused ? 0.08 : 0.2)
    if (f.slow && live) {
      if (!this.wasSlow) { this.tone({ f: 300, to: 70, glide: 0.35, d: 0.5, gain: 0.14, bus: 'ui' }); this.beatAt = now + 0.25 }
      if (now >= this.beatAt) { this.beatAt = now + 0.85; this.tone({ f: 62, to: 40, d: 0.12, gain: 0.26, bus: 'ui' }); this.tone({ f: 58, to: 38, at: 0.17, d: 0.12, gain: 0.18, bus: 'ui' }) }
    } else if (this.wasSlow) this.hiss({ f: 300, to: 2400, d: 0.2, a: 0.08, gain: 0.08, bus: 'ui' })
    this.wasSlow = f.slow && live
    if (f.paused !== this.wasPaused) { this.wasPaused = f.paused; this.music.gain.setTargetAtTime(this.volumes.music * (f.paused ? 1 : 0.55), now, 0.6) }

    // The air going past: nothing at a jog, a roar flat out.
    const fast = live ? clamp((f.speed - 10) / 22) : 0, flying = f.state === 'air' ? 1.2 : 1
    // Low and soft: a body of air, not a hiss, and only once you are properly moving.
    set('wind', Math.pow(fast, 1.6) * 0.11 * flying, 150 + f.speed * 13, 0.2)
    set('rushing', live ? Math.pow(clamp((f.speed - 20) / 14), 2) * 0.012 : 0, 700 + f.speed * 20, 0.25)
    set('boosted', live && f.rush > 0 ? 0.09 : 0, 1500, 0.2)
    // A slide is grit under you: low, dry, and it never drowns anything.
    set('slide', live && f.state === 'slide' ? 0.012 + f.speed * 0.0007 : 0, 300 + f.speed * 9, 0.05)
    set('surf', live && f.state === 'surf' ? 0.02 + f.speed * 0.001 : 0, 380 + f.speed * 10)
    set('scuff', live && (f.state === 'wallrun' || f.state === 'wallclimb') ? 0.012 : 0, undefined, 0.05)
    const onLine = live && f.state === 'zip'
    set('grind', onLine && f.grinding ? 0.11 : 0, 3000 + f.speed * 25, 0.04); set('grindHigh', onLine && f.grinding ? 0.06 : 0, undefined, 0.04)
    set('zip', onLine && !f.grinding ? 0.08 : 0, 2000 + f.speed * 30, 0.05); set('zipTone', onLine && !f.grinding ? 0.05 : 0, 500 + f.speed * 20, 0.05)
    this.zipTone!.frequency.setTargetAtTime(80 + f.speed * 6, now, 0.1)
    if (onLine && f.grinding && Math.random() < f.dt * 9) this.tone({ wave: 'triangle', f: rand(3500, 6000), d: 0.03, gain: 0.03, pan: rand(-0.3, 0.3) })

    // Feet: on the ground and along a wall, in time with how far you have gone.
    if (live && (f.state === 'ground' || f.state === 'wallrun') && f.speed > 1.2) {
      this.stride += f.speed * f.dt
      const length = Math.max(0.9 + 0.085 * f.speed, f.speed / 5.2)
      if (this.stride >= length) { this.stride = 0; this.step(f.speed, f.state === 'wallrun' ? f.side : 0) }
    } else this.stride = Math.min(this.stride, 0.6)

    // The place: its wind, its rain, the fire below, the hum of the works.
    const calm = f.paused ? 0.6 : 1
    set('bed', (0.07 + Math.min(0.1, f.wind * 0.01) + f.snow * 0.03) * calm, 300 + f.wind * 45, 0.5)
    this.gust!.gain.setTargetAtTime(0.025 + Math.min(0.06, f.wind * 0.006), now, 0.5)
    set('rain', f.rain * 0.08 * calm, undefined, 0.5); set('rainLow', f.rain * 0.06 * calm, undefined, 0.5)
    set('fire', f.embers * 0.16 * calm, undefined, 0.5)
    this.hum!.gain.setTargetAtTime(f.works * 0.035 * calm, now, 0.5)
    if (f.embers > 0 && Math.random() < f.dt * 5 * f.embers) this.hiss({ type: 'highpass', f: rand(2500, 5000), d: rand(0.01, 0.03), gain: rand(0.015, 0.05), pan: rand(-0.8, 0.8), bus: 'air' })

    // The pad: one slow chord into the next.
    if (now > this.nextChord - 0.5) {
      const notes = CHORDS[this.chord++ % CHORDS.length], t = Math.max(this.nextChord, now + 0.05), hold = 11
      for (const [i, n] of notes.entries()) {
        const g = ctx.createGain(), level = (i === 0 ? 0.05 : 0.026) * (i > 3 ? 0.7 : 1)
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 4 + i * 0.4); g.gain.setTargetAtTime(0, t + hold, 2.2)
        g.connect(this.music)
        for (const [wave, cents, part] of [['sine', -4, 1], ['triangle', 6, 0.35]] as const) {
          const o = ctx.createOscillator(), p = ctx.createGain()
          o.type = wave; o.frequency.value = n; o.detune.value = cents + rand(-2, 2); p.gain.value = part
          o.connect(p).connect(g); o.start(t); o.stop(t + hold + 12)
        }
      }
      this.nextChord = t + hold
    }
  }
}
