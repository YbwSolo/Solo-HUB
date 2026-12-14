/**
 * A race: up to four players in one room on the hub's co-op relay, all started together on one clock, each
 * seeing the others as runners of light. Nobody touches anybody: it is the same run, side by side.
 *
 * The relay (the hub gives its address in `window.__SOLO_COOP_URL`) is a star: the first one in is the host,
 * what a guest says goes to the host, what the host says goes to every guest (or to one, `to`; or to all but
 * one, `skip`). So the host passes everyone's place on to everyone else. Nothing is trusted or checked: it is a
 * race among friends. The time a racer finishes in is by the wall clock from GO, so a pause costs you.
 *
 * Never send a message of type "lobby": the relay reads that as Dead Ink's public games list.
 */
export type Racer = { id: number; name: string; look: RunnerLook; place: number; x: number; y: number; z: number; g: number; /** What it is doing (look/ghost ACTS). */ a: number; heard: number; time: number | null; /** The pictures of what it has made, by piece (look/art.ts), and a count that goes up when they change. */ art: Art; artV: number }
export type RacePhase = 'off' | 'joining' | 'room' | 'count' | 'racing' | 'done'
/** What is raced: the whole run, or one place. */
export type RaceRules = { whole: boolean; place: number }
import { DEFAULT_LOOK, cleanLook, type RunnerLook } from '../look/runner'
import { ART_COUNT, cleanArt, type Art } from '../look/art'

type Message = { t: string; from?: number; [key: string]: unknown }

export const RACER_COLOURS = [0x8fe6ff, 0xff5c7a, 0xffd36a, 0x8dff9a]
const COUNT = 5000

export class Race {
  phase: RacePhase = 'off'
  host = false
  id = 0
  code = ''
  /** Why it stopped, to show once. */
  note = ''
  rules: RaceRules = { whole: false, place: 0 }
  /** Everyone in the room, you included. */
  racers = new Map<number, Racer>()
  /** When this race starts (or started), by `performance.now()`. */
  goAt = 0
  /** Where you are, kept up to date by the game; it is sent on about twelve times a second. */
  me = { place: 0, x: 0, y: 0, z: 0, g: 0, a: 0 }
  onChange: () => void = () => {}
  /** A race begins: go to the start and wait for GO. */
  onGo: (rules: RaceRules, goAt: number) => void = () => {}
  private ws: WebSocket | null = null
  private greeted = new Set<number>()
  private timer = 0

  constructor(private name: () => string, private version: string, private look: () => RunnerLook = () => DEFAULT_LOOK) {}
  /** The pictures of what you have made, as they now are (set by the game; see look/art.ts). */
  myArt: () => Art = () => ({})
  private told: Art = {}
  /** Send the room your pictures: only those that have changed since they were last sent ('' takes one away). */
  tellArt() {
    if (!this.on) return
    const now = this.myArt(), keys = new Set([...Object.keys(now), ...Object.keys(this.told)])
    let n = 0
    for (const k of keys) {
      const src = now[k] ?? ''
      if (src === (this.told[k] ?? '') || (src && ++n > ART_COUNT)) continue
      this.told[k] = src
      this.send({ t: 'art', ...(this.host ? { id: 0 } : {}), k, src })
    }
    const mine = this.racers.get(this.id)
    if (mine) mine.art = { ...now }
  }

  /** You changed how you look: the room hears of it. */
  relook() {
    const mine = this.racers.get(this.id)
    if (!mine) return
    mine.look = this.look()
    if (this.host) this.roster(); else this.send({ t: 'hi', name: this.name(), v: this.version, look: mine.look })
    this.tellArt()
  }

  /** The relay's address, if this is the hub. */
  get url() { return (window as unknown as { __SOLO_COOP_URL?: string }).__SOLO_COOP_URL ?? '' }
  get on() { return this.phase !== 'off' && this.phase !== 'joining' }
  /** Racing or about to: the run in hand belongs to the race. */
  get live() { return this.phase === 'count' || this.phase === 'racing' }
  /** The link that brings a friend into this room. */
  get link() { return `index.html?join=${this.code}` }

