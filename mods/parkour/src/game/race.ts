/**
 * A race: up to four players in one room on the hub's co-op relay, all started together on one clock, each
 * seeing the others as runners of light. Nobody touches anybody: it is the same run, side by side.
 *
 * The relay (the hub gives its address in `window.__SOLO_COOP_URL`) is a star: the first one in is the host,
 * what a guest says goes to the host, what the host says goes to every guest (or to one, `to`; or to all but
 * one, `skip`). So the host passes everyone's place on to everyone else. Nothing is trusted or checked: it is a
 * race among friends. The time a racer finishes in is by the wall clock from GO, so a pause costs you.
 *
 * A room is the run's or the surf maps' (the two are the page opened two ways): it is whichever its host has
 * open, the roster says which, and a guest who has the other open is sent round to the right one
 * (`onWrongWay`) and joins again from there.
 *
 * Tag (game/tag.ts) is played in the same room: the host keeps who is it and tells everyone (`tag`); the one
 * who is it says whom they touched (`touch`) and the host looks at how far apart it last heard them.
 *
 * Never send a message of type "lobby": the relay reads that as Dead Ink's public games list.
 */
export type Racer = { id: number; name: string; look: RunnerLook; place: number; x: number; y: number; z: number; g: number; /** What it is doing (look/ghost ACTS). */ a: number; heard: number; time: number | null; /** In the lobby: ready for the next (from 0.75.0; the host always is). */ ready: boolean; /** The pictures of what it has made, by piece (look/art.ts), and a count that goes up when they change. */ art: Art; artV: number }
export type RacePhase = 'off' | 'joining' | 'room' | 'count' | 'racing' | 'done'
/** What is raced: the whole run, or one place. `tag`: not a race at all but a round of tag in that place (game/tag.ts). */
export type RaceRules = { whole: boolean; place: number; tag?: boolean; /** Tag: how long the round is (one of game/tag.ts ROUNDS; the usual if absent). */ round?: number; /** Tag: the arena it is played in (one of game/tag.ts ARENAS), or none: the place `place`. */ arena?: string; /** A race on a surf map (`place` is which): the room is one of the surf page's. */ surf?: boolean; /** A race on the host's own map (from 0.58.0): the room is one of the editor's page's. */ own?: OwnRace | null }
import { DEFAULT_LOOK, cleanLook, type RunnerLook } from '../look/runner'
import { ART_COUNT, cleanArt, type Art } from '../look/art'
import { cleanArena, cleanRound, tagHeld, tagLeft, tagOver, tagResult, tagStart, tagTouch, type Tag } from './tag'
import { Pieces, cleanOwnRace, piecesOf, type OwnRace } from './ownrace'

type Message = { t: string; from?: number; [key: string]: unknown }

export const RACER_COLOURS = [0x8fe6ff, 0xff5c7a, 0xffd36a, 0x8dff9a]
const COUNT = 5000

