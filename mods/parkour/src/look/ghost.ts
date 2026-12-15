/**
 * The ghost: your best run, run again beside you. While a counted run is on, where you are is written down ten
 * times a second (the tape); the best run's tape is kept, and on the next run a see-through runner follows it,
 * place by place, on the same clock. It is only light: you run through it, and it never makes a sound.
 */
import * as THREE from 'three'

/**
 * One run: for each place, samples a tenth of a second apart, flat: [run time, x, y, z] and, on tapes made
 * since the runner had real moves (`n` is 5), what it was doing there (an index into ACTS).
 */
export type Tape = { layout: number; time: number; places: number[][]; n?: number }
const KEY = 'runaway-ghost', EVERY = 0.1
const stride = (tape: Tape) => tape.n === 5 ? 5 : 4
/** What a runner can be doing, as it is written on a tape and sent in a race. */
export const ACTS = ['ground', 'air', 'slide', 'wall-l', 'wall-r', 'climb', 'vault', 'hang', 'surf', 'zip', 'grind', 'swing', 'flip'] as const
export type Act = typeof ACTS[number]
/** The mover's state as an act (the side of a wall run; a rail ridden on the feet is a grind). */
export function actOf(m: { state: string; wallSide: number; grinding: boolean }): number {
  const s = m.state
  const a: Act = s === 'wallrun' ? (m.wallSide > 0 ? 'wall-r' : 'wall-l') : s === 'wallclimb' ? 'climb' : s === 'mantle' ? 'vault' : s === 'zip' ? (m.grinding ? 'grind' : 'zip') : (ACTS as readonly string[]).includes(s) ? s as Act : 'ground'
  return ACTS.indexOf(a)
}
/** What the runner was doing at the place and time last asked of `sample` (-1: the tape does not say). */
export const sampled = { act: -1 }
const round = (v: number, to: number) => Math.round(v * to) / to

/** `key`: where it is kept, for a tape that is not the run's (a surf map's best ride). */
export function loadTape(layout: number, key = KEY): Tape | null {
  try { const t = JSON.parse(localStorage.getItem(key) ?? 'null') as Tape | null; return t && t.layout === layout && Array.isArray(t.places) ? { ...t, places: Array.from(t.places, p => p ?? []) } : null } catch { return null }
}
export function saveTape(tape: Tape, key = KEY) { try { localStorage.setItem(key, JSON.stringify(tape)) } catch { /* too big or not allowed: no ghost */ } }

/** Writes a run down as it happens. */
export class Recorder {
  places: number[][] = []
  private last = -1
  reset() { this.places = []; this.last = -1 }
  add(place: number, time: number, feet: THREE.Vector3, act: number) {
    if (time - this.last < EVERY) return
    this.last = time
    ;(this.places[place] ??= []).push(round(time, 100), round(feet.x, 100), round(feet.y, 100), round(feet.z, 100), act)
  }
  tape(layout: number, time: number): Tape { return { layout, time, n: 5, places: Array.from(this.places, p => p ?? []) } }
}

const at = new THREE.Vector3(), next = new THREE.Vector3()
/** Where a tape's runner is in `place` at run time `time`, and where a moment later (for its heading). Null if it is not in this place then. */
export function sample(tape: Tape, place: number, time: number, out: THREE.Vector3, ahead: THREE.Vector3) {
  const d = tape.places[place], N = stride(tape)
  if (!d || d.length < N * 2 || time < d[0] || time > d[d.length - N]) return false
  // The samples are evenly spaced, so the one wanted is nearly at a known index: look from there.
  let i = Math.min(d.length / N - 2, Math.max(0, Math.floor((time - d[0]) / EVERY)))
  while (i > 0 && d[i * N] > time) i--
  while (i < d.length / N - 2 && d[(i + 1) * N] <= time) i++
  const a = i * N, b = a + N, span = Math.max(1e-3, d[b] - d[a]), k = Math.min(1, Math.max(0, (time - d[a]) / span))
  at.set(d[a + 1], d[a + 2], d[a + 3]); next.set(d[b + 1], d[b + 2], d[b + 3])
  sampled.act = N === 5 ? d[a + 4] : -1
  // A fall put back at a checkpoint: no gliding across the gap.
  if (at.distanceTo(next) > 14) { out.copy(k < 0.5 ? at : next); ahead.copy(out); return true }
  out.lerpVectors(at, next, k); ahead.copy(next)
  return true
}

/**
 * How the ghost stands against you where you are now: the run time at which it was nearest this spot (looked
 * for near `from`, a sample index, which is given back to start from next time). Null if it never came near.
 */
