import * as THREE from 'three'
import type { Surface } from '../world/collision'
import type { Space } from '../world/space'
import { AIR, BODY, BOOST, FLOW, JUMP, KILL_Y, LAND, LAUNCH, LEDGE, RUN, RUSH, SLIDE, SURF, SWING, WALL, ZIP } from './tuning'

/** What the player is asking for this step. `forward` and `right` are -1..1; yaw and pitch in radians. */
export type Input = { forward: number; right: number; jump: boolean; slide: boolean; sprint?: boolean; yaw: number; pitch: number }
export const NO_INPUT: Input = { forward: 0, right: 0, jump: false, slide: false, yaw: 0, pitch: 0 }

export type MoveState = 'ground' | 'air' | 'slide' | 'wallrun' | 'wallclimb' | 'vault' | 'mantle' | 'hang' | 'surf' | 'zip' | 'swing'
export type MoveEvent = {
  type: 'jump' | 'longjump' | 'land' | 'hardland' | 'roll' | 'slide' | 'dive' | 'slideEnd' | 'wallrun' | 'wallrunEnd' | 'walljump' | 'wallclimb' | 'vault' | 'mantle' | 'hang' | 'step' | 'respawn' | 'bitten' | 'splash' | 'surf' | 'surfEnd' | 'hurdle' | 'launch' | 'zip' | 'zipEnd' | 'boost' | 'rush' | 'hoop' | 'takedown' | 'shove' | 'doublejump' | 'swing' | 'swingEnd'
  /** How hard (landings: the speed you hit at); which side (wall-runs: +1 wall on the right). */
  strength?: number; side?: number; surface?: Surface
}

/** What the probes find ahead: a wall's face, and on top of it a ledge (its height above your feet, how deep it is). */
type Ledge = { face: THREE.Vector3; normal: THREE.Vector3; distance: number; top: number; rise: number; depth: number; standRoom: boolean; lowRoom: boolean }

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), ACROSS = new THREE.Vector3(1, 0, 0)
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3()
const flat = (v: THREE.Vector3) => Math.hypot(v.x, v.z)
const rightOf = (v: THREE.Vector3) => new THREE.Vector3(-v.z, 0, v.x)
const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * The parkour body: a capsule run through a state machine at a fixed step. Feet are its position. It knows
 * nothing about drawing; the camera, the body and the sound read its state and its events.
 */
export class Mover {
  readonly feet = new THREE.Vector3()
  readonly vel = new THREE.Vector3()
  state: MoveState = 'air'
  /** Time in the current state, and since the start. */
  timer = 0
  clock = 0
  height = BODY.stand
  grounded = false
  readonly groundNormal = new THREE.Vector3(0, 1, 0)
  groundSurface: Surface = 'concrete'
  /** On a wall-run: the wall's normal, and which side it is on (+1 right, -1 left). */
  readonly wallNormal = new THREE.Vector3()
  wallSide = 0
  /** The last place it was safe to stand: where a fall puts you back. */
  readonly safe = new THREE.Vector3()
  /** How far below where it last stood it may fall before it is put back there (metres). A map made in the editor may allow more. */
  // how far you can fall below where you last stood or were held up before you are put back (room to recover)
  fallMost = 36
  readonly stats = { distance: 0, wallDistance: 0, longestJump: 0, time: 0, topSpeed: 0 }
  /** Flow, 0 to 1: momentum built by chaining moves, raising the top sprint (see FLOW). */
  flow = 0
  /**
   * A gift of speed (Jooka's, game/earn.ts): a faster sprint, flow that is worth more, comes quicker and
   * lasts longer, a harder pull up to speed, and speed above the top that bleeds away more slowly. Null: none.
   */
  gift: { sprint: number; flowMax: number; flowGain: number; flowDrain: number; accel: number; drag: number } | null = null
  /**
   * On a surf map (world/surf/maps.ts) there is nothing but ramps: they may run any way (`run`: the way on,
   * flat, where the feet are; null where no ramp is near), they are ridden up to `top`, nothing else is caught
   * in the air (no ledge, no wall), and a fall is the map's to see to, not the mover's.
   */
  surfing: { top: number; run(at: THREE.Vector3): THREE.Vector3 | null } | null = null
  private flowHeld = 0
  /** A steep ramp touched this step, and the one being surfed. */
  private slope: THREE.Vector3 | null = null
  readonly surfNormal = new THREE.Vector3()
  private events: MoveEvent[] = []

  private coyote = 0
  private jumpBuffer = 0
  private slideBuffer = 0
  private slideCooldown = 0
  private climbUsed = false
  /** Time left in which a jump still counts as off the wall just left. */
  private wallGrace = 0
  private lastWall = new THREE.Vector3()
  private lastWallAt = -99
  private safeWait = 0
  private prevJump = false
  private prevSlide = false
  private jumpFrom: THREE.Vector3 | null = null
  private script: { from: THREE.Vector3; to: THREE.Vector3; peak: number; duration: number; exit: THREE.Vector3; then: MoveState; kind: 'vault' | 'mantle' | 'dash' } | null = null
  private hang: { normal: THREE.Vector3; top: number } | null = null
  private mantleOn: { at: THREE.Vector3; normal: THREE.Vector3 } | null = null
  private readonly gripOut = { kind: 'hang' as 'hang' | 'mantle' | 'climb' | 'wall' | 'rope', at: new THREE.Vector3(), normal: new THREE.Vector3() }
  /**
   * What your hands are on just now, for drawing them there: the edge you hang from or climb over (`at`: the
   * point of the edge straight ahead of you; `normal`: out of the wall towards you), or the wall you run up
   * (`at`: on the wall, level with your feet), or (`wall`) the wall on your left that you run along: your left
   * hand trails on it (never the right: that one has the knife in it).
   */
  get grip() {
    const g = this.gripOut
    if (this.state === 'hang' && this.hang) { g.kind = 'hang'; g.normal.copy(this.hang.normal); g.at.copy(this.feet).addScaledVector(this.hang.normal, -(BODY.radius + 0.04)).setY(this.hang.top); return g }
    if (this.state === 'mantle' && this.mantleOn) { g.kind = 'mantle'; g.normal.copy(this.mantleOn.normal); g.at.copy(this.mantleOn.at); return g }
    if (this.state === 'wallrun' && this.wallSide < 0) { g.kind = 'wall'; g.normal.copy(this.wallNormal); g.at.copy(this.feet).addScaledVector(this.wallNormal, -BODY.radius); return g }
    // On a swing's line (from 0.59.0): both hands on it where you are seen to hold it (`ropeHold`), facing the way you swing.
    if (this.state === 'swing' && this.rope) { g.kind = 'rope'; g.normal.copy(this.rope.way).negate(); g.at.copy(this.ropeHold); return g }
    if (this.state === 'wallclimb') { g.kind = 'climb'; g.normal.copy(this.wallNormal); g.at.copy(this.feet).addScaledVector(this.wallNormal, -BODY.radius); return g }
    return null
  }
  private input: Input = NO_INPUT

  constructor(public world: Space, spawn: THREE.Vector3) {
    this.teleport(spawn)
  }

  teleport(at: THREE.Vector3) {
    this.feet.copy(at); this.vel.set(0, 0, 0); this.safe.copy(at)
    this.state = 'air'; this.timer = 0; this.script = null; this.hang = null; this.height = BODY.stand
  }

