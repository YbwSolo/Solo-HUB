import type { Theme } from '../world/endless/endless'

/**
 * What a run is for. The city goes on for ever; along it, at the start of every district, stands a beacon.
 * Light it by running through it: that banks the stretch, with its time against your best for that stretch.
 * On the way, diamonds hang over the lines (rose ones worth three times as much): collect them, and the more
 * flow you are carrying, the more each is worth. Your records are kept on this computer.
 */

export const DISTRICT_NAMES: Record<Theme, string> = { neo: 'The Monoliths', glass: 'Glass Heights', yard: 'Rustyards' }

export type Records = { furthest: number; topSpeed: number; sparks: number; beacons: number; bestGlow: number; splits: number[] }
const KEY = 'parkour-records'

function loadRecords(): Records {
  const empty: Records = { furthest: 0, topSpeed: 0, sparks: 0, beacons: 0, bestGlow: 0, splits: [] }
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return empty }
}

export type RunEvent =
  | { type: 'spark'; worth: number }
  | { type: 'beacon'; index: number; district: Theme; split: number; best: number | null }

export class Run {
  readonly records = loadRecords()
  /** This run: how far, sparks, glow (the score), beacons lit, when the current stretch started. */
  furthest = 0
  sparks = 0
  glow = 0
  beacons = 0
  private stretchFrom = 0
  private clock = 0
  private saveWait = 0

  tick(dt: number) {
    this.clock += dt
    if ((this.saveWait -= dt) <= 0) { this.saveWait = 5; this.save() }
  }

  /** A spark collected, with this much flow (0 to 1): worth more the more flow. */
  spark(flow: number, rare = false): RunEvent {
    const worth = Math.round(10 * (rare ? 3 : 1) * (1 + flow * 2))
    this.sparks++; this.glow += worth
    this.records.sparks++
    return { type: 'spark', worth }
  }

  /** The beacon at the start of district `index` (1 is the first after the start), lit. */
  beacon(index: number, district: Theme): RunEvent {
    const split = this.clock - this.stretchFrom
    const best = this.records.splits[index] ?? null
    if (best === null || split < best) this.records.splits[index] = split
    this.stretchFrom = this.clock
    this.beacons++; this.records.beacons++
    this.glow += 100
    return { type: 'beacon', index, district, split, best }
  }

  distance(metres: number, speed: number) {
    this.furthest = Math.max(this.furthest, metres)
    this.records.furthest = Math.max(this.records.furthest, this.furthest)
    this.records.topSpeed = Math.max(this.records.topSpeed, speed)
  }

  save() {
    this.records.bestGlow = Math.max(this.records.bestGlow, this.glow)
    try { localStorage.setItem(KEY, JSON.stringify(this.records)) } catch { /* not kept */ }
  }
}

export const formatTime = (s: number, tenths = false) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}${tenths ? `.${Math.floor((s % 1) * 10)}` : ''}`
