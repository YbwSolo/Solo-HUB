import type { MenuExtraPage } from '../../menu'
import { CREW, DEFAULT_CALLOUTS, DEFAULT_CREW, cleanCallouts, cleanLine, pickCallout } from './rules'

/**
 * The crew's own words (Solo Hub, our own): what the crew is called, and the things each player says. They are
 * typed by the players on the Crew page, kept on their own computer, and shouted by their character in a fight
 * and spoken in the cutscenes, for everyone in the room to read. The game writes none of them.
 */
const NAME_KEY = 'dead-ink-crew', LINES_KEY = 'dead-ink-callouts'
const listeners = new Set<() => void>()

export function crewName() {
  try { return cleanLine(localStorage.getItem(NAME_KEY), CREW.nameMax) || DEFAULT_CREW } catch { return DEFAULT_CREW }
}
export function myCallouts(): string[] {
  try { return cleanCallouts(JSON.parse(localStorage.getItem(LINES_KEY) ?? '[]')) } catch { return [] }
}
export function setCrewName(name: string) {
  try { localStorage.setItem(NAME_KEY, cleanLine(name, CREW.nameMax)) } catch { /* for this game only */ }
  listeners.forEach(listener => listener())
}
export function setMyCallouts(lines: readonly string[]) {
  try { localStorage.setItem(LINES_KEY, JSON.stringify(cleanCallouts(lines))) } catch { /* for this game only */ }
  listeners.forEach(listener => listener())
}
export function onCrewChange(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

let turn = Math.floor(Math.random() * 1000)
/** This player's next line: their own in turn, or one of the stock ones. */
export const nextCallout = () => pickCallout(myCallouts(), turn++)

function build(body: HTMLElement) {
  body.classList.add('crew-page')
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => { const node = document.createElement(tag); if (className) node.className = className; node.textContent = text; return node }
  body.append(el('p', 'crew-note', 'Get Back is about your own crew. Name it, and write the things you actually say: your character shouts them in a fight and says them in the cutscenes, and everyone in your game sees them.'))
  const nameLabel = el('label', 'crew-field')
  nameLabel.append(el('span', '', 'Crew name'))
  const name = el('input')
  name.type = 'text'; name.maxLength = CREW.nameMax; name.placeholder = DEFAULT_CREW; name.id = 'crew-name'
  try { name.value = cleanLine(localStorage.getItem(NAME_KEY), CREW.nameMax) } catch { /* empty */ }
  name.addEventListener('input', () => setCrewName(name.value))
  nameLabel.append(name)
  body.append(nameLabel, el('h3', '', 'Your callouts'))
  const own = myCallouts()
  const inputs: HTMLInputElement[] = []
  const save = () => setMyCallouts(inputs.map(input => input.value))
  for (let i = 0; i < CREW.lines; i++) {
    const row = el('label', 'crew-field')
    row.append(el('span', '', String(i + 1)))
    const input = el('input')
    input.type = 'text'; input.maxLength = CREW.lineMax; input.placeholder = DEFAULT_CALLOUTS[i] ?? ''; input.value = own[i] ?? ''
    input.dataset.callout = String(i)
    input.addEventListener('input', save)
    // Typing here must not move the game behind the menu.
    for (const type of ['keydown', 'keyup'] as const) input.addEventListener(type, event => event.stopPropagation())
    inputs.push(input)
    row.append(input)
    body.append(row)
  }
  for (const type of ['keydown', 'keyup'] as const) name.addEventListener(type, event => event.stopPropagation())
  body.append(el('p', 'crew-note dim', 'Left empty, your character uses the stock lines shown in grey.'))
}

export const CREW_PAGE: MenuExtraPage = { id: 'crew', label: 'Crew', title: 'Your crew', build }
