import { KNIVES, DEFAULT_KNIFE } from '../game/knives'
import { SPECIALS, specialSwatch } from '../look/specials'
import { FINISHES, SKINS, nearestSkin, savePrefs, type Prefs } from '../game/prefs'
import { SKIN_TONES } from '../look/runner'
import type { Finish } from '../look/viewmodel'
import { Earned } from '../game/earned'
import type { Kind } from '../game/earn'
import { TATTOOS } from '../look/tattoos'

/**
 * The menu: what you see before a run and when you press Esc. Play, the places you have reached, the loadout
 * (the knife's camo and finish, your arms), settings, how to play, and the result of a run. It only wires up
 * what is in index.html; the game tells it what to show and hears what was chosen.
 *
 * What is behind it depends on where you are (`mode`): the cover picture before a run, the game itself (still,
 * and dimmed) once you are in one, your own hands in the loadout, the arms on their stand in the tattoo studio.
 */
type MedalMark = { name: string; colour: number }
export type PlaceCard = { key: string; name: string; weather: string; colour: number; reached: boolean; leg?: number; medal?: MedalMark | null; next?: (MedalMark & { time: number }) | null; /** The feats to do here (game/earn.ts), and whether each is done. */ feats?: { name: string; what: string; points: number; done: boolean }[] }
export type Results = {
  kicker: string; time: string; line: string; cells: [string, string][]
  /** The medal the whole run earned, and what the next one up takes (`bar`: how far towards it, 0 to 1). */
  medal?: MedalMark | null; next?: string | null; bar?: number
  /** The time in seconds, to count up to. */
  seconds?: number
  /** One line to paste to a friend. */
  share: string
  splits: { name: string; colour: number; medal?: MedalMark | null; time: string; delta: string; better: boolean | null }[]
}
/** A leaderboard as the page shows it. */
export type BoardView = { rows: { rank: number; name: string; time: string; when: string; you: boolean; friend: boolean; medal: { name: string; colour: number } | null }[]; you: { rank: number; time: string } | null; with: number; accounts: number }
export type MenuHost = {
  /** On the surf maps: the name of the map Play begins. */
  surf?: () => string
  /** The leaderboards: their names (the whole run first, then each place), and one of them read (null: none to be had; a string: why). */
  boards?: () => string[]
  board?: (index: number, jooka?: boolean) => Promise<BoardView | string>
  prefs: Prefs
  camos: { key: string; name: string }[]
  base: string
  version: string
  onPlay(): void
  onPlace(index: number): void
  onPrefs(): void
  /** The player picks a skin on the Arms page (the runner's body takes it too). */
  onSkin(colour: number): void
  onAgain(): void
  /** Play one of the knife's moves in the loadout. */
  onMove(name: string): void
  /** Open the tattoo studio; false if the arms are not in yet. */
  onStudio(): boolean
  /** A run is under way (so the menu is a pause, over the game). */
  running(): boolean
  /** Where the run in hand stands ("03 · Whiteout · 1:23.4"), for the Resume button. */
  now?(): string
  studioOpen(): boolean
}

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`
const escape = (text: string) => text.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)

/** Fill a slider's track up to its thumb. */
export function syncRanges(root: ParentNode = document) {
  root.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(i => i.style.setProperty('--p', `${(Number(i.value) - Number(i.min)) / (Number(i.max) - Number(i.min)) * 100}%`))
}

export class Menu {
  tab = 'home'
  private placeWired = false
  /** How far the hands in the loadout have been turned by dragging (radians). */
  readonly turn = { x: 0, y: 0 }
  private overlay = $('#overlay')

  constructor(private host: MenuHost) {
    this.overlay.style.setProperty('--cover', `url(${new URL(`${host.base}menu/cover.jpg`, location.href).href})`)
    $('#ver').textContent = `v${host.version}`
    const newsVer = document.querySelector('#news-ver'); if (newsVer) newsVer.textContent = host.version
    $('#cover').style.backgroundImage = 'var(--cover)'
    // The cover leans a little with the pointer.
    this.overlay.addEventListener('pointermove', e => {
      const c = $('#cover')
      c.style.setProperty('--mx', `${((0.5 - e.clientX / innerWidth) * 16).toFixed(1)}px`); c.style.setProperty('--my', `${((0.5 - e.clientY / innerHeight) * 10).toFixed(1)}px`)
    })
    this.snow()
    // The keys: up and down along the menu, Enter to choose, a number for the entry with that number.
    addEventListener('keydown', e => {
      if (this.overlay.hidden || host.studioOpen() || (e.target as HTMLElement).tagName === 'INPUT') return
      const rail = [...document.querySelectorAll<HTMLButtonElement>('.rail .subs button')].filter(b => b.offsetParent !== null)
      const at = rail.indexOf(document.activeElement as HTMLButtonElement)
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); rail[(at + (e.code === 'ArrowDown' ? 1 : rail.length - 1) + (at < 0 && e.code === 'ArrowUp' ? 1 : 0)) % rail.length]?.focus() }
      const digit = /^Digit([1-9])$/.exec(e.code)
      const groups = [...document.querySelectorAll<HTMLButtonElement>('.rail .groups button')].filter(b => b.offsetParent !== null)
      if (digit && !e.ctrlKey && !e.altKey && !e.metaKey && document.body.classList.contains('course')) groups[Number(digit[1]) - 1]?.click()
    })
    document.addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.type === 'range') syncRanges(t.parentElement!) })

    // Tabs.
    document.querySelectorAll<HTMLButtonElement>('#menu [data-tab]').forEach(b => b.addEventListener('click', () => this.show(b.closest('.rail') && b.classList.contains('on') ? 'home' : b.dataset.tab!)))
    // The five tabs along the top: each opens its first page (Play: the lobby).
    document.querySelectorAll<HTMLButtonElement>('#menu [data-group]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.group === 'play') { this.show('home'); return }
      const first = [...document.querySelectorAll<HTMLButtonElement>(`.rail .subs [data-g="${b.dataset.group}"]`)].find(x => !x.hidden && x.dataset.tab && (document.body.classList.contains('course') || !x.classList.contains('course-only')))
      if (first) this.show(first.dataset.tab!)
    }))
    $('#menu [data-act="play"]').addEventListener('click', () => { this.show('home'); host.onPlay() })
    $('#menu [data-act="again"]').addEventListener('click', () => { this.show('home'); host.onAgain() })
    document.querySelectorAll<HTMLButtonElement>('#menu [data-act="studio"]').forEach(b => b.addEventListener('click', () => { host.onStudio() }))
    document.querySelectorAll<HTMLButtonElement>('.show-acts [data-move]').forEach(b => b.addEventListener('click', () => host.onMove(b.dataset.move!)))

    // The hands in the loadout turn when you drag the empty part of the screen.
    let from: { x: number; y: number } | null = null
    const menu = $('#menu')
    menu.addEventListener('pointerdown', e => { if (this.tab === 'loadout' && (e.target === menu || (e.target as HTMLElement).classList.contains('stage'))) { from = { x: e.clientX, y: e.clientY }; menu.setPointerCapture(e.pointerId) } })
    menu.addEventListener('pointermove', e => {
      if (!from) return
      this.turn.x = Math.max(-0.9, Math.min(0.9, this.turn.x + (e.clientX - from.x) * 0.005)); this.turn.y = Math.max(-0.5, Math.min(0.5, this.turn.y + (e.clientY - from.y) * 0.005))
      from = { x: e.clientX, y: e.clientY }
    })
    const drop = () => { from = null }
    menu.addEventListener('pointerup', drop); menu.addEventListener('pointercancel', drop)
    menu.addEventListener('dblclick', e => { if (e.target === menu) { this.turn.x = 0; this.turn.y = 0 } })

    this.loadout()

    // Screen toggles.
    const prefs = host.prefs, toggles = $('#toggles')
    const toggle = (key: 'minimap' | 'speed' | 'crosshair' | 'fps' | 'arms' | 'body' | 'ghost' | 'hints' | 'invertY' | 'calm', label: string) => {
      const row = Object.assign(document.createElement('label'), { className: 'switch-row' })
      const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: prefs[key] })
      input.addEventListener('change', () => { prefs[key] = input.checked; savePrefs(prefs); host.onPrefs() })
      row.append(input, document.createElement('i'), label)
      toggles.append(row)
    }
    toggle('minimap', 'Minimap'); toggle('speed', 'Speed and flow'); toggle('crosshair', 'Crosshair'); toggle('fps', 'Frame rate (frames a second)'); toggle('arms', 'Arms and knife'); toggle('body', 'Your body when you look down'); toggle('ghost', 'Ghost of your best run'); toggle('hints', 'Hints for new moves'); toggle('invertY', 'Invert looking up and down'); toggle('calm', 'Softer flashes')
    $('#fullscreen').addEventListener('click', () => { try { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => {}) } catch { /* not allowed here */ } })
    // How loud.
    const volumes = $('#volumes')
    for (const [key, label] of [['master', 'Everything'], ['move', 'Footsteps, slides and wind'], ['sfx', 'Effects'], ['air', 'Weather and places'], ['music', 'Music']] as const) {
      const row = document.createElement('label')
      const input = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '100', step: '1', value: String(Math.round(prefs.volumes[key] * 100)) })
      const value = Object.assign(document.createElement('span'), { textContent: input.value })
      input.addEventListener('input', () => { prefs.volumes[key] = Number(input.value) / 100; value.textContent = input.value; savePrefs(prefs); host.onPrefs() })
      row.append(Object.assign(document.createElement('b'), { textContent: label }), input, value)
      volumes.append(row)
    }
    syncRanges()
    this.show('home')
  }

  /** Snow over the cover: drawn only while the front page is up. */
  private snow() {
    const canvas = $<HTMLCanvasElement>('#snow'), g = canvas.getContext('2d')!
    const flakes = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() ** 2 * 3.2, v: 0.03 + Math.random() * 0.07, sway: Math.random() * 6.28 }))
    let last = performance.now()
    const draw = (now: number) => {
      requestAnimationFrame(draw)
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      if (this.overlay.hidden || !this.overlay.classList.contains('cover')) return
      if (canvas.width !== innerWidth || canvas.height !== innerHeight) { canvas.width = innerWidth; canvas.height = innerHeight }
      g.clearRect(0, 0, canvas.width, canvas.height)
      const art = $('#cover').offsetHeight
      for (const f of flakes) {
        f.y += f.v * (0.6 + f.r * 0.35) * dt; f.sway += dt * 0.8; f.x += (Math.sin(f.sway) * 0.006 - 0.012) * dt * f.r
        if (f.y > 1.03) { f.y = -0.03; f.x = Math.random() }
        if (f.x < -0.03) f.x = 1.03
        // Only over the art (it starts beside the menu), fainter the smaller the flake.
        const x = 330 + f.x * (canvas.width - 330), y = f.y * art
        g.globalAlpha = (0.25 + f.r * 0.17) * Math.min(1, (1 - f.y) * 5) * Math.min(1, f.x * 6)
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, f.r, 0, 6.3); g.fill()
      }
      g.globalAlpha = 1
    }
    requestAnimationFrame(draw)
  }

  /**
   * Mark what is not yet earned in the loadout (game/earn.ts): each thing that can be earned carries its kind
   * and key, and a locked one says what it takes.
   */
  locks() {
    document.querySelectorAll<HTMLElement>('#menu [data-earn]').forEach(b => {
      const [kind, key] = [b.dataset.earn!.slice(0, b.dataset.earn!.indexOf(':')), b.dataset.earn!.slice(b.dataset.earn!.indexOf(':') + 1)]
      const w = Earned.wants(kind as Kind, key)
      b.classList.toggle('locked', !!w); if (w) b.dataset.need = w; else delete b.dataset.need
    })
  }
  /** Is this thing kept from the player for now? If so, what it takes is said under the page's title. */
  private kept(b: HTMLElement, name: string) {
    const [kind, key] = [b.dataset.earn!.slice(0, b.dataset.earn!.indexOf(':')), b.dataset.earn!.slice(b.dataset.earn!.indexOf(':') + 1)]
    const w = Earned.wants(kind as Kind, key), say = $('#lock-say')
    say.hidden = !w; say.textContent = w ? `${name}: ${w} to have it` : ''
    return !!w
  }

  /** The skin has been chosen (here or on the runner's page): the Arms page shows which. */
  skinIs(colour: number) { const i = nearestSkin(colour); document.querySelectorAll('#skins button').forEach((x, k) => x.classList.toggle('on', k === i)) }

  show(name: string) {
    // (On the run and the surf maps the front page is the lobby, from 0.75.0.)
    if (name === 'home' && document.body.classList.contains('course')) name = 'race'
    this.tab = name
    const g = document.querySelector<HTMLElement>(`.rail .subs [data-tab="${name}"]`)?.dataset.g ?? 'play'
    document.querySelectorAll<HTMLButtonElement>('.rail .groups button').forEach(b => b.classList.toggle('on', b.dataset.group === g))
    $('#menu').dataset.tab = name; $('#menu').dataset.group = g
    this.locks(); $('#lock-say').hidden = true
    if (name === 'board') this.showBoard(this.boardAt)
    // The Unlocks page opens at the level being worked on.
    if (name === 'unlocks') requestAnimationFrame(() => { const next = document.querySelector<HTMLElement>('#ladder .next'), box = $('#ladder'); if (next) box.scrollTop = Math.max(0, next.offsetTop - box.offsetTop - 48) })
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === `tab-${name}`))
    document.querySelectorAll<HTMLButtonElement>('.rail [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name))
    syncRanges()
  }

  /** What is behind the menu just now. */
  mode(): 'cover' | 'pause' | 'show' | 'studio' | 'runner' | 'lobby' {
    const mode = this.host.studioOpen() ? 'studio' : this.tab === 'loadout' ? 'show' : this.tab === 'runner' ? 'runner' : this.tab === 'race' ? 'lobby' : this.host.running() ? 'pause' : 'cover'
    if (this.overlay.dataset.mode !== mode) {
      this.overlay.dataset.mode = mode
      // The Runner studio is laid out like the loadout: the panel to one side, the stage clear.
      for (const m of ['cover', 'pause', 'show', 'studio', 'runner', 'lobby']) this.overlay.classList.toggle(m, m === mode || (m === 'show' && mode === 'runner'))
      const running = this.host.running()
      $('#play-label').textContent = running ? 'Resume' : 'Play'
      const now = running ? this.host.now?.() : ''
      $('#play-sub').textContent = running ? (now ? `Back to ${now}` : 'Back to the run') : this.host.surf ? `Ride ${this.host.surf()}` : 'Start the run'
    }
    return mode
  }

  private loadout() {
    const host = this.host, prefs = host.prefs
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('#lo-tabs button')]
    tabs.forEach(b => b.addEventListener('click', () => {
      tabs.forEach(x => x.classList.toggle('on', x === b))
      document.querySelectorAll('.lo').forEach(p => p.classList.toggle('on', p.id === `lo-${b.dataset.lo}`))
      syncRanges()
    }))

    // Knives (from 0.78.0): the tactical, everybody's; the others earned, the butterfly only from a case (0.88.0).
    const knives = $('#knives')
    const markKnife = () => knives.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.key === (prefs.knife && Earned.has('knife', prefs.knife) ? prefs.knife : DEFAULT_KNIFE)))
    for (const k of KNIVES) {
      const b = document.createElement('button')
      b.dataset.key = k.key; b.dataset.earn = `knife:${k.key}`
      b.innerHTML = `<b>${k.name}</b><small>${k.line}</small>`
      b.addEventListener('click', () => { if (this.kept(b, `${k.name} knife`)) return; prefs.knife = k.key; savePrefs(prefs); host.onPrefs(); markKnife() })
      knives.append(b)
    }
    markKnife()
    // Camos.
    const camos = $('#camos')
    const markCamo = () => camos.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.key === prefs.camo))
    const add = (key: string, name: string, look?: string) => {
      const b = document.createElement('button')
      b.dataset.key = key; b.title = name; b.dataset.earn = `camo:${key}`
      if (look) b.style.background = look; else if (key) b.style.backgroundImage = `url(${host.base}camos/${key}.jpg)`
      b.innerHTML = `<span>${name}</span>`
      b.addEventListener('click', () => { if (this.kept(b, name)) return; prefs.camo = key; savePrefs(prefs); host.onPrefs(); markCamo() })
      camos.append(b)
    }
    add('', 'Factory red', 'linear-gradient(135deg, #d8262e, #7a0f18)')
    // Special skins (look/specials.ts): drawn in code, most with a light that moves.
    for (const sp of SPECIALS) {
      const b = document.createElement('button'), key = `sp:${sp.key}`
      b.dataset.key = key; b.title = `${sp.name}: ${sp.line}`; b.dataset.earn = `skin:${sp.key}`; b.classList.add('special')
      b.style.backgroundImage = `url(${specialSwatch(sp.key)})`
      b.innerHTML = `<span>${sp.name}</span>`
      b.addEventListener('click', () => { if (this.kept(b, `${sp.name} skin`)) return; prefs.camo = key; prefs.wrap = 'full'; const w = document.querySelector<HTMLInputElement>('#wrap'); if (w) w.checked = true; savePrefs(prefs); host.onPrefs(); markCamo() })
      camos.append(b)
    }
    add('steel', 'Bare steel', 'linear-gradient(135deg, #e6e8ec, #8b9098 55%, #c9ccd2)')
    for (const c of host.camos) add(c.key, c.name)
    markCamo()
    const wrap = $<HTMLInputElement>('#wrap')
    wrap.checked = prefs.wrap === 'full'
    wrap.addEventListener('change', () => { prefs.wrap = wrap.checked ? 'full' : 'handles'; savePrefs(prefs); host.onPrefs() })

    // Finish: the ready-made ones, then every dial.
    const finishes = $('#finishes')
    const dials: [keyof Finish & ('metal' | 'polish' | 'coat' | 'pearl' | 'glowPower'), string, number, string][] = [
      ['metal', 'Metal', 1, '#finish-sliders'], ['polish', 'Polish', 1, '#finish-sliders'], ['coat', 'Clear coat', 1, '#finish-sliders'], ['pearl', 'Pearl sheen', 1, '#finish-sliders'], ['glowPower', 'Strength', 3, '#glow-sliders'],
    ]
    const inputs = new Map<string, HTMLInputElement>()
    const tint = $<HTMLInputElement>('#fin-tint'), glow = $<HTMLInputElement>('#fin-glow'), pulse = $<HTMLInputElement>('#fin-pulse')
    const fill = () => {
      const f = prefs.finish
      for (const [key] of dials) { const i = inputs.get(key)!; i.value = String(f[key]); (i.nextElementSibling as HTMLElement).textContent = `${Math.round(f[key] / Number(i.max) * 100)}%` }
      tint.value = hex(f.tint); glow.value = hex(f.glow); pulse.checked = f.pulse
      document.querySelectorAll<HTMLElement>('#fin-on button').forEach(b => b.classList.toggle('on', b.dataset.on === f.glowOn))
      finishes.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.key === prefs.finishKey))
      syncRanges($('#lo-finish'))
    }
    const changed = (key = '') => { prefs.finishKey = key; savePrefs(prefs); host.onPrefs(); fill(); markCamo() }
    for (const f of FINISHES) {
      const b = document.createElement('button'), t = f.finish
      b.dataset.key = f.key; b.title = f.name; b.dataset.earn = `finish:${f.key}`
      // A swatch that hints at the finish: its tint, a streak of light as bright as it is polished, its glow.
      const base = f.camo === 'steel' ? t.tint : mix(0xd8262e, t.tint), shine = Math.round(t.polish * t.metal * 90 + t.polish * 20)
      const sheen = t.pearl > 0 ? 'linear-gradient(120deg, rgba(255,120,220,.5), rgba(120,230,255,.5), rgba(180,255,160,.4))' : 'none'
      b.innerHTML = `<i style="background: ${sheen}, linear-gradient(125deg, ${hex(mix(base, 0x808080))} 0%, ${hex(base)} 38%, rgba(255,255,255,${shine / 100}) 50%, ${hex(base)} 60%, ${hex(mix(base, 0x505050))} 100%); box-shadow: inset 0 0 ${t.glowPower * 14}px ${hex(t.glow)}"></i><span>${f.name}</span>`
      b.addEventListener('click', () => {
        if (this.kept(b, f.name)) return
        prefs.finish = { ...f.finish }
        if (f.camo) prefs.camo = f.camo; else if (prefs.camo === 'steel' && f.key === 'factory') prefs.camo = ''
        changed(f.key)
      })
      finishes.append(b)
    }
    for (const [key, label, max, into] of dials) {
      const row = document.createElement('label')
      const input = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: String(max), step: '0.01' })
      input.addEventListener('input', () => { prefs.finish[key] = Number(input.value); changed() })
      inputs.set(key, input)
      row.append(Object.assign(document.createElement('b'), { textContent: label }), input, document.createElement('span'))
      $(into).append(row)
    }
    tint.addEventListener('input', () => { prefs.finish.tint = parseInt(tint.value.slice(1), 16); changed() })
    glow.addEventListener('input', () => { prefs.finish.glow = parseInt(glow.value.slice(1), 16); if (prefs.finish.glowPower <= 0) prefs.finish.glowPower = 1.5; changed() })
    pulse.addEventListener('change', () => { prefs.finish.pulse = pulse.checked; changed() })
    document.querySelectorAll<HTMLElement>('#fin-on button').forEach(b => b.addEventListener('click', () => { prefs.finish.glowOn = b.dataset.on as Finish['glowOn']; changed() }))
    fill()

    // Arms: skin, and the ready-made sleeves (each shown as its sheet, ink on skin).
    const skins = $('#skins')
    SKINS.forEach((s, i) => {
      const b = document.createElement('button')
      b.title = s.name; b.style.background = hex(SKIN_TONES[i])
      b.classList.toggle('on', prefs.skin === i)
      b.addEventListener('click', () => host.onSkin(SKIN_TONES[i]))
      skins.append(b)
    })
    const tats = $('#tattoos')
    const ink = (key: string, name: string, draw?: (g: CanvasRenderingContext2D, W: number, H: number) => void) => {
      const b = document.createElement('button')
      b.title = name
      const c = document.createElement('canvas'); c.width = 128; c.height = 150
      const g = c.getContext('2d')!
      g.fillStyle = '#d9a886'; g.fillRect(0, 0, 128, 150)
      if (draw) { const sheet = document.createElement('canvas'); sheet.width = 512; sheet.height = 1024; draw(sheet.getContext('2d')!, 512, 1024); g.globalAlpha = 0.9; g.drawImage(sheet, 0, 80, 512, 600, 0, 0, 128, 150) }
      b.append(c, Object.assign(document.createElement('span'), { textContent: name }))
      b.classList.toggle('on', prefs.tattoo === key); b.dataset.earn = `tattoo:${key}`
      b.addEventListener('click', () => { if (this.kept(b, name)) return; prefs.tattoo = key; savePrefs(prefs); host.onPrefs(); tats.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)) })
      tats.append(b)
    }
    ink('', 'None')
    for (const t of TATTOOS) ink(t.key, t.name, t.draw)
  }

  private placeAt = -1
  private placeList: PlaceCard[] = []
  private placeTime: (s: number) => string = String
  /** Show place `i` in the big picture (the two layers take turns, so one fades into the next). */
  private pick(i: number) {
    const places = this.placeList, n = places.length
    if (!n) return
    i = (i + n) % n
    const p = places[i], view = $('#place-view'), layers = view.querySelectorAll<HTMLElement>(':scope > i')
    if (i !== this.placeAt) {
      const front = view.classList.toggle('flip') ? layers[1] : layers[0]
      front.style.backgroundImage = `url(${this.host.base}menu/places/${p.key}.jpg)`
      front.style.animation = 'none'; void front.offsetWidth; front.style.animation = ''
    }
    this.placeAt = i
    view.style.setProperty('--c', hex(p.colour)); view.classList.toggle('locked', !p.reached)
    $('#pv-num').textContent = String(i + 1).padStart(2, '0')
    $('#pv-name').textContent = p.reached ? p.name : 'Not reached yet'
    $('#pv-weather').textContent = p.reached ? p.weather : 'Run through the rift before it'
    $('#pv-best').innerHTML = !p.reached ? '' : `${p.leg ? `Best ${this.placeTime(p.leg)}${p.medal ? ` <u class="medal" style="--m: ${hex(p.medal.colour)}">◆ ${p.medal.name}</u>` : ''}` : 'No time yet'}${p.next ? ` <span>· ${p.next.name} at ${this.placeTime(p.next.time)}</span>` : ''}`
    $('#pv-feats').innerHTML = !p.reached ? '' : (p.feats ?? []).map(f => `<span class="${f.done ? 'done' : ''}" title="${f.what}"><b>${f.done ? '◆' : '◇'} ${f.name}</b><small>${f.done ? 'Done' : `${f.what} · +${f.points}`}</small></span>`).join('')
    const go = $<HTMLButtonElement>('#pv-go')
    go.disabled = !p.reached; go.textContent = this.host.surf ? 'Ride it' : i === 0 ? 'Start the run' : 'Run from here'
    $('#places').querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i))
  }

  /** The places: one shown large, to flick through (the arrows, the keys, the wheel), the rest in a strip under it. */
  setPlaces(places: PlaceCard[], time: (s: number) => string) {
    this.placeList = places; this.placeTime = time
    const box = $('#places')
    box.textContent = ''
    places.forEach((p, i) => {
      const b = document.createElement('button')
      b.style.setProperty('--c', hex(p.colour))
      b.classList.toggle('locked', !p.reached)
      b.innerHTML = `<i style="background-image: url(${this.host.base}menu/places/${p.key}.jpg)"></i><u>${String(i + 1).padStart(2, '0')}</u>${p.medal ? `<em class="medal" style="--m: ${hex(p.medal.colour)}">◆</em>` : ''}`
      b.title = p.reached ? p.name : 'Not reached yet'
      b.addEventListener('click', () => this.pick(i))
      b.addEventListener('dblclick', () => { if (p.reached) { this.show('home'); this.host.onPlace(i) } })
      box.append(b)
    })
    if (!this.placeWired) {
      this.placeWired = true
      const view = $('#place-view')
      view.querySelector('.prev')!.addEventListener('click', () => this.pick(this.placeAt - 1))
      view.querySelector('.next')!.addEventListener('click', () => this.pick(this.placeAt + 1))
      $('#pv-go').addEventListener('click', () => { const i = this.placeAt; this.show('home'); this.host.onPlace(i) })
      let wheelAt = 0
      view.addEventListener('wheel', e => { e.preventDefault(); const now = performance.now(); if (now - wheelAt > 260) { wheelAt = now; this.pick(this.placeAt + (e.deltaY > 0 ? 1 : -1)) } }, { passive: false })
      addEventListener('keydown', e => {
        if (this.overlay.hidden || this.tab !== 'places' || this.host.studioOpen()) return
        if (e.code === 'ArrowRight') this.pick(this.placeAt + 1)
        if (e.code === 'ArrowLeft') this.pick(this.placeAt - 1)
        if (e.code === 'Enter' && document.activeElement === document.body && this.placeList[this.placeAt]?.reached) $('#pv-go').click()
      })
    }
    // Open on the furthest place reached.
    const furthest = this.host.surf ? Math.max(0, places.findIndex(p => p.name === this.host.surf!())) : places.reduce((best, p, i) => p.reached ? i : best, 0)
    this.pick(this.placeAt < 0 ? furthest : this.placeAt)
    // On the front page: straight back to the furthest place reached.
    // (On the surf maps: the first one not ridden yet.)
    const surf = !!this.host.surf, far = surf ? places.find(p => !p.leg) : [...places].reverse().find(p => p.reached), at = far ? places.indexOf(far) : 0, resume = $<HTMLButtonElement>('#resume')
    resume.hidden = !far || (!surf && at === 0)
    if (far && (surf || at > 0)) {
      resume.style.setProperty('--c', hex(far.colour))
      resume.innerHTML = `<i style="background-image: url(${this.host.base}menu/places/${far.key}.jpg)"></i><span><small>${surf ? 'Not ridden yet' : 'Furthest reached · practice'}</small><b>${String(at + 1).padStart(2, '0')} · ${far.name}</b><em>${far.weather}</em></span>`
      resume.onclick = () => this.host.onPlace(at)
    }
  }

  /** The best run so far, across the top. */
  setBests(cells: [string, string][]) {
    $('#bests').innerHTML = cells.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`).join('')
  }

  /** Everything added up. */
  setStats(cells: [string, string][]) { $('#totals').innerHTML = cells.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`).join('') }

  private boardAt = 0
  private boardAsk = 0
  /** The leaderboard page: pick a board, see everyone on it. */
  private boardJooka = false
  private async showBoard(index: number) {
    const names = this.host.boards?.() ?? [], picks = $('#board-picks'), rows = $('#board-rows'), foot = $('#board-foot')
    this.boardAt = index
    // Whose times: every runner's, or the ones made as Jooka (far faster, so they are kept apart).
    const jooka = this.boardJooka
    // (On the surf maps every board is a map, numbered from the first, and Jooka has none: he does not surf.)
    const surf = !!this.host.surf
    picks.innerHTML = (surf ? '' : `<span class="board-who"><button class="${jooka ? '' : 'on'}" data-who="">Runners</button><button class="${jooka ? 'on' : ''}" data-who="jooka">As Jooka</button></span>`)
      + names.map((n, i) => { const no = surf ? i + 1 : i; return `<button class="${i === index ? 'on' : ''}" data-board="${i}">${no ? `<i>${String(no).padStart(2, '0')}</i>` : ''}${n}</button>` }).join('')
    picks.querySelectorAll<HTMLButtonElement>('button[data-board]').forEach(b => b.addEventListener('click', () => void this.showBoard(Number(b.dataset.board))))
    picks.querySelectorAll<HTMLButtonElement>('button[data-who]').forEach(b => b.addEventListener('click', () => { this.boardJooka = b.dataset.who === 'jooka'; void this.showBoard(this.boardAt) }))
    rows.innerHTML = '<p class="how">Asking the hub…</p>'; foot.textContent = ''
    const ask = ++this.boardAsk, got = await (this.host.board?.(index, jooka) ?? Promise.resolve('No leaderboard here.'))
    if (ask !== this.boardAsk) return
    if (typeof got === 'string') { rows.innerHTML = `<p class="how">${got}</p>`; return }
    rows.innerHTML = got.rows.length
      ? got.rows.map(r => `<div class="${r.rank === 1 ? 'first ' : ''}${r.you ? 'you' : ''}"><i>${String(r.rank).padStart(2, '0')}</i><b>${escape(r.name)}${r.you ? ' <u>you</u>' : r.friend ? ' <u class="friend">friend</u>' : ''}</b><span>${r.time}${r.medal ? ` <u class="medal" style="--m: ${hex(r.medal.colour)}" title="${r.medal.name}">◆</u>` : ''}</span><em>${r.when}</em></div>`).join('')
      : `<p class="how">${jooka ? 'Nobody has a time here as Jooka yet. He is the rarest runner: level 20 and gold on every place.' : 'Nobody has a time here yet. Finish it and you are first.'}</p>`
    foot.textContent = `${got.with} of ${got.accounts} Solo Hub ${got.accounts === 1 ? 'account has' : 'accounts have'} a time here.${got.you && got.you.rank > 100 ? ` You are ${got.you.rank}th with ${got.you.time}.` : ''}`
  }

  /** The Unlocks page: where the points come from, and what each level opens (`have`: reached; `next`: the one being worked on). */
  setUnlocks(ledger: [string, string, number][], ladder: { level: string; opens: string; note?: string; state: '' | 'have' | 'next' | 'rare' }[]) {
    $('#ledger').innerHTML = ledger.map(([what, how, pts]) => `<div><small>${what} <em>${how}</em></small><b>${Math.floor(pts).toLocaleString()}</b></div>`).join('')
    $('#ladder').innerHTML = ladder.map(r => `<div class="${r.state}"><b>${r.level}</b><span>${escape(r.opens)}${r.note ? `<small>${escape(r.note)}</small>` : ''}</span></div>`).join('')
  }

  /** Your ten best runs. */
  setRuns(runs: { when: string; time: string; diamonds: string }[]) {
    $('#runs').innerHTML = runs.length ? runs.map((r, i) => `<div class="${i === 0 ? 'first' : ''}"><i>${String(i + 1).padStart(2, '0')}</i><b>${r.time}</b><span>◆ ${r.diamonds}</span><em>${r.when}</em></div>`).join('') : `<p class="how">${this.host.surf ? 'No rides yet. Ride a map to its way out and your time goes here.' : 'No finished runs yet. Run all ten places from the first and your time goes here.'}</p>`
  }

  /** A run is over: its time, what was collected, each place's split against the best. */
  showResults(r: Results) {
    $('#res-kicker').textContent = r.kicker; $('#res-time').textContent = r.time; $('#res-line').textContent = r.line
    const medal = $('#res-medal')
    medal.hidden = !r.medal && !r.next
    medal.style.setProperty('--m', r.medal ? hex(r.medal.colour) : '#5a6070')
    medal.innerHTML = `<i>◆</i><b>${r.medal ? r.medal.name : 'No medal yet'}</b><span>${r.next ?? ''}<u><em style="width: ${Math.round((r.bar ?? 0) * 100)}%"></em></u></span>`
    // The time counts up to where it ended.
    if (r.seconds) {
      const el = $('#res-time'), to = r.seconds, t0 = performance.now(), fmt = this.placeTime
      const tick = (now: number) => { const k = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - k, 3); el.textContent = k < 1 ? fmt(to * e) : r.time; if (k < 1 && this.tab === 'results') requestAnimationFrame(tick); else el.textContent = r.time }
      requestAnimationFrame(tick)
    }
    $('#res-cells').innerHTML = r.cells.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`).join('')
    $('#res-splits').innerHTML = r.splits.map((s, i) => `<div style="--c: ${hex(s.colour)}"><i>${String(i + 1).padStart(2, '0')}</i><b>${s.name}${s.medal ? ` <u class="medal" style="--m: ${hex(s.medal.colour)}" title="${s.medal.name}">◆</u>` : ''}</b><span>${s.time}</span><em class="${s.better === null ? '' : s.better ? 'up' : 'down'}">${s.delta}</em></div>`).join('')
    const share = $<HTMLButtonElement>('#res-share')
    share.textContent = 'Copy to send to a friend'
    share.onclick = () => { void navigator.clipboard?.writeText(r.share).then(() => { share.textContent = 'Copied' }, () => { share.textContent = r.share }) }
    this.show('results')
  }
}

/** One colour times another (a swatch for a skin tone or a tinted finish). */
function mix(base: number, tint: number) {
  const ch = (s: number) => Math.round(((base >> s) & 255) * ((tint >> s) & 255) / 255)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