  /** Bitten, or in the water: back to the last place you stood, with no fuss. */
  /** An updraft: thrown straight up at `up` m/s, keeping most of the run's speed. */
  launch(up: number) {
    if (this.state === 'mantle' || this.state === 'hang' || this.vel.y >= up - 0.5) return
    this.vel.x *= LAUNCH.keep; this.vel.z *= LAUNCH.keep
    this.vel.y = up
    this.launched = true
    this.height = BODY.stand
    this.jumpBuffer = 0; this.coyote = 0
    this.events.push({ type: 'launch' })
    this.setState('air')
  }

  /** On a zip line from a to b, `t` of the way along. */
  private zipLine: { a: THREE.Vector3; b: THREE.Vector3; t: number; speed: number; express?: boolean; hang: number } | null = null
  /** On a rail, on your feet (a zip line you stand on). */
  get grinding() { return this.state === 'zip' && !!this.zipLine && this.zipLine.hang < 0.5 }
  private zipLeft = -Infinity
  /** Catch a zip line (if you are in the air and have not just let go of one). */
  zip(a: THREE.Vector3, b: THREE.Vector3, t: number, express = false, hang = ZIP.hang) {
    if (this.state !== 'air' || this.clock - this.zipLeft < ZIP.again) return false
    const dir = b.clone().sub(a).normalize()
    this.zipLine = { a: a.clone(), b: b.clone(), t, speed: express ? ZIP.express : Math.min(ZIP.max, Math.max(hang < 0.5 ? ZIP.grind : ZIP.min, this.vel.dot(dir))), express, hang }
    this.height = BODY.stand
    this.events.push({ type: 'zip' })
    this.setState('zip')
    return true
  }

  private onZip(dt: number) {
    const z = this.zipLine!, d = z.b.clone().sub(z.a), len = d.length(), dir = d.clone().divideScalar(len)
    // An express line holds its speed, and eases off as it comes in.
    if (z.express && z.t > 0.86) z.speed = Math.max(18, z.speed - 70 * dt)
    if (!z.express) z.speed = Math.min(ZIP.max, z.speed + Math.max(0, -dir.y) * JUMP.gravityDown * ZIP.pull * dt)
    z.t += z.speed * dt / len
    const leave = z.t >= 1 || this.jumpBuffer > 0
    z.t = Math.min(1, z.t)
    this.feet.copy(z.a).addScaledVector(d, z.t).setY(z.a.y + d.y * z.t - z.hang)
    this.vel.copy(dir).multiplyScalar(z.speed)
    if (leave) {
      if (this.jumpBuffer > 0) { this.vel.y = Math.max(this.vel.y, ZIP.jumpUp); this.jumpBuffer = 0 }
      this.zipLine = null; this.zipLeft = this.clock
      this.events.push({ type: 'zipEnd' })
      this.setState('air')
    }
  }

  /** The line you are swinging on: its hook, how long it is, which way you came at it. */
  rope: { pivot: THREE.Vector3; len: number; way: THREE.Vector3 } | null = null
  private swingLeft = -Infinity
  /** Jump was pressed on the line when it was safe to let go (see `SWING.grace` and `SWING.early`). */
  private letGo = false
  /** Where your hands are on the line (for whoever draws it). */
  get hands() { return v2.copy(this.feet).setY(this.feet.y + SWING.hang) }
  /**
   * Where you are seen to hold a swing's line: a little ahead of and above your eyes, so that your hands and the
   * line are in view (the swing itself is reckoned from `hands`). Only for drawing it.
   */
  get ropeHold() {
    const r = this.rope, at = this.ropeAt.copy(this.feet).setY(this.feet.y + SWING.hang - SWING.holdDown)
    if (r) at.addScaledVector(r.way, SWING.holdAhead)
    return at
  }
  private ropeAt = new THREE.Vector3()
  /**
   * Catch a hanging line by its hook (in the air, coming towards it, not having just let go of one). The line
   * goes tight at once: your speed turns down along the arc, so you swoop under the hook and up the far side.
   */
  swing(pivot: THREE.Vector3) {
    if (this.state !== 'air' || this.clock - this.swingLeft < SWING.again) return false
    const out = this.hands.clone().sub(pivot), len = out.length()
    if (len > SWING.reach || len < SWING.short || out.y > -2) return false
    const way = new THREE.Vector3(-out.x, 0, -out.z)
    if (way.lengthSq() < 0.25 || this.vel.x * way.x + this.vel.z * way.z <= 0) return false
    way.normalize(); out.divideScalar(len)
    // Along the arc, forwards: square to the line, in the plane of the line and the way you are going.
    const along = way.clone().addScaledVector(out, -way.dot(out)).normalize()
    const speed = Math.max(this.vel.length(), SWING.least * 0.8)
    this.vel.copy(along).multiplyScalar(speed)
    this.rope = { pivot: pivot.clone(), len, way }; this.letGo = false; this.jumpBuffer = 0
    this.height = BODY.stand
    this.events.push({ type: 'swing', strength: this.vel.length() })
    this.setState('swing')
    return true
  }

  private onSwing(dt: number) {
    const rope = this.rope!, hands = this.hands.clone()
    this.vel.y -= JUMP.gravityDown * dt
    // The line is a rod: no speed along it, and never slower than it swings by itself on the way down.
    let out = hands.sub(rope.pivot).normalize()
    this.vel.addScaledVector(out, -this.vel.dot(out))
    const speed = this.vel.length()
    if (this.vel.y < 0 && speed < SWING.least && speed > 0.01) this.vel.multiplyScalar(Math.min(SWING.least, speed + SWING.pull * dt) / speed)
    this.feet.addScaledVector(this.vel, dt)
    out = this.hands.clone().sub(rope.pivot).normalize()
    this.feet.copy(rope.pivot).addScaledVector(out, rope.len); this.feet.y -= SWING.hang
    // How far round you are past the bottom, the way you came.
    const past = Math.atan2(out.x * rope.way.x + out.z * rope.way.z, -out.y)
    const back = this.vel.x * rope.way.x + this.vel.z * rope.way.z < 0
    // The faster you are, the sooner and flatter it lets go: speed is kept, not thrown upward.
    const release = SWING.release - (SWING.release - SWING.flat) * Math.min(1, Math.max(0, (this.vel.length() - 18) / 14))
    // A jump press lets go only when it is safe: not as you catch the line, and not before you are well past the
    // bottom of the arc and going up (letting go sooner drops you). A press before then is let pass.
    const safe = this.timer > SWING.grace && past > SWING.early && this.vel.y > 0
    if (this.jumpBuffer > 0) { this.jumpBuffer = 0; this.letGo = safe }
    if (this.letGo || (past > release && this.vel.y > 0) || back || this.timer > SWING.most) {
      this.jumpBuffer = 0; this.letGo = false
      this.vel.multiplyScalar(SWING.fling)
      this.rope = null; this.swingLeft = this.clock
      this.events.push({ type: 'swingEnd', strength: this.vel.length() })
      this.setState('air')
      // Flung: it carries its whole arc whether or not jump is held.
      this.launched = true
    }
  }

  knock(type: 'bitten' | 'splash') {
    this.teleport(this.safe)
    this.events.push({ type })
  }