  open(code = '') {
    if (!this.url || this.ws) return
    this.leave()
    this.phase = 'joining'; this.note = ''
    let ws: WebSocket
    try { ws = new WebSocket(`${this.url}${code ? `${this.url.includes('?') ? '&' : '?'}room=${encodeURIComponent(code.toUpperCase())}` : ''}`) } catch { this.stop('Could not reach the relay.'); return }
    this.ws = ws
    ws.onmessage = e => { if (this.ws !== ws) return; let m: Message; try { m = JSON.parse(String(e.data)) as Message } catch { return } if (m && typeof m === 'object') this.hear(m) }
    ws.onclose = () => { if (this.ws === ws) this.stop(this.phase === 'joining' ? 'Could not reach the relay.' : 'The room closed.') }
    ws.onerror = () => { /* onclose says it */ }
    this.timer = window.setInterval(() => this.tell(), 85)
    this.onChange()
  }

  leave() { this.stop('') }
  private stop(note: string) {
    const ws = this.ws
    this.ws = null
    clearInterval(this.timer)
    if (ws) { ws.onclose = null; try { ws.close() } catch { /* already gone */ } }
    const was = this.phase
    this.phase = 'off'; this.racers.clear(); this.code = ''; this.host = false
    if (note && was !== 'off') this.note = note
    this.onChange()
  }

