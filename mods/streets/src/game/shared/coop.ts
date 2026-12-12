import * as THREE from 'three'
import { EnemyActor } from '../actors'
import { HOSTAGE_INK } from '../hostage-actor'
import { PartnerPoses } from '../zombies/partner-poses'
import { applyCamo } from '../zombies/cosmetics/models'
import { CAMOS, type CamoId } from '../zombies/cosmetics/catalogue'
import { fittedFromCode, mountAttachments } from '../zombies/cosmetics/attachments'
import { solveArm } from '../zombies/director'
import { dressActor, parseLook } from '../zombies/cosmetics/character'
import { crewArms, giveBlade, poseArms } from '../zombies/story/goons'
import type { WeaponName } from '../types'
import './coop.css'

/**
 * Co-op for both modes (Dead Ink and the hostage rescue): up to four players, each in their own browser,
 * talking through the relay (server/coop-relay.mjs). Players are numbered: the host 0, guests 1 to 3.
 *
 * The host's game is the world and sends a snapshot fifteen times a second with every player's state. A
 * guest's game draws that world and owns only its player: where it stands, its guns and its health. Each mode
 * has its own messages (zombies/coop.ts, rescue-coop-rules.ts); the link, the players' colours, the teammate's
 * stickman and name tag, and the lobby on the menu are shared and live here.
 */
export type CoopRole = 'host' | 'guest'

/** Each player's colour, by number: the host blue (like the hostage), then green, orange and violet. */
export const PLAYER_COLORS: readonly number[] = [HOSTAGE_INK, 0x2e9b45, 0xe08a1e, 0x9b4fd6]
export const PLAYER_CSS: readonly string[] = PLAYER_COLORS.map(color => `#${color.toString(16).padStart(6, '0')}`)

/** One player as the others see them. */
export type PlayerState = {
  /** The player's number: the host 0, guests 1 to 3. */
  id: number
  p: [number, number, number]
  yaw: number
  pitch: number
  w: WeaponName | null
  mv: 0 | 1
  /** 0 up, 1 down (waiting for a revive), 2 bled out (Dead Ink: back next round; the rescue: out of this attempt). */
  dn: 0 | 1 | 2
  pts: number
  kills: number
  name: string
  /** Reviving a teammate: how far it has run, 0 to 1 (0 or missing when not reviving), and whom. */
  rv?: number
  rt?: number
  /** The rescue: this player has the menu open (the guards leave a paused player alone). */
  ps?: 0 | 1
  /** Dead Ink: off the ground (a jump), so the Brute's slam wave passes under them. */
  air?: 1
  /** Crouched (in the rescue campaign the guards see a crouched player less); 2 in Dead Ink: sliding. */
  cr?: 1 | 2
  /** Dead Ink: leaning, -1 (left) to 1 (right). */
  ln?: number
  /** Dead Ink: the camo on the gun in hand, and its attachments ("acog:0.2,brake:0"). */
  cm?: string
  fit?: string
  /** Dead Ink: at a sprint, and what the hands are doing: 1 reloading, 2 swinging the knife, 3 throwing a grenade. */
  sp?: 1
  ac?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11
  /** ThaStreetsOfLondon: this player's moped (story/bike-rules.ts `packBike`): where, which way, how far up and over, ridden or not. */
  bk?: number[]
  /** Dead Ink: the player's character, as its code (cosmetics/character.ts): body, top, trousers, head, face. */
  ch?: string
  /** Dead Ink player against player: deaths, and the gun game's rung (how many guns are behind you). */
  de?: number
  gg?: number
}

/** Where a host's message goes: one guest (`to`), every guest but one (`skip`), or every guest (neither). */
export type CoopRoute = { to?: number; skip?: number }

export type CoopStatus =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'waiting'; code: string; link: string }
  | { kind: 'paired'; code: string; link: string; role: CoopRole }
  | { kind: 'alone'; code: string; link: string; role: CoopRole }
  | { kind: 'error'; reason: string }

export const vec = (v: THREE.Vector3): [number, number, number] => [round(v.x), round(v.y), round(v.z)]
export const toVector = (a: readonly number[], out = new THREE.Vector3()) => out.set(a[0], a[1], a[2])
const round = (n: number) => Math.round(n * 100) / 100