  /** Events since the last drain: landings, jumps, wall-runs; for the camera, the body and the sound. */
  drain() { const out = this.events; this.events = []; return out }
  get speed() { return flat(this.vel) }
  /** Where the eyes are (feet plus eye height, lower when low). */
  get eye() { return this.feet.y + (this.height < BODY.stand - 0.1 ? BODY.eyeLow : BODY.eyeStand) }

  // ------------------------------------------------------------------------------------------------ the step

  step(dt: number, input: Input) {
    this.input = input
    this.clock += dt; this.stats.time += dt
    const pressedJump = input.jump && !this.prevJump, pressedSlide = input.slide && !this.prevSlide
    this.prevJump = input.jump; this.prevSlide = input.slide
    this.jumpBuffer = pressedJump ? JUMP.buffer : Math.max(0, this.jumpBuffer - dt)
    this.slideBuffer = pressedSlide ? 0.2 : Math.max(0, this.slideBuffer - dt)
    this.coyote = Math.max(0, this.coyote - dt)
    this.slideCooldown = Math.max(0, this.slideCooldown - dt)
    this.wallGrace = Math.max(0, this.wallGrace - dt)
    const before = this.state, x = this.feet.x, z = this.feet.z, eventsBefore = this.events.length

    switch (this.state) {
      case 'ground': this.onGround(dt); break
      case 'air': this.onAir(dt); break
      case 'slide': this.onSlide(dt); break
      case 'wallrun': this.onWallrun(dt); break
      case 'wallclimb': this.onWallclimb(dt); break
      case 'zip': this.onZip(dt); break
      case 'swing': this.onSwing(dt); break
      case 'vault': case 'mantle': this.onScript(dt); break
      case 'hang': this.onHang(dt); break
      case 'surf': this.onSurf(dt); break
    }
    this.timer = this.state === before ? this.timer + dt : 0
    this.updateFlow(dt, eventsBefore)

    const moved = Math.hypot(this.feet.x - x, this.feet.z - z)
    if (this.state !== 'air' && this.state !== 'hang') this.stats.distance += moved
    if (this.state === 'wallrun') this.stats.wallDistance += moved
    if (this.state === 'ground' && (this.safeWait -= dt) <= 0) {
      this.safeWait = 0.25
      if (this.world.fits(this.feet, BODY.stand, BODY.radius)) this.safe.copy(this.feet)
    }
    // Fallen well below where you last stood (or off the bottom of the world): back you go.
    // (Riding a surf ramp or running a wall counts as held up, however far it has carried you down.)
    // So does sliding down a ramp, or skimming down a slope too steep to stand on: the fall is counted from where
    // it leaves the slope, not from the top of it, so a long ramp never sends you back.
    if (this.state === 'surf' || this.state === 'wallrun' || this.state === 'slide') this.heldAt = this.feet.y
    else if (this.state === 'ground') this.heldAt = Infinity
    else if (this.state === 'air' && this.vel.y < 0 && this.world.raycast(this.probe.copy(this.feet).setY(this.feet.y + 0.1), DOWN, 2.6)) this.heldAt = this.feet.y
    // (Standing on something is never a fall, however far down it is.)
    const standing = this.state === 'ground' || this.state === 'slide'
    if (standing && this.feet.y < this.safe.y - 20) { this.safe.copy(this.feet); this.safeWait = 0.25 }
    if (!this.surfing && !standing && this.feet.y < Math.max(KILL_Y, Math.min(this.safe.y, this.heldAt) - this.fallMost)) { this.teleport(this.safe); this.heldAt = Infinity; this.events.push({ type: 'respawn' }) }
  }

  // ------------------------------------------------------------------------------------------------ helpers

  /** The top sprint with your flow on it. */
  get topSprint() { return RUN.sprint + (this.gift?.sprint ?? 0) + this.flow * (FLOW.max + (this.gift?.flowMax ?? 0)) + (this.rush > 0 ? RUSH.top : 0) }
  /** Seconds of rush left, and of gliding off a boost strip (no drag while either lasts). */
  rush = 0
  private glide = 0

  /** A boost strip underfoot, heading `dir`: faster along it, and it carries. */
  boost(dir: THREE.Vector3, to?: number) {
    if (this.state !== 'ground' && this.state !== 'slide') return false
    // (`to`: a pad set to a speed of its own, on a map made in the editor: that speed, whatever you came at.)
    const along = Math.max(0, this.vel.x * dir.x + this.vel.z * dir.z), speed = to ?? Math.min(BOOST.cap, Math.max(BOOST.least, along + BOOST.add))
    if (speed <= along) return false
    this.vel.x = dir.x * speed; this.vel.z = dir.z * speed
    this.glide = BOOST.glide
    this.events.push({ type: 'boost', strength: speed })
    return true
  }

  /** A dash to `to` in `duration` seconds, through whatever is between, coming out of it with `exit` (a takedown). */
  dash(to: THREE.Vector3, exit: THREE.Vector3, duration: number) {
    this.height = BODY.stand
    this.script = { from: this.feet.clone(), to: to.clone(), peak: to.y, duration, exit: exit.clone(), then: 'air', kind: 'dash' }
    this.hang = null; this.zipLine = null
    this.jumpBuffer = 0
    this.flow = Math.min(1, this.flow + 0.25)
    this.events.push({ type: 'takedown' })
    this.setState('vault')
  }

  /** Shoved by someone in the way: most of your speed gone, pushed off to the side, half your flow lost. */
  shove(push: THREE.Vector3, keep: number) {
    this.vel.x = this.vel.x * keep + push.x; this.vel.z = this.vel.z * keep + push.z
    this.flow *= 0.5; this.glide = 0; this.rush = 0
    this.events.push({ type: 'shove' })
  }

  /** Through a hoop in the air: a little faster the way you are going, and it carries. */
  hoop() {
    const h = v1.set(this.vel.x, 0, this.vel.z), s = h.length()
    if (s < 1) return
    h.setLength(Math.min(Math.max(s, this.surfing?.top ?? BOOST.cap), s + BOOST.hoop * (this.surfing ? 2 : 1))); this.vel.x = h.x; this.vel.z = h.z
    this.glide = Math.max(this.glide, 1)
    this.events.push({ type: 'hoop' })
  }

  /** Set off a rush: a kick the way you are going, then a higher top speed for a few seconds. */
  rushNow() {
    this.rush = RUSH.time
    const h = v1.set(this.vel.x, 0, this.vel.z)
    if (h.lengthSq() > 1) { h.setLength(h.length() + RUSH.kick); this.vel.x = h.x; this.vel.z = h.z }
    this.events.push({ type: 'rush' })
  }

  private updateFlow(dt: number, from: number) {
    this.rush = Math.max(0, this.rush - dt); this.glide = Math.max(0, this.glide - dt)
    let gained = this.rush > 0
    for (let i = from; i < this.events.length; i++) {
      const e = this.events[i], gain = FLOW.gain[e.type]
      if (gain) { this.flow = Math.min(1, this.flow + gain * (this.gift?.flowGain ?? 1)); gained = true }
      if (e.type === 'hardland') this.flow *= FLOW.hardKeep
      if (e.type === 'respawn' || e.type === 'bitten' || e.type === 'splash') this.flow = 0
    }
    if (this.state === 'surf') { this.flow = Math.min(1, this.flow + FLOW.surfing * dt); gained = true }
    if (gained) this.flowHeld = FLOW.hold
    else if ((this.flowHeld -= dt) <= 0) {
      const slow = this.speed < RUN.top || (this.state === 'ground' && !this.input.sprint)
      this.flow = Math.max(0, this.flow - (slow ? FLOW.drainSlow : FLOW.drain) * (this.gift?.flowDrain ?? 1) * dt)
    }
    this.stats.topSpeed = Math.max(this.stats.topSpeed, this.speed)
  }

