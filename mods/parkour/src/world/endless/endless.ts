import * as THREE from 'three'
import { WorldBuilder } from '../builder'
import { CollisionWorld } from '../collision'
import { Sharks } from '../setpieces'
import { Chunks } from '../space'
import { Decor, type Prop } from './decor'
import { SECTIONS, type Beat, type BasinSpec, type LinePoint, type SectionKind, type Socket, type Spark, type Theme } from './neo'
export type { Theme, Spark }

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
  kind: SectionKind; d: number; from: Socket; to: Socket; beats: Beat[]; line: LinePoint[]; sparks: Spark[]; theme: Theme
  /** The district this section is in (a beacon stands in the garden that starts each one). */
  district: number
  /** The 3D models in it. */
  props: Prop[]
  /** Beacons standing in it (gardens: the start of a district). */
  beacons: Socket[]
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
  /** The districts' looks, in an order of the seed's own; the current one. */
  private themes: Theme[]
  district = 0
  /** Built sections are reported here (to draw them) and so are dropped ones (to stop drawing them). */
  onAdd: (section: Section) => void = () => {}
  onRemove: (section: Section) => void = () => {}

  constructor(readonly seed: number) {
    this.rng = rngFor(seed)
    const order: Theme[] = ['glass', 'yard']
    if (this.rng() < 0.5) order.reverse()
    this.themes = ['neo', ...order]
    this.build('start')
  }

  /** Metres from the start to a point on the way. */
  metres(z: number) { return Math.max(0, 12 - z) }

  private choose(): SectionKind {
    const m = this.metres(this.next.z), d = difficulty(m), y = this.next.y
    if (m > this.nextCrane) { this.nextCrane += 1700 + this.rng() * 600; return 'crane' }
    if (m > this.nextSharks) { this.nextSharks += 1700 + this.rng() * 600; return 'sharks' }
    if (m - this.lastGarden > 650 + this.rng() * 250) { this.lastGarden = m; return 'garden' }
    // Each district leans its own way: the glass towers to surfing and wall-runs, the yards to climbing.
    const t = this.theme, lean = (neo: number, glass: number, yard: number) => t === 'neo' ? neo : t === 'glass' ? glass : yard
    const low = y < -6, high = y > 30
    const weights: [SectionKind, number][] = [
      ['run', lean(1.4, 0.8, 1.6)], ['gap', lean(2.6, 2, 2.6)], ['wall', m < 60 ? 0 : lean(3.4, 4, 2.6) + d * 1.6], ['bridge', lean(1, 2, 0.6)],
      ['drops', y > 2 && !low ? 1.1 : 0], ['climb', !high && m > 80 && d < 0.3 ? (low ? 2.6 : 0.8) : 0],
      ['terraces', !high && m > 150 ? lean(1.5, 0.8, 2.6) * (low ? 2 : 1) : 0],
      ['surf', !low && m > 250 ? lean(1, 2.2, 0.6) * (high ? 2 : 1) : 0],
      ['slideRoof', !low && m > 100 ? lean(0.9, 1.4, 0.6) : 0],
    ]
    const options = weights.filter(([kind, w]) => w > 0 && !(kind === this.last && kind !== 'gap'))
    const total = options.reduce((sum, [, w]) => sum + w, 0)
    let pick = this.rng() * total
    for (const [kind, w] of options) if ((pick -= w) <= 0) return kind
    return 'gap'
  }

  get theme() { return this.themes[this.district % this.themes.length] }

  private build(kind: SectionKind) {
    // A garden opens the next district: the city changes its look from here on.
    if (kind === 'garden') this.district++
    const b = new WorldBuilder(), decor = new Decor(), beats: Beat[] = [], basins: BasinSpec[] = []
    const from = { ...this.next }, d = difficulty(this.metres(from.z))
    const bias = from.y < -4 ? 1 : from.y > 24 ? -1 : 0
    const line: LinePoint[] = [], sparks: Spark[] = [], beacons: Socket[] = [], theme = this.theme
    const to = SECTIONS[kind]({ b, decor, beats, rng: this.rng, d, sharks: basins, bias, theme, line, sparks, beacons }, from)
    const geometry = b.finish(), world = new CollisionWorld(geometry)
    const looks = decor.finish()
    const group = new THREE.Group()
    const sharks = basins.map(basin => new Sharks(group, basin))
    // The sharks' own meshes ride on in the decor map as one group.
    const section: Section = { kind, d, from, to, beats, line, sparks, theme, district: this.district, props: decor.props, beacons, geometry, decor: looks, world, sharks }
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
