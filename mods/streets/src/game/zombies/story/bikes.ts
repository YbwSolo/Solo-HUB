import * as THREE from 'three'
import type { PlayerBody } from '../../../player/body'
import { synthOutput } from '../../ui-slot-sound'
import type { ArmPose } from './goons'
import { BIKE, newBike, noBests, packBike, readBests, readBike, settleBike, stepBike, type BikeBests, type BikeState } from './bike-rules'

/**
 * Mopeds, drawn and ridden (ThaStreetsOfLondon, our own; how one rides is bike-rules.ts). Every player has one.
 * It stands outside the lock-up when a game starts, and after that wherever its rider left it. The rider's own
 * screen rides it; the others are told where it is in that player's own state (`bk`) and draw it there.
 *
 * Nothing here is solid. In the saddle it is the rider's body that meets the walls (PlayerBody.carry).
 */
export type BikesHost = {
  me(): number
  origin: { x: number; z: number }
  floor(x: number, z: number): THREE.Vector3 | null
  body: PlayerBody
  camera(): THREE.Camera
  /** Put the player down at a place, looking at another. */
  place(at: THREE.Vector3, look: THREE.Vector3): void
  /** The rider came off: 'loop' over the back, 'spin' out of a slide, 'crash' into something. */
  fell(how: 'loop' | 'spin' | 'crash'): void
  say(text: string): void
}

/** A rider's arms, out to the bars (story/goons.ts `poseArms`): for a friend's rider, and for your own seen from behind. */
export const BARS: ArmPose = { L: [[0.5, -0.72, -0.12], [0.8, -0.3, -0.04]], R: [[0.5, -0.72, 0.12], [0.8, -0.3, 0.04]] }
const SAVE_KEY = 'streets-bike'
/** Where each player's moped stands when a game starts, in metres from the estate's middle: a row by the lock-up. */
export const BIKE_HOME: readonly (readonly [number, number])[] = [[-19.5, 8.2], [-18.1, 8.2], [-16.7, 8.2], [-15.3, 8.2]]
const PAINT = [0xc8141e, 0xe8e4da, 0xe8c12a, 0x2a5fbf]
const UP = new THREE.Vector3(0, 1, 0)
const INK = new THREE.LineBasicMaterial({ color: 0x0c0c0e, toneMapped: false })
const flat = (colour: number) => new THREE.MeshBasicMaterial({ color: colour, toneMapped: false })

type Moped = { root: THREE.Group; lean: THREE.Group; pitch: THREE.Group; fork: THREE.Group; front: THREE.Group; rear: THREE.Group; arms: THREE.Group }