  private dirs() {
    const yaw = this.input.yaw
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    const wish = forward.clone().multiplyScalar(this.input.forward).addScaledVector(right, this.input.right)
    if (wish.lengthSq() > 1) wish.normalize()
    return { forward, right, wish }
  }
  /** The way you are going: your run if you are running, else where you steer, else where you look. */
  private heading() {
    const { forward, wish } = this.dirs()
    if (this.speed > 1) return v1.set(this.vel.x, 0, this.vel.z).normalize().clone()
    return wish.lengthSq() > 0.01 ? wish.clone().normalize() : forward
  }

  /** Move by the velocity, resolving collisions; then work out what is underfoot and what was hit. */
  private move(dt: number) {
    const r = BODY.radius, travel = this.vel.length() * dt
    const steps = Math.max(1, Math.ceil(travel / (r * 0.6)))
    const contacts: THREE.Vector3[] = []
    const a = new THREE.Vector3(), b = new THREE.Vector3()
    for (let i = 0; i < steps; i++) {
      this.feet.addScaledVector(this.vel, dt / steps)
      a.copy(this.feet).y += r; b.copy(this.feet).y += this.height - r
      this.world.resolve(a, b, r, contacts)
      this.feet.copy(a).y -= r
    }
    this.grounded = false
    this.slope = null
    let ceiling = false
    // (On a surf map only what is all but flat is ground: coming down hard onto a ramp, the body's round foot
    // can touch the edge of one of its tiles and be told it is standing.)
    const flat = this.surfing ? 0.9 : 0.64
    for (const c of contacts) {
      // The ground only stops you going down: it never bends your run.
      if (c.y > flat) { this.grounded = true; this.groundNormal.copy(c); if (this.vel.y < 0) this.vel.y = 0; continue }
      if (c.y > SURF.minNormal) this.slope = c.clone()
      if (c.y < -0.6) ceiling = true
      const into = this.vel.dot(c)
      if (into < 0) this.vel.addScaledVector(c, -into)
    }
    if (ceiling && this.vel.y > 0) this.vel.y = 0
    return contacts
  }

  /** Feet back onto the ground below if it is close (down slopes, down steps), when you were on it. */
  private snap(distance = 0.45) {
    const hit = this.world.raycast(v1.copy(this.feet).setY(this.feet.y + 0.3), DOWN, 0.3 + distance)
    if (!hit || hit.normal.y < 0.64) return false
    this.feet.y = hit.point.y; this.grounded = true
    this.groundNormal.copy(hit.normal); this.groundSurface = hit.surface
    return true
  }

  /** A wall to one side (or ahead): the first upright surface a ray from the chest meets within `reach`. */
  private wall(dir: THREE.Vector3, reach: number, height = 1.1) {
    const hit = this.world.raycast(v2.copy(this.feet).setY(this.feet.y + height), dir, BODY.radius + reach)
    return hit && Math.abs(hit.normal.y) < 0.35 ? hit : null
  }

  /** Something ahead along `dir`: its face, and the ledge on top of it, if there is one within reach. */
  private ledge(dir: THREE.Vector3): Ledge | null {
    const r = BODY.radius
    let face: { point: THREE.Vector3; normal: THREE.Vector3; distance: number } | null = null
    for (const h of [0.06, 0.25, 0.7, 1.2, 1.7, 2.2]) {
      const hit = this.world.raycast(v2.copy(this.feet).setY(this.feet.y + h), dir, r + LEDGE.probe)
      if (hit && Math.abs(hit.normal.y) < 0.4 && (!face || hit.distance < face.distance)) face = hit
    }
    if (!face) return null
    const normal = face.normal.clone().setY(0).normalize()
    // The top: straight down onto it from above reach, just past the face.
    const above = this.feet.y + LEDGE.grab + 0.6
    const into = face.point.clone().addScaledVector(dir, 0.22)
    const down = this.world.raycast(into.clone().setY(above), DOWN, LEDGE.grab + 0.6 + 0.05)
    if (!down || down.normal.y < 0.7) return null
    const top = down.point.y, rise = top - this.feet.y
    if (rise < 0.05) return null
    // Nothing over the ledge between you and it (a lintel, a wall higher up).
    if (this.world.raycast(this.feet.clone().setY(top + 0.25), dir, face.distance + 0.4)) return null
    // How deep the top is: where it ends going on.
    let depth = Infinity
    for (let k = 0.4; k <= LEDGE.vaultDepth + 0.45; k += 0.15) {
      const probe = this.world.raycast(face.point.clone().addScaledVector(dir, k).setY(top + 0.4), DOWN, 0.7)
      if (!probe || Math.abs(probe.point.y - top) > 0.2) { depth = k; break }
    }
    const on = face.point.clone().addScaledVector(dir, r + 0.28).setY(top + 0.02)
    return { face: face.point.clone(), normal, distance: face.distance, top, rise, depth,
      standRoom: this.world.fits(on, BODY.stand, r), lowRoom: this.world.fits(on, BODY.low, r) }
  }

  /** Steer the run: speed up towards the top quickly then gently, slow down, turn; keep any speed above the top. */
  private steer(dt: number, wish: THREE.Vector3, ground = true) {
    const h = v1.set(this.vel.x, 0, this.vel.z), speed = h.length()
    if (!ground) {
      const cap = Math.max(AIR.cap, speed)
      h.addScaledVector(wish, AIR.accel * dt)
      if (h.length() > cap) h.setLength(cap)
      // (On a surf map: strafing across your way in the air adds speed, as in the old surf games. Never above the map's top.)
      if (this.surfing && wish.lengthSq() > 0.01) {
        const w = v3.copy(wish).setY(0).normalize(), add = SURF.airCap - h.dot(w)
        if (add > 0) { h.addScaledVector(w, Math.min(add, SURF.airAccel * dt)); if (h.length() > this.surfing.top) h.setLength(this.surfing.top) }
      }
    } else if (wish.lengthSq() < 0.01) {
      h.setLength(Math.max(0, speed - RUN.stop * dt))
    } else {
      const want = wish.clone().normalize(), target = (this.input.sprint ? this.topSprint : RUN.top) * Math.min(1, wish.length())
      const along = speed > 0.01 ? h.dot(want) / speed : 1
      if (speed > target + 0.01 && along > 0.5) {
        // Momentum: above top speed, turn but bleed the extra away slowly.
        const turn = Math.min(1, RUN.turnAtSpeed * dt)
        h.normalize().lerp(want, turn).normalize().multiplyScalar(Math.max(target, speed - (this.glide > 0 || this.rush > 0 ? 0 : RUN.overDrag * (this.gift?.drag ?? 1)) * dt))
      } else {
        const accel = along < 0 ? RUN.brake : speed < RUN.easy ? RUN.accelLow : speed < RUN.sprint + (this.gift?.sprint ?? 0) ? RUN.accelHigh * (this.gift?.accel ?? 1) : this.rush > 0 ? RUSH.accel : FLOW.accel * (this.gift?.accel ?? 1)
        // Turn the run first (fast at low speed, slower when quick), then gain speed along it.
        if (speed > 0.5 && along > -0.2) {
          const rate = speed > RUN.easy ? RUN.turnAtSpeed + (RUN.turn - RUN.turnAtSpeed) * 0.3 : RUN.turn
          h.normalize().lerp(want, Math.min(1, rate * dt)).normalize().multiplyScalar(speed)
        }
        h.add(want.multiplyScalar(target).sub(h).clampLength(0, accel * dt))
      }
    }
    this.vel.x = h.x; this.vel.z = h.z
  }

