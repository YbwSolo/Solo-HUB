import * as THREE from 'three'
import { EnvironmentCamera } from '../camera'
import { EnvironmentInteractions } from '../interactions'
import { CollisionWorld } from './collision'
import { PlayerBody } from './body'
import { PlayerActions } from './actions'
import { SprintStamina } from './stamina'

/** How far the eye moves sideways at a full lean, in metres. */
const LEAN_REACH = 0.46
/**
 * Crouching and sliding. A crouch drops the eye by `drop` metres and walks at `pace` of walking speed. Pressing
 * crouch at a sprint starts a slide: `slideSeconds` long, from `slideFrom` to `slideTo` metres a second, with
 * the eye at `slideDrop`, and `cooldown` seconds before the next one.
 */
export const STANCE = { drop: 0.6, pace: 0.55, slideDrop: 0.8, slideSeconds: 0.85, slideFrom: 9.8, slideTo: 3.4, cooldown: 0.9,
  /**
   * Slide hopping: jump out of a slide and the speed is carried through the air; hold or press crouch as you
   * land and the next slide starts at once, `hopGain` m/s faster than the last, up to `hopTop`.
   */
  hopGain: 0.9, hopTop: 13.5, hopKeep: 0.96 } as const
const WALK_PACE = 4.2

const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space']

export class FirstPersonController {
  readonly world: CollisionWorld
  readonly body: PlayerBody
  readonly actions: PlayerActions
  enabled = false
  playing = false
  immersive = false
  missionMode = false
  movementLocked = false
  /**
   * ThaStreetsOfLondon: what the player is riding. While set, the movement keys go to it (left/right, forward/
   * back, Shift, Space) and it carries the body itself; there is no jumping, crouching or sliding in the saddle.
   */
  mount: ((dt: number, x: number, z: number, shift: boolean, space: boolean) => void) | null = null
  /** How far the eye sits below standing height in the saddle. */
  mountDrop = 0
  canPlay: () => boolean = () => true
  onPlayingChange: (playing: boolean) => void = () => {}
  lookSensitivity: () => number = () => 1
  /** Sprint stamina: a sprint lasts a few seconds, then recovers (see SPRINT). */
  readonly stamina = new SprintStamina()
  /** Remove the sprint limit (a Stamin-Up style perk). */
  get unlimitedSprint() { return this.stamina.unlimited }
  set unlimitedSprint(on: boolean) { this.stamina.unlimited = on }
  /** Sprinting this frame (stamina allowing). */
  get sprinting() { return this.stamina.sprinting }
  /** A gamepad's left stick (-1 to 1, y forward) and its sprint click; see src/player/gamepad.ts. */
  readonly padMove = new THREE.Vector2()
  padSprint = false
  /** Downed (Dead Ink's last stand): a slow crawl at this share of walking pace, no sprint, no jump. */
  crawling = false
  crawlScale = 0.22
  /** The rescue campaign's crouch: walking pace times this, and no sprint below 1. */
  stanceScale = 1
  /** F held on the keyboard, or the pad's use button held: a teammate's revive runs only while one is. */
  private useKey = false
  padUse = false
  /**
   * Lean keys, [left, right], or null where a mode uses those keys for something else. Leaning moves the
   * eye itself sideways (up to LEAN_REACH, stopped by walls), so shots and sight lines come from where
   * you are looking from: you can peek a corner and shoot round it.
   */
  leanKeys: readonly [string, string] | null = null
  /**
   * The crouch key, or null where a mode has its own crouch. Held, it crouches; pressed at a sprint, it slides.
   * Like the lean it moves the eye itself, so a crouched shot comes from where you are looking from.
   */
  crouchKey: string | null = null
  /** A gamepad's crouch, held. */
  padCrouch = false
  /** Called as a slide starts (for its sound). */
  onSlide: () => void = () => {}
  private crouchHeld = false
  /** How far crouch and lean lowered the camera last frame, to hand its true height back to its smoothing. */
  private loweredBy = 0
  private crouchDrop = 0
  private slideLeft = 0
  private slideWait = 0
  private slideHeading = new THREE.Vector3()
  /** The speed a jump out of a slide is carrying (0 when not hopping), and the speed the next slide starts at. */
  private hopSpeed = 0
  private nextSlide: number = STANCE.slideFrom
  private wasGrounded = true
  /** A moment after landing in which pressing crouch still counts as sliding straight out of the hop. */
  private hopLand = 0
  /** How low the view is: 0 standing, 1 crouched, a little more in a slide. */
  get crouch() { return this.crouchDrop / STANCE.drop }
  /** Crouched or sliding this frame. */
  get crouched() { return this.crouchHeld || this.slideLeft > 0 }
  get sliding() { return this.slideLeft > 0 }
  /** A gamepad's lean, -1 (left) to 1 (right). */
  padLean = 0
  private leanAmount = 0
  private leanSide = new THREE.Vector3()
  /** How far the view is leaning right now, -1 (fully left) to 1 (fully right). */
  get lean() { return this.leanAmount }
  get useHeld() { return this.useKey || this.padUse }
  /** The last input came from a gamepad: resuming then skips the pointer lock, which a pad press cannot request. */
  usingPad = false
  private fallback = false
  /** The browser has granted a lock at least once, so a later refusal is momentary, not a missing feature. */
  private lockWorked = false
  private rawInput = false
  private lastLook = 0
  private dragging = false
  private started = false
  /** Whether this player has begun playing on this page (the title's Start / Begin has been pressed). */
  get hasStarted() { return this.started }
  private walkRotation = new THREE.Quaternion()
  private pressed = new Set<string>()
  private abort = new AbortController()
  private direction = new THREE.Vector3()
  private forward = new THREE.Vector3()
  private rotation = new THREE.Euler(0, 0, 0, 'YXZ')
  private projected = new THREE.Vector3()
  private hud = document.querySelector<HTMLElement>('#walk-hud')!
  private panel = document.querySelector<HTMLElement>('#walk-pause')!
  private startButton = document.querySelector<HTMLButtonElement>('#walk-start')!
  private walkButton = document.querySelector<HTMLButtonElement>('#walk-mode')!
  private prompt = document.querySelector<HTMLElement>('#action-prompt')!
  private actionLabel = document.querySelector<HTMLElement>('#action-label')!
  private marker = document.querySelector<HTMLElement>('#action-marker')!
  private status = document.querySelector<HTMLElement>('#walk-status')!

