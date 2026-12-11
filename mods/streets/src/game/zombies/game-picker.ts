import { MODES, type GameMode } from './pvp'

export type Arena = 'compound' | 'city'
/** What the zombies map is called, everywhere it is named. */
export const MAP_NAME = 'StuckInHell'
export type PickerHost = {
  mode(): GameMode
  arena(): Arena
  /** May this player choose? (A guest follows the host.) */
  canPick(): boolean
  setMode(mode: GameMode): void
  setArena(arena: Arena): void
}

const PLAYERS: Record<GameMode, string> = {
  zombies: '1 to 4 players, together', story: '1 to 4 players, together', ffa: '2 to 4 players', tdm: '2 to 4 players, two teams', duel: '2 players',
  duel2: '4 players, two teams', gun: '2 to 4 players', snipe: '2 to 4 players',
}
/** One small drawing per game, in the game's own pen: black lines on paper, 48 by 48. */
const ICONS: Record<GameMode, string> = {
  story: '<path d="M9 41l5-5M12 33l4 4M15 34L36 9c3-1 5 0 5 0s1 2 0 5L18 37z"/><path d="M22 30l14-17"/>',
  zombies: '<path d="M14 44V27l-4-9 3-2 5 8V9l4-1 1 13 2-15 4 0 0 15 3-12 4 1-2 15 4-6 3 2-6 13v10z"/>',
  ffa: '<circle cx="24" cy="24" r="13"/><path d="M24 5v10M24 33v10M5 24h10M33 24h10"/><circle cx="24" cy="24" r="2" fill="currentColor"/>',
  tdm: '<path d="M10 44V8M10 9h13l-3 6 3 6H10M38 44V8M38 9H27l3 6-3 6h11"/>',
  duel: '<path d="M8 8l22 22M30 30l-5 5M30 30l5-5M36 36l5 5M40 8L18 30M18 30l5 5M18 30l-5-5M12 36l-5 5"/>',
  duel2: '<circle cx="13" cy="13" r="5"/><circle cx="13" cy="35" r="5"/><circle cx="35" cy="13" r="5"/><circle cx="35" cy="35" r="5"/><path d="M24 6v36" stroke-dasharray="3 4"/>',
  gun: '<path d="M6 42h9v-8h9v-8h9v-8h9V8"/><path d="M36 12l6-5 2 7"/>',
  snipe: '<circle cx="24" cy="24" r="17"/><path d="M24 7v34M7 24h34"/><path d="M24 18v12M18 24h12" stroke-width="1.2"/>',
}
const MAPS: { id: Arena; label: string; blurb: string; drawing: string; zombies: boolean }[] = [
  { id: 'compound', label: MAP_NAME, blurb: 'The walled camp, and what is under it', zombies: true,
    drawing: '<path d="M4 50h112M10 50V30h30v20M16 30V20h18v10M52 50V14h8v36M48 14h16M50 14l6-8 6 8M72 50V34h36v16M72 34l18-10 18 10M84 50V40h10v10"/>' },
  { id: 'city', label: 'Paper Street', blurb: 'An abandoned city block: shops, a car park, a bus', zombies: false,
    drawing: '<path d="M4 50h112M8 50V22h18v28M12 28h4M18 28h4M12 36h4M18 36h4M30 50V12h22v38M35 18h4M43 18h4M35 26h4M43 26h4M35 34h4M43 34h4M56 50V28h20v22M60 34h12M60 40h12M80 50V18h14v32M84 24h6M84 32h6M98 50V36h16v14M100 42h12"/>' },
]

/**
 * What Start starts, chosen on a screen of its own: a card for each game, then a card for each map, as the games
 * the players know ask it. By Start there is one button saying what is set; it opens the screen.
 */
export class GamePicker {
  readonly button = document.createElement('button')
  readonly screen = document.createElement('div')
  private modes = new Map<GameMode, HTMLButtonElement>()
  private maps = new Map<Arena, HTMLButtonElement>()
  private note = document.createElement('p')