/** Your co-op name, remembered in this browser; both modes share it. */
const NAME_KEY = 'dead-ink-name'
export function savedName(fallback: string) {
  try { return (localStorage.getItem(NAME_KEY) ?? '').trim().slice(0, 16) || fallback } catch { return fallback }
}
export function saveName(name: string) {
  try { localStorage.setItem(NAME_KEY, name.trim().slice(0, 16)) } catch { /* private window */ }
}

/** Every message names its kind in `t`. */
export type CoopEnvelope = { t: string }

/**
 * The WebSocket to the relay, and the room it is in. `Out` is what this mode sends; `In` what arrives (a
 * guest's messages reach the host marked with `from`). `linkFor` makes the invite link for a room code.
 */
export class CoopLink<Out extends CoopEnvelope, In extends CoopEnvelope = Out & { from?: number }> {
  role: CoopRole | null = null
  /** This player's number: the host 0, guests 1 to 3. */
  id = 0
  code = ''
  link = ''
  /** Who else is connected: on the host its guests' numbers, on a guest 0 (the host) while it is there. */
  readonly peers = new Set<number>()
  private socket: WebSocket | null = null
  private closed = false

  constructor(private linkFor: (code: string) => string, private onMessage: (message: In) => void, private onStatus: (status: CoopStatus) => void,
    private onPeer: (id: number, joined: boolean) => void = () => {}) {}

  /** Anyone else here. */
  get paired() { return this.peers.size > 0 }

  get active() { return !!this.socket && !this.closed }

  /** Open a room as the host, or join `code` as the guest. */
  open(code?: string) {
    this.close()
    this.closed = false
    // The relay rides on the page's own server (dev, preview), or a separate one named at build time for a static
    // host such as GitHub Pages (VITE_COOP_URL, e.g. wss://relay.example.com/coop).
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const relay = ((globalThis as { __SOLO_COOP_URL?: string }).__SOLO_COOP_URL) || (import.meta.env?.VITE_COOP_URL as string | undefined) || `${scheme}://${location.host}/coop`
    const socket = new WebSocket(`${relay}${code ? `?room=${encodeURIComponent(code)}` : ''}`)
    this.socket = socket
    this.onStatus({ kind: 'connecting' })
    // No answer in a few seconds: say so instead of "Connecting..." forever.
    const timeout = setTimeout(() => {
      if (this.socket !== socket || this.role) return
      this.close()
      this.onStatus({ kind: 'error', reason: 'Could not reach the co-op server. The game server may need a restart.' })
    }, 6000)
    socket.onmessage = event => {
      let message: { t: string; [key: string]: unknown }
      try { message = JSON.parse(String(event.data)) } catch { return }
      if (message.t === 'room') {
        clearTimeout(timeout)
        this.role = message.you as CoopRole
        this.id = Number(message.id ?? 0)
        this.code = String(message.code)
        this.link = this.linkFor(this.code)
        this.onStatus(this.role === 'host' ? { kind: 'waiting', code: this.code, link: this.link } : { kind: 'alone', code: this.code, link: this.link, role: 'guest' })
      } else if (message.t === 'peer') {
        const id = Number(message.id ?? 0)
        if (message.joined) this.peers.add(id); else this.peers.delete(id)
        this.onPeer(id, !!message.joined)
        this.onStatus(this.paired ? { kind: 'paired', code: this.code, link: this.link, role: this.role! }
          : message.hostLeft ? { kind: 'error', reason: 'Your friend closed the game.' }
          : this.role === 'host' ? { kind: 'waiting', code: this.code, link: this.link } : { kind: 'alone', code: this.code, link: this.link, role: 'guest' })
      } else if (message.t === 'error') {
        this.onStatus({ kind: 'error', reason: String(message.reason) })
      } else this.onMessage(message as unknown as In)
    }
    socket.onclose = () => {
      if (this.closed) return
      for (const id of [...this.peers]) { this.peers.delete(id); this.onPeer(id, false) }
      this.onStatus({ kind: 'error', reason: 'The connection dropped.' })
    }
    socket.onerror = () => this.onStatus({ kind: 'error', reason: 'Could not reach the game server.' })
  }

