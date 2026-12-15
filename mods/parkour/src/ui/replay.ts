/**
 * Watch it back: a run's tape played again with your runner in the world, seen from cameras that cut between a
 * chase, a side-on tracking shot and a fixed camera the runner passes. Full speed or a quarter, pause, seek, and
 * (paused) step into photo mode from where the camera is. Nothing here plays the game: the world is held still.
 */
import * as THREE from 'three'
import { sample, sampled, type Tape } from '../look/ghost'
import { RunnerFigure, type RunnerLook } from '../look/runner'

export type ReplayHost = {
  /** Show place `i`'s world (and nothing else of a run). */
  enter(place: number): void
  /** How far along the way from `from` to `to` something solid stands, or null if the way is clear. */
  blocked(from: THREE.Vector3, to: THREE.Vector3): number | null
  /** Once a frame: the place's light for where the runner is, its weather round the camera. */
  frame(at: THREE.Vector3, camera: THREE.PerspectiveCamera, dt: number): void
  name(place: number): string
  time(seconds: number): string
  /** The photographer is asked in (the replay is paused). */
  photo(camera: THREE.PerspectiveCamera): void
  photoOpen(): boolean
  /** It is over: put the world back. */
  done(): void
}

const CAMS = ['Auto', 'Chase', 'Side', 'Fixed'] as const
const UP = new THREE.Vector3(0, 1, 0)

