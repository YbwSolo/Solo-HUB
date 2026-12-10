import { MODES, pvpRules, setPvpRules, type GameMode } from './pvp'

/**
 * The Multiplayer page's own part: the list of public games on the relay, the switch that lists yours, and the
 * custom rules a host can set for a player-against-player match. The invite link and the player list above it
 * are the shared co-op lobby's (../shared/coop.ts).
 */
export type PublicRoom = { code: string; name: string; mode: string; map: string; started: boolean; players: number; max: number }

export function relayUrl() {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
  return ((globalThis as { __SOLO_COOP_URL?: string }).__SOLO_COOP_URL) || (import.meta.env?.VITE_COOP_URL as string | undefined) || `${scheme}://${location.host}/coop`
}

/**
 * Ask the relay for its public games. Null when it cannot say: it is unreachable, or it is an older relay that
 * has no list (it answers as if a game were being opened, which is closed again at once).
 */
export function listPublicRooms(wait = 4000): Promise<PublicRoom[] | null> {
  return new Promise(resolve => {
    let socket: WebSocket
    try { socket = new WebSocket(`${relayUrl()}?list=1`) } catch { resolve(null); return }
    let done = false
    const finish = (rooms: PublicRoom[] | null) => { if (done) return; done = true; clearTimeout(timer); try { socket.close() } catch { /* already closed */ } resolve(rooms) }
    const timer = setTimeout(() => finish(null), wait)
    socket.onerror = () => finish(null)
    socket.onclose = () => finish(null)
    socket.onmessage = event => {
      try {
        const message = JSON.parse(String(event.data))
        if (message?.t !== 'rooms' || !Array.isArray(message.rooms)) { finish(null); return }
        finish(message.rooms.filter((room: PublicRoom) => room && typeof room.code === 'string' && /^[A-Z0-9]{4,8}$/.test(room.code)).slice(0, 40)
          .map((room: PublicRoom) => ({ code: room.code, name: String(room.name ?? 'Game').slice(0, 24), mode: String(room.mode ?? '').slice(0, 24), map: String(room.map ?? '').slice(0, 24),
            started: room.started === true, players: Math.max(1, Math.min(8, Number(room.players) || 1)), max: Math.max(2, Math.min(8, Number(room.max) || 4)) })))
      } catch { finish(null) }
    }
  })
}

/** A friend from the player's Solo Hub friends list. */
export type HubFriend = { code: string; name: string; online: boolean; status?: string }
/** An invite that came in through Solo Hub: who from, and the page of this game that joins them. */
export type HubInvite = { name: string; rel: string }
/**
 * What Solo Hub (1.0.12 and later) gives a game it opens: the player's friends, a way to invite one to this game,
 * and the invites that come in. Missing in a browser and in older hubs.
 */
type HubBridge = {
  friends(): Promise<HubFriend[]>
  invite(code: string, rel: string): Promise<boolean>
  onInvite(heard: (invite: HubInvite) => void): void
  onFriends(heard: (friends: HubFriend[]) => void): void
}
export const hubBridge = (): HubBridge | null => {
  const bridge = (window as unknown as { __SOLO_HUB?: HubBridge }).__SOLO_HUB
  return bridge && typeof bridge.friends === 'function' && typeof bridge.invite === 'function' ? bridge : null
}
/** The page of this game that joins a room, as sent to a friend, and the room code back out of one. */
export const joinPage = (code: string, seed = 0) => `index.html?mode=zombies&join=${code}${seed > 0 ? `&seed=${Math.floor(seed)}` : ''}`
export const joinCode = (rel: string) => /[?&]join=([A-Z0-9]{4,8})(?:&|$)/.exec(String(rel))?.[1] ?? ''
/** The host's world seed in a join page, so the guest builds the same map first time (0 when it is not there). */
export const joinSeed = (rel: string) => Number(/[?&]seed=(\d{1,10})(?:&|$)/.exec(String(rel))?.[1]) || 0

const KILL_GOALS = [0, 5, 10, 15, 20, 25, 30, 50]
const ROUND_GOALS = [1, 3, 5, 7, 10]
const RESPAWNS = [0, 1, 3, 5, 10]