  constructor(private canvas: HTMLCanvasElement, scene: THREE.Scene, private camera: EnvironmentCamera,
    private interactions: EnvironmentInteractions, private invalidate: () => void) {
    this.world = new CollisionWorld(scene)
    this.body = new PlayerBody(this.world)
    this.actions = new PlayerActions(scene, this.body)
    const options = { signal: this.abort.signal }
    this.camera.onInspect = () => { this.walkRotation.copy(camera.active.quaternion); this.stop() }
    this.startButton.addEventListener('click', () => this.requestControl(), options)
    this.walkButton.addEventListener('click', () => { this.enable(); this.requestControl() }, options)
    document.querySelector('#inspect-mode')!.addEventListener('click', () => camera.setView('overview'), options)
    canvas.addEventListener('pointerdown', event => {
      if (!this.enabled || this.immersive || event.button !== 0) return
      if (event.isTrusted) this.usingPad = false
      // Playing on a pad without the lock, then a click: the mouse takes over.
      if (!this.playing || (!this.fallback && document.pointerLockElement !== this.canvas)) this.requestControl()
      this.dragging = true
      if (this.fallback) canvas.setPointerCapture(event.pointerId)
    }, options)
    window.addEventListener('pointerup', () => { this.dragging = false }, options)
    window.addEventListener('pointercancel', () => { this.dragging = false }, options)
    document.addEventListener('mousemove', this.look, options)
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) this.lockWorked = true
      if (document.pointerLockElement === canvas && this.enabled) this.resume()
      else if (this.playing && !this.fallback) this.pause()
    }, options)
    document.addEventListener('pointerlockerror', this.lockRefused, options)
    window.addEventListener('keydown', this.keyDown, options)
    window.addEventListener('keyup', event => { this.pressed.delete(event.code); if (event.code === 'KeyF') this.useKey = false }, options)
    window.addEventListener('blur', this.pause, options)
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause() }, options)
  }

  enable() {
    this.enabled = true
    this.interactions.setCutaway(false)
    this.camera.enterWalk()
    document.body.dataset.mode = 'walk'
    this.hud.hidden = false
    this.walkButton.hidden = true
    if (this.missionMode && this.started) {
      this.actions.syncCamera(this.camera.active)
      this.camera.active.quaternion.copy(this.walkRotation)
    } else this.respawn()
    this.pause()
  }

  respawn() {
    this.actions.reset()
    this.stamina.reset()
    const ladder = this.actions.ladders.find(object => object.name.includes('west exterior')) ?? this.actions.ladders[0]
    const spawn = ladder ? this.actions.ladderPoint(ladder, false) : new THREE.Vector3(-39, 0.1, 4)
    if (ladder) {
      const outward = new THREE.Vector3(0, 0, 1).transformDirection(ladder.matrixWorld)
      spawn.addScaledVector(outward, 2.8)
    }
    const floor = this.world.floor(spawn, 1, 2)
    if (Number.isFinite(floor)) spawn.y = floor + 0.005
    this.body.teleport(spawn)
    this.world.refresh()
    this.body.update(1 / 60, new THREE.Vector3(), false)
    this.actions.syncCamera(this.camera.active)
    const target = ladder ? this.actions.ladderPoint(ladder, false).add(new THREE.Vector3(0, 1.5, 0)) : spawn.clone().add(new THREE.Vector3(0, 1.5, -5))
    this.camera.active.lookAt(target)
    this.pressed.clear()
    this.invalidate()
  }

  requestControl() {
    if (!this.enabled || this.immersive || !this.canPlay()) return
    this.canvas.focus({ preventScroll: true })
    // A gamepad plays without the pointer lock (a pad press cannot request one); a click on the canvas locks it later.
    if (this.usingPad) { this.resume(); return }
    if (!this.canvas.requestPointerLock || this.fallback) { this.useFallback(); return }
    try {
      // Raw mouse input, as PC shooters use: no OS acceleration, and none of the bogus jumps Chrome on
      // Windows reports under an accelerated lock, which snap the view. Browsers without the option
      // refuse it; then lock without it.
      this.rawInput = true
      const request = this.canvas.requestPointerLock({ unadjustedMovement: true }) as Promise<void> | undefined
      request?.catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'NotSupportedError')) { this.lockRefused(); return }
        this.rawInput = false
        try { (this.canvas.requestPointerLock() as Promise<void> | undefined)?.catch(this.lockRefused) } catch { this.lockRefused() }
      })
    } catch { this.lockRefused() }
  }

  /**
   * Chrome refuses a new lock for about a second after one ends (leaving the window, Escape). Where
   * locking has worked before, that is momentary: stay paused and let the next click lock again, rather
   * than dropping for good to drag-to-look, which is only for browsers that cannot lock at all.
   */
  private lockRefused = () => {
    if (this.lockWorked) return
    this.useFallback()
  }

  private useFallback = () => {
    if (!this.enabled || this.immersive) return
    this.fallback = true
    this.resume()
  }

  private resume() {
    if (this.immersive || !this.canPlay()) return
    this.playing = true
    this.started = true
    this.panel.hidden = true
    this.hud.dataset.playing = 'true'
    this.onPlayingChange(true)
    this.canvas.focus({ preventScroll: true })
    this.invalidate()
  }

  pause = () => {
    this.pressed.clear()
    this.padMove.set(0, 0); this.padSprint = false
    this.dragging = false
    this.playing = false
    this.body.velocity.x = 0
    this.body.velocity.z = 0
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
    this.prompt.hidden = true
    this.marker.hidden = true
    this.hud.dataset.playing = 'false'
    this.panel.hidden = !this.enabled
    this.startButton.textContent = this.missionMode ? (this.started ? 'Resume mission' : 'Begin mission') : this.started ? 'Resume walk' : 'Start walking'
    this.onPlayingChange(false)
    this.invalidate()
  }

  private look = (event: MouseEvent) => {
    if (!this.enabled || !this.playing || (document.pointerLockElement !== this.canvas && !(this.fallback && this.dragging))) return
    // Without raw input, a lock can report one absurd movement out of nowhere (Chrome on Windows). A hand
    // cannot go from nearly still to that in one event, so skip it rather than snap the view.
    const size = Math.abs(event.movementX) + Math.abs(event.movementY)
    const spike = !this.rawInput && document.pointerLockElement === this.canvas && size > 300 && size > 8 * (this.lastLook + 10)
    if (!spike) this.lastLook = size
    if (spike) return
    this.rotation.setFromQuaternion(this.camera.active.quaternion, 'YXZ')
    const sensitivity = 0.0022 * this.lookSensitivity()
    this.rotation.y -= event.movementX * sensitivity
    this.rotation.x = THREE.MathUtils.clamp(this.rotation.x - event.movementY * sensitivity, -1.5, 1.5)
    this.camera.active.quaternion.setFromEuler(this.rotation)
    this.invalidate()
  }

  /** Turn the view by a gamepad's right stick: radians, already scaled by its sensitivity. */
  padLook(yaw: number, pitch: number) {
    if (!this.enabled || !this.playing || this.immersive) return
    this.rotation.setFromQuaternion(this.camera.active.quaternion, 'YXZ')
    this.rotation.y -= yaw
    this.rotation.x = THREE.MathUtils.clamp(this.rotation.x + pitch, -1.5, 1.5)
    this.camera.active.quaternion.setFromEuler(this.rotation)
    this.invalidate()
  }

  /** A gamepad's jump, as Space. */
  padJump() {
    if (this.enabled && this.playing && !this.immersive && !this.movementLocked && !this.actions.traversing && !this.crawling) this.body.jump()
  }

  private keyDown = (event: KeyboardEvent) => {
    if (!this.enabled || this.immersive || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof HTMLElement && event.target.closest('button, summary, input, textarea, select, [contenteditable="true"]')) return
    if (event.code === 'Escape') { this.pause(); return }
    if (!this.playing) return
    if (event.code === 'KeyF') this.useKey = true
    if (this.movementLocked) return
    if (movementKeys.includes(event.code) || this.leanKeys?.includes(event.code) || event.code === this.crouchKey) {
      event.preventDefault()
      this.pressed.add(event.code)
      if (event.code === 'Space' && !event.repeat && !this.actions.traversing && !this.crawling && !this.mount) this.body.jump()
    }
    if (event.code === 'KeyF' && !event.repeat) { event.preventDefault(); this.actions.activate(this.camera.active) }
    if (event.code === 'KeyR' && !event.repeat && !this.missionMode) { event.preventDefault(); this.respawn() }
    this.invalidate()
  }

  /** Solo Hub: let every held key go and stand up straight. Called when the player is killed, comes back, or a new game starts. */
  releaseKeys() {
    this.pressed.clear()
    this.leanAmount = 0
    this.useKey = false
  }

  update(dt: number) {
    // Not playing (dead, paused, on a menu): the lean is not being run, so it must not be left where it was.
    if (!this.enabled || this.immersive || !this.playing) { this.leanAmount = 0; return false }
    if (this.movementLocked) {
      this.leanAmount = 0
      this.prompt.hidden = true; this.marker.hidden = true; this.status.textContent = 'Escaping by jeep'
      return true
    }
    this.world.refresh()
    if (this.mount) {
      const x = Number(this.pressed.has('KeyD') || this.pressed.has('ArrowRight')) - Number(this.pressed.has('KeyA') || this.pressed.has('ArrowLeft')) || this.padMove.x
      const z = Number(this.pressed.has('KeyW') || this.pressed.has('ArrowUp')) - Number(this.pressed.has('KeyS') || this.pressed.has('ArrowDown')) || (Math.abs(this.padMove.y) > 0.3 ? Math.sign(this.padMove.y) : 0)
      this.mount(dt, x, z, this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight') || this.padSprint, this.pressed.has('Space'))
      this.direction.set(0, 0, 0)
      this.stamina.update(dt, false, false); this.crouchHeld = false; this.slideLeft = 0; this.hopSpeed = 0
    } else if (!this.actions.updateTraversal(dt)) {
      let x = Number(this.pressed.has('KeyD') || this.pressed.has('ArrowRight')) - Number(this.pressed.has('KeyA') || this.pressed.has('ArrowLeft'))
      let z = Number(this.pressed.has('KeyW') || this.pressed.has('ArrowUp')) - Number(this.pressed.has('KeyS') || this.pressed.has('ArrowDown'))
      // Keys win; otherwise the stick, whose push sets the pace (a light push walks).
      const analog = !x && !z && this.padMove.lengthSq() > 0
      if (analog) { x = this.padMove.x; z = this.padMove.y }
      this.camera.active.getWorldDirection(this.forward)
      this.forward.y = 0
      this.forward.normalize()
      this.direction.set(-this.forward.z, 0, this.forward.x).multiplyScalar(x).addScaledVector(this.forward, z)
      if (!analog || this.direction.lengthSq() > 1) this.direction.normalize()
      const wantsCrouch = !!this.crouchKey && !this.crawling && (this.pressed.has(this.crouchKey) || this.padCrouch)
      this.slideWait = Math.max(0, this.slideWait - dt)
      const landed = this.body.grounded && !this.wasGrounded
      this.wasGrounded = this.body.grounded
      // A slide starts on the press at a sprint, or as you land from a hop out of the last one (held or pressed).
      this.hopLand = landed ? 0.22 : Math.max(0, this.hopLand - dt)
      const hopIn = this.hopSpeed > 0 && this.body.grounded && wantsCrouch && (landed || this.hopLand > 0 && !this.crouchHeld)
      if (hopIn || wantsCrouch && !this.crouchHeld && this.sprinting && this.body.grounded && this.slideWait <= 0 && this.direction.lengthSq() > 0.2) {
        this.nextSlide = hopIn ? Math.min(STANCE.hopTop, Math.max(STANCE.slideFrom, this.hopSpeed) + STANCE.hopGain) : STANCE.slideFrom
        this.slideLeft = STANCE.slideSeconds
        if (!hopIn || this.slideHeading.lengthSq() < 0.5) this.slideHeading.copy(this.direction.lengthSq() > 0.01 ? this.direction : this.forward).normalize()
        this.onSlide()
      }
      // Landing without sliding again, or slowing to a walk, ends the run of hops.
      if (this.hopSpeed > 0 && this.body.grounded && !hopIn && this.hopLand <= 0) this.hopSpeed = 0
      this.crouchHeld = wantsCrouch
      if (this.slideLeft > 0) {
        this.slideLeft -= dt
        const begun = this.slideLeft < STANCE.slideSeconds - 0.12
        const pace = Math.hypot(this.body.velocity.x, this.body.velocity.z)
        // A jump out of it carries its speed into the air: the hop.
        if (begun && !this.body.grounded) { this.slideLeft = 0; this.hopSpeed = Math.max(pace, STANCE.slideTo); this.slideWait = 0 }
        // Otherwise its time runs out, or a wall ends it early.
        else if (this.slideLeft <= 0 || this.crawling || begun && pace < 1.6) { this.slideLeft = 0; this.slideWait = STANCE.cooldown; this.hopSpeed = 0 }
      }
      if (this.slideLeft > 0) {
        const done = 1 - this.slideLeft / STANCE.slideSeconds
        // It can be steered a little, like a slide on a wet floor.
        this.slideHeading.addScaledVector(this.direction, dt * 1.4).setY(0).normalize()
        this.body.speedScale = THREE.MathUtils.lerp(this.nextSlide, STANCE.slideTo, done * done) / WALK_PACE
        this.body.update(dt, this.slideHeading, false)
        this.stamina.update(dt, false, false)
      } else if (this.hopSpeed > 0 && !this.body.grounded) {
        // In the air out of a slide: keep nearly all of its speed, steering a little.
        this.hopSpeed = Math.max(STANCE.slideTo, this.hopSpeed * Math.pow(STANCE.hopKeep, dt))
        this.slideHeading.addScaledVector(this.direction, dt * 1.8).setY(0).normalize()
        this.body.speedScale = this.hopSpeed / WALK_PACE
        this.body.update(dt, this.slideHeading, false)
        this.stamina.update(dt, false, false)
      } else {
        const wantsSprint = !this.crawling && !wantsCrouch && this.stanceScale >= 1 && (this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight') || this.padSprint)
        this.body.speedScale = (this.crawling ? this.crawlScale : 1) * this.stanceScale * (wantsCrouch ? STANCE.pace : 1)
        this.body.update(dt, this.direction, this.stamina.update(dt, wantsSprint, this.direction.lengthSq() > 0.01))
      }
    } else { this.stamina.update(dt, false, false); this.crouchHeld = false; this.slideLeft = 0; this.hopSpeed = 0 }
    if (this.body.position.y < -20 || Math.max(Math.abs(this.body.position.x), Math.abs(this.body.position.z)) > 1150) this.respawn()
    // Take last frame's crouch and lean back off first. The camera smooths its own height from where it was, and
    // gives up smoothing when that is more than 0.7 m out: fed the lowered height of a slide (0.8 m) it snapped up
    // and down on alternate frames, which looked like double vision.
    this.camera.active.position.y += this.loweredBy
    this.loweredBy = 0
    this.actions.syncCamera(this.camera.active, dt)
    this.applyCrouch(dt)
    if (this.mount && this.mountDrop) { this.camera.active.position.y -= this.mountDrop; this.loweredBy += this.mountDrop }
    else this.applyLean(dt)
    const target = this.actions.findTarget(this.camera.active)
    this.prompt.hidden = !target
    this.marker.hidden = !target
    if (target) {
      this.actionLabel.textContent = target.label
      this.marker.textContent = target.kind === 'door' ? '▯' : target.kind === 'ladder' ? '☷' : target.kind === 'zipline' ? '↘' : target.kind === 'pickup' ? '+' : '⚙'
      this.prompt.dataset.kind = target.kind
      this.projected.copy(target.point).project(this.camera.active)
      this.marker.hidden = Math.abs(this.projected.x) > 0.95 || Math.abs(this.projected.y) > 0.9 || this.projected.z > 1
      this.marker.style.left = `${(this.projected.x + 1) * 50}%`
      this.marker.style.top = `${(1 - this.projected.y) * 50}%`
    }
    const ride = this.actions.riding
    const state = ride ? `Riding to ${ride.destination} · ${Math.round((1 - ride.remaining / ride.distance) * 100)}%` :
      this.actions.climbing ? (this.actions.climbing.descending ? 'Climbing down' : 'Climbing up') :
      !this.body.grounded ? 'In the air' : this.direction.lengthSq() > 0 ?
        (this.sprinting ? 'Sprinting' : 'Walking') : 'On foot'
    this.status.textContent = this.fallback ? `${state} · drag to look` : state
    return true
  }

  private applyCrouch(dt: number) {
    const want = this.slideLeft > 0 ? STANCE.slideDrop : this.crouchHeld ? STANCE.drop : 0
    this.crouchDrop = THREE.MathUtils.damp(this.crouchDrop, want, 13, dt)
    if (this.crouchDrop < 1e-3) { this.crouchDrop = 0; return }
    this.camera.active.position.y -= this.crouchDrop
    this.loweredBy += this.crouchDrop
    this.invalidate()
  }

  private applyLean(dt: number) {
    const keys = this.leanKeys
    const able = !this.crawling && !this.actions.traversing && !this.sprinting && this.slideLeft <= 0
    const want = !able ? 0 : keys ? Number(this.pressed.has(keys[1])) - Number(this.pressed.has(keys[0])) || this.padLean : this.padLean
    this.leanAmount = THREE.MathUtils.damp(this.leanAmount, THREE.MathUtils.clamp(want, -1, 1), 11, dt)
    if (Math.abs(this.leanAmount) < 1e-3) { this.leanAmount = want ? this.leanAmount : 0; if (!this.leanAmount) return }
    const camera = this.camera.active
    camera.getWorldDirection(this.forward)
    this.forward.y = 0
    this.forward.normalize()
    this.leanSide.set(-this.forward.z, 0, this.forward.x).multiplyScalar(Math.sign(this.leanAmount))
    const reach = Math.abs(this.leanAmount) * LEAN_REACH
    // Keep the head out of the wall it is leaning towards.
    const room = this.world.rayDistance(camera.position, this.leanSide, reach + 0.22) - 0.22
    const shift = THREE.MathUtils.clamp(room, 0, reach)
    camera.position.addScaledVector(this.leanSide, shift)
    camera.position.y -= shift * 0.14
    this.loweredBy += shift * 0.14
    this.invalidate()
  }

  setImmersive(active: boolean) {
    if (active && !this.enabled) this.enable()
    this.immersive = active
    this.camera.immersive = active
    this.actions.reset()
    this.body.velocity.set(0, 0, 0)
    this.pause()
    this.actions.syncCamera(this.camera.active)
  }

  stop() {
    this.enabled = false
    this.pause()
    this.actions.reset()
    this.hud.hidden = true
    this.walkButton.hidden = false
    document.body.dataset.mode = 'inspect'
  }

  dispose() {
    this.stop()
    this.abort.abort()
    this.camera.onInspect = () => {}
    this.world.dispose()
  }
}
