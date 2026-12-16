import * as THREE from 'three'
import type { MoveEvent, Mover } from '../movement/mover'

/** What the player can turn down (or off) for comfort. Kept on this computer. */
export type CameraSettings = { fov: number; sensitivity: number; bob: number; speedFov: number; tilt: number; landing: number }
export const DEFAULT_SETTINGS: CameraSettings = { fov: 92, sensitivity: 1, bob: 0.8, speedFov: 1, tilt: 1, landing: 1 }
const KEY = 'parkour-camera'
export function loadSettings(): CameraSettings {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { ...DEFAULT_SETTINGS } }
}
export function saveSettings(settings: CameraSettings) { try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* not kept */ } }

/** A critically damped spring: `value` chases zero after a kick. */
class Spring {
  value = 0; velocity = 0
  constructor(private stiffness: number, private damping = 1) {}
  kick(v: number) { this.velocity += v }
  step(dt: number) {
    const k = this.stiffness, c = 2 * Math.sqrt(k) * this.damping
    this.velocity += (-k * this.value - c * this.velocity) * dt
    this.value += this.velocity * dt
  }
}

const approach = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))

/**
 * The first-person camera. Where you look is yours (yaw and pitch from the mouse); everything else follows the
 * body: eye height, stride bob, a wider view at speed, a tilt away from the wall, a dip on landing, a nod over a
 * vault. All of it is gentle, and all of it can be turned down.
 */
export class ParkourCamera {
  readonly camera: THREE.PerspectiveCamera
  yaw = 0
  pitch = 0
  settings = loadSettings()
  /** Each footfall (for the sound): set true on the step it lands. */
  footfall = false
  private eyeHeight = 1.64
  private feetY = 0
  private phase = 0
  private bobWeight = 0
  private roll = 0
  private arc = 0
  private fov: number
  private dip = new Spring(110, 0.85)
  private nod = new Spring(70, 0.9)

  constructor(aspect: number) {
    this.fov = this.settings.fov
    this.camera = new THREE.PerspectiveCamera(this.fov, aspect, 0.05, 2500)
    this.camera.rotation.order = 'YXZ'
  }

  private flipping = -1
  private flipTime = 0.62
  private flipSink = 0
  /** Turn the view right over forwards, once: a flip in the air, or (`sink` metres down on the way) a roll along the ground. */
  flip(time = 0.62, sink = 0) { if (this.flipping < 0) { this.flipping = 0; this.flipTime = time; this.flipSink = sink } }
  /** Whether the view is going over just now. */
  get turningOver() { return this.flipping >= 0 }

  look(dx: number, dy: number) {
    const k = 0.0022 * this.settings.sensitivity
    this.yaw -= dx * k
    this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch - dy * k))
  }

  update(dt: number, mover: Mover, feet: THREE.Vector3, events: readonly MoveEvent[], strafe: number) {
    const s = this.settings, speed = mover.speed, state = mover.state
    for (const event of events) {
      if (event.type === 'land') this.dip.kick(-Math.min(1.1, (event.strength ?? 0) * 0.07) * s.landing)
      if (event.type === 'hardland') this.dip.kick(-Math.min(2, (event.strength ?? 0) * 0.11) * s.landing)
      // A roll out of a long drop: the view dips low and comes up running. (From 0.73.0 it no longer goes over with the
      // body: Shay and his friends lost their sense of direction. The body still rolls; the view stays level.)
      if (event.type === 'roll') this.dip.kick(-0.7 * s.landing)
      if (event.type === 'dive') this.dip.kick(-0.35 * s.landing)
      if (event.type === 'vault') this.nod.kick(-0.16 * s.landing)
      if (event.type === 'mantle') this.nod.kick(-0.5 * s.landing)
      if (event.type === 'walljump') this.nod.kick(0.35 * s.landing)
      if (event.type === 'takedown') this.nod.kick(-0.7)
      if (event.type === 'doublejump') this.nod.kick(0.3 * s.landing)
      if (event.type === 'shove') { this.nod.kick(0.6); this.dip.kick(-0.8) }
      if (event.type === 'swing') this.dip.kick(-0.5 * s.landing)
      if (event.type === 'swingEnd') this.nod.kick(0.45 * s.landing)
    }
    this.dip.step(dt); this.nod.step(dt)

    // Eye height follows the body down into a slide and up out of it, never in a snap.
    const target = mover.eye - mover.feet.y
    this.eyeHeight = approach(this.eyeHeight, target, 14, dt)
    // Small sudden changes of height on the ground (a kerb, a step, the top of a mantle) are eased; jumps and falls
    // are followed exactly.
    const onFoot = state === 'ground' || state === 'slide'
    const rise = feet.y - this.feetY
    this.feetY = onFoot && Math.abs(rise) < 0.7 && dt > 0 ? approach(this.feetY, feet.y, 22, dt) : feet.y

    // Stride: a step every ~1.9 m at a run; the bob is the body rising and falling on each, and a little sway.
    const striding = (state === 'ground' || state === 'wallrun') && speed > 0.6
    this.bobWeight = approach(this.bobWeight, striding ? Math.min(1, speed / 7) : 0, 10, dt)
    const before = this.phase
    if (striding) this.phase += dt * speed / 1.9 * Math.PI
    this.footfall = striding && Math.floor(before / Math.PI) !== Math.floor(this.phase / Math.PI)
    const bobY = -Math.abs(Math.sin(this.phase)) * 0.045 * this.bobWeight * s.bob + 0.02 * this.bobWeight * s.bob
    const bobX = Math.sin(this.phase * 0.5) * 0.022 * this.bobWeight * s.bob * (state === 'wallrun' ? 0.4 : 1)

    // Lean: away from the wall on a wall-run, a touch into a turn when strafing, a little in a slide.
    const rollTarget = state === 'wallrun' ? -mover.wallSide * 0.13 * s.tilt : state === 'surf' ? mover.wallSide * 0.16 * s.tilt : state === 'slide' ? 0.035 * s.tilt : -strafe * 0.018 * s.tilt
    this.roll = approach(this.roll, rollTarget, state === 'wallrun' ? 5 : 4, dt)

    // A wider view the faster you go: from a run upwards.
    // (And wider again past any plain sprint: Jooka at 28 m/s is not Jooka at 15.)
    const fast = Math.max(0, Math.min(1.4, (speed - 6.5) / 6)), faster = Math.max(0, Math.min(1, (speed - 15) / 13))
    this.fov = approach(this.fov, s.fov + (fast * 12 + faster * 9 + (state === 'slide' || state === 'surf' ? 3 : state === 'swing' ? 5 : 0)) * s.speedFov, 4, dt)
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix() }

    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    this.camera.position.set(feet.x, this.feetY + this.eyeHeight + bobY + this.dip.value * 0.18, feet.z).addScaledVector(right, bobX)
    // On a line the view follows the arc a little: down into the swoop, up as it throws you.
    this.arc = approach(this.arc, state === 'swing' ? Math.atan2(mover.vel.y, Math.max(4, speed)) * 0.3 * s.tilt : 0, 6, dt)
    // A flip: the view goes right over forwards, once, eased in and out.
    let over = 0
    if (this.flipping >= 0) {
      this.flipping += dt / this.flipTime
      if (this.flipping >= 1) this.flipping = -1
      else { const u = this.flipping; over = -Math.PI * 2 * (u * u * (3 - 2 * u)); this.camera.position.y -= this.flipSink * Math.sin(Math.PI * u) }
    }
    this.camera.rotation.set(this.pitch + this.nod.value * 0.06 + this.arc + over, this.yaw, this.roll)
  }
}
