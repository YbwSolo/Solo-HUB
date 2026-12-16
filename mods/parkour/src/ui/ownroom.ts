import { BLANK_MAP, isOwnId, ownKey, readEdit, writeEdit } from '../game/edit'
import { installed } from '../game/community'
import { printOf } from '../game/mytimes'
import { RACER_COLOURS, type Race } from '../game/race'
import type { OwnRace } from '../game/ownrace'
import { myMaps } from './mymaps'
import { ROUNDS, cleanRound } from '../game/tag'

/**
 * The card on the editor's page when a map of one's own is played rather than edited (from 0.56.0, `?edit&play=`),
 * and (from 0.58.0) a room on it: host one and your friends race your map with you; join one (`?edit&join=`) and
 * the host's map comes to you through the room, becomes a map of your own made by them, and you race it.
 *
 * A name (a map's, a player's) only ever goes onto the card as text.
 */
type Friend = { code: string; name: string; online: boolean }
type Hub = { friends?: () => Promise<Friend[]>; invite?: (code: string, rel: string) => Promise<boolean>; onFriends?: (fn: (list: Friend[]) => void) => void }
const hub = () => (window as unknown as { __SOLO_HUB?: Hub }).__SOLO_HUB
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`
type Deps = {
  race: Race
  /** Open a map of one's own (by its id here) to be played. */
  open: (id: string) => void
  /** Run the open map alone, from its start. */
  run: () => void
  time: (seconds: number) => string
}

export class PlayCard {
  readonly el = Object.assign(document.createElement('div'), { id: 'myplay' })
  /** The map open here (its id on this computer). */
  map: string | null = null
  private friends: Friend[] = []
  private invited = new Set<string>()
  private asked = ''
  private note = ''
  constructor(private d: Deps) {
    document.body.append(this.el)
    d.race.onChange = () => { this.follow(); this.draw() }
    d.race.onMap = (text, own) => this.got(text, own)
    hub()?.onFriends?.(list => { this.friends = list; this.draw() })
    void hub()?.friends?.().then(list => { this.friends = list ?? []; this.draw() }).catch(() => {})
  }
  /** Show the card for map `id` (from My maps). */
  show(id: string | null) { this.map = id; this.offer(); this.draw() }
  /** Joining a friend's room by its code: the map comes once the room names it. */
  join(code: string) { this.note = 'Joining…'; this.d.race.open(code); this.draw() }

  /** The host's side: what this room races is the map open here. */
  private offer() {
    const r = this.d.race
    const e = this.map ? readEdit(localStorage.getItem(ownKey(this.map)), BLANK_MAP) : null
    if (!e?.own) { r.ownMap = null; return }
    const text = writeEdit(e)
    r.ownMap = { id: e.own.id, name: e.own.name, print: printOf(e), size: text.length }
    r.mapText = () => { try { return localStorage.getItem(ownKey(e.own!.id)) } catch { return null } }
  }
  /** A guest: the room names a map; open it if it is here as it is there, or ask for it. */
  private follow() {
    const r = this.d.race, own = r.rules.own
    if (r.host || !r.on || !own) return
    if (this.map && this.here(this.map, own)) return
    const mine = myMaps().find(m => m.from === own.id && this.here(m.id, own))
    if (mine) { this.map = mine.id; this.d.open(mine.id); this.note = ''; return }
    if (this.asked !== `${own.id}:${own.print}`) { this.asked = `${own.id}:${own.print}`; this.note = ''; r.askMap() }
  }
  private here(id: string, own: OwnRace) {
    const e = readEdit(localStorage.getItem(ownKey(id)), BLANK_MAP)
    return !!e?.own && printOf(e) === own.print && (e.own.id === own.id || e.own.from === own.id)
  }
  /** A guest: the host's map came. Cleaned as a download is, and kept as a map of one's own, made by the host. */
  private got(text: string, own: OwnRace) {
    const host = this.d.race.racers.get(0)?.name ?? 'A friend'
    const was = myMaps().find(m => m.from === own.id)
    let id = was?.id ?? ''
    while (!isOwnId(id) || (!was && localStorage.getItem(ownKey(id)))) id = Math.random().toString(36).slice(2, 10).padEnd(8, '0')
    const edit = installed(text, own.id, host, id)
    if (!edit) { this.note = 'That map could not be read.'; this.draw(); return }
    try { localStorage.setItem(ownKey(id), writeEdit(edit)) } catch { this.note = 'There is no room left on this computer for that map.'; this.draw(); return }
    this.map = id; this.d.open(id); this.note = `${edit.own!.name} is yours to play now too, from My maps.`
    this.draw()
  }

  private click(act: string, b: HTMLElement) {
    const r = this.d.race
    if (act === 'play') { this.el.hidden = true; this.d.run() }
    if (act === 'edit' && this.map) { try { localStorage.setItem('runaway-edit-map', `own:${this.map}`) } catch { /* the last one */ } location.search = '?edit' }
    if (act === 'lobby' && !r.moveParty(() => { location.search = '?party=1' })) { this.note = 'Not while a game is on.'; this.draw() }
    if (act === 'back') { r.leave(); location.search = '?mymaps' }
    if (act === 'host') { this.offer(); r.open() }
    if (act === 'start') { if (r.phase === 'done') r.again(); r.start() }
    if (act === 'leave') { r.leave(); this.note = '' }
    if (act === 'end') r.settle(true)
    if (act === 'copy') { void navigator.clipboard?.writeText(new URL(r.link, location.href).href).catch(() => {}); b.textContent = 'Link copied' }
    if (act === 'invite' && b.dataset.code) { this.invited.add(b.dataset.code); void hub()?.invite?.(b.dataset.code, r.link); this.draw() }
  }

  draw() {
    const r = this.d.race, m = this.map ? myMaps().find(q => q.id === this.map) : null
    const box = document.createElement('div'); box.className = 'mp-box'
    const line = (tag: string, cls: string, text: string) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e }
    const row = () => { const e = document.createElement('div'); e.className = 'row'; return e }
    const button = (into: HTMLElement, text: string, act: string, go = false) => { const b = line('button', go ? 'go' : '', text) as HTMLButtonElement; b.dataset.mp = act; b.addEventListener('click', () => this.click(act, b)); into.append(b); return b }
    const inRoom = r.on
    box.append(line('small', '', inRoom ? `Race · room ${r.code}` : 'My maps'))
    if (!m && !inRoom && r.phase !== 'joining') box.append(line('b', '', 'Not here'), line('p', '', 'That map is not on this computer any more.'))
    else if (!m) box.append(line('b', '', r.rules.own?.name ?? 'Joining a race'), line('p', '', r.phase === 'joining' ? 'Joining…' : r.rules.own ? `Getting the map from ${r.racers.get(0)?.name ?? 'the host'}… ${Math.round(r.mapPart * 100)}%` : 'Waiting for the host.'))
    else {
      box.append(line('b', '', m.name))
      if (m.from) box.append(line('p', '', `Made by ${m.by ?? 'a friend'}`))
      if (!inRoom) box.append(line('p', 'mp-best', m.best !== null ? `Best ${this.d.time(m.best)}` : m.countable ? 'No time yet' : 'No time is kept: this map has no start and finish yet'),
        line('p', '', m.countable ? 'The clock starts when you move off the start and stops at the finish. Hold R to start again, Esc to stop.' : 'Put a Start and a Finish on it in the editor (Makes things happen) to run it against the clock. Hold R to start again, Esc to stop.'))
    }
    if (this.note || r.note) box.append(line('p', 'mp-note', this.note || r.note))
    if (inRoom) {
      // Who is here, and (after a race) in what order.
      const list = document.createElement('div'); list.className = 'mp-racers'
      const done = r.phase === 'done' || r.live
      for (const [i, x] of r.standings().entries()) {
        const one = document.createElement('div'); one.className = x.id === r.id ? 'you' : ''
        const dot = document.createElement('i'); dot.style.background = hex(RACER_COLOURS[x.id % 4])
        const tag = r.rules.tag === true, it = tag && r.live && r.tag?.it === x.id
        one.append(dot, line('b', '', `${done ? `${i + 1}. ` : ''}${x.name}${x.id === 0 ? ' (host)' : ''}${x.id === r.id ? ' (you)' : ''}${it ? ' (it)' : ''}`), line('span', '', tag && done ? `${(x.time !== null && r.phase === 'done' ? x.time : r.held(x.id)).toFixed(1)} s as it` : x.time !== null ? this.d.time(x.time) : r.live ? 'running' : r.phase === 'done' ? 'did not finish' : 'ready'))
        list.append(one)
      }
      box.append(list)
      // The host: a race, or a round of tag, on this map.
      const tag = r.rules.tag === true
      if (r.host && (r.phase === 'room' || r.phase === 'done')) {
        const pick = row(); pick.className = 'row mp-rules'
        const game = document.createElement('select'); game.id = 'mp-game'
        for (const [v, t] of [['race', 'Race: first through wins'], ['tag', 'Tag: least time as it wins']]) { const o = document.createElement('option'); o.value = v; o.textContent = t; o.selected = (v === 'tag') === tag; game.append(o) }
        game.addEventListener('change', () => { if (r.phase === 'done') r.again(); r.setRules({ whole: false, place: 0, tag: game.value === 'tag', round: r.rules.round }) })
        pick.append(game)
        if (tag) {
          const round = document.createElement('select'); round.id = 'mp-round'
          for (const sec of ROUNDS) { const o = document.createElement('option'); o.value = String(sec); o.textContent = `${sec / 60} minutes`; o.selected = cleanRound(r.rules.round) === sec; round.append(o) }
          round.addEventListener('change', () => r.setRules({ whole: false, place: 0, tag: true, round: cleanRound(round.value) }))
          pick.append(round)
        }
        box.append(pick)
      } else box.append(line('p', 'how', tag ? `Tag · ${cleanRound(r.rules.round) / 60} minutes` : 'Race'))
      const acts = row()
      if (r.host) {
        if (r.phase === 'room' || r.phase === 'done') button(acts, r.phase === 'done' ? (tag ? 'Play again' : 'Race again') : tag ? 'Start the round' : 'Start the race', 'start', true)
        if (r.live) button(acts, 'End it now', 'end')
        button(acts, 'Copy link', 'copy')
      } else if (!r.live) acts.append(line('p', '', m ? 'Waiting for the host to start.' : ''))
      if (r.live) button(acts, tag ? 'Back to the tag' : 'Back to the race', 'play', true)
      // (From 0.75.0: the host takes the whole party back to the lobby.)
      if (r.host && !r.live) button(acts, 'Party to the lobby', 'lobby')
      button(acts, 'Leave', 'leave')
      box.append(acts)
      const online = this.friends.filter(f => f.online)
      if (r.host && r.phase === 'room' && hub()?.invite) {
        const f = row(); f.className = 'row mp-friends'
        if (online.length) for (const fr of online) { const b = button(f, this.invited.has(fr.code) ? `${fr.name}: invited` : `Invite ${fr.name}`, 'invite'); b.dataset.code = fr.code; b.disabled = this.invited.has(fr.code) }
        else f.append(line('p', '', 'None of your Solo Hub friends are online: give them the room code.'))
        box.append(f)
      }
      box.append(line('p', 'how', tag ? 'One of you is it, marked in red. Touch someone and they are it. When the round is over, whoever was it least wins.' : 'Everyone starts together on the map\'s start after a count of three, on one clock. First through the finish wins. A race does not count for your best time on the map.'))
    } else {
      const acts = row()
      if (m) button(acts, 'Play', 'play', true)
      if (m && m.countable && r.url) button(acts, 'Race it with friends', 'host')
      if (m) button(acts, 'Edit', 'edit')
      button(acts, 'Back to My maps', 'back')
      box.append(acts)
    }
    this.el.replaceChildren(box)
  }
}