export function ghostTimeAt(tape: Tape, place: number, feet: THREE.Vector3, from: number) {
  const d = tape.places[place], N = stride(tape)
  if (!d || d.length < N * 2) return null
  const count = d.length / N, lo = Math.max(0, from - 30), hi = Math.min(count - 1, from + 90)
  let best = -1, least = 22 * 22
  for (let i = lo; i <= hi; i++) { const dx = d[i * N + 1] - feet.x, dy = d[i * N + 2] - feet.y, dz = d[i * N + 3] - feet.z, q = dx * dx + dy * dy * 0.25 + dz * dz; if (q < least) { least = q; best = i } }
  return best < 0 ? null : { time: d[best * N], index: best }
}

/** The runner you see: a figure of light, running when it moves, tucked in the air. */
export class GhostFigure {
  readonly root = new THREE.Group()
  private body = new THREE.Group()
  private limbs: { hip: THREE.Group; knee: THREE.Group; side: number; arm: boolean }[] = []
  private material: THREE.MeshBasicMaterial
  private halo: THREE.Sprite
  private phase = 0
  private was = new THREE.Vector3()
  private heading = 0
  private seen = false

  constructor(readonly colour = 0x8fe6ff) {
    this.material = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.6, depthWrite: false, fog: false })
    const part = (geo: THREE.BufferGeometry, into: THREE.Object3D, y = 0) => { const m = new THREE.Mesh(geo, this.material); m.position.y = y; m.renderOrder = 5; into.add(m); return m }
    const torso = new THREE.Group(); torso.position.y = 0.98; this.body.add(torso)
    part(new THREE.CapsuleGeometry(0.17, 0.4, 3, 10), torso, 0.3)
    part(new THREE.SphereGeometry(0.13, 12, 10), torso, 0.76)
    const limb = (x: number, y: number, into: THREE.Object3D, upper: number, lower: number, r: number, side: number, arm: boolean) => {
      const hip = new THREE.Group(); hip.position.set(x, y, 0); into.add(hip)
      part(new THREE.CapsuleGeometry(r, upper - r * 2, 2, 8), hip, -upper / 2)
      const knee = new THREE.Group(); knee.position.y = -upper; hip.add(knee)
      part(new THREE.CapsuleGeometry(r * 0.85, lower - r * 2, 2, 8), knee, -lower / 2)
      this.limbs.push({ hip, knee, side, arm })
    }
    for (const s of [-1, 1]) { limb(s * 0.1, 0.96, this.body, 0.46, 0.48, 0.075, s, false); limb(s * 0.24, 0.5, torso, 0.3, 0.3, 0.055, s, true) }
    // A soft light round it, so it reads from far off and through weather.
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32); glow.addColorStop(0, 'rgba(255,255,255,0.55)'); glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow; g.fillRect(0, 0, 64, 64)
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: colour, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    this.halo.scale.set(2.6, 3.2, 1); this.halo.position.y = 1.05; this.halo.renderOrder = 4
    this.root.add(this.body, this.halo)
    this.root.visible = false
  }

  hide() { this.root.visible = false; this.seen = false }

  /** Stand it at `feet`, facing where it goes next; `eye` is you (it fades as it comes close, so it never blocks your view). */
  set(feet: THREE.Vector3, ahead: THREE.Vector3, dt: number, eye: THREE.Vector3) {
    const moved = this.seen ? feet.distanceTo(this.was) : 0, flat = Math.hypot(ahead.x - feet.x, ahead.z - feet.z)
    const speed = dt > 0 ? moved / dt : 0, rise = dt > 0 && this.seen ? (feet.y - this.was.y) / dt : 0
    if (flat > 0.05) { const to = Math.atan2(-(ahead.x - feet.x), -(ahead.z - feet.z)); this.heading += Math.atan2(Math.sin(to - this.heading), Math.cos(to - this.heading)) * (this.seen ? Math.min(1, dt * 10) : 1) }
    this.root.position.copy(feet); this.root.rotation.y = this.heading
    this.was.copy(feet); this.seen = true; this.root.visible = true
    // Running: legs and arms swing in time with the ground covered. In the air: knees up.
    const air = Math.abs(rise) > 3.5, run = Math.min(1, speed / 9)
    this.phase += moved * 2.1
    this.body.rotation.x = -(0.12 + 0.22 * run)
    for (const l of this.limbs) {
      const swing = Math.sin(this.phase + (l.side > 0 ? 0 : Math.PI) + (l.arm ? Math.PI : 0)) * run
      if (l.arm) { l.hip.rotation.x = air ? 0.7 + l.side * 0.3 : swing * 1.0; l.knee.rotation.x = 0.9 + 0.5 * run }
      else { l.hip.rotation.x = air ? 0.9 + l.side * 0.25 : swing * 1.05; l.knee.rotation.x = -(air ? 1.5 : Math.max(0, -Math.sin(this.phase + (l.side > 0 ? 0 : Math.PI) - 0.9)) * 1.5 * run + 0.1) }
    }
    const near = Math.min(1, Math.max(0, (feet.distanceTo(eye) - 1.5) / 5))
    this.material.opacity = 0.6 * near; this.halo.material.opacity = 0.4 * near
  }
}