  /** Send to the host (from a guest), or from the host to the guests `route` names (all of them by default). */
  send(message: Out, route?: CoopRoute) {
    if (this.socket?.readyState === WebSocket.OPEN && this.paired) this.socket.send(JSON.stringify(route ? { ...message, ...route } : message))
  }

  /** The host describing its game to the relay for the public list (it goes no further than the relay). */
  describe(info: { public: boolean; name: string; mode: string; map: string; started: boolean }) {
    if (this.socket?.readyState === WebSocket.OPEN && this.role === 'host') this.socket.send(JSON.stringify({ t: 'lobby', ...info }))
  }

  close() {
    this.closed = true
    for (const id of [...this.peers]) { this.peers.delete(id); this.onPeer(id, false) }
    this.role = null
    this.id = 0
    this.socket?.close()
    this.socket = null
  }
}

const UP_AXIS = new THREE.Vector3(0, 1, 0)
/** Turn a bone about an axis given in the world, whatever its own axes are. */
function turnInWorld(bone: THREE.Bone, axis: THREE.Vector3, angle: number) {
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
  const world = parent.clone().multiply(bone.quaternion).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle))
  bone.quaternion.copy(parent.invert().multiply(world))
}
const X_AXIS = new THREE.Vector3(1, 0, 0), BEND = new THREE.Quaternion()

/**
 * The other player in your world: a stickman with their gun, easing to where they are, facing where they
 * look, walking when they walk, on the floor when they are down.
 */
export class PartnerAvatar {
  actor: EnemyActor | null = null
  readonly feet = new THREE.Vector3()
  state: PlayerState | null = null
  private goal = new THREE.Vector3()
  private yaw = 0
  private look = ''
  /** They have a gun in hand (the poses put it away while they are down and bring it back). */
  private armed = false
  private lean = 0
  private low = 0
  /** In a team game the colour is the side's; and what the body was last dressed as. */
  private team = false
  private dressed = ''
  /** At a sprint, and off the ground, each eased in and out (0 to 1). */
  private dash = 0
  private flight = 0
  /** What the hands are doing over the top of the hold: a reload (it loops while it lasts), a knife swing, a throw. */
  private doing: { kind: 1 | 2 | 3; time: number } | null = null
  private lastAction = 0
  private blade: THREE.Mesh | null = null
  /** Get Back: the blade as the weapon (`ac` 4 and up), and what it is doing. */
  private crewBlade: THREE.Object3D | null = null
  private crewMove = { kind: 0, time: 0 }
  private side = new THREE.Vector3()
  /** Your own body, for the third-person view: it is exactly where you are, with no easing behind. */
  local = false
  private loading: Promise<void> | null = null
  /** Going down, last stand, crawling, getting up, reviving, bled out (partner-poses.ts). */
  readonly poses = new PartnerPoses()

  constructor(private scene: THREE.Scene, private color: number = HOSTAGE_INK) {}

  load() {
    this.loading ??= EnemyActor.create('pistol').then(actor => {
      this.actor = actor
      actor.root.name = 'Co-op partner'
      // In their player colour (the host blue like the hostage), so a teammate stands out from every
      // black zombie at a glance.
      const body = actor.rig.mesh.material as THREE.MeshBasicMaterial
      body.color.setHex(this.color)
      actor.root.visible = false
      actor.gun.visible = false
      actor.holdAim = true
      this.look = ''
      this.scene.add(actor.root)
    })
    return this.loading
  }

  /** Their colour: the player's own, or their team's in a team mode. */
  setColor(color: number, team = false) {
    if (color === this.color && team === this.team) return
    this.color = color; this.team = team
    // A dressed body is painted again in update (the colour is the base its clothes go over).
    if (this.dressed) return
    const body = this.actor?.rig.mesh.material as THREE.MeshBasicMaterial | undefined
    body?.color.setHex(color)
  }

  /** The head, for the name tag. */
  head(out = new THREE.Vector3()) { return out.copy(this.feet).setY(this.feet.y + (this.state?.dn ? 0.95 : 1.95)) }