/** A step-through moped from simple shapes with drawn edges. Its origin is the ground under the rider. */
function makeMoped(paint: number): Moped {
  const root = new THREE.Group(), lean = new THREE.Group(), pitch = new THREE.Group(), fork = new THREE.Group(), front = new THREE.Group(), rear = new THREE.Group(), arms = new THREE.Group()
  root.name = 'Moped'
  root.userData.noCollision = true
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, at: [number, number, number], parent: THREE.Object3D, turn: [number, number, number] = [0, 0, 0], edges = true) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at); mesh.rotation.set(...turn)
    mesh.userData.noCollision = true; mesh.frustumCulled = false
    if (edges) { const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), INK); lines.userData.noCollision = true; lines.frustumCulled = false; mesh.add(lines) }
    parent.add(mesh)
    return mesh
  }
  const body = flat(paint), dark = flat(0x18191d), steel = flat(0x8a8f98), tyre = flat(0x101114), pale = flat(0xe8e4da)
  const wheel = (parent: THREE.Group) => {
    part(new THREE.TorusGeometry(BIKE.radius - 0.055, 0.055, 8, 18), tyre, [0, 0, 0], parent, [0, Math.PI / 2, 0], false)
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 10), steel, [0, 0, 0], parent, [0, 0, Math.PI / 2])
    // A spoke to see it turn by.
    part(new THREE.BoxGeometry(0.02, BIKE.radius * 1.5, 0.03), steel, [0, 0, 0], parent, [0, 0, 0], false)
    part(new THREE.BoxGeometry(0.02, 0.03, BIKE.radius * 1.5), steel, [0, 0, 0], parent, [0, 0, 0], false)
  }
  // The pitch group turns about the back axle (a wheelie); everything is placed from there, forward along +z.
  pitch.position.set(0, BIKE.radius, -0.5)
  wheel(rear); pitch.add(rear)
  part(new THREE.BoxGeometry(0.34, 0.34, 0.84), body, [0, 0.36, 0.28], pitch)
  part(new THREE.BoxGeometry(0.3, 0.1, 0.66), dark, [0, 0.58, 0.36], pitch)
  part(new THREE.BoxGeometry(0.32, 0.05, 0.5), dark, [0, 0.1, 0.84], pitch)
  part(new THREE.BoxGeometry(0.36, 0.56, 0.06), body, [0, 0.4, 1.1], pitch, [-0.22, 0, 0])
  part(new THREE.BoxGeometry(0.2, 0.05, 0.36), body, [0, 0.27, -0.02], pitch, [0.25, 0, 0])
  part(new THREE.BoxGeometry(0.16, 0.07, 0.03), flat(0xd63a4a), [0, 0.48, -0.15], pitch)
  part(new THREE.BoxGeometry(0.2, 0.1, 0.012), flat(0xe8c12a), [0, 0.3, -0.21], pitch)
  part(new THREE.CylinderGeometry(0.045, 0.055, 0.5, 8), steel, [-0.2, 0.08, 0.1], pitch, [Math.PI / 2, 0, 0])
  // The fork turns with the bars about the steering head.
  fork.position.set(0, 0, BIKE.wheelbase)
  pitch.add(fork)
  wheel(front); fork.add(front)
  part(new THREE.BoxGeometry(0.05, 0.86, 0.05), steel, [0, 0.4, -0.1], fork, [-0.24, 0, 0])
  part(new THREE.BoxGeometry(0.2, 0.04, 0.4), body, [0, BIKE.radius + 0.05, 0], fork)
  part(new THREE.BoxGeometry(0.56, 0.03, 0.03), dark, [0, 0.82, -0.21], fork)
  for (const side of [-1, 1]) part(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 8), tyre, [side * 0.27, 0.82, -0.21], fork, [0, 0, Math.PI / 2], false)
  part(new THREE.BoxGeometry(0.2, 0.12, 0.1), body, [0, 0.72, -0.12], fork)
  part(new THREE.SphereGeometry(0.075, 10, 8), flat(0xfff0b8), [0, 0.72, -0.05], fork, [0, 0, 0], false)
  for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.05, 0.07, 0.015), pale, [side * 0.33, 0.9, -0.21], fork)
  // The rider's own arms, from somewhere below the eye to the grips: drawn only for whoever is in the saddle here.
  for (const side of [-1, 1]) {
    const arm = part(new THREE.BoxGeometry(0.06, 0.06, 0.34), flat(0x18191d), [side * 0.275, 0.875, 0.88], arms, [0.3, side * -0.03, 0])
    arm.name = 'Sleeve'
    part(new THREE.BoxGeometry(0.075, 0.06, 0.09), flat(0xb9825a), [side * 0.27, 0.835, 1.045], arms).name = 'Hand'
  }
  arms.visible = false
  pitch.add(arms)
  lean.add(pitch)
  root.add(lean)
  return { root, lean, pitch, fork, front, rear, arms }
}

function pose(moped: Moped, x: number, y: number, z: number, heading: number, pitch: number, lean: number, steer: number, spin: number) {
  moped.root.position.set(x, y, z)
  moped.root.rotation.y = heading
  moped.lean.rotation.z = lean
  moped.pitch.rotation.x = -pitch
  moped.fork.rotation.y = -steer * 0.5
  moped.front.rotation.x = spin
}

type Puff = { mesh: THREE.Mesh; life: number; rise: number }