export type MultiplayerHost = {
  /** Leave for a public game. */
  join(code: string, seed?: number): void
  /** This player's world seed: an invite carries it, so the friend builds the same map. */
  seed(): number
  /** May this player change the rules and the listing? (Not as a guest.) */
  canHost(): boolean
  mode(): GameMode
  isPublic(): boolean
  setPublic(on: boolean): void
  /** The rules changed here: tell the guests. */
  rulesChanged(): void
  /** This player's own room, so it is not offered to them. */
  ownCode(): string
  /** The room this player is in, opening one first if they are in none. Empty if that failed. */
  openGame(): Promise<string>
}

export class MultiplayerPanel {
  readonly root = document.createElement('section')
  private list = document.createElement('div')
  private note = document.createElement('p')
  private open = document.createElement('input')
  private goal = document.createElement('select')
  private rounds = document.createElement('select')
  private respawn = document.createElement('select')
  private loading = false
  private code = document.createElement('p')
  private friends = document.createElement('div')
  private friendNote = document.createElement('p')
  private people: HubFriend[] = []
  /** Friend code to when they were last invited, for the button's "Invited". */
  private invited = new Map<string, number>()

  constructor(slot: HTMLElement, private host: MultiplayerHost, signal: AbortSignal) {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => { const node = document.createElement(tag); node.className = className; node.textContent = text; return node }
    this.root.className = 'mp-panel'

    // Custom game: the rules, the host's to set.
    const custom = el('div', 'mp-card')
    custom.append(el('h3', '', 'Custom game'), el('p', 'mp-hint', 'Your game, your rules. The host sets them; they apply to the player-against-player modes.'))
    const rules = el('div', 'mp-rules')
    const pick = (label: string, select: HTMLSelectElement, values: number[], show: (value: number) => string, set: (value: number) => void) => {
      const wrap = el('label', '', label)
      for (const value of values) { const option = document.createElement('option'); option.value = String(value); option.textContent = show(value); select.append(option) }
      select.addEventListener('change', () => { if (!this.host.canHost()) { this.sync(); return } set(Number(select.value)); this.host.rulesChanged() }, { signal })
      wrap.append(select)
      rules.append(wrap)
    }
    pick('Kills to win', this.goal, KILL_GOALS, value => value ? String(value) : 'Mode default', value => setPvpRules({ goal: value }))
    pick('Rounds to win', this.rounds, ROUND_GOALS, value => String(value), value => setPvpRules({ rounds: value }))
    pick('Respawn', this.respawn, RESPAWNS, value => value ? `${value} s` : 'At once', value => setPvpRules({ respawn: value }))
    const listed = el('label', 'mp-public')
    this.open.type = 'checkbox'
    this.open.addEventListener('change', () => { if (!this.host.canHost()) { this.sync(); return } this.host.setPublic(this.open.checked) }, { signal })
    listed.append(this.open, document.createTextNode(' Public: list my game so anyone on the hub can join'))
    custom.append(rules, listed)

    // Public games: what is open on the relay right now.
    const lobby = el('div', 'mp-card')
    const head = el('div', 'mp-head')
    const refresh = el('button', 'mp-refresh', 'Refresh')
    refresh.type = 'button'
    refresh.addEventListener('click', () => void this.refresh(), { signal })
    head.append(el('h3', '', 'Public games'), refresh)
    this.list.className = 'mp-rooms'
    this.note.className = 'mp-hint'
    this.list.addEventListener('click', event => {
      const code = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-join]')?.dataset.join
      if (code) this.host.join(code)
    }, { signal })
    lobby.append(head, this.list, this.note)

