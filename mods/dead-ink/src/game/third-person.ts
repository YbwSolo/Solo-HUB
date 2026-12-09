import * as THREE from 'three'
import type { CollisionWorld } from '../player/collision'

/** Where the third-person camera sits from the eye: back, to the right and up, in metres. */
const SHOULDER = { back: 2.7, right: 0.62, up: 0.32 } as const
const KEY = 'dead-ink-third-person'

/**
 * The view from over your right shoulder. Like the rest of the camera's feel it is drawn only: the camera is
 * moved for the frame and put back after, so you still move, aim and shoot from your own eyes. The camera
 * turns to look at whatever your shot would hit, which keeps the crosshair on the bullet's mark at any range.
 * Walls push it in rather than let it see through them, and aiming down the sights brings it back to the eye.
 */
export class ThirdPersonView {
  private wanted = false
  private amount = 0
  private focus = 20
  private applied = false
  private position = new THREE.Vector3()
  private quaternion = new THREE.Quaternion()
  private forward = new THREE.Vector3()
  private right = new THREE.Vector3()
  private offset = new THREE.Vector3()
  private target = new THREE.Vector3()
  private look = new THREE.Matrix4()
  private turned = new THREE.Quaternion()

  constructor() {
    try { this.wanted = localStorage.getItem(KEY) === '1' } catch { /* no storage: first person */ }
  }

  get on() { return this.wanted }
  /** Still on its way out or back in, so the camera needs moving this frame. */
  get moving() { return this.amount > 0 }
  /** Far enough out that your own body should be drawn (and the first-person arms put away). */
  get outside() { return this.amount > 0.45 }

  toggle() {
    this.wanted = !this.wanted
    try { localStorage.setItem(KEY, this.wanted ? '1' : '0') } catch { /* not saved */ }
    return this.wanted
  }

  /**
   * Ease toward the shoulder (or back to the eye while `hold` says so: aiming, down, dead), then move the camera.
   * `reach` is how far along the look a shot would travel before it hits something.
   */
  apply(dt: number, camera: THREE.PerspectiveCamera, world: CollisionWorld, hold: boolean, reach: (origin: THREE.Vector3, direction: THREE.Vector3) => number) {
    this.amount = THREE.MathUtils.damp(this.amount, this.wanted && !hold ? 1 : 0, 11, dt)
    if (this.amount < 0.004) { this.amount = this.wanted && !hold ? this.amount : 0; if (!this.amount) return }
    this.position.copy(camera.position)
    this.quaternion.copy(camera.quaternion)
    camera.getWorldDirection(this.forward)
    this.right.crossVectors(this.forward, camera.up).normalize()
    const distance = THREE.MathUtils.clamp(reach(this.position, this.forward), 3, 90)
    this.focus = THREE.MathUtils.damp(this.focus, distance, 9, dt)
    this.target.copy(this.position).addScaledVector(this.forward, this.focus)
    this.offset.copy(this.forward).multiplyScalar(-SHOULDER.back).addScaledVector(this.right, SHOULDER.right).addScaledVector(camera.up, SHOULDER.up)
    const length = this.offset.length()
    this.offset.divideScalar(length)
    // A wall behind you brings the camera in instead of letting it look through.
    const room = Math.max(0.25, world.rayDistance(this.position, this.offset, length + 0.3) - 0.3)
    camera.position.addScaledVector(this.offset, Math.min(length, room) * this.amount)
    this.look.lookAt(camera.position, this.target, camera.up)
    camera.quaternion.slerp(this.turned.setFromRotationMatrix(this.look), this.amount)
    camera.updateMatrixWorld()
    this.applied = true
  }

  remove(camera: THREE.PerspectiveCamera) {
    if (!this.applied) return
    this.applied = false
    camera.position.copy(this.position)
    camera.quaternion.copy(this.quaternion)
    camera.updateMatrixWorld()
  }

  reset() { this.amount = 0 }
}
