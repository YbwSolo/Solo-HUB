import * as THREE from 'three'
import { PartnerAvatar, type PlayerState } from './coop'
import { solveArm } from './director'
import { BACKS, BODIES, FACES, HATS, LEGS, TOPS } from './cosmetics/character'

/**
 * The end of StuckInHell's second quest (Solo Hub, our own). The Devil is dead and the curse is lifted: the
 * dead in the yard are people again. They stand as zombies stand, dark and bent; the light goes over them
 * one at a time and each straightens up in their own clothes, looks at their hands, at the others, at the
 * sky. The camera has three shots of it, then the screen goes to white and the game is won.
 *
 * It is only watched: the players cannot move or be hurt while it runs, and it is the same on every screen.
 */
export const EPILOGUE = { people: 8, seconds: 18, wake: 2.2, between: 0.38 } as const

type Person = { avatar: PartnerAvatar; state: PlayerState; look: string; wake: number; act: number; home: THREE.Vector3; yaw: number }
const CAPTIONS: readonly [number, number, string][] = [
  [0.9, 3.1, 'The Devil is dead.'],
  [3.4, 6.0, 'And the dead are not.'],
  [6.4, 8.6, '“My hands… what happened to my hands?”'],
  [8.9, 11.0, '“Where are we? How long were we gone?”'],
  [15.2, 17.6, 'They do not know who you are. You do.'],
]

function dice(seed: number) {
  let state = seed >>> 0 || 1
  return () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296 }
}