  update(dt: number, state: PlayerState | null) {
    const actor = this.actor
    this.state = state
    if (!actor) return
    actor.root.visible = !!state
    // Their character: dressed when it, their colour or their side changes. A state without one (the rescue
    // campaign's partner) is left as it was made.
    if (state?.ch !== undefined) {
      const wanted = `${state.ch}|${this.color}|${this.team}`
      if (wanted !== this.dressed) { dressActor(actor, parseLook(state.ch), this.color, this.team); this.dressed = wanted }
    }
    if (!state) return
    toVector(state.p, this.goal)
    if (this.local || this.feet.distanceToSquared(this.goal) > 16 || this.feet.lengthSq() === 0) this.feet.copy(this.goal)
    else this.feet.lerp(this.goal, 1 - Math.exp(-dt * 14))
    // The camera looks down -Z at yaw 0; the stickman faces +Z at rotation 0.
    const face = state.yaw + Math.PI
    this.yaw += Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw)) * (this.local ? 1 : 1 - Math.exp(-dt * 14))
    const look = `${state.w}|${state.cm ?? ''}|${state.fit ?? ''}`
    if (look !== this.look) { this.look = look; this.swapGun(state.w, state) }
    actor.root.position.copy(this.feet)
    // Down, getting up, reviving or bled out: partner-poses.ts owns the stickman until they stand again.
    if (this.poses.update(dt, actor, state, this.yaw, this.armed ? actor.gun : null)) { this.lean = this.low = this.dash = this.flight = 0; this.doing = null; if (this.blade) this.blade.visible = false; return }
    this.lean = THREE.MathUtils.damp(this.lean, THREE.MathUtils.clamp(Number(state.ln) || 0, -1, 1), 10, dt)
    this.low = THREE.MathUtils.damp(this.low, state.cr === 2 ? 2 : state.cr ? 1 : 0, 11, dt)
    // A lean tips the whole body over toward that side and carries it across, as the player's own eye moves.
    actor.root.rotation.set(0, this.yaw, this.lean * 0.3, 'YXZ')
    actor.root.position.addScaledVector(this.side.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw)), this.lean * 0.3)
    const aim = this.feet.clone().add(new THREE.Vector3(-Math.sin(state.yaw) * Math.cos(state.pitch), 1.5 + Math.sin(state.pitch), -Math.cos(state.yaw) * Math.cos(state.pitch)).multiplyScalar(1).setLength(10)).setY(this.feet.y + 1.5 + Math.sin(state.pitch) * 10)
    // At a sprint the gun comes down out of the aim into a carry and the legs go at a sprint's pace.
    const sprinting = !!state.sp && !!state.mv && !state.cr
    actor.holdAim = !sprinting
    this.dash = THREE.MathUtils.damp(this.dash, sprinting ? 1 : 0, 9, dt)
    this.flight = THREE.MathUtils.damp(this.flight, state.air && !state.cr ? 1 : 0, state.air ? 14 : 10, dt)
    actor.update(dt, 'combat', !!state.mv, aim, state.mv ? (sprinting ? 6.4 : 3.2) : 0)
    this.stoop(actor)
    this.hands(dt, actor, state)
  }

  /**
   * What the hands do over the top of the hold, so the others see it happen: a reload (the off hand goes down
   * to the magazine, away to the belt and back up, the gun tipped over to meet it), a knife swing across the
   * front, a grenade thrown overarm. Driven by `ac` in their state; the knife and the throw run once from the
   * moment they start, the reload goes round for as long as it lasts. Written after the stickman's own arm
   * pose each frame, which writes the arms afresh, so nothing builds up.
   */
  private hands(dt: number, actor: EnemyActor, state: PlayerState) {
    const now = state.ac ?? 0
    // Get Back: no gun. The blade is in the right hand, and the arms are the blade's (story/goons.ts).
    if (now >= 4) {
      this.crewBlade ??= giveBlade(actor, 'younger')
      this.crewBlade.visible = now < 8
      actor.gun.visible = false
      if (this.blade) this.blade.visible = false
      if (now !== this.crewMove.kind) this.crewMove = { kind: now, time: 0 }
      this.crewMove.time += dt
      this.lastAction = now; this.doing = null
      actor.root.updateMatrixWorld(true)
      poseArms(actor.rig.bones as Record<string, THREE.Object3D>, this.yaw, crewArms(now, this.crewMove.time), state.mv ? Math.sin(performance.now() / 110) * 0.06 : Math.sin(performance.now() / 400) * 0.02)
      return
    }
    if (this.crewBlade?.visible) { this.crewBlade.visible = false; actor.gun.visible = this.armed }
    if (now !== this.lastAction) { if (now) this.doing = { kind: now as 1 | 2 | 3, time: 0 }; this.lastAction = now }
    const doing = this.doing
    if (this.blade) this.blade.visible = false
    if (!doing) return
    doing.time += dt
    const length = doing.kind === 1 ? 1.5 : doing.kind === 2 ? 0.46 : 0.62
    if (doing.kind === 1) { if (now !== 1) { this.doing = null; return } doing.time %= length }
    else if (doing.time >= length) { this.doing = null; return }
    const u = doing.time / length
    const bones = actor.rig.bones as Record<string, THREE.Bone>
    const upper = bones['upper_arm.L'], fore = bones['forearm.L'], hand = bones['hand.L'], chest = bones.chest
    if (!upper || !fore || !hand || !chest) return
    actor.root.updateMatrixWorld(true)
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), left = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    const ease = (from: number, to: number) => { const t = THREE.MathUtils.clamp((u - from) / (to - from), 0, 1); return t * t * (3 - 2 * t) }
    const shoulder = upper.getWorldPosition(new THREE.Vector3()), rest = hand.getWorldPosition(new THREE.Vector3())
    const reach = (ahead: number, up: number, out: number) => shoulder.clone().addScaledVector(forward, ahead).addScaledVector(left, out).setY(shoulder.y + up)
    const target = rest.clone()
    let pole = left.clone().multiplyScalar(0.6).addScaledVector(UP_AXIS, -0.7), point: THREE.Vector3 | undefined
    if (doing.kind === 1) {
      // The magazine is under the gun; the belt is at the hip on the off side.
      const well = actor.gun.getWorldPosition(new THREE.Vector3()).addScaledVector(forward, 0.06).addScaledVector(UP_AXIS, -0.13)
      const belt = bones.hips.getWorldPosition(new THREE.Vector3()).addScaledVector(left, 0.2).addScaledVector(forward, 0.06)
      target.lerp(well, ease(0, 0.16)).lerp(belt, ease(0.2, 0.42)).lerp(well, ease(0.52, 0.8)).lerp(rest, ease(0.86, 1))
      // The gun rolls over and its muzzle comes up while the hand is away from it.
      const tip = Math.sin(Math.PI * ease(0.04, 0.9))
      const grip = bones['hand.R']
      if (grip) { turnInWorld(grip, forward, 0.4 * tip); turnInWorld(grip, left, -0.22 * tip) }
    } else if (doing.kind === 2) {
      // From high on the off side, across and down to the other hip, then back to the gun.
      const from = reach(0.22, 0.12, 0.3), to = reach(0.5, -0.3, -0.42)
      const cut = ease(0.12, 0.6)
      target.lerp(from, ease(0, 0.14)).lerp(to, cut).lerp(rest, ease(0.72, 1))
      target.addScaledVector(forward, 0.16 * Math.sin(Math.PI * cut))
      turnInWorld(chest, UP_AXIS, (0.35 - 0.8 * cut) * (1 - ease(0.72, 1)))
      point = to.clone().sub(from).normalize().addScaledVector(forward, 0.6)
      pole = left.clone().multiplyScalar(0.8).addScaledVector(UP_AXIS, 0.2)
    } else {
      // Wound back behind the ear, then over the top and out.
      const back = reach(-0.22, 0.34, 0.12), out = reach(0.6, 0.32, 0.02)
      const fling = ease(0.34, 0.56)
      target.lerp(back, ease(0, 0.3)).lerp(out, fling).lerp(rest, ease(0.68, 1))
      turnInWorld(chest, UP_AXIS, (-0.3 * ease(0, 0.3) + 0.55 * fling) * (1 - ease(0.68, 1)))
      pole = left.clone().multiplyScalar(0.7).addScaledVector(UP_AXIS, 0.5)
      point = forward.clone().setY(0.4 - 0.9 * fling)
    }
    actor.root.updateMatrixWorld(true)
    solveArm(upper, fore, hand, target, pole, forward, point)
    if (doing.kind === 2 && u > 0.06 && u < 0.8) {
      // The knife itself, in the fist.
      const blade = this.blade ??= this.makeBlade()
      const at = hand.getWorldPosition(new THREE.Vector3()), along = (point ?? forward).clone().normalize()
      blade.visible = true
      blade.position.copy(at).addScaledVector(along, 0.15)
      blade.quaternion.setFromUnitVectors(UP_AXIS, along)
    }
  }

  private makeBlade() {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.26, 4).scale(1, 1, 0.3), new THREE.MeshBasicMaterial({ color: 0x111111, toneMapped: false }))
    blade.name = 'Partner knife'
    blade.userData.noCollision = true
    this.scene.add(blade)
    return blade
  }

  /** What stoop() last wrote to each bone, and what the bone held before it. */
  private bent = new Map<THREE.Bone, { base: THREE.Quaternion; written: THREE.Quaternion }>()
  private sunk: { base: number; written: number } | null = null

  /**
   * Crouching and sliding, bent on top of whatever the stickman is doing (standing, walking, aiming): the knees
   * fold and the hips come down for a crouch; for a slide the body sits back with the legs out in front.
   *
   * The animation does not write every bone every frame (a held aim leaves the legs alone), so each bend is
   * made from the bone's own pose: if the bone still holds what was written last frame, it is bent again from
   * the pose remembered then, never from its own bent result.
   */
  private stoop(actor: EnemyActor) {
    const crouch = Math.min(this.low, 1), slide = Math.max(0, this.low - 1), dash = this.dash, air = this.flight
    const on = this.low > 0.01 || dash > 0.01 || air > 0.01
    const bones = actor.rig.bones as Record<string, THREE.Bone>
    const bend = (name: string, degrees: number) => {
      const bone = bones[name]
      if (!bone) return
      let kept = this.bent.get(bone)
      if (!kept) { if (!on) return; this.bent.set(bone, kept = { base: new THREE.Quaternion(), written: new THREE.Quaternion(NaN, 0, 0, 1) }) }
      if (!bone.quaternion.equals(kept.written)) kept.base.copy(bone.quaternion)
      bone.quaternion.copy(kept.base)
      if (on) bone.quaternion.multiply(BEND.setFromAxisAngle(X_AXIS, THREE.MathUtils.degToRad(degrees)))
      kept.written.copy(bone.quaternion)
    }
    // Off the ground the knees come up, the leading one higher.
    for (const [side, lead] of [['L', 1], ['R', 0.35]] as const) {
      bend(`thigh.${side}`, -44 * crouch - 34 * slide - 42 * air * lead)
      bend(`shin.${side}`, 78 * crouch - 52 * slide + 74 * air * lead)
    }
    // The back stays nearly upright in a crouch, so the gun still points where they aim; at a sprint it leans in.
    bend('hips', -30 * slide)
    bend('spine', 4 * crouch + 22 * slide + 20 * dash)
    bend('head', -4 * crouch - 14 * dash)
    const hips = bones.hips
    if (hips && (on || this.sunk)) {
      if (!this.sunk || hips.position.y !== this.sunk.written) this.sunk = { base: hips.position.y, written: 0 }
      hips.position.y = this.sunk.base - (on ? 0.2 * crouch + 0.34 * slide : 0)
      this.sunk.written = hips.position.y
    }
    if (!on) { this.bent.clear(); this.sunk = null }
  }

  /** Their gun in the stickman's hands, held as that gun is held, with their camo and attachments on it. */
  private swapGun(name: WeaponName | null, state?: PlayerState) {
    const actor = this.actor!
    this.armed = !!name
    if (!name) { actor.gun.visible = false; return }
    const gun = actor.setWeapon(name)
    gun.visible = true
    // Only camos and parts that exist: this comes from another player.
    if (state?.cm === 'last-word') applyCamo(gun, 'last-word')
    else if (state?.cm && (CAMOS as readonly string[]).includes(state.cm)) applyCamo(gun, state.cm as CamoId)
    const fitted = fittedFromCode(state?.fit, name)
    if (Object.keys(fitted).length) mountAttachments(gun, name, fitted)
  }

  /** Where their head is drawn right now, for telling a head shot from what is on screen. */
  headBone(out = new THREE.Vector3()) {
    const head = this.actor?.root.visible ? (this.actor.rig.bones as Record<string, THREE.Bone>).head : undefined
    if (!head) return null
    head.updateWorldMatrix(true, false)
    // The bone is at the bottom of the head's ball; its middle is one radius (0.21 m) above.
    head.getWorldPosition(out)
    return out.setY(out.y + 0.21)
  }

  /** They fired: the gun kicks in their hands and flashes. */
  fired() { this.actor?.shoot() }

  dispose() {
    this.blade?.removeFromParent(); this.blade?.geometry.dispose(); (this.blade?.material as THREE.Material | undefined)?.dispose(); this.blade = null
    this.poses.dispose()
    this.actor?.root.removeFromParent()
    this.actor?.dispose()
    this.actor = null
  }
}

