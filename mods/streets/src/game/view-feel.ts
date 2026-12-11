import * as THREE from 'three'

/**
 * What the camera does besides point where you look: it rolls into a lean and a strafe, bobs with your
 * stride, dips when you land and settles when you stop. All of it is drawn only (it is added for the
 * frame and taken off again), so none of it moves your aim. The sideways shift of a lean is the one part
 * that is real, and lives in the controller.
 */
export type ViewFeelInput = {
  /** -1 (leaning left) to 1 (leaning right). */
  lean: number
  /** Sideways and forward speed in the view's own space, metres per second. */
  strafe: number
  forward: number
  /** Vertical speed, metres per second. */
  vertical: number
  grounded: boolean
  sprinting: boolean
  aiming: boolean
  reducedMotion: boolean
  /** In a slide: the view tips back and rolls a little, and shakes with the floor. */
  sliding?: boolean
}

const LEAN_ROLL = 0.17
const WALK_SPEED = 4.2

export class ViewFeel {
  private stride = 0
  private amount = 0
  private roll = 0
  private dip = 0
  private dipVelocity = 0
  private wasGrounded = true
  private fallSpeed = 0
  private slide = 0

  /** Write this frame's view movement into `out` (see PlayerHitReactions.feel). */
  update(dt: number, input: ViewFeelInput, out: { position: THREE.Vector3; rotation: THREE.Vector3 }) {
    out.position.set(0, 0, 0)
    out.rotation.set(0, 0, 0)
    // The roll of a lean stays even with reduced motion: it is information, not decoration.
    out.rotation.z = -input.lean * LEAN_ROLL
    if (dt <= 0 || input.reducedMotion) { this.wasGrounded = input.grounded; return }
    const step = Math.min(dt, 0.05)
    const speed = Math.hypot(input.strafe, input.forward)
    const calm = input.aiming ? 0.3 : 1

    // Stride: a small vertical bob and a slight sway, quicker and larger at a sprint.
    const moving = input.grounded ? THREE.MathUtils.clamp(speed / WALK_SPEED, 0, 1.6) : 0
    this.amount = THREE.MathUtils.damp(this.amount, moving, 8, step)
    this.stride += step * (input.sprinting ? 11.5 : 8.2) * Math.max(0.35, Math.min(moving, 1.3))
    // No stride in a slide: you are on the floor, not stepping.
    const size = this.amount * calm * (input.sprinting ? 1.5 : 1) * (1 - this.slide)
    out.position.y += Math.sin(this.stride * 2) * 0.011 * size
    out.position.x += Math.cos(this.stride) * 0.007 * size
    out.rotation.z += Math.cos(this.stride) * 0.0045 * size
    out.rotation.x += Math.sin(this.stride * 2 + 0.6) * 0.0022 * size

    // A slide: lean back into it and roll a little to one side. Smooth, with no shake: a camera that
    // trembles this fast reads as double vision.
    this.slide = THREE.MathUtils.damp(this.slide, input.sliding ? 1 : 0, input.sliding ? 12 : 7, step)
    if (this.slide > 0.002) {
      out.rotation.z += this.slide * 0.035
      out.rotation.x += this.slide * 0.018
    }

    // Strafing tips the view a little into the direction of travel.
    this.roll = THREE.MathUtils.damp(this.roll, THREE.MathUtils.clamp(input.strafe / WALK_SPEED, -1.4, 1.4) * -0.022 * calm, 9, step)
    out.rotation.z += this.roll

    // Landing: the harder the fall, the deeper the knees give, on a spring that settles in a moment.
    if (!input.grounded) this.fallSpeed = Math.max(this.fallSpeed, -input.vertical)
    else if (!this.wasGrounded) {
      this.dipVelocity -= THREE.MathUtils.clamp(this.fallSpeed * 0.16, 0.25, 1.5)
      this.fallSpeed = 0
    }
    this.wasGrounded = input.grounded
    this.dipVelocity += (-120 * this.dip - 15 * this.dipVelocity) * step
    this.dip += this.dipVelocity * step
    if (Math.abs(this.dip) < 1e-4 && Math.abs(this.dipVelocity) < 1e-3) this.dip = this.dipVelocity = 0
    out.position.y += this.dip
    out.rotation.x += this.dip * 0.5
  }

  /** How far into a slide the view is, 0 to 1 (for the wider view a slide gets). */
  get slideAmount() { return this.slide }

  reset() { this.stride = this.amount = this.roll = this.dip = this.dipVelocity = this.fallSpeed = this.slide = 0; this.wasGrounded = true }
}