    // Join a friend: they read you their code, you type it. No links, nothing to copy.
    const friend = el('div', 'mp-card')
    friend.append(el('h3', '', 'Join a friend'), el('p', 'mp-hint', 'Ask for their game code (they see it on this page once they open a game) and type it here.'))
    const form = el('form', 'mp-join')
    const entry = document.createElement('input')
    entry.maxLength = 8; entry.placeholder = 'CODE'; entry.autocapitalize = 'characters'; entry.spellcheck = false
    entry.setAttribute('aria-label', 'Game code')
    const go = el('button', '', 'Join')
    go.type = 'submit'
    form.append(entry, go)
    form.addEventListener('submit', event => {
      event.preventDefault()
      const typed = entry.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (typed.length >= 4) this.host.join(typed)
      else entry.focus()
    }, { signal })
    // Typing here must not walk the player about or fire the menu's shortcuts.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) entry.addEventListener(type, event => event.stopPropagation(), { signal })
    this.code.className = 'mp-code'
    friend.append(form, this.code)

    // Friends: the player's Solo Hub friends, each with an Invite button. One click and they get a Join pop-up,
    // in this game if they have it open and in the hub if not. No codes, no links.
    const party = el('div', 'mp-card mp-friends')
    party.append(el('h3', '', 'Friends'), this.friends, this.friendNote)
    this.friends.className = 'mp-people'
    this.friendNote.className = 'mp-hint'
    this.friends.addEventListener('click', event => {
      const code = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-invite]')?.dataset.invite
      if (code) void this.invite(code)
    }, { signal })
    const bridge = hubBridge()
    if (bridge) {
      bridge.onFriends(friends => { if (!signal.aborted) this.showFriends(friends) })
      const ask = () => void bridge.friends().then(friends => { if (!signal.aborted) this.showFriends(friends) }, () => {})
      ask()
      const timer = setInterval(ask, 8000)
      signal.addEventListener('abort', () => clearInterval(timer))
    }
    this.showFriends([])

    this.root.append(party, friend, lobby, custom)
    slot.append(this.root)
    signal.addEventListener('abort', () => this.root.remove())
    this.sync()
  }

  /** The friends list: who is online first, then by name. */
  private showFriends(friends: HubFriend[]) {
    this.people = (Array.isArray(friends) ? friends : []).filter(f => f && typeof f.code === 'string' && typeof f.name === 'string').slice(0, 60)
      .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name))
    const now = Date.now()
    this.friends.replaceChildren(...this.people.map(friend => {
      const row = document.createElement('div')
      row.className = `mp-person${friend.online ? ' online' : ''}`
      const text = document.createElement('div')
      const name = document.createElement('strong')
      name.textContent = friend.name
      const detail = document.createElement('span')
      detail.textContent = friend.online ? (friend.status ? String(friend.status).slice(0, 40) : 'Online') : 'Offline'
      text.append(name, detail)
      const invite = document.createElement('button')
      invite.type = 'button'; invite.dataset.invite = friend.code
      const recent = now - (this.invited.get(friend.code) ?? 0) < 20000
      invite.textContent = !friend.online ? 'Offline' : recent ? 'Invited' : 'Invite'
      invite.disabled = !friend.online || recent
      row.append(text, invite)
      return row
    }))
    this.friendNote.textContent = !hubBridge() ? 'Open Dead Ink from the newest Solo Hub and your friends show up here, each with an Invite button.'
      : this.people.length ? (this.people.some(f => f.online) ? '' : 'Nobody is online right now.')
      : 'No friends yet. Add them in Solo Hub (Friends, then their friend code) and they show up here.'
  }

  /** Invite a friend to the room this player is in, opening one first if need be. */
  private async invite(code: string) {
    const bridge = hubBridge()
    if (!bridge) return
    this.invited.set(code, Date.now())
    this.showFriends(this.people)
    const room = await this.host.openGame()
    const sent = room ? await bridge.invite(code, joinPage(room, this.host.seed())).catch(() => false) : false
    if (!sent) {
      this.invited.delete(code)
      this.friendNote.textContent = room ? 'That invite did not go out. Is Solo Hub still open?' : 'Could not open a game to invite them to. Check your connection and try again.'
    }
    this.showFriends(this.people)
    if (!sent) this.friendNote.textContent = room ? 'That invite did not go out. Is Solo Hub still open?' : 'Could not open a game to invite them to. Check your connection and try again.'
    else setTimeout(() => this.showFriends(this.people), 20500)
  }

  /** Show the rules and the listing as they stand, and lock them for a guest. */
  sync() {
    const mine = this.host.canHost()
    this.goal.value = String(KILL_GOALS.includes(pvpRules.goal) ? pvpRules.goal : 0)
    this.rounds.value = String(ROUND_GOALS.includes(pvpRules.rounds) ? pvpRules.rounds : 5)
    this.respawn.value = String(RESPAWNS.includes(pvpRules.respawn) ? pvpRules.respawn : 3)
    for (const control of [this.goal, this.rounds, this.respawn, this.open]) control.disabled = !mine
    this.open.checked = this.host.isPublic()
    const own = this.host.ownCode()
    this.code.hidden = !own
    this.code.textContent = own ? `Your game code: ${own}` : ''
  }

  async refresh() {
    if (this.loading) return
    this.loading = true
    this.note.textContent = 'Looking for games…'
    const rooms = await listPublicRooms()
    this.loading = false
    const others = (rooms ?? []).filter(room => room.code !== this.host.ownCode())
    this.list.replaceChildren(...others.map(room => {
      const row = document.createElement('div')
      row.className = 'mp-room'
      const text = document.createElement('div')
      const name = document.createElement('strong')
      name.textContent = `${room.name}'s game`
      const detail = document.createElement('span')
      detail.textContent = `${room.mode || MODES.zombies.label}${room.map ? ` · ${room.map}` : ''}${room.started ? ' · in progress' : ' · in the lobby'}`
      text.append(name, detail)
      const count = document.createElement('em')
      count.textContent = `${room.players} / ${room.max}`
      const join = document.createElement('button')
      join.type = 'button'; join.dataset.join = room.code; join.textContent = 'Join'
      row.append(text, count, join)
      return row
    }))
    this.note.textContent = rooms === null ? 'The game server did not answer with a list. It may be restarting, or still on an older version.'
      : others.length ? '' : 'No public games right now. Tick "Public" on yours and others will see it here.'
  }
}