/**
 * The partner's name over their head, as Call of Duty shows it: through walls, always, and at the edge of
 * the screen with an arrow when they are behind you or off to one side. Ink on paper, no colour.
 */
export class PartnerTag {
  readonly element = document.createElement('div')
  private label = document.createElement('span')
  private arrow = document.createElement('i')
  private projected = new THREE.Vector3()

  constructor(parent: HTMLElement, name: string, color = PLAYER_CSS[0]) {
    this.element.className = 'coop-tag'
    this.element.style.setProperty('--tag', color)
    this.element.hidden = true
    this.label.textContent = name
    this.arrow.setAttribute('aria-hidden', 'true')
    this.element.append(this.label, this.arrow)
    parent.append(this.element)
  }

  private base = 'Partner'

  name(name: string) { this.base = name || 'Partner' }

  update(camera: THREE.PerspectiveCamera, head: THREE.Vector3 | null, down: boolean) {
    this.element.hidden = !head
    if (!head) return
    const text = this.base + (down ? ' · DOWN' : '')
    if (this.label.textContent !== text) this.label.textContent = text
    this.element.classList.toggle('down', down)
    const p = this.projected.copy(head).project(camera)
    const behind = p.z > 1
    let x = p.x, y = p.y
    if (behind) { x = -x; y = -y }
    const edge = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.88
    if (edge) {
      // Pinned to the screen's edge in their direction, with the arrow pointing at them.
      const scale = 1 / Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.88, 1e-3)
      x *= scale; y *= scale
    }
    const w = window.innerWidth, h = window.innerHeight
    this.element.style.transform = `translate(${((x + 1) / 2 * w).toFixed(1)}px, ${((1 - y) / 2 * h).toFixed(1)}px)`
    this.element.classList.toggle('edge', edge)
    this.arrow.style.transform = edge ? `rotate(${Math.atan2(-y, x).toFixed(3)}rad)` : ''
  }

  dispose() { this.element.remove() }
}

