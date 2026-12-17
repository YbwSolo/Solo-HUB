// Every sound is made here, in code: the machine's hum, the spray, the paper, the rain, a slow lo-fi loop. Nothing recorded.
let ctx: AudioContext | null = null
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, ambBus: GainNode
export const volumes = { master: 0.8, music: 0.45, sfx: 0.8, amb: 0.6 }

export function audio(): AudioContext {
  if (ctx) return ctx
  ctx = new AudioContext()
  master = ctx.createGain(); master.gain.value = volumes.master; master.connect(ctx.destination)
  musicBus = ctx.createGain(); musicBus.gain.value = volumes.music; musicBus.connect(master)
  sfxBus = ctx.createGain(); sfxBus.gain.value = volumes.sfx; sfxBus.connect(master)
  ambBus = ctx.createGain(); ambBus.gain.value = volumes.amb; ambBus.connect(master)
  return ctx
}
export function setVolumes() {
  if (!ctx) return
  master.gain.value = volumes.master; musicBus.gain.value = volumes.music; sfxBus.gain.value = volumes.sfx; ambBus.gain.value = volumes.amb
}
export function resume() { audio().resume() }

let noiseBuf: AudioBuffer | null = null
function noise(): AudioBuffer {
  const a = audio()
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate)
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}
function env(g: GainNode, t: number, a: number, peak: number, d: number) {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
}

// --- The machine: a hum that rises when the needle is in the skin. ---
export class MachineHum {
  private osc?: OscillatorNode; private osc2?: OscillatorNode; private g?: GainNode; private f?: BiquadFilterNode; private n?: AudioBufferSourceNode; private ng?: GainNode
  constructor(private base = 110, private loud = 0.12) {}
  start() {
    const a = audio(); if (this.osc) return
    this.g = a.createGain(); this.g.gain.value = 0; this.g.connect(sfxBus)
    this.f = a.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 900; this.f.Q.value = 2; this.f.connect(this.g)
    this.osc = a.createOscillator(); this.osc.type = 'sawtooth'; this.osc.frequency.value = this.base; this.osc.connect(this.f)
    this.osc2 = a.createOscillator(); this.osc2.type = 'square'; this.osc2.frequency.value = this.base * 2.01; const g2 = a.createGain(); g2.gain.value = 0.25; this.osc2.connect(g2); g2.connect(this.f)
    this.n = a.createBufferSource(); this.n.buffer = noise(); this.n.loop = true; this.ng = a.createGain(); this.ng.gain.value = 0
    const nf = a.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 3200; nf.Q.value = 0.8
    this.n.connect(nf); nf.connect(this.ng); this.ng.connect(this.g)
    this.osc.start(); this.osc2.start(); this.n.start()
    this.g.gain.setTargetAtTime(this.loud, a.currentTime, 0.04)
  }
  // inSkin 0..1: the needle working the skin adds grit and drops the pitch a touch.
  set(inSkin: number) {
    if (!this.osc || !ctx) return
    const t = ctx.currentTime
    this.osc.frequency.setTargetAtTime(this.base * (1 - 0.06 * inSkin), t, 0.05)
    this.osc2!.frequency.setTargetAtTime(this.base * 2.01 * (1 - 0.06 * inSkin), t, 0.05)
    this.ng!.gain.setTargetAtTime(0.35 * inSkin, t, 0.05)
    this.f!.frequency.setTargetAtTime(900 + 600 * inSkin, t, 0.05)
  }
  stop() {
    if (!this.osc || !ctx) return
    const t = ctx.currentTime, o = this.osc, o2 = this.osc2!, n = this.n!
    this.g!.gain.setTargetAtTime(0, t, 0.05)
    setTimeout(() => { o.stop(); o2.stop(); n.stop() }, 300)
    this.osc = undefined
  }
}

export function spray(len = 0.45) {
  const a = audio(), t = a.currentTime
  const s = a.createBufferSource(); s.buffer = noise()
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500
  const g = a.createGain(); env(g, t, 0.02, 0.35, len)
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random()); s.stop(t + len + 0.1)
}
export function peel(len = 1.2) {
  const a = audio(), t = a.currentTime
  const s = a.createBufferSource(); s.buffer = noise()
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3
  f.frequency.setValueAtTime(800, t); f.frequency.linearRampToValueAtTime(2600, t + len)
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.28, t + 0.1); g.gain.linearRampToValueAtTime(0.18, t + len * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + len)
  // crackle: the noise gated in little bursts
  const lfo = a.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 23; const lg = a.createGain(); lg.gain.value = 0.12; lfo.connect(lg); lg.connect(g.gain)
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); lfo.start(t); s.stop(t + len); lfo.stop(t + len)
}
export function plip(pitch = 1) {
  const a = audio(), t = a.currentTime
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(900 * pitch, t); o.frequency.exponentialRampToValueAtTime(320 * pitch, t + 0.12)
  const g = a.createGain(); env(g, t, 0.005, 0.25, 0.18); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.3)
}
export function tap(vol = 0.2) {
  const a = audio(), t = a.currentTime
  const s = a.createBufferSource(); s.buffer = noise(); const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400
  const g = a.createGain(); env(g, t, 0.003, vol, 0.08); s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random()); s.stop(t + 0.12)
}
export function chime(up = true) {
  const a = audio(), t = a.currentTime
  for (const [i, f] of (up ? [523.25, 659.25, 783.99] : [659.25, 523.25]).entries()) {
    const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = f
    const g = a.createGain(); env(g, t + i * 0.09, 0.01, 0.16, 1.2); o.connect(g); g.connect(sfxBus); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 1.4)
  }
}
export function hover() {
  const a = audio(), t = a.currentTime
  const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = 1320
  const g = a.createGain(); env(g, t, 0.004, 0.05, 0.06); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.1)
}
export function whoosh(len = 1.4) {
  const a = audio(), t = a.currentTime
  const s = a.createBufferSource(); s.buffer = noise(); s.loop = true
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + len * 0.6); f.frequency.exponentialRampToValueAtTime(400, t + len)
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + len * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + len)
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + len)
}
export function doorBell() {
  const a = audio(), t = a.currentTime
  for (const [i, f] of [1046.5, 1318.5].entries()) {
    const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = f
    const g = a.createGain(); env(g, t + i * 0.18, 0.005, 0.12, 1.6); o.connect(g); g.connect(sfxBus); o.start(t + i * 0.18); o.stop(t + 2.2)
  }
}

