import { ghostKey } from '../game/ownghost'
import { ownKey, writeEdit, isOwnId } from '../game/edit'
import { QUERY_MOST, THUMB_H, THUMB_W, cleanListing, cleanQuery, cleanStats, installed, type Listed, type Sort, type Stats } from '../game/community'
import { myMaps } from './mymaps'

/**
 * Community maps (from 0.57.0): the menu's page of maps others posted, to download and play from My maps, and
 * the editor's way to post one's own. On for everyone from 0.65.0 (Shay chose, 16 December: live, players report,
 * he takes down): a computer with `runaway-community` set to 0 has no page, and a relay started with
 * RUNAWAY_MAPS=0 answers only "off".
 *
 * The relay is asked one thing at a time, each on a connection of its own. What comes back is cleaned before it
 * is shown (`cleanListing`) or kept (`installed`, which runs the game's own `cleanEdit`). A name only ever goes
 * onto the page as text, and a picture only as an image's source.
 */
export const ON_KEY = 'runaway-community'
export const communityOn = () => { try { return localStorage.getItem(ON_KEY) !== '0' } catch { return false } }
/** Where the relay keeps the maps: beside its co-op rooms. */
export function mapsUrl() {
  const coop = (window as unknown as { __SOLO_COOP_URL?: string }).__SOLO_COOP_URL ?? ''
  return /^wss?:\/\//.test(coop) ? coop.replace(/\/coop(\?.*)?$/, '/maps') : ''
}
/** This computer's maker's key: made once, sent with what is posted, so that only this computer can take it off. (An editor's key: the editor's page may write it.) */
export function makerKey() {
  const KEY = 'runaway-edit-maker'
  try {
    let k = localStorage.getItem(KEY) ?? ''
    if (!/^[a-z0-9]{32}$/.test(k)) { k = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); localStorage.setItem(KEY, k) }
    return k
  } catch { return '' }
}
type Reply = { t: string; [k: string]: unknown }
/** Ask the relay one thing: the first answer of one of `want` (or an error, or "off"), or null if none came. */
export function ask(message: Record<string, unknown>, want: string[], wait = 20_000): Promise<Reply | null> {
  const url = mapsUrl()
  if (!url) return Promise.resolve(null)
  return new Promise(done => {
    let ws: WebSocket
    try { ws = new WebSocket(url) } catch { done(null); return }
    const finish = (r: Reply | null) => { clearTimeout(timer); try { ws.close() } catch { /* gone */ } done(r) }
    const timer = setTimeout(() => finish(null), wait)
    ws.onopen = () => ws.send(JSON.stringify(message))
    ws.onmessage = e => { let r: Reply; try { r = JSON.parse(String(e.data)) } catch { return } if (r && (want.includes(r.t) || r.t === 'error' || r.t === 'off')) finish(r) }
    ws.onerror = () => finish(null)
    ws.onclose = () => finish(null)
  })
}
/** What a refusal means, in plain words. */
export const SAYS: Record<string, string> = {
  off: 'Community maps are not open yet.', no_key: 'This computer could not make its key.', no_picture: 'The map\'s picture could not be taken.',
  too_big: 'That map is too big to post: take some pictures out of it.', from_community: 'A map from Community maps cannot be posted again.',
  not_a_map: 'That is not a map that can be posted.', too_many: 'You have twenty maps up already: take one off first.', slow_down: 'That is enough posting for today.',
  not_found: 'That map is not there any more.', not_yours: 'Only the one who posted a map can take it off.',
}
const say = (r: Reply | null) => !r ? 'Community maps could not be reached.' : r.t === 'off' ? SAYS.off : SAYS[String(r.code)] ?? 'That did not work.'

