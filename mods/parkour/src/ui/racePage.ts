/**
 * The lobby (from 0.75.0; it was the Race page): the menu's front page on the run and the surf maps. The party
 * stands on pads in the middle (look/lobbyStage.ts), the mode card is at the bottom left with the big button at the
 * bottom right, and the party itself (its code, who is in it, the host's rules, friends to invite) is on the
 * right. Alone, the party is you: Play plays the mode. With friends, the host picks the mode and starts; the
 * others say they are ready. When a game is over everyone comes back here, with the result on the pads.
 *
 * Changing the mode can mean another page (the run, surf, a map of one's own): the host's room goes with it
 * (`Race.moveParty`), and the others follow by themselves.
 */
import { RACER_COLOURS, type Race } from '../game/race'
import { outfitIs, saveOutfit } from '../look/outfits'
import { titleName } from '../game/titles'
import { ROUNDS, cleanArena, cleanRound } from '../game/tag'
import { YARD_PLACE } from '../look/worlds'
import type { RunnerLook } from '../look/runner'
import type { Member } from '../look/lobbyStage'
import { myMaps } from './mymaps'

type Friend = { code: string; name: string; online: boolean }
type Hub = { friends?: () => Promise<Friend[]>; invite?: (code: string, rel: string) => Promise<boolean>; onFriends?: (fn: (list: Friend[]) => void) => void; onInvite?: (fn: (invite: { name: string; rel: string }) => void) => void }
const hub = () => (window as unknown as { __SOLO_HUB?: Hub }).__SOLO_HUB
const esc = (text: string) => text.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`
const NAME = 'runaway-name'
const PLACE = ['1st', '2nd', '3rd', '4th']

export const racerName = () => { try { return (localStorage.getItem(NAME) ?? '').trim().slice(0, 16) || 'Runner' } catch { return 'Runner' } }

export type LobbyDeps = {
  base: string
  /** Your runner as it is now. */
  me: () => RunnerLook
  /** Open another page of the menu. */
  tab: (name: string) => void
  /** Back to the lobby from a game (the menu opened on it). */
  toLobby: () => void
  /** The name of what Play starts alone (the surf map picked, or the run). */
  playing: () => string
}

type Game = 'race' | 'tag' | 'surf' | 'own'

export class RacePage {
  private root = document.querySelector<HTMLElement>('#race-page')!
  private lobby = document.querySelector<HTMLElement>('#tab-race')!
  private friends: Friend[] = []
  private invited = new Set<string>()
  private asked = ''
  /** The game the host is to set once the room is open (a page opened to host one, or a party moved here). */
  private pending = ''
  private picking: '' | 'modes' | 'maps' = ''
  private was = ''
  private back = 0

  constructor(private race: Race, private places: { name: string; key: string }[], private time: (seconds: number) => string, private play: () => void, private surf: boolean, private d: LobbyDeps) {
    race.onChange = () => this.changed()
    hub()?.onFriends?.(list => { this.friends = list; this.draw() })
    void hub()?.friends?.().then(list => { this.friends = list ?? []; this.draw() }).catch(() => {})
    // A friend's invite while the game is open: the code is ready to join.
    hub()?.onInvite?.(({ name, rel }) => { const code = /[?&]join=([A-Za-z0-9]+)/.exec(rel)?.[1]; if (code) { this.asked = code.toUpperCase(); race.note = `${name} invited you to their party.`; this.draw() } })
    // (The lobby, and under it the mode card and the big button.)
    const menu = document.querySelector<HTMLElement>('#menu')!
    menu.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-race], [data-pick]'); if (b?.closest('#tab-race, .go-dock')) this.click(b) })
    this.lobby.addEventListener('change', e => {
      const t = e.target as HTMLInputElement | HTMLSelectElement
      if (t.id === 'race-name') { try { localStorage.setItem(NAME, t.value.trim().slice(0, 16)) } catch { /* not kept */ } }
      if (t.id === 'race-what') race.setRules(t.value === 'run' ? { whole: true, place: 0 } : cleanArena(t.value) ? { whole: false, place: race.rules.place, tag: true, round: race.rules.round, arena: t.value } : { whole: false, place: Number(t.value), tag: race.rules.tag, round: race.rules.round, arena: '' })
      if (t.id === 'race-round') race.setRules({ ...race.rules, round: cleanRound(t.value) })
    })
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.picking) { this.picking = ''; this.draw() } })
    this.draw()
  }

  /** Opened with ?join=CODE, ?party=1 (a party moved here by its host) or ?host=<game>: straight into the room. */
  joinFromLink() {
    const q = new URLSearchParams(location.search), code = q.get('join')
    if (q.has('party') && this.race.url && this.race.takeBack()) { this.pending = q.get('game') ?? ''; return true }
    if (q.has('host') && this.race.url) { this.pending = q.get('host') ?? ''; this.race.open(); return true }
    if (code && this.race.url) { this.race.open(code); return true }
    return false
  }

  /** The party as the pads show it: you first, then the others in the order they came. */
  members(): Member[] {
    const race = this.race, me = this.d.me()
    if (!race.on) return [{ key: 'me', look: me, art: null, artV: 0, colour: 0x8fe6ff, ready: false, cheer: false }]
    const done = race.phase === 'done', first = done ? race.standings()[0]?.id : -1
    const list = [...race.racers.values()].sort((a, b) => (a.id === race.id ? -1 : b.id === race.id ? 1 : a.id - b.id)).slice(0, 4)
    return list.map(r => ({ key: `${r.id}`, look: r.id === race.id ? me : r.look, art: r.id === race.id ? null : r.art, artV: r.artV, colour: RACER_COLOURS[r.id % 4], ready: race.phase === 'room' && r.id !== 0 && r.ready, cheer: done && r.id === first && list.length > 1 }))
  }

  private changed() {
    const race = this.race
    // The room is open and the host has a game to set (from the link or the party's move).
    if (this.pending && race.host && race.phase === 'room') { const g = this.pending; this.pending = ''; this.set(g as Game) }
    // A game over: back to the lobby after a moment, with the result on the pads; a new one called: at once.
    const now = race.phase
    if (now === 'done' && this.was !== 'done') { clearTimeout(this.back); this.back = window.setTimeout(() => { if (this.race.phase === 'done' && document.pointerLockElement) this.d.toLobby() }, 6000) }
    if (now === 'room' && (this.was === 'done' || this.was === 'racing') && document.pointerLockElement) this.d.toLobby()
    this.was = now
    this.draw()
  }

  /** The host, on this page: what the room plays. */
  private set(g: Game) {
    const race = this.race
    if (g === 'tag') race.setRules({ whole: false, place: race.rules.place, tag: true, round: race.rules.round, arena: 'yard' })
    else if (g === 'race' && !this.surf) race.setRules({ whole: true, place: 0, tag: false, round: race.rules.round, arena: '' })
  }

  /** Change the mode (the mode cards). */
  private pick(k: string) {
    const race = this.race, inRoom = race.on, host = race.host
    if (inRoom && !host) { race.note = 'The host picks the mode.'; this.picking = ''; this.draw(); return }
    const go = (search: string) => { if (inRoom) { if (!race.moveParty(() => { location.search = search.replace('host=', 'party=1&game=') })) { race.note = 'Not while a game is on.'; this.draw() } } else location.search = search }
    this.picking = ''
    if (k === 'run' || k === 'surf' || k === 'mymaps') {
      if (inRoom) { race.note = 'Leave the party to play alone.'; this.draw(); return }
      if (k === 'mymaps') { this.d.tab('mymaps'); return }
      if ((k === 'surf') !== this.surf) location.search = k === 'surf' ? '?mode=surf' : ''
      else this.draw()
      return
    }
    if (!race.url) { race.note = 'Playing with friends goes through Solo Hub: open Runaway from the hub.'; this.draw(); return }
    if (k === 'ownrace') { this.picking = 'maps'; this.draw(); return }
    if (k.startsWith('own:')) { go(`?edit&play=${k.slice(4)}&host=own`); return }
    const wantSurf = k === 'surfrace'
    if (wantSurf !== this.surf) { go(wantSurf ? '?mode=surf&host=surf' : `?host=${k}`); return }
    if (inRoom) this.set(k as Game)
    else { this.pending = k; race.open() }
    this.draw()
  }

  private click(b: HTMLElement | null) {
    if (!b) return
    if (b.dataset.pick) { this.pick(b.dataset.pick); return }
    const race = this.race, act = b.dataset.race
    if (act === 'modes') { this.picking = this.picking ? '' : 'modes'; this.draw(); return }
    if (act === 'keep') { const r = race.racers.get(Number(b.dataset.id)); if (r && r.id !== race.id) { if (!saveOutfit(r.look.wear, r.look.dye, r.name)) race.note = 'Your outfits are full: forget one on the Runner page first.'; this.draw() } return }
    if (act === 'host') race.open()
    if (act === 'join') { const code = (this.root.querySelector<HTMLInputElement>('#race-code')?.value ?? '').trim(); if (code) race.open(code) }
    if (act === 'leave') race.leave()
    if (act === 'start') { race.start(); if (race.live) this.play(); else this.draw() }
    if (act === 'ready') race.setReady(!race.racers.get(race.id)?.ready)
    if (act === 'end') race.settle(true)
    if (act === 'again') race.again()
    if (act === 'back') this.play()
    if (act === 'slot') { if (!race.on && race.url) race.open(); else this.root.querySelector<HTMLElement>('.race-friends button:not([disabled])')?.focus() }
    if (act === 'copy') { void navigator.clipboard?.writeText(new URL(race.link, location.href).href).catch(() => {}); b.textContent = 'Link copied' }
    if (act === 'invite' && b.dataset.code) { this.invited.add(b.dataset.code); void hub()?.invite?.(b.dataset.code, race.link); this.draw() }
  }

  private draw() {
    const race = this.race
    this.lobby.classList.toggle('in-room', race.on)
    this.drawParty(); this.drawTags(); this.drawMode(); this.drawGo(); this.drawPicker()
  }

  /** What this room plays, in words. */
  private what() {
    const race = this.race, tag = race.rules.tag === true, arena = tag && cleanArena(race.rules.arena) === 'yard'
    if (this.surf) return { kind: 'Surf race', name: this.places[race.rules.place]?.name ?? 'A map', key: this.places[race.rules.place]?.key ?? '' }
    if (tag) return { kind: 'Tag', name: `${arena ? YARD_PLACE.name : this.places[race.rules.place]?.name ?? 'One place'} · ${cleanRound(race.rules.round) / 60} minutes`, key: arena ? 'neon' : this.places[race.rules.place]?.key ?? '' }
    return { kind: 'Race', name: race.rules.whole ? `The whole run · ${this.places.length} places` : this.places[race.rules.place]?.name ?? 'One place', key: race.rules.whole ? this.places[0]?.key ?? '' : this.places[race.rules.place]?.key ?? '' }
  }

  private drawMode() {
    const box = document.querySelector<HTMLElement>('#lobby-mode'); if (!box) return
    const race = this.race
    const m = race.on ? this.what() : this.surf ? { kind: 'Surf', name: this.d.playing() || 'Ramps all the way down', key: this.places[0]?.key ?? '' } : { kind: 'The run', name: this.d.playing() || `${this.places.length} places · one run`, key: this.places[0]?.key ?? '' }
    const party = race.on ? `Party of ${race.racers.size}` : 'Solo'
    box.innerHTML = `<i style="background-image: url(${this.d.base}menu/places/${esc(m.key)}.jpg)"></i>
      <div><small>${party} · mode</small><b>${esc(m.kind)}</b><span>${esc(m.name)}</span></div>
      ${race.on && !race.host ? '<em>The host picks</em>' : `<button data-race="modes" ${race.live ? 'disabled' : ''}>Change mode</button>`}`
  }

  /** The big button: Play alone, Start for the host, Ready for the others. */
  private drawGo() {
    const box = document.querySelector<HTMLElement>('#lobby-go'), solo = document.querySelector<HTMLElement>('#menu [data-act="play"]')
    if (!box || !solo) return
    const race = this.race, tag = race.rules.tag === true
    solo.hidden = race.on; box.hidden = !race.on
    if (!race.on) { box.innerHTML = ''; return }
    const n = race.racers.size, ready = [...race.racers.values()].filter(r => r.id === 0 || r.ready).length
    if (race.phase === 'room') {
      if (race.host) box.innerHTML = `<button class="big" data-race="start"><b>${tag ? 'Start the round' : 'Start'}</b><small>${n < 2 ? 'Just you so far: invite your friends' : `${ready} of ${n} ready`}</small></button>`
      else { const me = race.racers.get(race.id)?.ready; box.innerHTML = `<button class="big ${me ? 'set' : ''}" data-race="ready"><b>${me ? 'Ready' : 'Ready up'}</b><small>${me ? 'Click if you are not ready after all' : 'Tell the host you are ready'}</small></button>` }
    } else if (race.live) box.innerHTML = `<button class="big" data-race="back"><b>Back in</b><small>The ${tag ? 'round' : 'race'} is on</small></button>`
    else box.innerHTML = race.host ? `<button class="big" data-race="again"><b>${tag ? 'Play again' : 'Race again'}</b><small>Everyone back on the pads</small></button>` : '<button class="big" disabled><b>Results</b><small>Waiting for the host</small></button>'
  }

  /** Over each runner: name, level, title, and how they stand. Empty pads: an invite. */
  private drawTags() {
    const box = document.querySelector<HTMLElement>('#lobby-tags'); if (!box) return
    const race = this.race, me = this.d.me()
    const done = race.phase === 'done', tag = race.rules.tag === true
    const order = race.on ? race.standings() : []
    const people = race.on ? [...race.racers.values()].sort((a, b) => (a.id === race.id ? -1 : b.id === race.id ? 1 : a.id - b.id)).slice(0, 4) : []
    const tags = race.on ? people.map((r, s) => {
      const at = order.findIndex(o => o.id === r.id)
      const state = done ? `<em class="res">${PLACE[at] ?? ''} · ${tag ? `${(r.time ?? race.held(r.id)).toFixed(1)} s as it` : r.time !== null ? this.time(r.time) : 'did not finish'}</em>`
        : race.live ? `<em>${r.time !== null ? this.time(r.time) : 'running'}</em>`
        : r.id === 0 ? '<em class="host">Host</em>' : `<em class="${r.ready ? 'ok' : ''}">${r.ready ? 'Ready' : 'Not ready'}</em>`
      return `<div class="lb-tag" data-slot="${s}" style="--c: ${hex(RACER_COLOURS[r.id % 4])}"><b>${esc(r.name)}${r.id === race.id ? ' <u>you</u>' : ''}</b><small>${r.look.level ? `Level ${r.look.level}` : ''}${titleName(r.look.title) ? ` · ${esc(titleName(r.look.title))}` : ''}</small>${state}</div>`
    }) : [`<div class="lb-tag" data-slot="0" style="--c: #8fe6ff"><b>${esc(racerName())} <u>you</u></b><small>${me.level ? `Level ${me.level}` : ''}${titleName(me.title) ? ` · ${esc(titleName(me.title))}` : ''}</small></div>`]
    const open = race.on ? (race.host && race.phase === 'room') : !!race.url
    for (let s = tags.length; s < 4; s++) tags.push(`<button class="lb-slot" data-slot="${s}" data-race="slot" ${open ? '' : 'disabled'}><b>+</b><small>${race.on ? (race.host ? 'Invite' : 'Open') : race.url ? 'Party up' : 'Open'}</small></button>`)
    box.innerHTML = tags.join('')
  }

  private drawPicker() {
    const box = document.querySelector<HTMLElement>('#lobby-modes'); if (!box) return
    box.hidden = !this.picking
    if (!this.picking) { box.innerHTML = ''; return }
    const race = this.race, inRoom = race.on, pic = (key: string) => `style="background-image: url(${this.d.base}menu/places/${key}.jpg)"`
    const now = !inRoom ? (this.surf ? 'surf' : 'run') : this.surf ? 'surfrace' : race.rules.tag ? 'tag' : 'race'
    const card = (k: string, name: string, line: string, key: string, off = false) => `<button data-pick="${k}" class="${k === now ? 'on' : ''}" ${off ? 'disabled' : ''}><i ${key ? pic(key) : ''}></i><b>${name}</b><small>${line}</small></button>`
    if (this.picking === 'maps') {
      const maps = myMaps()
      box.innerHTML = `<div class="lm-box"><header><h2>Race your map</h2><p>Your party plays it with you. The map goes to each of them through the room.</p><button data-race="modes" class="quiet">Close</button></header>
        <div class="lm-maps">${maps.length ? maps.map(m => `<button data-pick="own:${esc(m.id)}"><b>${esc(m.name)}</b><small>${m.by ? `by ${esc(m.by)} · ` : ''}${m.things} things</small></button>`).join('') : '<p class="how">You have no maps of your own yet. Make one in the Map editor.</p>'}</div></div>`
      return
    }
    const run = this.surf ? 'slipstream' : this.places[0]?.key ?? ''
    box.innerHTML = `<div class="lm-box"><header><h2>Modes</h2><p>${inRoom ? 'You are in a party: pick what everyone plays. They come with you.' : 'Play alone, or start a party and play with your friends.'}</p><button data-race="modes" class="quiet">Close</button></header>
      <h3>Alone</h3><div class="lm-cards">${card('run', 'The run', 'Nine places, one clock', this.surf ? 'monolith' : run, inRoom)}${card('surf', 'Surf', 'Ramps all the way down', 'slipstream', inRoom)}${card('mymaps', 'My maps', 'Play what you built', '', inRoom)}</div>
      <h3>With friends</h3><div class="lm-cards">${card('race', 'Race', 'First through wins', this.surf ? 'monolith' : run)}${card('tag', 'Tag', 'Least time as it wins', 'neon')}${card('surfrace', 'Surf race', 'A surf map, one clock', 'afterburn')}${card('ownrace', 'Your map', 'Race one you built', '')}</div></div>`
  }

  /** The party panel on the right. */
  private drawParty() {
    const race = this.race, note = race.note ? `<p class="race-note">${esc(race.note)}</p>` : ''
    if (!race.url) { this.root.innerHTML = `<h3>Party</h3><p class="how">Parties run through Solo Hub: open Runaway from the hub to play with your friends. Alone, pick a mode and press Play.</p>`; return }
    if (race.phase === 'off' || race.phase === 'joining') {
      this.root.innerHTML = `<h3>Party</h3>${note}
        <div class="race-start">
          <label>Your name<input id="race-name" maxlength="16" value="${esc(racerName())}" spellcheck="false"></label>
          <div><button class="go" data-race="host" ${race.phase === 'joining' ? 'disabled' : ''}>Start a party</button><small>Up to four. You get a code, and can invite your friends.</small></div>
          <div class="race-join"><input id="race-code" maxlength="5" placeholder="CODE" value="${esc(this.asked)}" spellcheck="false"><button data-race="join" ${race.phase === 'joining' ? 'disabled' : ''}>Join</button></div>
        </div>${race.phase === 'joining' ? '<p class="how">Connecting…</p>' : ''}`
      return
    }
    const list = race.standings(), racing = race.live, done = race.phase === 'done', tag = race.rules.tag === true
    const keep = (r: (typeof list)[number]) => r.id === race.id || r.look.figure !== 'ped' || r.look.who ? '' : outfitIs(r.look.wear, r.look.dye) >= 0 ? '<button class="keep" disabled>Kept</button>' : `<button class="keep" data-race="keep" data-id="${r.id}" title="Save what ${esc(r.name)} is wearing to your outfits (Runner, Clothes)">Keep outfit</button>`
    const rows = list.map((r, i) => `<div class="${r.id === race.id ? 'you' : ''}"><i style="background: ${hex(RACER_COLOURS[r.id % 4])}"></i><b>${done || racing ? `${i + 1}. ` : ''}${esc(r.name)}${r.id === 0 ? ' <u>host</u>' : ''}${r.id === race.id ? ' <u class="me">you</u>' : ''}</b><span>${tag && (racing || done) ? `${race.tag?.it === r.id && racing ? '<u class="it">it</u> ' : ''}${(done && r.time !== null ? r.time : race.held(r.id)).toFixed(1)} s as it` : r.time !== null ? this.time(r.time) : racing ? 'running' : done ? 'did not finish' : r.id === 0 || r.ready ? 'ready' : 'not ready'}</span>${keep(r)}</div>`).join('')
    const online = this.friends.filter(f => f.online && !this.invited.has(f.code)), asked = this.friends.filter(f => this.invited.has(f.code))
    const invite = race.host && race.phase === 'room' && hub()?.invite
      ? `<h3>Invite</h3><div class="race-friends">${online.length || asked.length ? [...online, ...asked].map(f => `<button data-race="invite" data-code="${esc(f.code)}" ${this.invited.has(f.code) ? 'disabled' : ''}>${esc(f.name)}<small>${this.invited.has(f.code) ? 'invited' : 'invite'}</small></button>`).join('') : '<p class="how">None of your Solo Hub friends are online. Give them the code.</p>'}</div>` : ''
    const arena = tag && cleanArena(race.rules.arena) === 'yard'
    const what = this.what()
    const rules = race.host && race.phase === 'room'
      ? (this.surf ? `<label class="race-what">Map<select id="race-what">${this.places.map((p, i) => `<option value="${i}" ${race.rules.place === i ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} · ${esc(p.name)}</option>`).join('')}</select></label>`
        : `${tag ? `<label class="race-what">Round<select id="race-round">${ROUNDS.map(s => `<option value="${s}" ${cleanRound(race.rules.round) === s ? 'selected' : ''}>${s / 60} minutes</option>`).join('')}</select></label>` : ''}<label class="race-what">${tag ? 'Where' : 'Race'}<select id="race-what">${tag ? '' : `<option value="run" ${race.rules.whole ? 'selected' : ''}>The whole run (all ${this.places.length} places)</option>`}${tag ? `<option value="yard" ${arena ? 'selected' : ''}>${YARD_PLACE.name}</option>` : ''}${this.places.map((p, i) => `<option value="${i}" ${!arena && !race.rules.whole && race.rules.place === i ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} · ${esc(p.name)}</option>`).join('')}</select></label>`)
      : ''
    const wait = !race.host ? `<p class="how">${race.phase === 'room' ? 'Waiting for the host to start.' : done ? 'Waiting for the host.' : ''}</p>` : ''
    const how = this.surf ? (done ? 'That is the result. A race does not count for your best time, the ride of the day or the leaderboard.' : 'Everyone starts together on the deck after a count of three, on one clock. First to the way out wins. A fall puts you back on the last ramp you held.')
      : tag ? (done ? 'That is the result: the least time as it wins.' : arena ? 'One of you is it, marked in red. Touch someone and they are it. The Yard is walled in: three levels, ramps, cables down from the block, walls to run along, and no way out. When the round is over, whoever was it least wins.' : 'One of you is it, marked in red. Touch someone and they are it. The place goes round: through the rift you are at its start again. When the round is over, whoever was it least wins.')
      : done ? 'That is the result. A race does not count for your best time or the leaderboard.' : 'Everyone starts together after a count of three, on one clock. You see each other, but nobody can touch anybody.'
    this.root.innerHTML = `${note}
      <div class="race-room">
        <div class="race-code"><small>Party</small><b>${esc(race.code)}</b><button data-race="copy">Copy link</button></div>
        <p class="race-rules">${esc(what.kind)}: <b>${esc(what.name)}</b></p>
        <div class="race-list ${done ? 'done' : ''}">${rows}</div>
        ${rules ? `<div class="race-rules-row">${rules}</div>` : ''}${invite}${wait}
        <p class="how">${how}</p>
        <div class="race-acts">${racing && race.host ? '<button data-race="end">End it now</button>' : ''}<button class="quiet" data-race="leave">Leave party</button></div>
      </div>`
  }
}