/** The last stand's bar under the crosshair: reviving, being revived, or bleeding out. */
export class StandBar {
  readonly element = document.createElement('div')
  private label = document.createElement('span')
  private fill = document.createElement('i')

  constructor(parent: HTMLElement) {
    this.element.className = 'coop-stand'
    this.element.setAttribute('role', 'status')
    const bar = document.createElement('div')
    bar.append(this.fill)
    this.element.append(this.label, bar)
    this.element.hidden = true
    parent.append(this.element)
  }

  /** `null` hides it. */
  show(label: string | null, fraction = 0, tone: 'revive' | 'bleed' = 'revive') {
    this.element.hidden = !label
    if (!label) return
    if (this.label.textContent !== label) this.label.textContent = label
    this.element.dataset.tone = tone
    this.fill.style.transform = `scaleX(${Math.min(1, Math.max(0, fraction)).toFixed(3)})`
  }

  dispose() { this.element.remove() }
}

/** What the lobby shows: the link's state, your name, and who is here. */
export type LobbyView = {
  status: CoopStatus
  name: string
  role: CoopRole | null
  /** Guests connected (on the host), whether or not they have said their name yet. */
  peers: number
  players: { id: number; name: string; me: boolean }[]
}

/**
 * The co-op page on the menu: invite a friend, the link to send, the players in their colours with the host
 * first, and Start (the host) or Jump in (a guest). Both press the menu's own start button, which takes the mouse.
 */