/** The map's picture: the view as it is, made small (smaller again until it is short enough to keep). */
export function thumbFrom(canvas: HTMLCanvasElement): string | null {
  for (const k of [1, 0.84, 0.67, 0.5]) {
    const W = Math.round(THUMB_W * k), H = Math.round(THUMB_H * k), c = document.createElement('canvas'); c.width = W; c.height = H
    const g = c.getContext('2d')!, z = Math.max(W / canvas.width, H / canvas.height), w = canvas.width * z, h = canvas.height * z
    g.drawImage(canvas, (W - w) / 2, (H - h) / 2, w, h)
    const url = c.toDataURL('image/png')
    if (url.length <= 60_000) return url
  }
  return null
}
/** Post a map of one's own (`text`: it as kept). Says how it went. */
export async function post(text: string, name: string, pic: string | null): Promise<{ ok: boolean; said: string }> {
  if (!pic) return { ok: false, said: SAYS.no_picture }
  let by = 'Someone'
  try { by = localStorage.getItem('runaway-name') || by } catch { /* someone */ }
  const r = await ask({ t: 'post', edit: text, name, pic, key: makerKey(), by }, ['posted'])
  return r?.t === 'posted' ? { ok: true, said: `Posted to Community maps as "${name}".` } : { ok: false, said: say(r) }
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
const fresh = () => { for (;;) { const id = Math.random().toString(36).slice(2, 10).padEnd(8, '0'); if (isOwnId(id) && !localStorage.getItem(ownKey(id))) return id } }

/** The page: the list, the downloads waiting, what is installed, and one's own posted maps. */
export class CommunityPage {
  private page = 0
  private list: Listed[] = []
  private more = false
  private yours: Listed[] = []
  private queue: { id: string; name: string; by: string }[] = []
  private busy = false
  private note = ''
  /** What is searched for and in what order (from 0.67.0), and the bar they are typed in: made once, so that typing keeps its place. */
  private q = ''
  private sort: Sort = 'new'
  private bar: HTMLElement
  /** A map's own page (from 0.72.0): the map, and what is on it once the relay has said. */
  private showing: { m: Listed; stats: Stats | null | 'none' } | null = null
  private typing = 0
  constructor(private box: HTMLElement, private play: (id: string) => void) {
    this.bar = el('div', 'cm-bar')
    const find = el('input') as HTMLInputElement
    find.type = 'search'; find.id = 'cm-find'; find.placeholder = 'Find a map or a maker'; find.maxLength = QUERY_MOST; find.spellcheck = false
    const look = () => { clearTimeout(this.typing); const q = cleanQuery(find.value); if (q !== this.q) { this.q = q; void this.open() } }
    find.addEventListener('input', () => { clearTimeout(this.typing); this.typing = window.setTimeout(look, 300) })
    // (Enter, or leaving the box: at once.)
    find.addEventListener('change', look)
    // (Keys typed here are for the box, not the menu's own keys.)
    find.addEventListener('keydown', e => e.stopPropagation())
    const order = el('select') as HTMLSelectElement
    order.id = 'cm-sort'
    for (const [v, t] of [['new', 'Newest'], ['top', 'Most downloaded']]) { const o = el('option', '', t) as HTMLOptionElement; o.value = v; order.append(o) }
    order.addEventListener('change', () => { this.sort = order.value === 'top' ? 'top' : 'new'; void this.open() })
    this.bar.append(find, order)
  }
  /** Open the page: the newest maps, and one's own. */
  async open() {
    this.showing = null
    this.note = 'Looking…'; this.draw()
    const [r, mine] = await Promise.all([ask({ t: 'list', page: 0, q: this.q, sort: this.sort, key: makerKey() }, ['maps']), ask({ t: 'list', page: 0, mine: true, key: makerKey() }, ['maps'])])
    this.page = 0
    this.list = r?.t === 'maps' ? cleanListing(r.maps) : []
    this.more = r?.t === 'maps' && r.more === true
    this.yours = mine?.t === 'maps' ? cleanListing(mine.maps).map((m, i) => ({ ...m, down: Array.isArray(mine.maps) && (mine.maps[i] as { down?: unknown })?.down === true })) : []
    this.note = r?.t === 'maps' ? this.list.length ? '' : this.q ? `No map or maker matches "${this.q}".` : 'Nobody has posted a map yet. Post one of yours from the Map editor.' : say(r)
    this.draw()
  }
  private async next() {
    const r = await ask({ t: 'list', page: this.page + 1, q: this.q, sort: this.sort, key: makerKey() }, ['maps'])
    if (r?.t !== 'maps') { this.note = say(r); this.draw(); return }
    this.page++; this.list.push(...cleanListing(r.maps)); this.more = r.more === true; this.draw()
  }
  /** A map's own page: what is on it, before downloading it (asking does not count as a download). */
  async show(m: Listed) {
    this.showing = { m, stats: null }; this.draw()
    const r = await ask({ t: 'info', id: m.id }, ['info'])
    if (this.showing?.m.id !== m.id) return
    const stats = r?.t === 'info' ? cleanStats(r.stats) : null
    this.showing = { m, stats: stats ?? 'none' }; this.draw()
  }
  private drawPage(box: HTMLElement, m: Listed, stats: Stats | null | 'none') {
    const page = el('div', 'cm-page'); page.dataset.page = m.id
    const back = el('button', 'quiet', '‹ Back to the list'); back.dataset.cm = 'back'; back.addEventListener('click', () => { this.showing = null; this.draw() })
    page.append(back)
    if (m.pic) { const img = el('img'); img.alt = ''; img.src = m.pic; img.className = 'cm-big'; page.append(img) }
    page.append(el('h3', '', m.name), el('p', 'cm-by', `by ${m.by} · posted ${new Date(m.at).toLocaleDateString()} · ${Math.max(1, Math.round(m.size / 1024))} KB · ${m.downloads} ${m.downloads === 1 ? 'download' : 'downloads'}`))
    const list = el('ul', 'cm-stats')
    if (stats === null) list.append(el('li', '', 'Looking at what is on it…'))
    else if (stats === 'none') list.append(el('li', '', 'What is on it could not be read just now.'))
    else {
      const of = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
      const lines = [
        `${of(stats.pieces, 'piece', 'pieces')} built${stats.moving || stats.spinning || stats.deadly ? `: ${[stats.moving ? `${stats.moving} moving` : '', stats.spinning ? `${stats.spinning} spinning` : '', stats.deadly ? `${stats.deadly} deadly` : ''].filter(Boolean).join(', ')}` : ''}`,
        stats.start && stats.finish ? 'A start and a finish: a run against the clock' : stats.start ? 'A start and no finish: for exploring, or for tag' : 'No start: played from where you stand',
        `${of(stats.checkpoints, 'checkpoint', 'checkpoints')} · ${of(stats.diamonds, 'diamond', 'diamonds')}${stats.all ? ' (every one needed for the finish)' : ''}`,
        [stats.portals ? of(stats.portals, 'portal', 'portals') : '', stats.boosts ? of(stats.boosts, 'booster', 'boosters') : '', stats.bounces ? of(stats.bounces, 'bounce pad', 'bounce pads') : ''].filter(Boolean).join(' · '),
        [stats.words ? of(stats.words, 'sign', 'signs') : '', stats.pictures ? of(stats.pictures, 'picture', 'pictures') : ''].filter(Boolean).join(' · '),
      ].filter(Boolean)
      for (const t of lines) list.append(el('li', '', t))
    }
    page.append(list)
    const have = this.installedOf(m.id), waiting = this.queue.findIndex(q => q.id === m.id)
    const get = el('button', have ? '' : 'go', have ? 'Play' : waiting === 0 ? 'Downloading…' : waiting > 0 ? 'Waiting' : 'Download')
    get.dataset.cm = have ? 'play' : 'download'; get.disabled = waiting >= 0
    get.addEventListener('click', () => have ? this.play(have.id) : this.want(m))
    page.append(get)
    box.append(page)
  }
  /** Put a map in the queue; the queue downloads one at a time. */
  want(m: Listed) {
    if (this.queue.some(q => q.id === m.id) || this.installedOf(m.id)) return
    this.queue.push({ id: m.id, name: m.name, by: m.by }); this.draw(); void this.run()
  }
  private installedOf(id: string) { return myMaps().find(q => q.from === id) }
  private async run() {
    if (this.busy) return
    this.busy = true
    while (this.queue.length) {
      const q = this.queue[0]
      this.draw()
      const r = await ask({ t: 'get', id: q.id }, ['map'], 60_000)
      const edit = r?.t === 'map' ? installed(r.edit, q.id, q.by, fresh()) : null
      if (edit?.own) { try { localStorage.setItem(ownKey(edit.own.id), writeEdit(edit)); this.note = `"${edit.own.name}" is installed: play it from here or from My maps.` } catch { this.note = 'There is no room left on this computer for that map.' } }
      else this.note = r?.t === 'map' ? 'That map could not be read.' : say(r)
      this.queue.shift()
    }
    this.busy = false
    this.draw()
  }
  private async report(m: Listed, reason: string) {
    const r = await ask({ t: 'report', id: m.id, reason }, ['reported'])
    this.note = r?.t === 'reported' ? `Reported "${m.name}". Thank you: Shay will look at it.` : say(r); this.draw()
  }
  private async takeOff(m: Listed) {
    const r = await ask({ t: 'remove', id: m.id, key: makerKey() }, ['removed'])
    if (r?.t === 'removed') { this.yours = this.yours.filter(q => q.id !== m.id); this.list = this.list.filter(q => q.id !== m.id); this.note = `"${m.name}" is taken off Community maps.` } else this.note = say(r)
    this.draw()
  }
  private uninstall(id: string) { try { localStorage.removeItem(ownKey(id)); localStorage.removeItem(ghostKey(id)) } catch { /* stays */ } this.draw() }

  draw() {
    const box = this.box
    box.replaceChildren(this.bar)
    if (this.note) box.append(el('p', 'cm-note', this.note))
    if (this.showing) { this.drawPage(box, this.showing.m, this.showing.stats); return }
    const rows = el('div', 'cm-list')
    for (const m of this.list) {
      const row = el('div', 'cm-row'); row.dataset.map = m.id
      if (m.pic) { const img = el('img'); img.alt = ''; img.src = m.pic; img.title = 'What is on it'; img.addEventListener('click', () => void this.show(m)); row.append(img) } else row.append(el('i', 'cm-nopic'))
      const about = el('div', 'cm-about'); about.dataset.cm = 'open'; about.title = 'What is on it'; about.addEventListener('click', () => void this.show(m))
      about.append(el('b', '', m.name), el('small', '', `by ${m.by} · ${Math.max(1, Math.round(m.size / 1024))} KB · ${m.downloads} ${m.downloads === 1 ? 'download' : 'downloads'}`))
      row.append(about)
      const have = this.installedOf(m.id), waiting = this.queue.findIndex(q => q.id === m.id)
      const get = el('button', have ? '' : 'go', have ? 'Play' : waiting === 0 ? 'Downloading…' : waiting > 0 ? 'Waiting' : 'Download')
      get.dataset.cm = have ? 'play' : 'download'; get.disabled = waiting >= 0
      get.addEventListener('click', () => have ? this.play(have.id) : this.want(m))
      const rep = el('select') as HTMLSelectElement; rep.dataset.cm = 'report'; rep.title = 'Report this map to Shay'
      for (const [v, t] of [['', 'Report…'], ['words', 'Rude or hateful words'], ['pictures', 'A picture that should not be there'], ['broken', 'Broken or cannot be finished'], ['other', 'Something else']]) { const o = el('option', '', t) as HTMLOptionElement; o.value = v; rep.append(o) }
      rep.addEventListener('change', () => { if (rep.value) void this.report(m, rep.value) })
      row.append(get, rep)
      rows.append(row)
    }
    box.append(rows)
    if (this.more) { const more = el('button', 'quiet', 'More'); more.dataset.cm = 'more'; more.addEventListener('click', () => void this.next()); box.append(more) }
    if (this.queue.length) { box.append(el('h3', '', 'Downloads')); const q = el('ol', 'cm-queue'); for (const [i, w] of this.queue.entries()) q.append(el('li', '', `${w.name} · ${i ? 'waiting' : 'downloading'}`)); box.append(q) }
    const mine = myMaps().filter(m => m.from)
    box.append(el('h3', '', 'Installed'))
    if (!mine.length) box.append(el('p', 'how', 'Maps you download are kept on this computer and listed here and on My maps.'))
    for (const m of mine) {
      const row = el('div', 'cm-row small'); row.dataset.installed = m.id
      const about = el('div', 'cm-about'); about.append(el('b', '', m.name), el('small', '', `by ${m.by ?? 'someone'}`))
      const p = el('button', 'go', 'Play'); p.dataset.cm = 'play'; p.addEventListener('click', () => this.play(m.id))
      const x = el('button', 'quiet', 'Remove'); x.dataset.cm = 'uninstall'; x.addEventListener('click', () => this.uninstall(m.id))
      row.append(about, p, x); box.append(row)
    }
    if (this.yours.length) {
      box.append(el('h3', '', 'Posted by you'))
      for (const m of this.yours as (Listed & { down?: boolean })[]) {
        const row = el('div', 'cm-row small'); row.dataset.posted = m.id
        const about = el('div', 'cm-about'); about.append(el('b', '', m.name), el('small', '', m.down ? 'Taken down' : `${m.downloads} ${m.downloads === 1 ? 'download' : 'downloads'}`))
        const x = el('button', 'quiet', 'Take it off'); x.dataset.cm = 'takeoff'; x.addEventListener('click', () => void this.takeOff(m))
        row.append(about, x); box.append(row)
      }
    }
  }
}
