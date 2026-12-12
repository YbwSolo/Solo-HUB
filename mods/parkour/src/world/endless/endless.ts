import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { CollisionWorld } from '../collision'
import { Sharks } from '../setpieces'
import { Chunks } from '../space'
import { Decor } from './decor'
import { SECTIONS, type Beat, type BasinSpec, type SectionKind, type Socket } from './neo'

/** A seeded random number generator: the same seed, the same world, for everyone in a session. */
export function rngFor(seed: number) {
  let s = seed >>> 0 || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/**
 * How hard the run is `metres` in: easy for a good while (nothing a jog cannot do), then slowly harder, with
 * gentle swells and lulls so it never just grinds up. 0 to 1.
 */
export function difficulty(metres: number) {
  const t = Math.max(0, Math.min(1, (metres - 600) / 4400))
  const ramp = t * t * (3 - 2 * t)
  return Math.max(0, Math.min(1, ramp * (0.86 + 0.14 * Math.sin(metres / 380))))
}

export type Section = {
  kind: SectionKind; d: number; from: Socket; to: Socket; beats: Beat[]
  geometry: THREE.BufferGeometry; decor: Map<string, THREE.BufferGeometry>; world: CollisionWorld; sharks: Sharks[]
}

/** How far ahead the world is built, and how far behind it is kept. */
export const AHEAD = 520, BEHIND = 180

/**
 * The endless world: sections chained end to end along -z, built ahead of the players and dropped behind them.
 * What comes next depends on the seed, how far in it is (difficulty), and what came before (variety; a garden
 * to rest in every so often; the crane and the harbour now and then).
 */
export class Endless {
  readonly chunks = new Chunks()
  readonly sections: Section[] = []
  private rng: () => number
  private next: Socket = { x: 0, y: 0, z: 12 }
  private last: SectionKind | null = null
  private lastGarden = 0
  private nextCrane = 750
  private nextSharks = 1500
  /** Built sections are reported here (to draw them) and so are dropped ones (to stop drawing them). */
  onAdd: (section: Section) => void = () => {}
  onRemove: (section: Section) => void = () => {}

  constructor(readonly seed: number) {
    this.rng = rngFor(seed)
    this.build('start')
  }

  /** Metres from the start to a point on the way. */
  metres(z: number) { return Math.max(0, 12 - z) }

  private choose(): SectionKind {
    const m = this.metres(this.next.z), d = difficulty(m), y = this.next.y
    if (m > this.nextCrane) { this.nextCrane += 1700 + this.rng() * 600; return 'crane' }
    if (m > this.nextSharks) { this.nextSharks += 1700 + this.rng() * 600; return 'sharks' }
    if (m - this.lastGarden > 650 + this.rng() * 250) { this.lastGarden = m; return 'garden' }
    const weights: [SectionKind, number][] = [
      ['run', 2.2], ['gap', 3.2], ['wall', m < 120 ? 0 : 1.4 + d * 1.6], ['bridge', 1.2],
      ['drops', y > 2 ? 1.3 : 0], ['climb', y < 14 && m > 80 ? (y < -3 ? 2.6 : 1.1) : 0],
    ]
    const options = weights.filter(([kind, w]) => w > 0 && !(kind === this.last && kind !== 'gap'))
    const total = options.reduce((sum, [, w]) => sum + w, 0)
    let pick = this.rng() * total
    for (const [kind, w] of options) if ((pick -= w) <= 0) return kind
    return 'gap'
  }

  private build(kind: SectionKind) {
    const b = new WorldBuilder(), decor = new Decor(), beats: Beat[] = [], basins: BasinSpec[] = []
    const from = { ...this.next }, d = difficulty(this.metres(from.z))
    const bias = from.y < -3 ? 1 : from.y > 12 ? -1 : 0
    const to = SECTIONS[kind]({ b, decor, beats, rng: this.rng, d, sharks: basins, bias }, from)
    const geometry = b.finish(), world = new CollisionWorld(geometry)
    const looks = decor.finish()
    const group = new THREE.Group()
    const sharks = basins.map(basin => new Sharks(group, basin))
    // The sharks' own meshes ride on in the decor map as one group.
    const section: Section = { kind, d, from, to, beats, geometry, decor: looks, world, sharks }
    ;(section as Section & { sharkGroup?: THREE.Group }).sharkGroup = group
    this.sections.push(section)
    this.chunks.add(world)
    this.next = to
    this.last = kind
    this.onAdd(section)
    return section
  }

  /** Build ahead of `z` (the front-most player) and drop what is far behind `z` (the hindmost). */
  update(front: number, back = front) {
    while (this.next.z > front - AHEAD) this.build(this.choose())
    while (this.sections.length > 1 && this.sections[0].to.z > back + BEHIND) {
      const gone = this.sections.shift()!
      this.chunks.remove(gone.world)
      gone.geometry.dispose()
      for (const g of gone.decor.values()) g.dispose()
      this.onRemove(gone)
    }
  }

  /** The section a point is in. */
  at(z: number) { return this.sections.find(s => z <= s.from.z + 0.01 && z > s.to.z) ?? null }
}