/** Where a moving party's room is kept for a moment (this computer's tab only). */
export const PARTY_KEY = 'runaway-party'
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
  /** A round of tag: who is it and for how long each has been (null: this is not tag, or not yet begun). */
  tag: Tag | null = null
  /** Who is it changed (`was`: who it was; -1 at the start). */
  onTag: (it: number, was: number) => void = () => {}
  /** Someone's Shoulder Charge (game/boosts.ts) hit you: the way you are thrown (a flat unit vector). */
  onKnock: (x: number, z: number) => void = () => {}
  /** Your Shoulder Charge hit racer `id`, thrown the way (`x`, `z`). The host passes it on. */
  knock(id: number, x: number, z: number) {
    if (!this.live || id === this.id) return
    const m = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 }
    if (this.host) this.send({ t: 'knock', to: id, ...m }); else this.send({ t: 'knock', id, ...m })
  }
  /** Seconds since GO. */
  get clock() { return (performance.now() - this.goAt) / 1000 }
  private ws: WebSocket | null = null
  private greeted = new Set<number>()
  private timer = 0
  private ticks = 0

  /** `surf`: this page is the surf maps' (main.ts SURF), so a room hosted from it races those. */
  constructor(private name: () => string, private version: string, private look: () => RunnerLook = () => DEFAULT_LOOK, readonly surf = false) {}
  /** The room joined is the other way of playing's: leave, and open it that way (`code`: the room; `own`: a room on someone's own map, which is on the editor's page). */
  onWrongWay: (surf: boolean, code: string, own?: boolean) => void = () => {}
  /** This page is the editor's (main.ts EDIT): its rooms race a map of one's own, and only those. */
  ownPage = false
  /** The host: the map of one's own this room races (set by the game), and its text as kept, to send to whoever asks. */
  ownMap: OwnRace | null = null
  mapText: () => string | null = () => null
  /** A guest: the host's map has all come (its text, not yet cleaned), or what has come so far (0 to 1). */
  onMap: (text: string, own: OwnRace) => void = () => {}
  mapPart = 0
  private pieces: Pieces | null = null
  /** A guest: ask the host for its map (once its roster has named it). */
  askMap() { if (!this.host && this.rules.own) { this.pieces = new Pieces(this.rules.own); this.mapPart = 0; this.send({ t: 'getmap', id: this.rules.own.id }) } }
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
  get link() { return `index.html?${this.ownPage ? 'edit&' : this.surf ? 'mode=surf&' : ''}join=${this.code}` }

  /**
   * The party's key (from 0.74.0): a host makes its room with one, so that the relay holds the room while the host's
   * page moves to another way of playing (`moveParty`), and the host takes the same room back with it (`back`).
   */
  key = ''
  open(code = '', back = '') {
    if (!this.url || this.ws) return
    this.leave()
    this.phase = 'joining'; this.note = ''
    // (Hosting: a new key; taking a party back: the one it was made with; joining: none.)
    this.key = back || (code ? '' : Array.from(crypto.getRandomValues(new Uint8Array(24)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''))
    const q = [code ? `room=${encodeURIComponent(code.toUpperCase())}` : '', this.key ? `hostkey=${this.key}` : ''].filter(Boolean).join('&')
    let ws: WebSocket
    try { ws = new WebSocket(`${this.url}${q ? `${this.url.includes('?') ? '&' : '?'}${q}` : ''}`) } catch { this.stop('Could not reach the relay.'); return }
    this.ws = ws
    ws.onmessage = e => { if (this.ws !== ws) return; let m: Message; try { m = JSON.parse(String(e.data)) as Message } catch { return } if (m && typeof m === 'object') this.hear(m) }
    ws.onclose = () => { if (this.ws === ws) this.stop(this.phase === 'joining' ? 'Could not reach the relay.' : 'The room closed.') }
    ws.onerror = () => { /* onclose says it */ }
    this.timer = window.setInterval(() => this.tell(), 85)
    this.onChange()
  }

  leave() { this.stop('') }
  /**
   * The host takes the party to another way of playing (the run or surf, from 0.74.0): kept for a moment on this
   * computer, the page moves, and there the room is taken back (`PARTY_KEY`); the guests follow by themselves when
   * the room says it is now the other way (`onWrongWay`).
   */
  moveParty(go: () => void) {
    if (!this.host || !this.key || !this.code || this.live) return false
    try { sessionStorage.setItem(PARTY_KEY, JSON.stringify({ code: this.code, key: this.key, at: Date.now() })) } catch { return false }
    // (Let go of the socket without closing the room: the relay holds it for the host to come back.)
    const ws = this.ws; this.ws = null; if (this.timer) { clearInterval(this.timer); this.timer = 0 }
    ws?.close()
    go(); return true
  }
  /** On a page opened by `moveParty`: the room taken back, if it was left a moment ago. */
  takeBack() {
    let p: { code?: unknown; key?: unknown; at?: unknown } | null = null
    try { p = JSON.parse(sessionStorage.getItem(PARTY_KEY) ?? 'null'); sessionStorage.removeItem(PARTY_KEY) } catch { return false }
    if (!p || typeof p.code !== 'string' || typeof p.key !== 'string' || !/^[A-Z0-9]{4,8}$/.test(p.code) || !/^[a-z0-9]{16,40}$/.test(p.key) || !(Number(p.at) > Date.now() - 15000)) return false
    this.open(p.code, p.key); return true
  }
  private stop(note: string) {
    const ws = this.ws
    this.ws = null
    clearInterval(this.timer)
    // (A host leaving for good says goodbye, so that a party's room closes at once and is not held for it.)
    if (ws && this.host && ws.readyState === 1) ws.send('{"t":"bye"}')
    if (ws) { ws.onclose = null; try { ws.close() } catch { /* already gone */ } }
    const was = this.phase
    this.phase = 'off'; this.racers.clear(); this.code = ''; this.host = false; this.tag = null
    if (note && was !== 'off') this.note = note
    this.onChange()
  }

  private send(m: Record<string, unknown>) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)) }
  private racer(id: number, name = 'Runner'): Racer {
    let r = this.racers.get(id)
    if (!r) this.racers.set(id, r = { id, name, look: DEFAULT_LOOK, place: 0, x: 0, y: 0, z: 0, g: 0, a: 0, heard: 0, time: null, ready: false, art: {}, artV: 0 })
    return r
  }
  /** The host tells everyone who is here and what is to be raced. */
  private roster() {
    if (this.host) this.send({ t: 'roster', who: [...this.racers.values()].map(r => ({ id: r.id, name: r.name, time: r.time, look: r.look, ready: r.id === 0 || r.ready })), whole: this.rules.whole, place: this.rules.place, tag: this.rules.tag === true, round: cleanRound(this.rules.round), arena: this.rules.tag ? cleanArena(this.rules.arena) : '', surf: this.surf, own: this.ownPage ? this.ownMap : null, phase: this.phase, left: Math.max(0, this.goAt - performance.now()) })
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
      // (A party's host back from moving: say hello again, as it heard nothing while it was away.)
      if (m.joined === true && Number(m.id) === 0 && m.back === true && !this.host) this.send({ t: 'hi', name: this.name(), v: this.version, look: this.look() })
      else if (m.joined === false && (m.hostLeft || Number(m.id) === 0) && !this.host) this.stop('The host left the race.')
      else if (m.joined === false && this.host) {
        this.racers.delete(Number(m.id)); this.roster()
        // (In tag: if the one who is it left, another is; alone, the round is over.)
        if (this.tag && this.live) { if (this.racers.size < 2) this.endTag(); else if (tagLeft(this.tag, Number(m.id), [...this.racers.keys()], this.clock, Math.random())) this.tellTag(-1) }
        else this.settle()
      }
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
      // (The room is the other way of playing's: round to it.)
      if ((m.surf === true) !== this.surf || (!!m.own) !== this.ownPage) { const code = this.code; this.stop(''); this.onWrongWay(m.surf === true, code, !!m.own); return }
      const who = Array.isArray(m.who) ? m.who as { id: number; name: string; time: number | null; look?: unknown; ready?: unknown }[] : []
      for (const id of [...this.racers.keys()]) if (!who.some(w => w.id === id)) this.racers.delete(id)
      for (const w of who) { const r = this.racer(Number(w.id)); r.name = String(w.name ?? 'Runner').slice(0, 16); r.time = typeof w.time === 'number' ? w.time : null; r.ready = w.ready === true; if (r.id !== this.id) r.look = cleanLook(w.look) }
      const own = this.ownPage ? cleanOwnRace(m.own) : null, was = this.rules.own
      this.rules = { whole: m.whole === true, place: Number(m.place) || 0, tag: m.tag === true, round: cleanRound(m.round), arena: m.tag === true ? cleanArena(m.arena) : '', surf: this.surf, own }
      if (own && (!was || was.id !== own.id || was.print !== own.print)) this.pieces = null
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
      if ((m.surf === true) !== this.surf || (!!m.own) !== this.ownPage) return
      this.begin({ whole: m.whole === true, place: Number(m.place) || 0, tag: m.tag === true, round: cleanRound(m.round), arena: m.tag === true ? cleanArena(m.arena) : '', surf: this.surf, own: this.ownPage ? cleanOwnRace(m.own) : null }, Number(m.in) || COUNT, Number(m.it) || 0)
    } else if (m.t === 'getmap' && this.host && from > 0 && this.ownMap && m.id === this.ownMap.id) {
      // A guest asks for the map: it goes to them alone, a piece at a time.
      const text = this.mapText()
      if (!text || text.length !== this.ownMap.size) return
      const parts = piecesOf(text)
      parts.forEach((part, i) => this.send({ t: 'mappart', to: from, i, n: parts.length, s: part }))
    } else if (m.t === 'mappart' && !this.host && this.pieces) {
      const text = this.pieces.add(m.i, m.n, m.s)
      this.mapPart = Math.min(1, (Number(m.i) + 1) / Math.max(1, Number(m.n) || 1))
      if (text) { const own = this.pieces.want; this.pieces = null; this.mapPart = 1; this.onMap(text, own) }
      this.onChange()
    } else if (m.t === 'fin') {
      const id = this.host ? from : Number(m.id), time = Number(m.time)
      if (!(id >= 0) || !(time > 0)) return
      this.racer(id).time = time
      if (this.host) { this.send({ t: 'fin', id, time, skip: id }); this.settle() }
      this.onChange()
    } else if (m.t === 'tag' && !this.host && this.rules.tag) {
      // Who is it, from the host.
      const was = this.tag?.it ?? -1, held: Record<number, number> = {}
      if (m.held && typeof m.held === 'object') for (const [k, v] of Object.entries(m.held as Record<string, unknown>)) if (Number.isFinite(Number(v))) held[Number(k)] = Number(v)
      this.tag = { round: cleanRound(this.rules.round), it: Number(m.it) || 0, since: Number(m.since) || 0, safe: Number(m.safe) || 0, held, tags: Number(m.n) || 0 }
      if (this.tag.it !== was) { this.onTag(this.tag.it, was); this.onChange() }
    } else if (m.t === 'touch' && this.host && from > 0 && this.tag && this.phase === 'racing') {
      // The one who is it says they touched someone: so they did, if they were near enough by what was last heard.
      const to = Number(m.id), a = this.racers.get(from), b = to === this.id ? this.me : this.racers.get(to)
      if (a && b) this.pass(from, to, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))
    } else if (m.t === 'end' && !this.host) {
      this.tagEnded = m.whole === true
      this.phase = 'done'; this.onChange()
    } else if (m.t === 'knock' && this.live) {
      // A charge: thrown, if it is for you; the host passes on one that is for another guest.
      const x = Math.max(-1, Math.min(1, Number(m.x) || 0)), z = Math.max(-1, Math.min(1, Number(m.z) || 0))
      if (!this.host) this.onKnock(x, z)
      else if (from > 0) { const to = Number(m.id); if (to === this.id) this.onKnock(x, z); else if (this.racers.has(to) && to !== from) this.send({ t: 'knock', to, x, z }) }
    } else if (m.t === 'ready' && this.host && from > 0 && this.racers.has(from)) {
      // A guest in the lobby says they are ready (or not now).
      this.racer(from).ready = m.on === true; this.roster()
    } else if (m.t === 'wait' && !this.host) {
      this.phase = 'room'; this.tag = null; for (const r of this.racers.values()) { r.time = null; r.ready = false }
      this.onChange()
    }
  }

  /** The host: what is to be raced. */
  setRules(rules: RaceRules) { if (this.host && this.phase === 'room') { this.rules = this.ownPage ? { whole: false, place: 0, tag: rules.tag === true, round: cleanRound(rules.round), arena: '', own: this.ownMap } : this.surf ? { whole: false, place: rules.place, tag: false, surf: true } : rules.tag ? { ...rules, whole: false, arena: cleanArena(rules.arena) } : { ...rules, arena: '' }; this.roster() } }
  /** The host: start it for everyone. */
  start() {
    if (!this.host || this.phase !== 'room') return
    // (Tag: one place, never the whole run, and never alone; who is it is the host's to draw.)
    if (this.rules.tag) this.rules = { ...this.rules, whole: false, arena: cleanArena(this.rules.arena) }
    else this.rules = { ...this.rules, arena: '' }
    // (A surf map is raced one at a time, and is never tag.)
    if (this.surf) this.rules = { whole: false, place: this.rules.place, tag: false, surf: true }
    // (A map of one's own is raced, or tag is played on it, from its start.)
    if (this.ownPage) { if (!this.ownMap) return; this.rules = { whole: false, place: 0, tag: this.rules.tag === true, round: cleanRound(this.rules.round), arena: '', own: this.ownMap } }
    if (this.rules.tag && this.racers.size < 2) { this.note = 'Tag takes two or more.'; this.onChange(); return }
    const it = this.rules.tag ? tagStart([...this.racers.keys()], Math.random()).it : 0
    this.send({ t: 'go', whole: this.rules.whole, place: this.rules.place, tag: this.rules.tag === true, round: cleanRound(this.rules.round), arena: this.rules.arena ?? '', surf: this.surf, own: this.rules.own ?? null, it, in: COUNT })
    this.begin(this.rules, COUNT, it)
  }
  private begin(rules: RaceRules, wait: number, it = 0) {
    this.rules = rules; this.goAt = performance.now() + wait; this.phase = 'count'
    for (const r of this.racers.values()) { r.time = null; r.g = 0 }
    this.tag = rules.tag ? { ...tagStart([it], 0, rules.round), it } : null
    this.onGo(rules, this.goAt)
    if (this.tag) this.onTag(this.tag.it, -1)
    this.onChange()
  }
  /** Tag: you (who are it) touched `id`. The host settles it; a guest asks the host. */
  touch(id: number) {
    if (!this.tag || this.phase !== 'racing' || this.tag.it !== this.id || id === this.id) return
    if (!this.host) { this.send({ t: 'touch', id }); return }
    const b = this.racers.get(id)
    if (b) this.pass(this.id, id, Math.hypot(this.me.x - b.x, this.me.y - b.y, this.me.z - b.z))
  }
  /** The host: `from` (who is it) touched `to`, this far apart. */
  private pass(from: number, to: number, dist: number) {
    if (!this.host || !this.tag) return
    const was = this.tag.it
    if (tagTouch(this.tag, from, to, this.clock, dist, [...this.racers.keys()])) this.tellTag(was)
  }
  /** The host: everyone is told who is it (when it changes, and now and then for anyone who missed it). */
  private tellTag(was: number | null) {
    const s = this.tag
    if (!this.host || !s) return
    this.send({ t: 'tag', it: s.it, since: Math.round(s.since * 1000) / 1000, safe: Math.round(s.safe * 1000) / 1000, held: s.held, n: s.tags })
    if (was !== null) { this.onTag(s.it, was); this.onChange() }
  }
  /** The host: the round of tag is over. Everyone's time is how long they were it; the least wins. */
  private endTag() {
    if (!this.host || !this.tag || !this.live) return
    const now = this.clock
    for (const r of tagResult(this.tag, [...this.racers.keys()], now)) { const who = this.racers.get(r.id); if (who) who.time = r.held }
    this.tagEnded = tagOver(now, this.tag.round)
    this.phase = 'done'
    this.roster()
    this.send({ t: 'end', whole: this.tagEnded })
    this.onChange()
  }
  /** Tag: the round just over ran its whole time (it was not ended early). */
  tagEnded = false
  /** How long `id` has been it, now (0 if this is not tag). */
  held(id: number) { return this.tag ? tagHeld(this.tag, id, this.live ? this.clock : Infinity) : 0 }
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
    if (this.tag) { if (now) this.endTag(); return }
    if (now || [...this.racers.values()].every(r => r.time !== null)) { this.phase = 'done'; this.send({ t: 'end' }); this.onChange() }
  }
  /** The host: back to the room for another. */
  again() {
    if (!this.host) return
    this.phase = 'room'; this.tag = null; for (const r of this.racers.values()) { r.time = null; r.ready = false }
    this.send({ t: 'wait' }); this.roster()
  }
  /** A guest in the lobby: ready for the next, or not now. */
  setReady(on: boolean) {
    if (this.host || this.phase !== 'room') return
    const me = this.racers.get(this.id); if (me) me.ready = on
    this.send({ t: 'ready', on }); this.onChange()
  }
  /** Is everyone here ready (the host always is)? */
  get allReady() { return [...this.racers.values()].every(r => r.id === 0 || r.ready) }

  /** Twelve times a second: GO passes, and where you are goes out. */
  private tell() {
    if (this.phase === 'count' && performance.now() >= this.goAt) { this.phase = 'racing'; this.onChange() }
    // (The host, in tag: the round ends on its time; who is it goes out again about once a second.)
    if (this.host && this.tag && this.phase === 'racing') { if (tagOver(this.clock, this.tag.round)) this.endTag(); else if (++this.ticks % 12 === 0) this.tellTag(null) }
    if (!this.live && this.phase !== 'done') return
    const m = this.me
    this.send({ t: 'p', ...(this.host ? { id: 0 } : {}), p: m.place, x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100, z: Math.round(m.z * 100) / 100, g: Math.round(m.g * 1000) / 1000, a: m.a })
  }

  /** Everyone, in order: finished ones by time, then whoever is furthest on. */
  standings() {
    const mine = this.racers.get(this.id)
    if (mine) { mine.g = this.me.g; mine.place = this.me.place }
    // (Tag while it is on: the least time as it first.)
    if (this.tag && this.live) return [...this.racers.values()].sort((a, b) => this.held(a.id) - this.held(b.id) || a.id - b.id)
    return [...this.racers.values()].sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity) || b.g - a.g)
  }
}
