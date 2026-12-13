import { SKINS, savePrefs, type Prefs } from '../game/prefs'
import { TATTOOS } from '../look/tattoos'

/**
 * The menu: what you see before a run and when you press Esc. Play, the places you have reached, the loadout
 * (the knife's camo, your skin), settings, and how to play. It only wires up what is in index.html; the game
 * tells it what to show and hears what was chosen.
 */
export type PlaceCard = { name: string; weather: string; colour: number; reached: boolean; best?: number }
export type MenuHost = {
  prefs: Prefs
  camos: { key: string; name: string }[]
  base: string
  onPlay(): void
  onPlace(index: number): void
  onPrefs(): void
}

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

export class Menu {
  constructor(private host: MenuHost) {
    $('#overlay').style.setProperty('--cover', `url(${new URL(`${host.base}menu/cover.jpg`, location.href).href})`)
    // Tabs.
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('#menu nav [data-tab]')]
    const show = (name: string) => {
      document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === `tab-${name}`))
      tabs.forEach(b => b.classList.toggle('on', b.dataset.tab === name))
    }
    tabs.forEach(b => b.addEventListener('click', () => show(b.classList.contains('on') ? 'home' : b.dataset.tab!)))
    $('#menu [data-act="play"]').addEventListener('click', () => { show('home'); host.onPlay() })

    // Loadout: camos and skin.
    const prefs = host.prefs, camos = $('#camos')
    const pick = (key: string) => { prefs.camo = key; savePrefs(prefs); host.onPrefs(); camos.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.key === key)) }
    const add = (key: string, name: string) => {
      const b = document.createElement('button')
      b.dataset.key = key; b.title = name
      if (key) b.style.backgroundImage = `url(${host.base}camos/${key}.jpg)`
      b.innerHTML = `<span>${name}</span>`
      b.classList.toggle('on', prefs.camo === key)
      b.addEventListener('click', () => pick(key))
      camos.append(b)
    }
    add('', 'Factory red')
    for (const c of host.camos) add(c.key, c.name)
    const wrap = $<HTMLInputElement>('#wrap')
    wrap.checked = prefs.wrap === 'full'
    wrap.addEventListener('change', () => { prefs.wrap = wrap.checked ? 'full' : 'handles'; savePrefs(prefs); host.onPrefs() })
    const skins = $('#skins')
    SKINS.forEach((s, i) => {
      const b = document.createElement('button')
      b.title = s.name; b.style.background = `linear-gradient(135deg, ${hex(mix(0xf2c6a8, s.tint))}, ${hex(mix(0xc98f6e, s.tint))})`
      b.classList.toggle('on', prefs.skin === i)
      b.addEventListener('click', () => { prefs.skin = i; savePrefs(prefs); host.onPrefs(); skins.querySelectorAll('button').forEach((x, k) => x.classList.toggle('on', k === i)) })
      skins.append(b)
    })

    // Tattoos: each shown as its sheet, ink on skin.
    const tats = $('#tattoos')
    const ink = (key: string, name: string, draw?: (g: CanvasRenderingContext2D, W: number, H: number) => void) => {
      const b = document.createElement('button')
      b.title = name
      const c = document.createElement('canvas'); c.width = 128; c.height = 170
      const g = c.getContext('2d')!
      g.fillStyle = '#d9a886'; g.fillRect(0, 0, 128, 170)
      if (draw) { const sheet = document.createElement('canvas'); sheet.width = 512; sheet.height = 1024; draw(sheet.getContext('2d')!, 512, 1024); g.globalAlpha = 0.9; g.drawImage(sheet, 0, 0, 512, 680, 0, 0, 128, 170) }
      b.append(c, Object.assign(document.createElement('span'), { textContent: name }))
      b.classList.toggle('on', prefs.tattoo === key)
      b.addEventListener('click', () => { prefs.tattoo = key; savePrefs(prefs); host.onPrefs(); tats.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)) })
      tats.append(b)
    }
    ink('', 'None')
    for (const t of TATTOOS) ink(t.key, t.name, t.draw)

    // Screen toggles.
    const toggles = $('#toggles')
    const toggle = (key: 'minimap' | 'speed' | 'crosshair' | 'arms', label: string) => {
      const row = document.createElement('label')
      const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: prefs[key] })
      input.addEventListener('change', () => { prefs[key] = input.checked; savePrefs(prefs); host.onPrefs() })
      row.append(Object.assign(document.createElement('b'), { textContent: label }), input)
      toggles.append(row)
    }
    toggle('minimap', 'Minimap'); toggle('speed', 'Speed and flow'); toggle('crosshair', 'Crosshair'); toggle('arms', 'Arms and knife')
  }

  /** The places, each a button if it has been reached. */
  setPlaces(places: PlaceCard[], time: (s: number) => string) {
    const box = $('#places')
    box.textContent = ''
    places.forEach((p, i) => {
      const b = document.createElement('button')
      b.style.setProperty('--c', hex(p.colour))
      b.disabled = !p.reached
      b.innerHTML = `<i>${String(i + 1).padStart(2, '0')}</i><span><b>${p.reached ? p.name : 'Not reached yet'}</b><small>${p.reached ? p.weather : 'Run through the rift before it'}</small></span><em>${p.best ? `in by ${time(p.best)}` : ''}</em>`
      b.addEventListener('click', () => this.host.onPlace(i))
      box.append(b)
    })
  }

  /** The best run so far, on the front page. */
  setBests(cells: [string, string][]) {
    $('#bests').innerHTML = cells.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`).join('')
  }
}

/** A swatch for a skin tone: a base skin colour times the tint. */
function mix(base: number, tint: number) {
  const ch = (s: number) => Math.round(((base >> s) & 255) * ((tint >> s) & 255) / 255)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
