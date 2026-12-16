/**
 * The Race page of the menu: host a room or join one with a code, see who is in it, invite friends from the
 * hub, choose what is raced, start, and read the result. It draws itself again whenever the race changes.
 */
import { RACER_COLOURS, type Race } from '../game/race'
import { outfitIs, saveOutfit } from '../look/outfits'
import { titleName } from '../game/titles'
import { ROUNDS, cleanArena, cleanRound } from '../game/tag'
import { YARD_PLACE } from '../look/worlds'

type Friend = { code: string; name: string; online: boolean }
type Hub = { friends?: () => Promise<Friend[]>; invite?: (code: string, rel: string) => Promise<boolean>; onFriends?: (fn: (list: Friend[]) => void) => void; onInvite?: (fn: (invite: { name: string; rel: string }) => void) => void }
const hub = () => (window as unknown as { __SOLO_HUB?: Hub }).__SOLO_HUB
const esc = (text: string) => text.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`
const NAME = 'runaway-name'

export const racerName = () => { try { return (localStorage.getItem(NAME) ?? '').trim().slice(0, 16) || 'Runner' } catch { return 'Runner' } }

export class RacePage {
  private root = document.querySelector<HTMLElement>('#race-page')!
  private friends: Friend[] = []
  private invited = new Set<string>()
  private asked = ''

  /** `surf`: this is the surf maps' page, and `places` are the maps. */
  constructor(private race: Race, private places: string[], private time: (seconds: number) => string, private play: () => void, private surf = false) {
    race.onChange = () => this.draw()
    hub()?.onFriends?.(list => { this.friends = list; this.draw() })
    void hub()?.friends?.().then(list => { this.friends = list ?? []; this.draw() }).catch(() => {})
    // A friend's invite while the game is open: the code is ready on this page.
    hub()?.onInvite?.(({ name, rel }) => { const code = /[?&]join=([A-Za-z0-9]+)/.exec(rel)?.[1]; if (code) { this.asked = code.toUpperCase(); race.note = `${name} invited you to a race.`; this.draw() } })
    this.root.addEventListener('click', e => this.click((e.target as HTMLElement).closest<HTMLElement>('[data-race]')))
    this.root.addEventListener('change', e => {
      const t = e.target as HTMLInputElement | HTMLSelectElement
      if (t.id === 'race-name') { try { localStorage.setItem(NAME, t.value.trim().slice(0, 16)) } catch { /* not kept */ } }
      if (t.id === 'race-what') race.setRules(t.value === 'run' ? { whole: true, place: 0 } : cleanArena(t.value) ? { whole: false, place: race.rules.place, tag: true, round: race.rules.round, arena: t.value } : { whole: false, place: Number(t.value), tag: race.rules.tag, round: race.rules.round })
      // (Tag is played in The Yard unless the host says otherwise: it was made for it.)
      if (t.id === 'race-game') race.setRules({ whole: t.value === 'tag' ? false : race.rules.whole, place: race.rules.place, tag: t.value === 'tag', round: race.rules.round, arena: t.value === 'tag' ? 'yard' : '' })
      if (t.id === 'race-mode' && (t.value === 'surf') !== this.surf) { const surf = t.value === 'surf'; if (!race.moveParty(() => { location.search = surf ? '?mode=surf&party=1' : '?party=1' })) this.draw() }
      if (t.id === 'race-round') race.setRules({ ...race.rules, round: cleanRound(t.value) })
    })
    this.draw()
  }

  /** Opened with ?join=CODE: straight into that room. */
  joinFromLink() {
    const q = new URLSearchParams(location.search), code = q.get('join')
    // (A party moved here by its host: the room taken back.)
    if (q.has('party') && this.race.url && this.race.takeBack()) return true
    if (code && this.race.url) { this.race.open(code); return true }
    return false
  }

  private click(b: HTMLElement | null) {
    if (!b) return
    const race = this.race, act = b.dataset.race
    if (act === 'keep') { const r = race.racers.get(Number(b.dataset.id)); if (r && r.id !== race.id) { if (!saveOutfit(r.look.wear, r.look.dye, r.name)) race.note = 'Your outfits are full: forget one on the Runner page first.'; this.draw() } return }
    if (act === 'host') race.open()
    if (act === 'join') { const code = (this.root.querySelector<HTMLInputElement>('#race-code')?.value ?? '').trim(); if (code) race.open(code) }
    if (act === 'leave') race.leave()
    if (act === 'start') { race.start(); if (race.live) this.play(); else this.draw() }
    if (act === 'end') race.settle(true)
    if (act === 'again') race.again()
    if (act === 'back') this.play()
    if (act === 'copy') { void navigator.clipboard?.writeText(new URL(race.link, location.href).href).catch(() => {}); b.textContent = 'Link copied' }
    if (act === 'invite' && b.dataset.code) { this.invited.add(b.dataset.code); void hub()?.invite?.(b.dataset.code, race.link); this.draw() }
  }

  private draw() {
    const race = this.race, note = race.note ? `<p class="race-note">${esc(race.note)}</p>` : ''
    // (In a room the page's opening lines make way for the room.)
    document.querySelector('#tab-race')?.classList.toggle('in-room', race.on)
    if (!race.url) { this.root.innerHTML = '<p class="how">Races run through Solo Hub: open Runaway from the hub and this page lets you host a race or join a friend\'s.</p>'; return }
    if (race.phase === 'off' || race.phase === 'joining') {
      this.root.innerHTML = `${note}
        <div class="race-start">
          <label>Your name<input id="race-name" maxlength="16" value="${esc(racerName())}" spellcheck="false"></label>
          <div><button class="go" data-race="host" ${race.phase === 'joining' ? 'disabled' : ''}>Host a race</button><small>You get a code and can invite your friends. Up to four.</small></div>
          <div class="race-join"><input id="race-code" maxlength="5" placeholder="CODE" value="${esc(this.asked)}" spellcheck="false"><button data-race="join" ${race.phase === 'joining' ? 'disabled' : ''}>Join</button><small>Type the code a friend gave you.</small></div>
        </div>${race.phase === 'joining' ? '<p class="how">Connecting…</p>' : ''}`
      return
    }
    const list = race.standings(), racing = race.live, done = race.phase === 'done'
    const tag = race.rules.tag === true
    const arena = tag && cleanArena(race.rules.arena) === 'yard'
    const what = arena ? YARD_PLACE.name : race.rules.whole ? 'The whole run' : this.places[race.rules.place] ?? 'One place'
    // Beside each of the others (once they have made a runner): keep what they are wearing as one of your outfits.
    // Only the pieces and colours; what they drew on them stays theirs.
    const keep = (r: (typeof list)[number]) => r.id === race.id || r.look.figure !== 'ped' || r.look.who ? '' : outfitIs(r.look.wear, r.look.dye) >= 0 ? '<button class="keep" disabled>Kept</button>' : `<button class="keep" data-race="keep" data-id="${r.id}" title="Save what ${esc(r.name)} is wearing to your outfits (Runner, Clothes)">Keep outfit</button>`
    const rows = list.map((r, i) => `<div class="${r.id === race.id ? 'you' : ''}"><i style="background: ${hex(RACER_COLOURS[r.id % 4])}"></i><b>${done || racing ? `${i + 1}. ` : ''}${esc(r.name)}${r.id === 0 ? ' <u>host</u>' : ''}${r.id === race.id ? ' <u class="me">you</u>' : ''}${r.look.level ? ` <u class="lv">Level ${r.look.level}</u>` : ''}${titleName(r.look.title) ? ` <u class="ttl">${esc(titleName(r.look.title))}</u>` : ''}</b><span>${tag && (racing || done) ? `${race.tag?.it === r.id && racing ? '<u class="it">it</u> ' : ''}${(done && r.time !== null ? r.time : race.held(r.id)).toFixed(1)} s as it` : r.time !== null ? this.time(r.time) : racing ? 'running' : done ? 'did not finish' : 'ready'}</span>${keep(r)}</div>`).join('')
    const online = this.friends.filter(f => f.online)
    const invite = race.host && race.phase === 'room' && hub()?.invite
      ? `<h3>Invite</h3><div class="race-friends">${online.length ? online.map(f => `<button data-race="invite" data-code="${esc(f.code)}" ${this.invited.has(f.code) ? 'disabled' : ''}>${esc(f.name)}<small>${this.invited.has(f.code) ? 'invited' : 'invite'}</small></button>`).join('') : '<p class="how">None of your Solo Hub friends are online. Give them the code.</p>'}</div>` : ''
    // (The host: the run or surf, the whole party with you, from 0.74.0.)
    const mode = race.host && race.phase === 'room' ? `<label class="race-what">Mode<select id="race-mode"><option value="run" ${this.surf ? '' : 'selected'}>The run: race or tag</option><option value="surf" ${this.surf ? 'selected' : ''}>Surf: race a surf map</option></select></label>` : ''
    const rules = race.host && race.phase === 'room'
      ? mode + (this.surf ? `<label class="race-what">Map<select id="race-what">${this.places.map((p, i) => `<option value="${i}" ${race.rules.place === i ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} · ${esc(p)}</option>`).join('')}</select></label>` : `<label class="race-what">Game<select id="race-game"><option value="race" ${tag ? '' : 'selected'}>Race: first through wins</option><option value="tag" ${tag ? 'selected' : ''}>Tag: least time as it wins</option></select></label>${tag ? `<label class="race-what">Round<select id="race-round">${ROUNDS.map(s => `<option value="${s}" ${cleanRound(race.rules.round) === s ? 'selected' : ''}>${s / 60} minutes</option>`).join('')}</select></label>` : ''}<label class="race-what">${tag ? 'Where' : 'Race'}<select id="race-what">${tag ? '' : `<option value="run" ${race.rules.whole ? 'selected' : ''}>The whole run (all ${this.places.length} places)</option>`}${tag ? `<option value="yard" ${arena ? 'selected' : ''}>${YARD_PLACE.name}</option>` : ''}${this.places.map((p, i) => `<option value="${i}" ${!arena && !race.rules.whole && race.rules.place === i ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} · ${esc(p)}</option>`).join('')}</select></label>`)
      : `<p class="race-rules">${tag ? 'Tag' : 'Race'}: <b>${esc(what)}</b>${tag ? ` · ${cleanRound(race.rules.round) / 60} minutes` : ''}</p>`
    const acts = race.phase === 'room'
      ? (race.host ? `<button class="go" data-race="start">${tag ? 'Start the round' : 'Start the race'}</button>` : '<p class="how">Waiting for the host to start.</p>')
      : racing ? `<button class="go" data-race="back">Back to the ${tag ? 'tag' : 'race'}</button>${race.host ? '<button data-race="end">End it now</button>' : ''}`
      : (race.host ? `<button class="go" data-race="again">${tag ? 'Play again' : 'Race again'}</button>` : '<p class="how">Waiting for the host.</p>')
    this.root.innerHTML = `${note}
      <div class="race-room">
        <div class="race-code"><small>Room</small><b>${esc(race.code)}</b><button data-race="copy">Copy link</button></div>
        <div class="race-list ${done ? 'done' : ''}">${rows}</div>
        <div class="race-rules-row">${rules}</div>${invite}
        <div class="race-acts">${acts}<button class="quiet" data-race="leave">Leave</button></div>
        <p class="how">${this.surf ? (done ? 'That is the result. A race does not count for your best time, the ride of the day or the leaderboard.' : 'Everyone starts together on the deck after a count of three, on one clock. First to the way out wins. A fall puts you back on the last ramp you held.') : tag ? (done ? 'That is the result: the least time as it wins.' : (arena ? 'One of you is it, marked in red. Touch someone and they are it. The Yard is walled in: three levels, ramps, cables down from the block, walls to run along, and no way out. When the round is over, whoever was it least wins.' : 'One of you is it, marked in red. Touch someone and they are it. The place goes round: through the rift you are at its start again. When the round is over, whoever was it least wins.')) : done ? 'That is the result. A race does not count for your best time or the leaderboard.' : 'Everyone starts together after a count of three, on one clock. You see each other, but nobody can touch anybody.'}</p>
      </div>`
  }
}