export class Epilogue {
  active = false
  elapsed = 0
  readonly root = document.createElement('div')
  private flash = document.createElement('div')
  private caption = document.createElement('p')
  private title = document.createElement('div')
  private people: Person[] = []
  private centre = new THREE.Vector3()
  private facing = 0
  private loading = 0
  private scratch = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3() }

  constructor(private scene: THREE.Scene, parent: HTMLElement) {
    this.root.className = 'dead-ink-epilogue'
    this.root.hidden = true
    this.root.setAttribute('role', 'status')
    this.flash.className = 'epilogue-flash'
    this.caption.className = 'epilogue-caption'
    this.title.className = 'epilogue-title'
    this.title.innerHTML = '<strong>THE CURSE IS LIFTED</strong><span>StuckInHell</span>'
    this.root.append(this.flash, this.title, this.caption)
    parent.append(this.root)
  }

  /** Stand the people in the yard round `centre`, looking back along `facing`, and start. */
  begin(centre: THREE.Vector3, facing: number, floorAt: (x: number, z: number) => number) {
    this.end()
    this.active = true
    this.elapsed = 0
    this.centre.copy(centre)
    this.facing = facing
    this.root.hidden = false
    const roll = dice(90210), token = ++this.loading
    const pick = (list: readonly unknown[], from = 1) => from + Math.floor(roll() * (list.length - from))
    for (let i = 0; i < EPILOGUE.people; i++) {
      // A loose crowd: two rows, nobody square to anybody.
      const row = i % 2, along = (Math.floor(i / 2) - 1.5) * 1.9 + (roll() - 0.5) * 0.6, back = row * 1.7 + (roll() - 0.5) * 0.5
      const right = new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing)), forward = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing))
      const home = centre.clone().addScaledVector(right, along).addScaledVector(forward, -back)
      home.y = floorAt(home.x, home.z)
      const yaw = facing + (roll() - 0.5) * 1.1
      const look = `${pick(BODIES)}.${pick(TOPS)}.${pick(LEGS)}.${roll() < 0.45 ? pick(HATS) : 0}.${roll() < 0.2 ? pick(FACES) : 0}.${roll() < 0.2 ? pick(BACKS.slice(0, 3)) : 0}.${1 + Math.floor(roll() * 6)}.0`
      const avatar = new PartnerAvatar(this.scene, 0x2b2b2b)
      const state: PlayerState = { id: 1, p: [home.x, home.y, home.z], yaw, pitch: 0, w: 'pistol', mv: 0, dn: 0, pts: 0, kills: 0, name: '' }
      const person: Person = { avatar, state, look, wake: EPILOGUE.wake + i * EPILOGUE.between, act: i % 4, home, yaw }
      this.people.push(person)
      void avatar.load().then(() => { if (token !== this.loading) avatar.dispose() }, () => {})
    }
  }

  /** Where the players stand to watch: behind the camera's first place, out of the picture. */
  seat(index: number) {
    const forward = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)), right = new THREE.Vector3(Math.cos(this.facing), 0, -Math.sin(this.facing))
    return this.centre.clone().addScaledVector(forward, 13).addScaledVector(right, (index - 1.5) * 1.4)
  }

  /** Move the people and the camera. False once it is over. */
  update(dt: number, camera: THREE.PerspectiveCamera, reducedMotion: boolean) {
    if (!this.active) return false
    this.elapsed += dt
    const t = this.elapsed
    for (const person of this.people) this.pose(person, dt, t)
    // The three shots. Each is a line the camera drifts along, looking at one thing.
    const forward = this.scratch.a.set(Math.sin(this.facing), 0, Math.cos(this.facing)), right = this.scratch.b.set(Math.cos(this.facing), 0, -Math.sin(this.facing))
    const eye = this.scratch.c, at = this.scratch.d
    const ease = (from: number, to: number) => THREE.MathUtils.smoothstep(t, from, to)
    if (reducedMotion || t < 6.2) {
      const k = reducedMotion ? 0.5 : ease(0, 6.2)
      eye.copy(this.centre).addScaledVector(forward, 9.5 - k * 3.2).addScaledVector(right, -2.5 + k * 2.2).setY(this.centre.y + 1.65)
      at.copy(this.centre).addScaledVector(forward, -0.8).setY(this.centre.y + 1.25)
    } else if (t < 11.2) {
      const who = this.people[0], k = ease(6.2, 11.2)
      eye.copy(who.home).addScaledVector(forward, 2.3).addScaledVector(right, -0.9 + k * 1.5).setY(who.home.y + 1.5)
      at.copy(who.home).setY(who.home.y + 1.42)
    } else {
      const k = ease(11.2, 17)
      eye.copy(this.centre).addScaledVector(forward, -5.2).addScaledVector(right, 1.2 - k * 1.2).setY(this.centre.y + 1.0 + k * 0.5)
      at.copy(this.centre).addScaledVector(forward, 6).setY(this.centre.y + 2.4 + k * 2.2)
    }
    camera.position.copy(eye)
    camera.lookAt(at)
    camera.updateMatrixWorld()
    // The words, and the light at each end.
    const line = CAPTIONS.find(([from, to]) => t >= from && t < to)
    const text = line?.[2] ?? ''
    if (this.caption.textContent !== text) this.caption.textContent = text
    this.caption.style.opacity = line ? String(Math.min(1, (t - line[0]) / 0.4, (line[1] - t) / 0.4)) : '0'
    this.title.style.opacity = String(THREE.MathUtils.smoothstep(t, 11.6, 12.6) * (1 - THREE.MathUtils.smoothstep(t, 14.6, 15.2)))
    this.flash.style.opacity = String(Math.max(1 - t / 1.6, THREE.MathUtils.smoothstep(t, EPILOGUE.seconds - 1.6, EPILOGUE.seconds - 0.2)))
    if (t >= EPILOGUE.seconds) { this.end(); return false }
    return true
  }

  /** One person this frame: bent and dark until the light reaches them, then themselves. */
  private pose(person: Person, dt: number, t: number) {
    const { avatar } = person
    const awake = THREE.MathUtils.smoothstep(t, person.wake, person.wake + 0.7)
    const state = person.state
    if (awake > 0 && !state.ch) { state.ch = person.look; avatar.setColor(0x2563c9) }
    // After the third shot starts, everyone turns to the sky behind them.
    const turned = THREE.MathUtils.smoothstep(t, 11.4 + person.act * 0.25, 12.6 + person.act * 0.25)
    state.yaw = THREE.MathUtils.lerp(person.yaw + (person.act === 3 ? 0.7 * awake : 0), this.facing + Math.PI + (person.yaw - this.facing) * 0.4, turned)
    avatar.update(dt, state)
    const actor = avatar.actor
    if (!actor) return
    actor.gun.visible = false
    const bones = actor.rig.bones as Record<string, THREE.Bone>
    const bent = 1 - awake
    bones.spine.rotation.x += 0.42 * bent
    bones.chest.rotation.x += 0.2 * bent
    bones.head.rotation.x += 0.35 * bent
    bones.head.rotation.z += 0.3 * bent * (person.act % 2 ? 1 : -1)
    const clock = t - person.wake
    // What each does once awake: their hands, their head, the others, the sky.
    let headYaw = 0, headPitch = 0
    if (person.act === 0) headPitch = 0.55 * awake * (1 - THREE.MathUtils.smoothstep(clock, 5.5, 6.5))
    else if (person.act === 1) headYaw = Math.sin(clock * 1.1) * 0.5 * awake
    else if (person.act === 2) headYaw = Math.sin(clock * 0.8 + 1) * 0.8 * awake
    else headYaw = 0.4 * awake
    headPitch -= 0.45 * turned
    bones.head.rotation.y += headYaw * (1 - turned)
    bones.head.rotation.x += headPitch
    actor.root.updateMatrixWorld(true)
    // The arms: reaching like the dead, then by their sides, or up where they can be looked at.
    const yaw = state.yaw
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    const feet = new THREE.Vector3(state.p[0], state.p[1], state.p[2])
    for (const s of [-1, 1] as const) {
      const name = s < 0 ? 'L' : 'R'
      const upper = bones[`upper_arm.${name}`], fore = bones[`forearm.${name}`], hand = bones[`hand.${name}`]
      if (!upper || !fore || !hand) continue
      const shoulder = upper.getWorldPosition(new THREE.Vector3())
      const reach = shoulder.clone().addScaledVector(fwd, 0.5).addScaledVector(side, -s * 0.04).setY(shoulder.y - 0.12 + Math.sin(t * 2 + s) * 0.03)
      const hang = shoulder.clone().addScaledVector(side, -s * 0.07).addScaledVector(fwd, 0.04).setY(shoulder.y - 0.56)
      let human = hang
      if (person.act === 0 && clock < 6.5) human = feet.clone().addScaledVector(fwd, 0.36).addScaledVector(side, -s * 0.13).setY(feet.y + 1.12 + Math.sin(clock * 1.6 + s) * 0.03)
      else if (person.act === 1 && s > 0 && clock > 0.8 && clock < 6) human = feet.clone().addScaledVector(side, -0.2).addScaledVector(fwd, 0.02).setY(feet.y + 1.66 + Math.sin(clock * 7) * 0.025)
      else if (person.act === 3 && clock > 1 && clock < 7) human = shoulder.clone().addScaledVector(side, -s * 0.3).addScaledVector(fwd, 0.22).setY(shoulder.y - 0.3)
      const target = reach.lerp(human, awake)
      solveArm(upper, fore, hand, target, shoulder.clone().addScaledVector(side, -s * 0.5).setY(shoulder.y - 0.5), fwd)
    }
  }

  end() {
    this.loading++
    for (const person of this.people) person.avatar.dispose()
    this.people = []
    this.active = false
    this.root.hidden = true
  }

  dispose() { this.end(); this.root.remove() }
}
