/** Everything you have done in the game, added up and kept on this computer: for the Records page. */
export type Totals = {
  runs: number; finished: number; seconds: number; metres: number; top: number; wallMetres: number
  diamonds: number; takedowns: number; swings: number; doubleJumps: number; rifts: number; falls: number; rushes: number
  /** Races finished first, with someone to beat. */
  wins: number
}
const KEY = 'runaway-stats'
const ZERO: Totals = { runs: 0, finished: 0, seconds: 0, metres: 0, top: 0, wallMetres: 0, diamonds: 0, takedowns: 0, swings: 0, doubleJumps: 0, rifts: 0, falls: 0, rushes: 0, wins: 0 }

export class Stats {
  readonly t: Totals
  private dirty = false
  private kept = 0
  /** In the editor nothing done counts: nothing is added up and nothing is kept. */
  frozen = false
  constructor() { try { this.t = { ...ZERO, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { this.t = { ...ZERO } } }
  add(what: keyof Totals, by = 1) { if (this.frozen) return; this.t[what] += by; this.dirty = true }
  /** While you are playing: the time, the ground covered, the fastest you have been. */
  frame(dt: number, speed: number, onWall: boolean) {
    if (this.frozen) return
    this.t.seconds += dt; this.t.metres += speed * dt
    if (onWall) this.t.wallMetres += speed * dt
    if (speed > this.t.top && speed < 80) this.t.top = speed
    this.dirty = true
    if ((this.kept += dt) > 10) this.save()
  }
  save() { if (!this.dirty) return; this.dirty = false; this.kept = 0; try { localStorage.setItem(KEY, JSON.stringify(this.t)) } catch { /* not kept */ } }
  /** For the page: a label and a value each. */
  cells(): [string, string][] {
    const t = this.t, h = Math.floor(t.seconds / 3600), m = Math.floor(t.seconds / 60) % 60
    return [
      ['Time played', h ? `${h} h ${m} min` : `${m} min`], ['Distance', t.metres >= 1000 ? `${(t.metres / 1000).toFixed(1)} km` : `${Math.round(t.metres)} m`], ['Top speed', `${t.top.toFixed(1)} m/s`],
      ['Runs started', String(t.runs)], ['Runs finished', String(t.finished)], ['Rifts crossed', String(t.rifts)],
      ['Diamonds', String(t.diamonds)], ['Takedowns', String(t.takedowns)], ['Swings', String(t.swings)],
      ['On walls', `${Math.round(t.wallMetres)} m`], ['Double jumps', String(t.doubleJumps)], ['Falls', String(t.falls)],
    ]
  }
}
