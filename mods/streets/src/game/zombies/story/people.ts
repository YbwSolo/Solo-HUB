import * as THREE from 'three'
import { PartnerAvatar, type PlayerState } from '../coop'
import { BACKS, BODIES, FACES, FIRST_TONE, HATS, LEGS, LEG_STYLES, NECKS, SHOES, TOPS, TOP_STYLES } from '../cosmetics/character'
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
  const top = one(['white', 'black', 'red', 'blue', 'green', 'navy', 'grey', 'charcoal', 'cream', 'burgundy', 'olive', 'sky', 'teal', 'brown']), cut = one(['tee', 'long', 'hoodie', 'hoodie', 'puffer', 'puffer', 'tracksuit', 'jacket', 'gilet', 'bomber', 'windbreaker', 'football'])
  const legs = one(['denim', 'black', 'grey', 'khaki', 'navy', 'black']), hat = roll() < 0.45 ? one(['cap', 'beanie', 'beanie', 'hood', 'bucket-hat', 'headphones']) : 'none'
  const legCut = cut === 'tracksuit' ? 'tracksuit' : one(['trousers', 'trousers', 'tracksuit', 'cargos', 'joggers'])
  return [FIRST_TONE + Math.floor(roll() * (BODIES.length - FIRST_TONE)), id(TOPS, top), id(LEGS, legs), id(HATS, hat), roll() < 0.08 ? id(FACES, 'beard') : 0, roll() < 0.25 ? id(BACKS, 'crossbody') : 0,
    id(SHOES, one(['white', 'black', 'white', 'red', 'brown'])), 0, id(TOP_STYLES, cut), id(LEG_STYLES, legCut), roll() < 0.2 ? id(NECKS, one(['chain', 'silver'])) : 0].join('.')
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

/**
 * The way to one spot from everywhere within `reach` of the estate's middle: each spot's next spot towards it
 * (-1 where there is no way). Flat ground only: nobody here climbs or vaults.
 */