export class Replay {
  open = false
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 4000)
  readonly figure: RunnerFigure
  private emote = ''
  private tape: Tape | null = null
  private t = 0
  private place = 0
  private speed = 1
  private paused = false
  private ended = false
  private pick = 0
  private cam = 0
  private camFor = 0
  private side = 1
  private snap = true
  private fixed = new THREE.Vector3()
  private at = new THREE.Vector3()
  private next = new THREE.Vector3()
  private was = new THREE.Vector3()
  private dir = new THREE.Vector3(0, 0, -1)
  private chest = new THREE.Vector3()
  private want = new THREE.Vector3()
  private bar = document.querySelector<HTMLElement>('#replay-bar')!
  private label = ''

  constructor(scene: THREE.Scene, private host: ReplayHost, look: RunnerLook) {
    this.figure = new RunnerFigure(look, true)
    this.figure.hide()
    scene.add(this.figure.root)
    addEventListener('keydown', e => {
      if (!this.open || e.defaultPrevented || this.host.photoOpen()) return
      e.preventDefault(); e.stopImmediatePropagation()
      if (e.repeat && e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return
      if (e.code === 'Escape') this.close()
      else if (e.code === 'Space' || e.code === 'KeyK') this.toggle()
      else if (e.code === 'KeyS') this.setSpeed(this.speed === 1 ? 0.25 : 1)
      else if (e.code === 'KeyC') this.setCam((this.pick + 1) % CAMS.length)
      else if (e.code === 'KeyP') this.toPhoto()
      else if (e.code === 'ArrowLeft') this.seek(this.t - 5)
      else if (e.code === 'ArrowRight') this.seek(this.t + 5)
      else if (e.code === 'KeyR') this.seek(0)
    }, true)
    this.bar.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-replay]')
      if (!b) return
      const act = b.dataset.replay!
      if (act === 'play') this.toggle()
      else if (act === 'slow') this.setSpeed(this.speed === 1 ? 0.25 : 1)
      else if (act === 'cam') this.setCam((this.pick + 1) % CAMS.length)
      else if (act === 'photo') this.toPhoto()
      else if (act === 'again') this.seek(0)
      else if (act === 'close') this.close()
      else if (act === 'seek' && this.tape) { const r = b.getBoundingClientRect(); this.seek(((e as MouseEvent).clientX - r.left) / Math.max(1, r.width) * this.tape.time) }
    })
  }

  private get n() { return this.tape!.n === 5 ? 5 : 4 }
  private first(place: number) { const d = this.tape!.places[place]; return d && d.length >= this.n * 2 ? d[0] : Infinity }
  private last(place: number) { const d = this.tape!.places[place]; return d && d.length >= this.n * 2 ? d[d.length - this.n] : -Infinity }
  private after(place: number) { for (let i = place + 1; i < this.tape!.places.length; i++) if (this.first(i) < Infinity) return i; return -1 }

  /** Play `tape` from its start, the runner dressed as `look`. False if there is nothing on it. */
  start(tape: Tape, look: RunnerLook) {
    this.tape = tape
    const from = this.after(-1)
    if (from < 0) { this.tape = null; return false }
    this.figure.apply(look); this.emote = look.emote
    this.open = true; this.speed = 1; this.paused = false; this.pick = 0; this.place = -1
    document.body.classList.add('replay')
    this.seek(0)
    return true
  }

  close() {
    if (!this.open) return
    this.open = false; this.tape = null
    this.figure.hide()
    document.body.classList.remove('replay')
    this.host.done()
  }

  private toggle() { if (this.ended) this.seek(0); else { this.paused = !this.paused; this.draw() } }
  private setSpeed(s: number) { this.speed = s; this.draw() }
  private setCam(i: number) { this.pick = i; this.cut(i === 0 ? 0 : i - 1); this.draw() }
  private toPhoto() { this.paused = true; this.draw(); this.host.photo(this.camera) }

  /** To run time `t`: into whichever place the runner was in then. */
  seek(t: number) {
    if (!this.tape) return
    this.t = Math.max(0, Math.min(this.tape.time, t)); this.ended = false
    let place = this.after(-1)
    for (let n = place; n >= 0; n = this.after(n)) { place = n; if (this.last(n) >= this.t) break }
    this.t = Math.max(this.t, this.first(place))
    this.into(place)
    this.draw()
  }

  private into(place: number) {
    if (place !== this.place) { this.place = place; this.host.enter(place) }
    this.figure.hide()
    this.snap = true
    this.cut(this.pick === 0 ? 0 : this.pick - 1)
  }

  /** A new shot. */
  private cut(cam: number) {
    this.cam = cam; this.camFor = 0; this.snap = true
    this.side = Math.random() < 0.5 ? -1 : 1
    if (cam === 2 && this.tape) {
      // Stand somewhere the runner is about to pass, a little to one side, with a clear sight of the way there.
      const ahead = new THREE.Vector3(), beyond = new THREE.Vector3(), here = new THREE.Vector3(), then = new THREE.Vector3()
      const ok = sample(this.tape, this.place, this.t + 1.7, ahead, beyond) && sample(this.tape, this.place, this.t, here, then)
      let found = false
      if (ok && ahead.distanceTo(here) > 6) {
        const way = ahead.clone().sub(here).setY(0).normalize(), right = new THREE.Vector3(-way.z, 0, way.x)
        for (const s of [this.side, -this.side]) {
          this.fixed.copy(ahead).addScaledVector(right, s * 3.6).setY(ahead.y + 1.5)
          const eye = here.clone().setY(here.y + 1.1), top = ahead.clone().setY(ahead.y + 1.1)
          if (this.host.blocked(top, this.fixed) === null && this.host.blocked(eye, this.fixed) === null) { found = true; break }
        }
      }
      if (!found) this.cam = 0
    }
  }

  update(dt: number, aspect: number) {
    const tape = this.tape
    if (!tape) return
    const step = this.paused || this.ended ? 0 : dt * this.speed
    this.t += step
    if (this.t > this.last(this.place)) {
      const n = this.after(this.place)
      if (n < 0) { this.t = this.last(this.place); if (!this.ended) { this.ended = true; this.figure.cheer(this.emote); this.draw() } }
      else { this.t = Math.max(this.t, this.first(n)); this.into(n) }
    }
    if (sample(tape, this.place, Math.max(this.t, this.first(this.place)), this.at, this.next)) {
      // A fall put back at a checkpoint is a cut, not a glide.
      if (!this.snap && this.at.distanceTo(this.was) > 14) { this.figure.hide(); this.cut(this.pick === 0 ? 0 : this.pick - 1) }
      if (step > 0 || this.snap) this.figure.set(this.at, this.next, Math.max(step, 1e-3), null, sampled.act)
      // At the end it stands where it stopped, and does its emote.
      else if (this.ended && !this.paused && this.figure.cheering) this.figure.set(this.at, this.at, dt, null, 0)
      const flat = this.next.clone().sub(this.at).setY(0)
      if (flat.lengthSq() > 0.01) { flat.normalize(); if (this.snap) this.dir.copy(flat); else this.dir.lerp(flat, Math.min(1, step * 5)).normalize() }
      this.was.copy(this.at)
    }
    this.chest.copy(this.at).setY(this.at.y + 1.1)
    const right = new THREE.Vector3(-this.dir.z, 0, this.dir.x)
    this.camFor += step
    // Auto: a chase, then side-on, then a camera standing ahead; each for a few seconds.
    if (this.pick === 0 && !this.snap) {
      if (this.cam === 0 && this.camFor > 5) this.cut(1)
      else if (this.cam === 1 && this.camFor > 4) this.cut(2)
      else if (this.cam === 2 && (this.camFor > 5 || this.chest.clone().sub(this.fixed).dot(this.dir) > 9)) this.cut(0)
    } else if (this.pick === 3 && this.cam !== 2 && this.camFor > 1.5) this.cut(2)
    else if (this.pick === 3 && this.cam === 2 && (this.camFor > 5 || this.chest.clone().sub(this.fixed).dot(this.dir) > 9)) this.cut(2)
    let fov = 55
    if (this.cam === 2) { this.want.copy(this.fixed); fov = 38 }
    else {
      if (this.cam === 0) this.want.copy(this.chest).addScaledVector(this.dir, -6.2).addScaledVector(UP, 1.7)
      else {
        const from = (side: number) => this.want.copy(this.chest).addScaledVector(right, side * 6.4).addScaledVector(this.dir, 1.6).addScaledVector(UP, 0.5)
        fov = 46
        // A wall close on this side (a wall run along it): cut to the open side rather than press up against the runner.
        const near = this.host.blocked(this.chest, from(this.side))
        if (near !== null && near < 4) {
          const far = this.host.blocked(this.chest, from(-this.side))
          if (far === null || far > near + 2) { this.side = -this.side; this.snap = true } else from(this.side)
        }
      }
      // Never through a wall: come in along the line from the runner if something is in the way.
      const hit = this.host.blocked(this.chest, this.want)
      if (hit !== null) { const len = this.chest.distanceTo(this.want); this.want.sub(this.chest).multiplyScalar(Math.max(1.1, hit - 0.45) / len).add(this.chest) }
    }
    if (this.snap || this.cam === 2) this.camera.position.copy(this.want)
    else this.camera.position.lerp(this.want, 1 - Math.exp(-Math.max(step, dt * 0.15) * 7))
    this.snap = false
    this.camera.lookAt(this.chest)
    if (this.camera.fov !== fov || this.camera.aspect !== aspect) { this.camera.fov = fov; this.camera.aspect = aspect; this.camera.updateProjectionMatrix() }
    this.host.frame(this.at, this.camera, step)
    // The clock and the bar.
    const label = `${this.host.time(this.t)}|${this.place}`
    if (label !== this.label) {
      this.label = label
      const clock = this.bar.querySelector<HTMLElement>('.clock'), fill = this.bar.querySelector<HTMLElement>('.seek i')
      if (clock) clock.innerHTML = `<b>${this.host.time(this.t)}</b><small>${String(this.place + 1).padStart(2, '0')} · ${this.host.name(this.place)}</small>`
      if (fill) fill.style.width = `${(this.t / tape.time * 100).toFixed(1)}%`
    }
  }

  private draw() {
    this.label = ''
    this.bar.innerHTML = `<div class="clock"></div><button class="seek" data-replay="seek"><i></i></button>
      <div><button data-replay="play" class="go">${this.ended ? 'Watch again' : this.paused ? 'Play' : 'Pause'}</button><button data-replay="slow" class="${this.speed < 1 ? 'on' : ''}">Slow motion</button><button data-replay="cam">Camera · ${CAMS[this.pick]}</button><button data-replay="photo">Photo</button><button data-replay="again">From the start</button><button data-replay="close">Back</button></div>
      <small><kbd>Space</kbd> pause · <kbd>S</kbd> slow · <kbd>C</kbd> camera · <kbd>←</kbd> <kbd>→</kbd> five seconds · <kbd>P</kbd> photo · <kbd>Esc</kbd> back</small>`
  }
}