  /** A kerb or a step in the way: walk (or slide) up onto it instead of stopping. */
  private stepUp(heading: THREE.Vector3, height: number) {
    if (this.speed < 0.5) return false
    const ledge = this.ledge(heading)
    if (!ledge || ledge.distance > BODY.radius + 0.4 || ledge.rise > RUN.step) return false
    if (!this.world.fits(ledge.face.clone().addScaledVector(heading, BODY.radius + 0.1).setY(ledge.top + 0.01), height, BODY.radius)) return false
    this.feet.y = ledge.top + 0.01
    this.events.push({ type: 'step' })
    return true
  }

  private setState(state: MoveState) { if (state !== this.state) { if (this.state === 'air') this.launched = false; if (state !== 'air') this.airJumps = 0; this.state = state; this.timer = 0 } }
  /** Jumps made in the air since you last stood, ran a wall, rode or hung on something. */
  private airJumps = 0
  /** More jumps in the air than the usual (a boost's, game/boosts.ts; 0 everywhere else). */
  airMore = 0
  /** Thrown up by a vent: the climb is not cut short by letting go of jump. */
  private launched = false

  private jump() {
    const heading = this.heading(), speed = this.speed
    this.vel.y = JUMP.speed
    const long = speed > JUMP.longFrom
    if (long) this.vel.addScaledVector(heading, JUMP.longBoost)
    this.jumpBuffer = 0; this.coyote = 0
    this.jumpFrom = this.feet.clone()
    this.events.push({ type: long ? 'longjump' : 'jump', strength: speed })
    this.setState('air')
  }

  /** Touching down from the air: a landing, a hard one, or straight into a slide. */
  private land(impact: number) {
    this.climbUsed = false; this.lastWallAt = -99
    if (this.jumpFrom) { this.stats.longestJump = Math.max(this.stats.longestJump, Math.hypot(this.feet.x - this.jumpFrom.x, this.feet.z - this.jumpFrom.z)); this.jumpFrom = null }
    if (this.overHurdle && this.feet.y < this.overHurdle - 0.2) this.events.push({ type: 'hurdle' })
    this.overHurdle = 0
    const dive = (this.input.slide || this.slideBuffer > 0) && this.speed > 3
    if (dive) {
      const h = v1.set(this.vel.x, 0, this.vel.z), speed = Math.min(SLIDE.maxSpeed, h.length() + Math.min(3, impact * SLIDE.diveCarry))
      h.setLength(speed); this.vel.x = h.x; this.vel.z = h.z
      this.events.push({ type: 'dive', strength: impact, surface: this.groundSurface })
      this.startSlide(false)
      return
    }
    // Out of a long drop at a run you roll: the fall goes into the roll, and none of the speed is lost.
    if (impact > LAND.roll && this.speed > LAND.rollSpeed) this.events.push({ type: 'roll', strength: impact, surface: this.groundSurface })
    else if (impact > LAND.hard) { this.vel.x *= LAND.keep; this.vel.z *= LAND.keep; this.events.push({ type: 'hardland', strength: impact, surface: this.groundSurface }) }
    else this.events.push({ type: 'land', strength: impact, surface: this.groundSurface })
    this.vel.y = 0
    this.setState('ground')
  }

  // ------------------------------------------------------------------------------------------------ states

  private onGround(dt: number) {
    this.height = BODY.stand
    const { wish } = this.dirs()
    this.steer(dt, wish)
    const heading = this.heading(), speed = this.speed
    // Something ahead: a step to walk up, or (with jump) a ledge too high to jump onto, to climb. Anything low
    // you jump over yourself: there is no vault.
    if (wish.lengthSq() > 0.04 && heading.dot(wish.clone().normalize()) > 0.4) {
      const ledge = this.ledge(heading)
      const reach = BODY.radius + LEDGE.reach + speed * LEDGE.reachPerSpeed
      if (ledge && ledge.rise <= RUN.step && ledge.distance < BODY.radius + 0.4) this.stepUp(heading, BODY.stand)
      else if (ledge && ledge.distance < reach) {
        const room = ledge.standRoom || ledge.lowRoom
        if (ledge.rise > LEDGE.jumpable && ledge.rise <= LEDGE.mantleHigh && this.jumpBuffer > 0 && room) { this.startMantle(ledge, heading); return }
      }
    }
    if (this.jumpBuffer > 0) { this.jump(); this.move(dt); return }
    if (this.slideBuffer > 0 && speed >= SLIDE.minSpeed) { this.startSlide(true); return }
    this.vel.y = -1.5
    this.move(dt)
    if (!this.grounded && !this.snap()) { this.coyote = JUMP.coyote; this.vel.y = 0; this.setState('air'); return }
    this.vel.y = 0
  }

