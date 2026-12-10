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

const KILL_GOALS = [0, 5, 10, 15, 20, 25, 30, 50]
const ROUND_GOALS = [1, 3, 5, 7, 10]
const RESPAWNS = [0, 1, 3, 5, 10]

export type MultiplayerHost = {
  /** Leave for a public game. */
  join(code: string): void
  /** May this player change the rules and the listing? (Not as a guest.) */
  canHost(): boolean
  mode(): GameMode
  isPublic(): boolean
  setPublic(on: boolean): void
  /** The rules changed here: tell the guests. */
  rulesChanged(): void
  /** This player's own room, so it is not offered to them. */
  ownCode(): string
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

    this.root.append(friend, lobby, custom)
    slot.append(this.root)
    signal.addEventListener('abort', () => this.root.remove())
    this.sync()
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