// --- Rain on glass, and a far roll of thunder now and then. ---
let rainNodes: { stop: () => void } | null = null
export function rain(on: boolean, level = 1) {
  if (!on) { rainNodes?.stop(); rainNodes = null; return }
  if (rainNodes) return
  const a = audio()
  const s = a.createBufferSource(); s.buffer = noise(); s.loop = true
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600
  const f2 = a.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 300
  const g = a.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.2 * level, a.currentTime, 1.5)
  s.connect(f); f.connect(f2); f2.connect(g); g.connect(ambBus); s.start()
  // drops: short ticks at random
  let alive = true
  const drop = () => {
    if (!alive) return
    const t = a.currentTime, o = a.createBufferSource(); o.buffer = noise()
    const bf = a.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2000 + Math.random() * 4000; bf.Q.value = 6
    const dg = a.createGain(); env(dg, t, 0.002, 0.05 * level, 0.03 + Math.random() * 0.04)
    o.connect(bf); bf.connect(dg); dg.connect(ambBus); o.start(t, Math.random()); o.stop(t + 0.1)
    setTimeout(drop, 20 + Math.random() * 90)
  }
  drop()
  const thunder = () => {
    if (!alive) return
    const t = a.currentTime, o = a.createBufferSource(); o.buffer = noise()
    const lf = a.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 120
    const tg = a.createGain(); tg.gain.setValueAtTime(0.0001, t); tg.gain.linearRampToValueAtTime(0.5 * level, t + 0.8); tg.gain.exponentialRampToValueAtTime(0.0001, t + 5)
    o.connect(lf); lf.connect(tg); tg.connect(ambBus); o.start(t); o.stop(t + 5.2)
    setTimeout(thunder, 25000 + Math.random() * 40000)
  }
  setTimeout(thunder, 9000)
  rainNodes = { stop: () => { alive = false; g.gain.setTargetAtTime(0, a.currentTime, 0.6); setTimeout(() => s.stop(), 2500) } }
}

// --- A slow lo-fi loop: four chords on a soft keys sound, a lazy kick and hat, vinyl hiss. ---
let musicOn: { stop: () => void } | null = null
export function music(on: boolean) {
  if (!on) { musicOn?.stop(); musicOn = null; return }
  if (musicOn) return
  const a = audio()
  const bpm = 72, beat = 60 / bpm
  const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]] // Am7, Fmaj7, G7-ish, Em7
  const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
  const out = a.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(0.5, a.currentTime, 2); out.connect(musicBus)
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(out)
  const hiss = a.createBufferSource(); hiss.buffer = noise(); hiss.loop = true; const hf = a.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 5000; const hg = a.createGain(); hg.gain.value = 0.012
  hiss.connect(hf); hf.connect(hg); hg.connect(out); hiss.start()
  let bar = 0, alive = true, next = a.currentTime + 0.2
  const key = (m: number, t: number, len: number, v: number) => {
    const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m) * (1 + (Math.random() - 0.5) * 0.002)
    const o2 = a.createOscillator(); o2.type = 'sine'; o2.frequency.value = hz(m) * 2
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(v * 0.4, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    const g2 = a.createGain(); g2.gain.value = 0.15
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp); o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05)
  }
  const kick = (t: number) => { const o = a.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); const g = a.createGain(); env(g, t, 0.003, 0.5, 0.3); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4) }
  const hat = (t: number, v: number) => { const s = a.createBufferSource(); s.buffer = noise(); const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = a.createGain(); env(g, t, 0.001, v, 0.04); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + 0.06) }
  const schedule = () => {
    if (!alive) return
    while (next < a.currentTime + 1.5) {
      const ch = chords[bar % 4], t = next
      ch.forEach((m, i) => key(m, t + i * 0.025, beat * 3.6, 0.05))
      key(ch[0] - 12, t, beat * 3.8, 0.06)
      if (bar % 2 === 1) key(ch[3] + 12, t + beat * 2.5, beat * 1.2, 0.035)
      for (let b = 0; b < 4; b++) { if (b === 0 || b === 2.5 || b === 2) kick(t + b * beat); hat(t + b * beat + beat / 2, 0.03); hat(t + b * beat, 0.015) }
      next += beat * 4; bar++
    }
    setTimeout(schedule, 400)
  }
  schedule()
  musicOn = { stop: () => { alive = false; out.gain.setTargetAtTime(0, a.currentTime, 0.8); setTimeout(() => hiss.stop(), 3000) } }
}
