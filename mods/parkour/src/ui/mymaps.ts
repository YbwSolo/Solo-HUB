import { BLANK_MAP, isOwnId, readEdit, type Edit } from '../game/edit'
import { TIMES_KEY, bestOn, countable, printOf, readTimes } from '../game/mytimes'
import { formatTime } from '../game/run'

/**
 * The menu's My maps page (from 0.56.0): the maps of one's own kept on this computer, each with its sky, how
 * much is on it and the best time on it as it now is. Play opens it to be run from its start against the
 * clock (the editor's page, with the editor put away); Edit opens it in the editor. Nothing here is shared.
 *
 * A map's name is somebody's words: it only ever goes onto the page as text.
 */
export type MyMap = { id: string; name: string; look: string; things: number; countable: boolean; best: number | null; from?: string; by?: string }
/** The maps of one's own on this computer, by name. */
export function myMaps(store: Storage = localStorage): MyMap[] {
  const out: MyMap[] = []
  let times = {}
  try { times = readTimes(store.getItem(TIMES_KEY)) } catch { /* none */ }
  try {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i) ?? '', id = key.startsWith('runaway-edit-own-') ? key.slice(17) : ''
      const e: Edit | null = isOwnId(id) ? readEdit(store.getItem(key), BLANK_MAP) : null
      if (!e?.own || e.own.id !== id) continue
      out.push({ id, name: e.own.name, look: e.own.look, things: e.added.length, countable: countable(e), best: bestOn(times, id, printOf(e)), from: e.own.from, by: e.own.by })
    }
  } catch { /* none */ }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
const clock = (t: number) => formatTime(t, true)

/** Draw the page into `box`: `play` and `edit` are asked with a map's id. */
export function drawMyMaps(box: HTMLElement, skies: Record<string, string>, play: (id: string) => void, edit: (id: string) => void, make: () => void) {
  const maps = myMaps()
  box.replaceChildren()
  if (!maps.length) {
    const none = el('div', 'mm-none')
    none.append(el('p', '', 'You have no maps of your own yet. Make one in the Map editor: press New map there, build it, and put a Start and a Finish on it to run it against the clock.'))
    const go = el('button', 'go', 'Open the Map editor'); go.dataset.mm = 'make'; go.addEventListener('click', make)
    none.append(go); box.append(none)
    return
  }
  for (const m of maps) {
    const row = el('div', 'mm-row'); row.dataset.map = m.id
    const about = el('div', 'mm-about')
    about.append(el('b', '', m.name), el('small', '', `${m.from ? `From Community maps, by ${m.by ?? 'someone'} · ` : ''}${skies[m.look] ?? m.look} · ${m.things} ${m.things === 1 ? 'thing' : 'things'}`))
    const best = el('em', m.best !== null ? 'mm-best' : 'mm-best none', m.best !== null ? `Best ${clock(m.best)}` : m.countable ? 'No time yet' : 'No start and finish yet')
    if (!m.countable) best.title = 'A time is kept once the map has a Start and a Finish (Makes things happen, in the editor).'
    const p = el('button', 'go', 'Play'); p.dataset.mm = 'play'; p.addEventListener('click', () => play(m.id))
    const e = el('button', '', 'Edit'); e.dataset.mm = 'edit'; e.addEventListener('click', () => edit(m.id))
    row.append(about, best, p, e); box.append(row)
  }
}