/**
 * A friend's invite, shown over everything: on the menu and in the middle of a game. Join with the button or F2
 * (the mouse is the gun while playing), F3 to wave it away; it goes by itself after half a minute.
 */
export class InvitePrompt {
  readonly root = document.createElement('div')
  private text = document.createElement('p')
  private code = ''
  private seed = 0
  private timer = 0

  constructor(private join: (code: string, seed: number) => void, signal: AbortSignal) {
    this.root.className = 'hub-invite'
    this.root.hidden = true
    this.root.setAttribute('role', 'alertdialog')
    const accept = document.createElement('button')
    accept.type = 'button'; accept.className = 'hub-invite-join'; accept.textContent = 'Join  F2'
    const later = document.createElement('button')
    later.type = 'button'; later.className = 'hub-invite-later'; later.textContent = 'Not now  F3'
    const row = document.createElement('div')
    row.append(accept, later)
    this.root.append(this.text, row)
    document.body.append(this.root)
    accept.addEventListener('click', () => this.accept(), { signal })
    later.addEventListener('click', () => this.hide(), { signal })
    window.addEventListener('keydown', event => {
      if (this.root.hidden || (event.code !== 'F2' && event.code !== 'F3')) return
      event.preventDefault(); event.stopPropagation()
      if (event.code === 'F2') this.accept(); else this.hide()
    }, { signal, capture: true })
    signal.addEventListener('abort', () => { clearTimeout(this.timer); this.root.remove() })
  }

  get showing() { return !this.root.hidden }

  show(invite: HubInvite, ownCode = '') {
    const code = joinCode(invite?.rel)
    if (!code || code === ownCode) return
    this.code = code
    this.seed = joinSeed(invite.rel)
    const name = String(invite.name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 24) || 'A friend'
    this.text.replaceChildren(Object.assign(document.createElement('strong'), { textContent: name }), document.createTextNode(' invited you to their game'))
    this.root.hidden = false
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.hide(), 30000)
  }

  hide() { this.root.hidden = true; clearTimeout(this.timer) }

  private accept() {
    const code = this.code
    this.hide()
    if (code) this.join(code, this.seed)
  }
}