  private send(m: Record<string, unknown>) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)) }
  private racer(id: number, name = 'Runner'): Racer {
    let r = this.racers.get(id)
    if (!r) this.racers.set(id, r = { id, name, look: DEFAULT_LOOK, place: 0, x: 0, y: 0, z: 0, g: 0, a: 0, heard: 0, time: null, art: {}, artV: 0 })
    return r
  }
  /** The host tells everyone who is here and what is to be raced. */
  private roster() {
    if (this.host) this.send({ t: 'roster', who: [...this.racers.values()].map(r => ({ id: r.id, name: r.name, time: r.time, look: r.look })), whole: this.rules.whole, place: this.rules.place, phase: this.phase, left: Math.max(0, this.goAt - performance.now()) })
    this.onChange()
  }

  private hear(m: Message) {
    const from = Number(m.from ?? -1)
    if (m.t === 'room') {
      this.code = String(m.code ?? ''); this.host = m.you === 'host'; this.id = Number(m.id) || 0
      this.told = {}; this.greeted.clear()
      this.phase = 'room'
      this.racer(this.id, this.name()).look = this.look()
      if (!this.host) this.send({ t: 'hi', name: this.name(), v: this.version, look: this.look() })
      this.tellArt()
      this.onChange()
    } else if (m.t === 'error') {
      this.stop(String(m.reason ?? 'That race could not be joined.'))
    } else if (m.t === 'peer') {
      if (m.joined === false && (m.hostLeft || Number(m.id) === 0) && !this.host) this.stop('The host left the race.')
      else if (m.joined === false && this.host) { this.racers.delete(Number(m.id)); this.roster(); this.settle() }
    } else if (m.t === 'hi' && this.host && from > 0) {
      // Everyone must be on the same version: the places must be the same places.
      if (String(m.v) !== this.version) { this.send({ t: 'no', to: from, reason: `The host is on version ${this.version}. Update and try again.` }); return }
      const r = this.racer(from)
      const fresh = !this.greeted.has(from)
      r.name = String(m.name ?? 'Runner').replace(/[<>&"']/g, '').slice(0, 16) || 'Runner'; r.look = cleanLook(m.look)
      this.roster()
      // Someone new: they are sent the pictures everyone here has made.
      if (fresh) { this.greeted.add(from); for (const o of this.racers.values()) if (o.id !== from) for (const [k, src] of Object.entries(o.art)) if (src) this.send({ t: 'art', id: o.id, k, src, to: from }) }
    } else if (m.t === 'art') {
      // A picture of what someone made on a piece or on their body: checked, kept, and (by the host) passed on.
      const id = this.host ? from : Number(m.id)
      if (!(id >= 0) || id === this.id) return
      const { key, src } = cleanArt(m.k, m.src)
      if (!key) return
      const r = this.racer(id)
      if (src && !(key in r.art) && Object.keys(r.art).length >= ART_COUNT) return
      if ((r.art[key] ?? '') === src) return
      if (src) r.art[key] = src; else delete r.art[key]
      r.artV++
      if (this.host) this.send({ t: 'art', id, k: key, src, skip: id })
      this.onChange()
    } else if (m.t === 'no' && !this.host) {
      this.stop(String(m.reason ?? 'The host turned you away.'))
    } else if (m.t === 'roster' && !this.host) {
      const who = Array.isArray(m.who) ? m.who as { id: number; name: string; time: number | null; look?: unknown }[] : []
      for (const id of [...this.racers.keys()]) if (!who.some(w => w.id === id)) this.racers.delete(id)
      for (const w of who) { const r = this.racer(Number(w.id)); r.name = String(w.name ?? 'Runner').slice(0, 16); r.time = typeof w.time === 'number' ? w.time : null; if (r.id !== this.id) r.look = cleanLook(w.look) }
      this.rules = { whole: m.whole === true, place: Number(m.place) || 0 }
      // Joined while a race is on: wait in the room for the next one.
      if (this.phase === 'room' || m.phase === 'room') this.phase = 'room'
      this.onChange()
    } else if (m.t === 'p') {
      const id = this.host ? from : Number(m.id)
      if (!(id >= 0) || id === this.id) return
      const r = this.racer(id)
      r.place = Number(m.p) || 0; r.x = Number(m.x) || 0; r.y = Number(m.y) || 0; r.z = Number(m.z) || 0; r.g = Number(m.g) || 0; r.a = Math.max(0, Math.min(31, Math.round(Number(m.a)) || 0)); r.heard = performance.now()
      if (this.host) this.send({ t: 'p', id, p: r.place, x: r.x, y: r.y, z: r.z, g: r.g, a: r.a, skip: id })
    } else if (m.t === 'go' && !this.host) {
      this.begin({ whole: m.whole === true, place: Number(m.place) || 0 }, Number(m.in) || COUNT)
    } else if (m.t === 'fin') {
      const id = this.host ? from : Number(m.id), time = Number(m.time)
      if (!(id >= 0) || !(time > 0)) return
      this.racer(id).time = time
      if (this.host) { this.send({ t: 'fin', id, time, skip: id }); this.settle() }
      this.onChange()
    } else if (m.t === 'end' && !this.host) {
      this.phase = 'done'; this.onChange()
    } else if (m.t === 'wait' && !this.host) {
      this.phase = 'room'; for (const r of this.racers.values()) r.time = null
      this.onChange()
    }
  }

  /** The host: what is to be raced. */
  setRules(rules: RaceRules) { if (this.host && this.phase === 'room') { this.rules = rules; this.roster() } }
  /** The host: start it for everyone. */
  start() {
    if (!this.host || this.phase !== 'room') return
    this.send({ t: 'go', whole: this.rules.whole, place: this.rules.place, in: COUNT })
    this.begin(this.rules, COUNT)
  }
  private begin(rules: RaceRules, wait: number) {
    this.rules = rules; this.goAt = performance.now() + wait; this.phase = 'count'
    for (const r of this.racers.values()) { r.time = null; r.g = 0 }
    this.onGo(rules, this.goAt)
    this.onChange()
  }
  /** You are through: your time, by the clock everyone shares. */
  finish() {
    const mine = this.racers.get(this.id)
    if (!mine || mine.time !== null || !this.live) return 0
    mine.time = Math.round(performance.now() - this.goAt) / 1000
    this.send(this.host ? { t: 'fin', id: 0, time: mine.time } : { t: 'fin', time: mine.time })
    if (this.host) this.settle()
    this.onChange()
    return mine.time
  }
  /** The host: when everyone still here is through, it is over. `now` ends it whoever is still out. */
  settle(now = false) {
    if (!this.host || !this.live) return
    if (now || [...this.racers.values()].every(r => r.time !== null)) { this.phase = 'done'; this.send({ t: 'end' }); this.onChange() }
  }
  /** The host: back to the room for another. */
  again() {
    if (!this.host) return
    this.phase = 'room'; for (const r of this.racers.values()) r.time = null
    this.send({ t: 'wait' }); this.roster()
  }

  /** Twelve times a second: GO passes, and where you are goes out. */
  private tell() {
    if (this.phase === 'count' && performance.now() >= this.goAt) { this.phase = 'racing'; this.onChange() }
    if (!this.live && this.phase !== 'done') return
    const m = this.me
    this.send({ t: 'p', ...(this.host ? { id: 0 } : {}), p: m.place, x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100, z: Math.round(m.z * 100) / 100, g: Math.round(m.g * 1000) / 1000, a: m.a })
  }

  /** Everyone, in order: finished ones by time, then whoever is furthest on. */
  standings() {
    const mine = this.racers.get(this.id)
    if (mine) { mine.g = this.me.g; mine.place = this.me.place }
    return [...this.racers.values()].sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity) || b.g - a.g)
  }
}
