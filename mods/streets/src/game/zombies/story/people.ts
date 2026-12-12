import * as THREE from 'three'
import { PartnerAvatar, type PlayerState } from '../coop'
import { BODIES, FACES, FIRST_TONE, HATS, LEGS, LEG_STYLES, SHOES, TOPS, TOP_STYLES } from '../cosmetics/character'
import type { NavGraph } from '../navgraph'
import { poseArms, type ArmPose } from './goons'
import { RAID_FROM, TRADE_SPOTS } from './trade-rules'

/**
 * The people of the estate (ThaStreetsOfLondon, our own): ordinary people who walk from one corner to another,
 * stand about for a bit, and get out of the way when there is trouble. They are there to be looked at: nothing
 * here is solid, nobody can be hurt, and each screen walks its own (they are not sent between players).
 */
export function dice(seed: number) {
  let s = seed >>> 0 || 1
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
}
/** Somebody's clothes, from their number: no two alike, and none of them in the other side's orange. */
export function lookOf(seed: number) {
  const roll = dice(seed * 2654435761 + 97), id = (list: readonly { id: string }[], name: string) => Math.max(0, list.findIndex(choice => choice.id === name))
  const one = <T,>(list: readonly T[]) => list[Math.floor(roll() * list.length) % list.length]
  const top = one(['white', 'black', 'red', 'blue', 'green', 'navy', 'grey', 'charcoal', 'cream', 'burgundy', 'olive', 'sky', 'teal', 'brown']), cut = one(['tee', 'long', 'hoodie', 'hoodie', 'puffer', 'puffer', 'tracksuit', 'jacket'])
  const legs = one(['denim', 'black', 'grey', 'khaki', 'navy', 'black']), hat = roll() < 0.45 ? one(['cap', 'beanie', 'beanie', 'hood', 'bucket-hat', 'headphones']) : 'none'
  return [FIRST_TONE + Math.floor(roll() * (BODIES.length - FIRST_TONE)), id(TOPS, top), id(LEGS, legs), id(HATS, hat), roll() < 0.08 ? id(FACES, 'beard') : 0, 0, id(SHOES, one(['white', 'black', 'white', 'red', 'brown'])), 0,
    id(TOP_STYLES, cut), cut === 'tracksuit' || roll() < 0.3 ? id(LEG_STYLES, 'tracksuit') : 0, 0].join('.')
}
export const DOWN: ArmPose = { L: [[0.06, -1, -0.1], [0.12, -1, -0.06]], R: [[0.06, -1, 0.1], [0.12, -1, 0.06]] }
export const PHONE: ArmPose = { L: [[0.06, -1, -0.1], [0.12, -1, -0.06]], R: [[0.35, -0.75, 0.1], [0.5, 0.75, -0.25]] }
/** Arms swinging at a walk (or pumping at a run): `swing` runs from -1 to 1 with the stride. */
export function strideArms(swing: number, running: boolean): ArmPose {
  const far = running ? 0.75 : 0.34, bend = running ? 0.9 : 0.12
  return { L: [[0.06 + swing * far, -1, -0.1], [0.12 + swing * far + bend, running ? -0.35 : -1, -0.06]], R: [[0.06 - swing * far, -1, 0.1], [0.12 - swing * far + bend, running ? -0.35 : -1, 0.06]] }
}

export const PEOPLE = { count: 11, walk: 1.25, run: 3.7, wait: [3, 11] as const, scare: 15, calm: 7, reach: 330 } as const
/** Where they go between: the corners people stand on, and the ways into the estate (metres from its middle). */
export const CORNERS: readonly (readonly [number, number])[] = [...TRADE_SPOTS, ...RAID_FROM]

type Walker = { avatar: PartnerAvatar; state: PlayerState; at: THREE.Vector3; node: number; next: number; goal: number; wait: number; stride: number; scared: number; phone: boolean; seed: number }
export type PeopleHost = { graph(): NavGraph | null; origin: { x: number; z: number }; random(): number }

export class Civilians {
  active = false
  readonly walkers: Walker[] = []
  private graph: NavGraph | null = null
  private corners: number[] = []
  private fields = new Map<number, Int32Array>()
  private point = new THREE.Vector3()
  private step = new THREE.Vector3()

  constructor(private scene: THREE.Scene, private host: PeopleHost) {}

  begin() { this.active = true }
  end() {
    this.active = false
    for (const walker of this.walkers) walker.avatar.dispose()
    this.walkers.length = 0
  }

  /** The way to one corner from everywhere near: each spot's next spot. Flat ground only: nobody climbs or vaults. */
  private field(corner: number) {
    let field = this.fields.get(corner)
    if (field) return field
    const graph = this.graph!, origin = this.host.origin
    field = new Int32Array(graph.size).fill(-1)
    const queue = [corner], around: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3()
    field[corner] = corner
    for (let head = 0; head < queue.length; head++) {
      const here = queue[head]
      graph.point(here, a)
      around.length = 0
      for (const next of graph.neighbours(here, around)) {
        if (field[next] >= 0) continue
        graph.point(next, b)
        if (Math.abs(b.y - a.y) > 0.45 || Math.hypot(b.x - a.x, b.z - a.z) > graph.cell * 1.6 || Math.hypot(b.x - origin.x, b.z - origin.z) > PEOPLE.reach) continue
        field[next] = here
        queue.push(next)
      }
    }
    this.fields.set(corner, field)
    return field
  }