  private onAir(dt: number) {
    const { wish, forward } = this.dirs()
    const g = this.vel.y > 0 ? (this.input.jump || this.launched ? JUMP.gravityUp : JUMP.gravityCut) : JUMP.gravityDown
    this.vel.y = Math.max(-JUMP.fallMax, this.vel.y - g * dt)
    this.steer(dt, wish, false)
    if (this.height < BODY.stand && this.world.fits(this.feet, BODY.stand, BODY.radius)) this.height = BODY.stand
    // Jumped just after running off an edge: still a jump.
    if (this.coyote > 0 && this.jumpBuffer > 0) { this.jump(); this.move(dt); return }
    const heading = this.heading(), speed = this.speed, pushing = this.input.forward > 0.3

    if (pushing && !this.surfing) {
      // Ledges ahead: climb onto low ones, catch higher ones.
      const ledge = this.ledge(heading.dot(forward) > 0.2 ? heading : forward)
      if (ledge && ledge.distance < BODY.radius + LEDGE.reach + 0.2 && (ledge.standRoom || ledge.lowRoom)) {
        // About to clip the top of something you are jumping over: a little lift, and over you go at full speed.
        if (ledge.rise > 0 && ledge.rise < LEDGE.hopAssist && ledge.distance < BODY.radius + 0.35) {
          this.vel.y = Math.max(this.vel.y, Math.sqrt(2 * JUMP.gravityDown * (ledge.rise + 0.12)))
        } else {
          // Already clearing it: let the jump carry you. Otherwise, a ledge too high to jump onto: climb it or catch it.
          const clearing = ledge.rise < 0.6 || (this.vel.y > 1 && ledge.rise < 1.1)
          if (!clearing && ledge.rise > LEDGE.jumpable && ledge.rise <= LEDGE.mantleHigh) { this.startMantle(ledge, ledge.normal.clone().negate()); return }
          if (ledge.rise > 1.2 && ledge.rise <= LEDGE.grab && this.vel.y < 2.5) { this.startHang(ledge); return }
        }
      }
      // A wall to the side, running along it: wall-run.
      if (speed > WALL.minSpeed && this.vel.y > -9) {
        for (const side of [1, -1]) {
          const hit = this.wall(rightOf(heading).multiplyScalar(side), WALL.reach)
          if (!hit) continue
          const along = speed - Math.abs(v1.set(this.vel.x, 0, this.vel.z).dot(hit.normal))
          const fresh = this.clock - this.lastWallAt > WALL.sameWallAfter || hit.normal.dot(this.lastWall) < 0.7
          if (along > WALL.minSpeed * 0.8 && fresh) { this.startWallrun(hit.normal, side); return }
        }
      }
      // A wall straight ahead, looked at: run up it.
      if (!this.climbUsed && this.vel.y > -3) {
        const hit = this.wall(forward, 0.45)
        if (hit && forward.dot(hit.normal) < -WALL.facing) { this.startWallclimb(hit.normal); return }
      }
    }
    // Jumped a moment after running off the end of a wall: still a wall jump.
    if (this.jumpBuffer > 0 && this.wallGrace > 0) { this.wallGrace = 0; this.wallJump(this.lastWall); this.move(dt); return }
    // Jump near a wall (not running on it): kick off it.
    if (this.jumpBuffer > 0) {
      for (const dir of [heading, rightOf(heading), rightOf(heading).negate(), heading.clone().negate()]) {
        const hit = this.wall(dir, 0.5)
        if (hit && (this.clock - this.lastWallAt > 0.2 || hit.normal.dot(this.lastWall) < 0.7)) { this.wallJump(hit.normal); this.move(dt); return }
      }
      // Nothing to kick off: a second jump in the air, once, for height and a little more speed the way you steer.
      if (this.airJumps < JUMP.air + this.airMore) {
        this.airJumps++
        this.jumpBuffer = 0
        this.vel.y = Math.max(this.vel.y + JUMP.doubleAdd, JUMP.double)
        const h = v1.set(this.vel.x, 0, this.vel.z), s = h.length(), to = wish.lengthSq() > 0.01 ? wish.clone().normalize() : heading
        // It can turn you: up to a third of your speed goes the way you are steering.
        h.lerp(to.multiplyScalar(s), 0.35).setLength(s + JUMP.doubleBoost)
        this.vel.x = h.x; this.vel.z = h.z
        // It rises its whole height whether or not the key is held.
        this.launched = true
        this.events.push({ type: 'doublejump', strength: s })
      }
    }
    const before = this.vel.clone()
    // Over something on the way (higher than where you jumped from): a clean hurdle, once you land past it.
    if (this.jumpFrom && !this.overHurdle) {
      const below = this.world.raycast(v2.copy(this.feet).setY(this.feet.y + 0.05), DOWN, 0.6)
      if (below && below.point.y > this.jumpFrom.y + 0.3) this.overHurdle = below.point.y
    }
    this.move(dt)
    // How hard you hit: your speed into the ground (on a slope falling away, much less than your fall).
    if (this.grounded && this.vel.y <= 0.01) { this.snap(0.1); this.land(Math.max(0, -before.dot(this.groundNormal))); return }
    // On a steep ramp: ride it.
    if (this.slope && this.slope.y < SURF.maxNormal) this.startSurf(this.slope)
  }

  // ------------------------------------------------------------------------------------------------ surfing

  private overHurdle = 0
  private surfLost = 0
  private heldAt = Infinity
  private probe = new THREE.Vector3()
  private surfLeft = -99
  private startSurf(normal: THREE.Vector3) {
    this.surfNormal.copy(normal)
    this.surfLost = 0
    const again = this.clock - this.surfLeft < 0.3
    const inH = new THREE.Vector3(-normal.x, 0, -normal.z).normalize()
    this.wallSide = Math.sign(rightOf(this.heading()).dot(inH)) || 1
    if (!again) this.events.push({ type: 'surf', side: this.wallSide })
    this.setState('surf')
  }

  private onSurf(dt: number) {
    const n = this.surfNormal
    // Still on it? A ray from the body's middle into the ramp.
    const hit = this.world.raycast(v2.copy(this.feet).setY(this.feet.y + 0.9), n.clone().negate(), 0.9 + BODY.radius + 0.5)
    const touching = (hit && hit.normal.y >= SURF.minNormal && hit.normal.y <= SURF.maxNormal) || (this.slope && this.slope.y < SURF.maxNormal)
    // A moment off it (a seam, a bump) is still surfing; longer and you have left it.
    if (!touching) {
      if ((this.surfLost += dt) > 0.15) { this.surfLeft = this.clock; this.events.push({ type: 'surfEnd' }); this.setState('air'); this.onAir(dt); return }
    } else {
      this.surfLost = 0
      if (hit && hit.normal.y >= SURF.minNormal && hit.normal.y <= SURF.maxNormal) n.copy(hit.normal)
    }
    if (this.jumpBuffer > 0) {
      this.jumpBuffer = 0
      this.vel.addScaledVector(new THREE.Vector3(n.x, 0, n.z).normalize(), SURF.jumpOut); this.vel.y = Math.max(this.vel.y, SURF.jumpUp)
      this.jumpFrom = this.feet.clone()
      this.events.push({ type: 'jump', strength: this.speed }, { type: 'surfEnd' })
      this.setState('air'); this.move(dt); return
    }
    // The ramp's own directions: along its ridge (ramps run with the way on, along z, so that is the line in
    // its face that does not move across), falling with it if it falls away ahead; and up its face, square to it.
    // (On a surf map a ramp may run any way: the map says which.)
    const run = this.surfing?.run(this.feet) ?? null
    const along = new THREE.Vector3().crossVectors(n, run ? v3.set(-run.z, 0, run.x) : ACROSS).normalize()
    if (along.dot(this.vel) < 0 || (Math.abs(along.dot(this.vel)) < 0.1 && (run ? along.dot(run) < 0 : along.z > 0))) along.negate()
    const up = new THREE.Vector3().crossVectors(along, n).normalize()
    if (up.y < 0) up.negate()
    const g = JUMP.gravityDown
    let vAlong = this.vel.dot(along), vUp = this.vel.dot(up)
    const { wish } = this.dirs()
    const inH = new THREE.Vector3(-n.x, 0, -n.z).normalize()
    const into = wish.dot(inH), on = wish.dot(new THREE.Vector3(along.x, 0, along.z).normalize())
    // Along: gravity where the ramp falls away ahead, a little push from steering on, no friction.
    vAlong += (-g * along.y * SURF.pull + Math.max(0, on) * (this.surfing ? SURF.push : SURF.accel)) * dt
    // Up and down the face: steer into the ramp and you hold your line on it; let go and you slip slowly down
    // it; steer away and you slide off. A jump or a landing's push up the face settles out.
    const free = !!this.surfing
    const target = into > 0.2 ? (free ? THREE.MathUtils.clamp(this.input.pitch * SURF.aim, -SURF.climb, SURF.climb) : -0.35) : into < -0.2 ? -SURF.off : -SURF.slip
    vUp += (target - vUp) * Math.min(1, (free ? SURF.holdFast : SURF.hold) * dt)
    if (free) { const a = Math.abs(vAlong), low = Math.min(a, SURF.knee), high = Math.max(0, a - SURF.knee); vAlong -= (g * vUp * up.y / Math.max(10, vAlong) + Math.sign(vAlong) * (SURF.drag * low * low + SURF.dragHigh * high * (high + 2 * SURF.knee))) * dt }
    vAlong = Math.min(this.surfing?.top ?? SURF.max, vAlong)
    this.vel.copy(along).multiplyScalar(vAlong).addScaledVector(up, vUp).addScaledVector(n, -0.4)
    this.move(dt)
    // Down onto real ground (not the ramp itself, whose contacts can read a little flatter than it is).
    const floor = this.grounded && this.world.raycast(v2.copy(this.feet).setY(this.feet.y + 0.2), DOWN, 0.35)
    if (floor && floor.normal.y > 0.8) { this.events.push({ type: 'surfEnd' }); this.land(0) }
  }