  constructor(private host: PickerHost, signal: AbortSignal) {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => { const node = document.createElement(tag); node.className = className; node.textContent = text; return node }
    this.button.type = 'button'
    this.button.className = 'game-pick'
    this.button.addEventListener('click', () => this.open(), { signal })

    this.screen.className = 'game-pick-screen'
    this.screen.hidden = true
    this.screen.setAttribute('role', 'dialog')
    this.screen.setAttribute('aria-label', 'Choose a game')
    const sheet = el('div', 'game-pick-sheet')
    const games = el('div', 'game-pick-cards')
    for (const [id, info] of Object.entries(MODES) as [GameMode, { label: string; blurb: string }][]) {
      const card = el('button', 'game-card')
      card.type = 'button'; card.dataset.mode = id
      card.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>`
      card.append(el('strong', '', info.label), el('span', '', info.blurb), el('em', '', PLAYERS[id]))
      card.addEventListener('click', () => { if (this.host.canPick()) { this.host.setMode(id); this.sync() } }, { signal })
      this.modes.set(id, card)
      games.append(card)
    }
    const places = el('div', 'game-pick-cards game-pick-maps')
    for (const map of MAPS) {
      const card = el('button', 'game-card map-card')
      card.type = 'button'; card.dataset.map = map.id
      card.innerHTML = `<svg viewBox="0 0 120 56" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${map.drawing}</svg>`
      card.append(el('strong', '', map.label), el('span', '', map.blurb), el('em', '', map.zombies ? 'Every game' : 'Player against player'))
      card.addEventListener('click', () => { if (this.host.canPick() && !card.disabled) { this.host.setArena(map.id); this.sync() } }, { signal })
      this.maps.set(map.id, card)
      places.append(card)
    }
    const done = el('button', 'game-pick-done', 'Done')
    done.type = 'button'
    done.addEventListener('click', () => this.close(), { signal })
    this.note.className = 'game-pick-note'
    sheet.append(el('h2', '', 'Choose a game'), games, el('h2', '', 'Choose a map'), places, this.note, done)
    this.screen.append(sheet)
    this.screen.addEventListener('click', event => { if (event.target === this.screen) this.close() }, { signal })
    window.addEventListener('keydown', event => {
      if (this.screen.hidden || event.code !== 'Escape') return
      event.preventDefault(); event.stopPropagation()
      this.close()
    }, { signal, capture: true })
    document.body.append(this.screen)
    signal.addEventListener('abort', () => { this.button.remove(); this.screen.remove() })
    this.sync()
  }

  get showing() { return !this.screen.hidden }
  open() { this.sync(); this.screen.hidden = false; (this.modes.get(this.host.mode()) ?? this.button).focus() }
  close() { this.screen.hidden = true; this.button.focus() }

  /** Show what is set, on the button and on the cards, and lock the cards for a guest. */
  sync() {
    const mode = this.host.mode(), mine = this.host.canPick()
    const together = mode === 'zombies' || mode === 'story'
    const arena: Arena = together ? 'compound' : this.host.arena()
    const map = MAPS.find(m => m.id === arena) ?? MAPS[0]
    this.button.replaceChildren(
      Object.assign(document.createElement('small'), { textContent: mine ? 'Game' : 'Game (the host picks)' }),
      Object.assign(document.createElement('strong'), { textContent: MODES[mode].label }),
      Object.assign(document.createElement('span'), { textContent: map.label }),
      Object.assign(document.createElement('em'), { textContent: mine ? 'Change' : 'Look' }))
    for (const [id, card] of this.modes) { card.classList.toggle('picked', id === mode); card.disabled = !mine; card.setAttribute('aria-pressed', String(id === mode)) }
    for (const [id, card] of this.maps) {
      const entry = MAPS.find(m => m.id === id)!
      card.classList.toggle('picked', id === arena)
      card.disabled = !mine || (together && !entry.zombies)
      card.setAttribute('aria-pressed', String(id === arena))
    }
    this.note.textContent = !mine ? 'The host picks the game and the map. You will follow them in.'
      : mode === 'story' ? `Get Back starts in Dead End, the estate east of ${MAP_NAME}. Name your crew and write your callouts on the Crew page.`
      : mode === 'zombies' ? `Zombies is played on ${MAP_NAME} for now. Paper Street is for the player-against-player games.` : ''
  }
}