  private start() {
    const graph = this.graph = this.host.graph()
    if (!graph) return false
    const origin = this.host.origin
    this.corners = CORNERS.map(([x, z]) => graph.nearest(new THREE.Vector3(origin.x + x, 0.2, origin.z + z), 3, 3)).filter(node => node >= 0)
    if (this.corners.length < 3) return false
    for (let i = 0; i < PEOPLE.count; i++) {
      const node = this.corners[(i * 5 + 1) % this.corners.length], at = graph.point(node).clone(), seed = 4000 + i * 37
      const state: PlayerState = { id: 1, p: [at.x, at.y, at.z], yaw: this.host.random() * Math.PI * 2, pitch: 0, w: null, mv: 0, dn: 0, pts: 0, kills: 0, name: '', ch: lookOf(seed) }
      const avatar = new PartnerAvatar(this.scene, 0x8a8f98)
      void avatar.load().catch(() => {})
      this.walkers.push({ avatar, state, at, node, next: node, goal: node, wait: this.host.random() * 4, stride: this.host.random() * 6, scared: 0, phone: i % 3 === 1, seed })
    }
    return true
  }

  /** A new corner to walk to: any but this one; in a fright, the one furthest from the trouble. */
  private choose(walker: Walker, from: THREE.Vector3 | null) {
    const graph = this.graph!, options = this.corners.filter(corner => corner !== walker.goal && this.field(corner)[walker.node] >= 0)
    if (!options.length) return
    walker.goal = from ? options.reduce((best, corner) => graph.point(corner, this.point).distanceToSquared(from) > graph.point(best, this.step).distanceToSquared(from) ? corner : best)
      : options[Math.floor(this.host.random() * options.length) % options.length]
    walker.next = this.field(walker.goal)[walker.node]
  }

  /** Every frame: `trouble` is where the people with blades out for someone are; `hidden` while a cutscene runs. */
  update(dt: number, trouble: readonly THREE.Vector3[], hidden: boolean) {
    if (!this.active) return
    if (!this.walkers.length && !this.start()) return
    const graph = this.graph!
    for (const walker of this.walkers) {
      const near = trouble.reduce<THREE.Vector3 | null>((best, at) => at.distanceToSquared(walker.at) < PEOPLE.scare ** 2 && (!best || at.distanceToSquared(walker.at) < best.distanceToSquared(walker.at)) ? at : best, null)
      if (near) { if (walker.scared <= 0 || walker.node === walker.goal) this.choose(walker, near); walker.scared = PEOPLE.calm; walker.wait = 0 }
      else if (walker.scared > 0) walker.scared -= dt
      const running = walker.scared > 0
      let moving = false
      if (walker.node === walker.goal || walker.next < 0) {
        // Standing about: then somewhere else.
        if (!running && (walker.wait -= dt) <= 0) { this.choose(walker, null); walker.wait = PEOPLE.wait[0] + this.host.random() * (PEOPLE.wait[1] - PEOPLE.wait[0]) }
      } else {
        graph.point(walker.next, this.point)
        this.step.subVectors(this.point, walker.at)
        const left = Math.hypot(this.step.x, this.step.z), go = (running ? PEOPLE.run : PEOPLE.walk) * dt
        if (left <= go) { walker.at.copy(this.point); walker.node = walker.next; walker.next = walker.node === walker.goal ? walker.node : this.field(walker.goal)[walker.node] }
        else { walker.at.x += this.step.x / left * go; walker.at.z += this.step.z / left * go; walker.at.y += this.step.y * Math.min(1, go / left) }
        if (left > 0.01) walker.state.yaw = Math.atan2(this.step.x, this.step.z) + Math.PI
        walker.stride += dt * (running ? 11 : 6.2)
        moving = true
      }
      walker.state.p = [walker.at.x, walker.at.y, walker.at.z]
      walker.state.mv = moving ? 1 : 0
      walker.state.sp = moving && running ? 1 : undefined
      walker.avatar.update(dt, hidden ? null : walker.state)
      const actor = walker.avatar.actor
      if (!actor || hidden) continue
      actor.gun.visible = false
      actor.root.updateMatrixWorld(true)
      poseArms(actor.rig.bones as Record<string, THREE.Object3D>, walker.state.yaw + Math.PI, moving ? strideArms(Math.sin(walker.stride), running) : walker.phone ? PHONE : DOWN, moving ? 0 : Math.sin(walker.stride * 0.2 + walker.seed) * 0.03)
    }
  }

  dispose() { this.end() }
}