  private startSlide(boost: boolean) {
    this.height = BODY.low
    if (boost && this.slideCooldown <= 0) {
      const h = v1.set(this.vel.x, 0, this.vel.z)
      h.setLength(Math.min(SLIDE.maxSpeed, h.length() + SLIDE.boost)); this.vel.x = h.x; this.vel.z = h.z
      this.slideCooldown = SLIDE.boostCooldown
    }
    this.slideBuffer = 0
    if (boost) this.events.push({ type: 'slide', strength: this.speed, surface: this.groundSurface })
    this.setState('slide')
  }

  private onSlide(dt: number) {
    this.height = BODY.low
    const { wish } = this.dirs()
    const h = v1.set(this.vel.x, 0, this.vel.z)
    let speed = h.length()
    // Downhill pulls you on; friction slows you on the flat.
    const n = this.groundNormal
    const pull = new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y).setY(0)
    h.addScaledVector(pull, JUMP.gravityDown * SLIDE.slopePull * dt)
    speed = h.length()
    h.setLength(Math.max(0, speed - SLIDE.friction * dt))
    if (wish.lengthSq() > 0.01 && h.lengthSq() > 0.1) h.lerp(wish.clone().normalize().multiplyScalar(h.length()), Math.min(1, SLIDE.steer * dt))
    // A slope only pulls you up to so fast; the speed you came in with is never taken away by it.
    const most = Math.max(SLIDE.maxSpeed, speed - JUMP.gravityDown * SLIDE.slopePull * pull.length() * dt)
    if (h.length() > most) h.setLength(most)
    this.vel.x = h.x; this.vel.z = h.z
    if (this.jumpBuffer > 0) {
      if (this.world.fits(this.feet, BODY.stand, BODY.radius)) this.height = BODY.stand
      this.jump(); this.vel.y *= SLIDE.jumpScale; this.move(dt); return
    }
    this.stepUp(this.heading(), BODY.low)
    this.vel.y = -1.5
    this.move(dt)
    const standing = this.world.fits(this.feet, BODY.stand, BODY.radius)
    if (!this.grounded && !this.snap()) { this.coyote = JUMP.coyote; this.vel.y = 0; this.setState('air'); return }
    this.vel.y = 0
    if (this.timer > SLIDE.minTime && (!this.input.slide || this.speed < SLIDE.endSpeed) && standing) {
      this.height = BODY.stand; this.events.push({ type: 'slideEnd' }); this.setState('ground')
    }
  }

  private startWallrun(normal: THREE.Vector3, side: number) {
    this.wallNormal.copy(normal).setY(0).normalize(); this.wallSide = side
    // A lift onto the wall: up to the run's own rise whether you met it falling or rising; faster rises are kept.
    this.vel.y = Math.max(this.vel.y, WALL.lift)
    // And a kick along it: catching a wall is how you go faster.
    const along = new THREE.Vector3().crossVectors(UP, this.wallNormal).normalize()
    if (along.dot(this.vel) < 0) along.negate()
    const met = v1.set(this.vel.x, 0, this.vel.z).dot(along)
    const run = Math.max(met, Math.min(WALL.fast, Math.max(WALL.runSpeed, met) + WALL.entryBoost))
    this.vel.x = along.x * run; this.vel.z = along.z * run
    this.events.push({ type: 'wallrun', side })
    this.setState('wallrun')
  }

  private onWallrun(dt: number) {
    const n = this.wallNormal
    const hit = this.world.raycast(v2.copy(this.feet).setY(this.feet.y + 1.1), n.clone().negate(), BODY.radius + WALL.reach + 0.25)
    const along = new THREE.Vector3().crossVectors(UP, n).normalize()
    if (along.dot(this.vel) < 0) along.negate()
    if (this.jumpBuffer > 0) { this.wallJump(n, along); this.move(dt); return }
    // A roof's edge in front of you as the wall ends: climb straight onto it.
    const ahead = this.ledge(along)
    if (ahead && (ahead.standRoom || ahead.lowRoom) && ahead.rise > 0.5 && ahead.rise <= WALL.overTop) { this.startMantle(ahead, along); return }
    const end = !hit || Math.abs(hit.normal.y) > 0.35 || this.timer > WALL.duration || this.input.forward < 0.1
    if (end) { this.endWallrun(); this.move(dt); return }
    n.copy(hit.normal).setY(0).normalize()
    // Speed along the wall only (the little push into it is not speed).
    let speed = Math.abs(along.x * this.vel.x + along.z * this.vel.z)
    if (speed < WALL.runSpeed) speed += (WALL.runSpeed - speed) * Math.min(1, 2 * dt)
    // Looking up climbs the wall: a rising run for its first part, then the usual arc.
    const rise = this.timer < WALL.riseTime ? Math.max(0, Math.min(1, (this.input.pitch - WALL.riseFrom) / (WALL.riseFull - WALL.riseFrom))) : 0
    if (rise > 0) speed = Math.min(speed, Math.max(WALL.runSpeed, speed) * (1 - WALL.riseSlow * rise))
    // Swing round onto the wall over a moment, not in a snap; and hold a steady distance off it (a spring, not
    // a shove into it, which made the body judder against the wall).
    const offWall = hit.distance - BODY.radius - WALL.gap
    const ease = Math.min(1, WALL.ease * dt)
    this.vel.x += (along.x * speed - n.x * offWall * 8 - this.vel.x) * ease
    this.vel.z += (along.z * speed - n.z * offWall * 8 - this.vel.z) * ease
    // A gentle arc: lighter gravity early on, heavier towards the end.
    // The faster the run, the faster it climbs: the angle up the wall is what stays the same.
    const up = Math.max(WALL.riseSpeed, speed * WALL.riseAngle) * rise
    if (rise > 0 && this.vel.y < up) this.vel.y += (up - this.vel.y) * Math.min(1, 10 * dt)
    else this.vel.y = Math.max(-WALL.sinkMax, this.vel.y - WALL.gravity * (0.55 + this.timer / WALL.duration) * dt)
    this.move(dt)
    if (this.grounded && this.vel.y <= 0.01) { this.endWallrun(); this.land(0) }
  }

  private endWallrun() {
    this.lastWall.copy(this.wallNormal); this.lastWallAt = this.clock
    this.wallGrace = WALL.grace
    this.vel.addScaledVector(this.wallNormal, 0.8)
    this.events.push({ type: 'wallrunEnd', side: this.wallSide })
    this.setState('air')
  }

  /** Off a wall: away from it, up, and on along it; where you look turns it. */
  private wallJump(normal: THREE.Vector3, along?: THREE.Vector3) {
    this.wallGrace = 0
    const n = normal.clone().setY(0).normalize()
    const h = v1.set(this.vel.x, 0, this.vel.z)
    const keep = along ? along.clone().multiplyScalar(Math.max(Math.abs(along.x * this.vel.x + along.z * this.vel.z), WALL.minSpeed) * WALL.jumpAlong) : h.clone().sub(n.clone().multiplyScalar(h.dot(n))).multiplyScalar(0.6)
    const out = keep.addScaledVector(n, WALL.jumpOut)
    // Aim: turn the jump towards where you look, as long as that is away from the wall.
    const { forward } = this.dirs()
    if (forward.dot(n) > -0.2) {
      const speed = out.length(), turned = out.clone().normalize()
      const angle = Math.min(WALL.aimTurn, turned.angleTo(forward))
      const axis = Math.sign(turned.x * forward.z - turned.z * forward.x)
      turned.applyAxisAngle(UP, -axis * angle)
      out.copy(turned.multiplyScalar(speed))
    }
    // However you aim, you leave the wall: at least this much of the push away from it stays.
    const away = out.dot(n), least = WALL.jumpOut * 0.65
    if (away < least) out.addScaledVector(n, least - away)
    this.vel.set(out.x, WALL.jumpUp, out.z)
    this.lastWall.copy(n); this.lastWallAt = this.clock
    this.jumpBuffer = 0
    this.jumpFrom = this.feet.clone()
    this.events.push({ type: 'walljump', side: this.wallSide })
    this.setState('air')
  }

  private startWallclimb(normal: THREE.Vector3) {
    this.wallNormal.copy(normal).setY(0).normalize()
    this.climbUsed = true
    this.vel.set(0, WALL.climbSpeed, 0)
    this.events.push({ type: 'wallclimb' })
    this.setState('wallclimb')
  }

  private onWallclimb(dt: number) {
    const n = this.wallNormal, into = n.clone().negate()
    const ledge = this.ledge(into)
    if (ledge && (ledge.standRoom || ledge.lowRoom)) {
      if (ledge.rise > 0.3 && ledge.rise <= LEDGE.mantleHigh + 0.25) { this.startMantle(ledge, into); return }
    }
    if (this.jumpBuffer > 0) { this.wallJump(n); this.move(dt); return }
    this.vel.y -= WALL.climbGravity * dt
    this.vel.x = into.x * 0.6; this.vel.z = into.z * 0.6
    this.move(dt)
    if (this.timer > WALL.climbTime || this.vel.y < 0 || this.input.forward < 0.3) {
      if (ledge && ledge.rise <= LEDGE.grab && (ledge.standRoom || ledge.lowRoom)) { this.startHang(ledge); return }
      this.vel.x = n.x * 1.2; this.vel.z = n.z * 1.2
      this.lastWall.copy(n); this.lastWallAt = this.clock
      this.setState('air')
    }
  }


  private startMantle(ledge: Ledge, dir: THREE.Vector3) {
    const to = ledge.face.clone().addScaledVector(dir, BODY.radius + 0.3).setY(ledge.top + 0.01)
    // Keep the run going: most of your speed, never less than a jog, as you come over the top.
    const keep = Math.min(this.topSprint, Math.max(RUN.top * 0.8, this.speed))
    if (!ledge.standRoom) this.height = BODY.low
    this.script = { from: this.feet.clone(), to, peak: ledge.top, duration: LEDGE.mantleBase + LEDGE.mantlePerMetre * Math.max(0, ledge.rise), exit: dir.clone().setY(0).normalize().multiplyScalar(keep),
      then: ledge.standRoom ? 'ground' : 'slide', kind: 'mantle' }
    this.hang = null
    this.mantleOn = { at: ledge.face.clone().setY(ledge.top), normal: dir.clone().setY(0).normalize().negate() }
    this.events.push({ type: 'mantle', strength: ledge.rise })
    this.setState('mantle')
  }

  /** Vaults and mantles are moves, not physics: the body follows a curve over the obstacle in a set time. */
  private onScript(dt: number) {
    const s = this.script
    if (!s) { this.setState('air'); return }
    const t = Math.min(1, (this.timer + dt) / s.duration)
    const last = this.feet.clone()
    if (s.kind === 'dash') this.feet.lerpVectors(s.from, s.to, t)
    else if (s.kind === 'vault') {
      // Straight on across, up over the top in an arc.
      const base = s.from.y + (s.to.y - s.from.y) * t
      const lift = Math.max(0, s.peak - (s.from.y + s.to.y) / 2)
      this.feet.set(s.from.x + (s.to.x - s.from.x) * t, base + lift * Math.sin(Math.PI * t), s.from.z + (s.to.z - s.from.z) * t)
    } else {
      // Up and over in one movement: rising fast at first, carrying on forward as you reach the top.
      const up = 1 - (1 - Math.min(1, t * 1.25)) ** 2, on = smooth(Math.max(0, (t - 0.2) / 0.8))
      this.feet.set(s.from.x + (s.to.x - s.from.x) * on, s.from.y + (s.to.y - s.from.y) * up, s.from.z + (s.to.z - s.from.z) * on)
    }
    this.vel.copy(this.feet).sub(last).divideScalar(dt)
    if (t >= 1) {
      this.script = null
      this.vel.copy(s.exit)
      this.climbUsed = false
      if (s.then === 'slide') { this.height = BODY.low; this.setState('slide') }
      else if (s.then === 'ground') { this.height = BODY.stand; this.grounded = true; this.setState('ground') }
      else this.setState('air')
    }
  }

  private startHang(ledge: Ledge) {
    this.hang = { normal: ledge.normal.clone(), top: ledge.top }
    this.feet.copy(ledge.face).addScaledVector(ledge.normal, BODY.radius + 0.04).setY(ledge.top - 1.7)
    this.vel.set(0, 0, 0)
    this.climbUsed = false
    this.events.push({ type: 'hang' })
    this.setState('hang')
  }

  private onHang(dt: number) {
    const hang = this.hang
    if (!hang) { this.setState('air'); return }
    this.vel.set(0, 0, 0)
    const { forward } = this.dirs()
    // Look away from the wall and jump: kick off it. Otherwise jump or push on: climb up.
    if (this.jumpBuffer > 0 && forward.dot(hang.normal) > 0.3) { this.hang = null; this.wallJump(hang.normal); this.move(dt); return }
    if (this.timer > 0.12 && (this.jumpBuffer > 0 || this.input.forward > 0.5)) {
      const ledge = this.ledge(hang.normal.clone().negate())
      if (ledge && (ledge.standRoom || ledge.lowRoom)) { this.startMantle(ledge, hang.normal.clone().negate()); return }
    }
    if (this.input.slide || this.input.forward < -0.5) {
      this.hang = null; this.vel.copy(hang.normal).multiplyScalar(1.5)
      this.lastWall.copy(hang.normal); this.lastWallAt = this.clock
      this.setState('air')
    }
  }
}