export function wayTo(graph: NavGraph, to: number, origin: { x: number; z: number }, reach: number) {
  const field = new Int32Array(graph.size).fill(-1)
  const queue = [to], around: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3()
  field[to] = to
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head]
    graph.point(here, a)
    around.length = 0
    for (const next of graph.neighbours(here, around)) {
      if (field[next] >= 0) continue
      graph.point(next, b)
      if (Math.abs(b.y - a.y) > 0.45 || Math.hypot(b.x - a.x, b.z - a.z) > graph.cell * 1.6 || Math.hypot(b.x - origin.x, b.z - origin.z) > reach) continue
      field[next] = here
      queue.push(next)
    }
  }
  return field
}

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

  /** The way to one corner from everywhere near (kept: the corners do not move). */
  private field(corner: number) {
    let field = this.fields.get(corner)
    if (!field) { field = wayTo(this.graph!, corner, this.host.origin, PEOPLE.reach); this.fields.set(corner, field) }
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

/**
 * The police (The Roads): a couple of officers on foot who come when the crew's heat is high. They carry nothing
 * and hurt nobody: they run at whoever is nearest, and a player they reach is nicked (trade-rules.ts `nick`).
 * A moped outruns them; so do they give up when nobody has been near them for a while. The host walks them and
 * tells the guests where they are.
 */
export const COPS = { speed: 5.4, reach: 1.5, near: 28, patience: 12, most: 75, rethink: 0.6, from: [22, 75] as const } as const
type Cop = { avatar: PartnerAvatar; state: PlayerState; at: THREE.Vector3; node: number; stride: number }
export type Suspect = { id: number; feet: THREE.Vector3; /** Riding, and moving: not to be caught on foot. */ fast: boolean }
const copLook = (i: number) => {
  const id = (list: readonly { id: string }[], name: string) => Math.max(0, list.findIndex(choice => choice.id === name))
  return [FIRST_TONE + (i * 2 + 1) % (BODIES.length - FIRST_TONE), id(TOPS, 'yellow'), id(LEGS, 'black'), id(HATS, 'cap'), 0, 0, id(SHOES, 'black'), 0, id(TOP_STYLES, 'two-tone'), 0, 0].join('.')
}

export class Officers {
  readonly cops: Cop[] = []
  private field: Int32Array | null = null
  private aim = -1
  private think = 0
  private lost = 0
  /** They have been close enough to somebody to be said to have found them: only then can they lose them. */
  private found = false
  private clock = 0
  private point = new THREE.Vector3()
  private step = new THREE.Vector3()

  constructor(private scene: THREE.Scene, private host: PeopleHost) {}

  get out() { return this.cops.length > 0 }

  private add(at: THREE.Vector3, node: number, i: number) {
    const state: PlayerState = { id: 1, p: [at.x, at.y, at.z], yaw: 0, pitch: 0, w: null, mv: 0, dn: 0, pts: 0, kills: 0, name: '', ch: copLook(i) }
    const avatar = new PartnerAvatar(this.scene, 0xe8c12a)
    void avatar.load().catch(() => {})
    this.cops.push({ avatar, state, at: at.clone(), node, stride: i })
  }

  /** On the host: `count` of them set out for `to` from a corner a fair way off. False when there is nowhere to come from. */
  send(count: number, to: THREE.Vector3) {
    const graph = this.host.graph()
    if (!graph || this.out) return false
    const origin = this.host.origin
    const corners = CORNERS.map(([x, z]) => graph.nearest(new THREE.Vector3(origin.x + x, 0.2, origin.z + z), 3, 3)).filter(node => node >= 0)
    const far = (node: number) => graph.point(node, this.point).distanceTo(to)
    const fair = corners.filter(node => far(node) >= COPS.from[0] && far(node) <= COPS.from[1]).sort((a, b) => far(a) - far(b))
    const start = fair[0] ?? corners.sort((a, b) => far(b) - far(a))[0]
    if (start === undefined) return false
    const around = graph.neighbours(start, []).filter(node => Math.abs(graph.point(node, this.step).y - graph.point(start, this.point).y) < 0.3)
    for (let i = 0; i < count; i++) { const node = i === 0 ? start : around[(i - 1) % Math.max(1, around.length)] ?? start; this.add(graph.point(node).clone(), node, i) }
    this.field = null; this.aim = -1; this.think = 0; this.lost = 0; this.clock = 0; this.found = false
    return true
  }

  /** On the host, every frame they are out: after the nearest of `suspects`. Says who was reached, or that they have given up. */
  chase(dt: number, suspects: readonly Suspect[]): { caught: number | null; gaveUp: boolean } {
    const graph = this.host.graph()
    if (!graph || !this.out) return { caught: null, gaveUp: false }
    this.clock += dt
    if (!suspects.length) return { caught: null, gaveUp: this.clock > 4 }
    const lead = this.cops[0].at
    const target = suspects.reduce((best, s) => s.feet.distanceToSquared(lead) < best.feet.distanceToSquared(lead) ? s : best)
    if ((this.think -= dt) <= 0) {
      this.think = COPS.rethink
      // Somebody up on a crate or a walkway is made for by the ground under them: officers do not climb.
      let aim = graph.nearest(target.feet, 3, 3)
      if (aim >= graph.cells) aim = graph.raised[aim - graph.cells]?.cell ?? -1
      if (aim >= 0 && !graph.walkable(aim)) aim = -1
      if (aim >= 0 && aim !== this.aim) { this.aim = aim; this.field = wayTo(graph, aim, this.host.origin, PEOPLE.reach) }
    }
    let nearest = Infinity
    for (const cop of this.cops) {
      const next = this.field ? this.field[cop.node] : -1
      let moving = false
      const gap = Math.hypot(target.feet.x - cop.at.x, target.feet.z - cop.at.z)
      nearest = Math.min(nearest, gap)
      if (gap <= COPS.reach && Math.abs(target.feet.y - cop.at.y) < 1.6 && !target.fast) return { caught: target.id, gaveUp: false }
      // The last few metres straight at them; before that, along the way there.
      if (gap < graph.cell * 1.5 && Math.abs(target.feet.y - cop.at.y) < 0.6) this.point.copy(target.feet)
      else if (next >= 0 && next !== cop.node) graph.point(next, this.point)
      else this.point.copy(cop.at)
      this.step.subVectors(this.point, cop.at)
      const left = Math.hypot(this.step.x, this.step.z), go = COPS.speed * dt
      if (left > 0.05) {
        if (left <= go) { cop.at.copy(this.point); if (next >= 0 && this.point.distanceToSquared(graph.point(next)) < 0.01) cop.node = next }
        else { cop.at.x += this.step.x / left * go; cop.at.z += this.step.z / left * go; cop.at.y += this.step.y * Math.min(1, go / left) }
        cop.state.yaw = Math.atan2(this.step.x, this.step.z) + Math.PI
        moving = true
      }
      cop.state.p = [cop.at.x, cop.at.y, cop.at.z]
      cop.state.mv = moving ? 1 : 0
      cop.state.sp = moving ? 1 : undefined
    }
    if (nearest <= COPS.near) this.found = true
    this.lost = this.found && nearest > COPS.near ? this.lost + dt : 0
    return { caught: null, gaveUp: this.lost > COPS.patience || this.clock > COPS.most }
  }

  /** What the guests are told. */
  wire() { return this.cops.map(cop => [Math.round(cop.at.x * 100) / 100, Math.round(cop.at.y * 100) / 100, Math.round(cop.at.z * 100) / 100, Math.round(cop.state.yaw * 100) / 100, cop.state.mv]) }

  /** On a guest: the host's word for where they are (none: they are gone). */
  follow(cops: readonly number[][] | undefined) {
    const list = Array.isArray(cops) ? cops.filter(cop => Array.isArray(cop) && cop.length >= 5 && cop.every(value => Number.isFinite(value))).slice(0, 4) : []
    while (this.cops.length > list.length) this.cops.pop()!.avatar.dispose()
    list.forEach(([x, y, z, yaw, mv], i) => {
      if (!this.cops[i]) this.add(new THREE.Vector3(x, y, z), -1, i)
      const cop = this.cops[i]
      cop.at.set(x, y, z); cop.state.p = [x, y, z]; cop.state.yaw = yaw; cop.state.mv = mv ? 1 : 0; cop.state.sp = mv ? 1 : undefined
    })
  }

  /** Every frame, everywhere: the officers drawn where they stand. */
  draw(dt: number, hidden: boolean) {
    for (const cop of this.cops) {
      cop.stride += dt * 11
      cop.avatar.update(dt, hidden ? null : cop.state)
      const actor = cop.avatar.actor
      if (!actor || hidden) continue
      actor.gun.visible = false
      actor.root.updateMatrixWorld(true)
      poseArms(actor.rig.bones as Record<string, THREE.Object3D>, cop.state.yaw + Math.PI, cop.state.mv ? strideArms(Math.sin(cop.stride), true) : DOWN, 0)
    }
  }

  clear() {
    for (const cop of this.cops) cop.avatar.dispose()
    this.cops.length = 0
    this.field = null
  }
}