export class Bikes {
  active = false
  riding = false
  /** Lying where its rider came off it. */
  dropped = false
  state: BikeState = newBike()
  readonly at = new THREE.Vector3()
  bests: BikeBests = noBests()
  /** The bit of riding going on now: metres on the back wheel, seconds sideways, turns of a doughnut. */
  run = { wheelie: 0, drift: 0, spins: 0 }
  readonly hud = document.createElement('div')
  private mine: Moped | null = null
  private others = new Map<number, Moped>()
  private puffs: Puff[] = []
  private puffIn = 0
  private rearSpin = 0
  private engine: { osc: OscillatorNode; gain: GainNode; out: GainNode } | null = null
  private shown = ''
  private clock = 0

  constructor(private scene: THREE.Scene, private host: BikesHost, parent: HTMLElement) {
    this.hud.className = 'bike-hud'
    this.hud.hidden = true
    parent.append(this.hud)
    try { this.bests = readBests(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')) } catch { /* none yet */ }
  }

  private paintOf(id: number) { return PAINT[((id % PAINT.length) + PAINT.length) % PAINT.length] }

  /** A new game: the player's moped stands in its place by the lock-up. */
  begin() {
    this.active = true
    this.riding = false
    this.dropped = false
    const id = this.host.me(), [x, z] = BIKE_HOME[id % BIKE_HOME.length]
    const ground = this.host.floor(this.host.origin.x + x, this.host.origin.z + z)
    this.at.set(this.host.origin.x + x, ground?.y ?? 0, this.host.origin.z + z)
    this.state = newBike(Math.PI)
    if (!this.mine) { this.mine = makeMoped(this.paintOf(id)); this.scene.add(this.mine.root) }
    this.mine.root.visible = true
    this.draw()
  }

  end() {
    this.getOff(false)
    this.active = false
    if (this.mine) this.mine.root.visible = false
    for (const moped of this.others.values()) moped.root.removeFromParent()
    this.others.clear()
    for (const puff of this.puffs) puff.mesh.visible = false
    this.hud.hidden = true
  }

  /** The moped as something to press F at, when the player is on foot. */
  target() {
    if (!this.active || this.riding || !this.mine) return null
    return { object: this.mine.root as THREE.Object3D, point: this.at.clone().setY(this.at.y + 0.8), label: this.dropped ? 'Pick your moped up and ride' : 'Ride your moped' }
  }

  getOn() {
    if (!this.active || this.riding || !this.mine) return false
    const forward = new THREE.Vector3(Math.sin(this.state.heading), 0, Math.cos(this.state.heading))
    this.host.place(this.at.clone(), this.at.clone().addScaledVector(forward, 10))
    this.state = newBike(this.state.heading)
    this.riding = true
    this.dropped = false
    this.run = { wheelie: 0, drift: 0, spins: 0 }
    this.mine.arms.visible = true
    this.hud.hidden = false
    this.shown = ''
    this.startEngine()
    return true
  }

  /** Off it: stepping off to its left when `step`, or simply no longer on it (thrown, or the game moved the player). */
  getOff(step = true) {
    if (!this.riding) return false
    this.riding = false
    this.endRun()
    this.state.speed = 0; this.state.pitch = 0; this.state.pitchSpeed = 0; this.state.lean = 0; this.state.steer = 0; this.state.course = this.state.heading
    if (this.mine) this.mine.arms.visible = false
    this.hud.hidden = true
    this.stopEngine()
    if (step) {
      const h = this.state.heading, left = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), forward = new THREE.Vector3(Math.sin(h), 0, Math.cos(h))
      this.host.place(this.at.clone().addScaledVector(left, 0.85), this.at.clone().addScaledVector(left, 0.85).addScaledVector(forward, 10))
    }
    return true
  }

  /** In the saddle, every frame, from the player's controller: the keys in, the body carried, the view turned with it. */
  drive(dt: number, x: number, z: number, shift: boolean, space: boolean) {
    if (!this.riding) return
    const s = this.state, body = this.host.body, step = Math.min(dt, 0.05)
    const heading = s.heading, pitch = s.pitch, fromX = body.position.x, fromZ = body.position.z
    const out = stepBike(s, { throttle: z > 0, brake: z < 0, steer: x, lift: shift, rear: space }, step)
    body.carry(step, out.vx, out.vz)
    const crashed = settleBike(s, body.position.x - fromX, body.position.z - fromZ, step)
    this.at.copy(body.position)
    // The view goes round with the moped, and tips back with the front wheel; the mouse still looks about.
    const camera = this.host.camera()
    camera.rotateOnWorldAxis(UP, Math.atan2(Math.sin(s.heading - heading), Math.cos(s.heading - heading)))
    camera.rotateX((s.pitch - pitch) * 0.45)
    // What this bit of riding comes to.
    if (out.wheelie) this.run.wheelie += Math.abs(s.speed) * step
    else if (this.run.wheelie > 0) this.endRun('wheelie')
    if (out.drifting) this.run.drift += step
    else if (this.run.drift > 0) this.endRun('drift')
    if (out.burning) this.run.spins += Math.abs(Math.atan2(Math.sin(s.heading - heading), Math.cos(s.heading - heading))) / (Math.PI * 2)
    else if (this.run.spins > 0) this.endRun('spins')
    this.rearSpin += (out.burning ? 42 : s.speed / BIKE.radius) * step
    if (out.drifting || out.burning) this.smoke(step)
    if (out.fell || crashed) {
      const how = out.fell ?? 'crash'
      // A wheelie that ends on your back does not count.
      this.run = { wheelie: 0, drift: 0, spins: 0 }
      this.getOff(false)
      this.dropped = true
      this.host.fell(how)
    }
  }

  /** A wheelie, a slide or a doughnut is over: said if it was worth saying, kept if it was the best yet. */
  private endRun(which?: 'wheelie' | 'drift' | 'spins') {
    for (const key of which ? [which] : ['wheelie', 'drift', 'spins'] as const) {
      const value = this.run[key]
      this.run[key] = 0
      const worth = key === 'wheelie' ? value >= 8 : key === 'drift' ? value >= 0.8 : value >= 1
      if (!worth) continue
      const best = value > this.bests[key]
      if (best) { this.bests[key] = Math.round(value * 10) / 10; try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.bests)) } catch { /* for this game only */ } }
      const what = key === 'wheelie' ? `Wheelie ${Math.round(value)} m` : key === 'drift' ? `Slide ${value.toFixed(1)} s` : `${value >= 2 ? `${Math.floor(value)} doughnuts` : 'A doughnut'}`
      this.host.say(best ? `${what}. Your best.` : `${what}.`)
    }
  }

  private smoke(dt: number) {
    if ((this.puffIn -= dt) > 0) return
    this.puffIn = 0.05
    let puff = this.puffs.find(p => p.life <= 0)
    if (!puff) {
      if (this.puffs.length >= 18) return
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xb9bcc4, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }))
      mesh.userData.noCollision = true
      this.scene.add(mesh)
      puff = { mesh, life: 0, rise: 0 }
      this.puffs.push(puff)
    }
    const h = this.state.heading
    puff.life = 0.9; puff.rise = 0.5 + Math.random() * 0.5
    puff.mesh.position.set(this.at.x - Math.sin(h) * 0.5 + (Math.random() - 0.5) * 0.2, this.at.y + 0.12, this.at.z - Math.cos(h) * 0.5 + (Math.random() - 0.5) * 0.2)
    puff.mesh.visible = true
  }

  private startEngine() {
    if (this.engine) return
    const sound = synthOutput('effects', 0.5)
    if (!sound) return
    try {
      const osc = sound.context.createOscillator(), gain = sound.context.createGain(), filter = sound.context.createBiquadFilter()
      osc.type = 'sawtooth'; osc.frequency.value = 46
      filter.type = 'lowpass'; filter.frequency.value = 520
      gain.gain.value = 0.0001
      osc.connect(filter); filter.connect(gain); gain.connect(sound.out)
      osc.start()
      this.engine = { osc, gain, out: sound.out }
    } catch { this.engine = null }
  }
  private stopEngine() {
    const engine = this.engine
    this.engine = null
    if (!engine) return
    try { engine.osc.stop(); engine.osc.disconnect(); engine.gain.disconnect(); engine.out.disconnect() } catch { /* already gone */ }
  }

  /** What the other players are told about this player's moped. */
  wire() { return this.active ? packBike(this.at.x, this.at.y, this.at.z, this.state, this.riding, this.dropped) : undefined }

  /** Every frame: this player's moped and everybody else's drawn where they stand, the smoke, the engine, the dial. */
  update(dt: number, mates: readonly { id: number; bk?: unknown }[], sleeve: number, hand: number, firstPerson = true) {
    if (!this.active) return
    this.clock += dt
    this.draw()
    // The arms over the bars are the first-person view's own: from behind, the rider's body is there instead.
    if (this.mine) this.mine.arms.visible = this.riding && firstPerson
    if (this.mine && this.riding) this.mine.arms.traverse(part => { const mesh = part as THREE.Mesh; if (mesh.isMesh && (mesh.name === 'Sleeve' || mesh.name === 'Hand')) (mesh.material as THREE.MeshBasicMaterial).color.setHex(mesh.name === 'Sleeve' ? sleeve : hand) })
    const seen = new Set<number>()
    for (const mate of mates) {
      const bike = readBike(mate.bk)
      if (!bike) continue
      seen.add(mate.id)
      let moped = this.others.get(mate.id)
      if (!moped) { moped = makeMoped(this.paintOf(mate.id)); this.scene.add(moped.root); this.others.set(mate.id, moped) }
      pose(moped, bike.x, bike.y, bike.z, bike.heading, bike.pitch, bike.lean, bike.steer, this.clock * (bike.ridden ? 20 : 0))
      moped.rear.rotation.x = moped.front.rotation.x
    }
    for (const [id, moped] of this.others) if (!seen.has(id)) { moped.root.removeFromParent(); this.others.delete(id) }
    for (const puff of this.puffs) {
      if (puff.life <= 0) continue
      puff.life -= dt
      puff.mesh.position.y += puff.rise * dt
      puff.mesh.scale.setScalar(1 + (0.9 - puff.life) * 2.2)
      ;(puff.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, puff.life / 0.9) * 0.5
      if (puff.life <= 0) puff.mesh.visible = false
    }
    if (this.engine) {
      const v = Math.abs(this.state.speed), now = this.engine.osc.context.currentTime
      this.engine.osc.frequency.setTargetAtTime(46 + v * 9 + (this.rearSpin && this.run.spins > 0 ? 70 : 0) + this.state.pitch * 14, now, 0.06)
      this.engine.gain.gain.setTargetAtTime(0.05 + Math.min(0.06, v * 0.004), now, 0.1)
    }
    if (!this.riding) return
    const mph = Math.round(Math.abs(this.state.speed) * 2.237)
    const doing = this.run.wheelie >= 2 ? `WHEELIE ${Math.round(this.run.wheelie)} m` : this.run.drift >= 0.3 ? `SLIDE ${this.run.drift.toFixed(1)} s` : this.run.spins >= 0.5 ? `DOUGHNUT ${this.run.spins.toFixed(1)}` : ''
    const text = `${mph}|${doing}`
    if (text === this.shown) return
    this.shown = text
    const speed = document.createElement('strong'), unit = document.createElement('small'), line = document.createElement('span')
    speed.textContent = String(mph); unit.textContent = 'mph'; line.textContent = doing || `Best wheelie ${Math.round(this.bests.wheelie)} m`
    line.dataset.live = doing ? '1' : '0'
    this.hud.replaceChildren(speed, unit, line)
  }

  private draw() {
    if (!this.mine) return
    const s = this.state
    pose(this.mine, this.at.x, this.at.y, this.at.z, s.heading, s.pitch, this.dropped ? 1.35 : s.lean, s.steer, s.spin)
    this.mine.rear.rotation.x = this.rearSpin
  }

  dispose() {
    this.end()
    this.mine?.root.removeFromParent()
    for (const puff of this.puffs) puff.mesh.removeFromParent()
    this.hud.remove()
  }
}