export class CoopLobby {
  readonly panel = document.createElement('div')
  private key = ''

  constructor(slot: HTMLElement, private view: () => LobbyView, private actions: { invite: (join?: string) => void; cancel: () => void; rename: (name: string) => void }) {
    this.panel.className = 'coop-panel'
    slot.append(this.panel)
    this.render()
  }

  /** Draw it again for a new link state. */
  render() {
    const panel = this.panel, view = this.view(), s = view.status
    const escapeHtml = (text: string) => text.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)
    const name = `<label class="coop-name">Your name <input maxlength="16" value="${escapeHtml(view.name)}" aria-label="Your name"></label>`
    let body: string
    if (s.kind === 'idle') body = '<button type="button" class="coop-invite">Play with a friend</button><p>Send them a link: they play in their browser, nothing to install.</p>'
    else if (s.kind === 'connecting') body = '<p>Connecting…</p>'
    else if (s.kind === 'waiting') body = `<p><strong>Send this link to your friend:</strong></p><div class="coop-link"><input readonly value="${escapeHtml(s.link)}" aria-label="Invite link"><button type="button" class="coop-copy">Copy</button></div><p>Waiting for them to open it… <button type="button" class="coop-cancel">Cancel</button></p>`
    else if (s.kind === 'paired') body = s.role === 'host'
      ? `<div class="coop-link"><input readonly value="${escapeHtml(s.link)}" aria-label="Invite link"><button type="button" class="coop-copy">Copy</button></div><div class="coop-players"></div><p>Up to four players. Start when everyone is here.</p><button type="button" class="coop-start">Start</button>`
      : '<div class="coop-players"></div><p class="coop-wait">Waiting for the host to start.</p><button type="button" class="coop-start">Jump in</button>'
    else if (s.kind === 'alone') body = '<p>Joined. Waiting for your friend\'s game…</p>'
    else body = `<p class="coop-error">${escapeHtml(s.reason)}</p><button type="button" class="coop-invite">Try again</button>`
    panel.innerHTML = `<h3>Co-op</h3>${name}${body}`
    this.key = ''
    this.refresh()
    panel.querySelector<HTMLInputElement>('.coop-name input')?.addEventListener('change', event => this.actions.rename((event.target as HTMLInputElement).value))
    panel.querySelector('.coop-invite')?.addEventListener('click', () => {
      const join = new URLSearchParams(location.search).get('join')
      this.actions.invite(s.kind === 'error' && join ? join : undefined)
    })
    panel.querySelector('.coop-start')?.addEventListener('click', () => document.querySelector<HTMLElement>('#walk-start')?.click())
    panel.querySelector('.coop-cancel')?.addEventListener('click', () => this.actions.cancel())
    panel.querySelector('.coop-copy')?.addEventListener('click', event => {
      const input = panel.querySelector<HTMLInputElement>('.coop-link input')!
      void navigator.clipboard?.writeText(input.value).catch(() => { input.select(); document.execCommand('copy') })
      ;(event.target as HTMLButtonElement).textContent = 'Copied'
    })
  }

  /** The players list: who is here, in their colours, the host first. Cheap when nothing changed. */
  refresh() {
    const list = this.panel.querySelector<HTMLElement>('.coop-players')
    if (!list) return
    const view = this.view()
    const players = [...view.players].sort((a, b) => a.id - b.id)
    const key = players.map(player => `${player.id}:${player.name}`).join('|') + `|${view.peers}`
    if (key === this.key) return
    this.key = key
    const clean = (text: string) => text.replace(/[<>&"]/g, '')
    // Guests who joined but have not said their name yet still count.
    const waiting = view.role === 'host' ? Math.max(0, view.peers - (players.length - 1)) : 0
    list.innerHTML = `<strong>Players ${players.length + waiting} of 4</strong><ul>${players.map(player =>
      `<li style="--tag: ${PLAYER_CSS[player.id] ?? PLAYER_CSS[0]}">${clean(player.name)}${player.id === 0 ? ' (host)' : ''}${player.me ? ' · you' : ''}</li>`).join('')}${
      Array.from({ length: waiting }, () => '<li class="joining">Joining…</li>').join('')}</ul>`
  }

  /** A guest's lobby once the host has started: Jump in calls for the click the page needs. */
  started(on = true) { this.panel.classList.toggle('started', on) }

  dispose() { this.panel.remove() }
}
