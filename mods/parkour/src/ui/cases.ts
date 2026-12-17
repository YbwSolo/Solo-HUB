/**
 * The Cases page (from 0.76.0): open what you have earned. A reel of things runs past and slows on what you got,
 * which is yours for good the moment the case is opened (a page closed in the middle of the reel loses nothing).
 * The rules are game/cases.ts; what can be won is everything not yet earned (game/earned.ts `prizes`).
 */
import { CASE_KEY, CRATES, caseSources, casesLeft, cleanBook, crateOf, inCrate, openCrate, pick, rarityOf, type Book, type Crate, type Prize } from '../game/cases'
import { BOOSTS, BOOST_KEY, cleanBoosts } from '../game/boosts'
import { Earned } from '../game/earned'

const esc = (text: string) => text.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`
const KINDS: Record<string, string> = { boost: 'Boost', skin: 'Special skin', knife: 'Knife', wear: 'Clothes', camo: 'Camo', finish: 'Finish', style: 'Runner', trail: 'Trail', tattoo: 'Sleeve', emote: 'Emote', runner: 'Runner' }
const CARD = 158

export class CasesPage {
  private root = document.querySelector<HTMLElement>('#cases')!
  private book: Book = { opened: 0, won: [] }
  private spinning = false

  constructor(private base: string, private open: () => void) {
    try { this.book = cleanBook(JSON.parse(localStorage.getItem(CASE_KEY) ?? 'null')) } catch { /* a fresh book */ }
    this.root.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-crate]'); if (b) this.spin(crateOf(b.dataset.crate)) })
    document.querySelector('#menu [data-tab="cases"]')?.addEventListener('click', () => this.draw())
    document.querySelector('#cases-note')?.addEventListener('click', () => { this.open(); this.draw() })
    this.draw()
    setInterval(() => this.badge(), 2000)
  }

  get left() { return casesLeft(this.book, Earned.standing.level, Earned.progress) }

  /** The count in the lobby and on the menu. */
  badge() {
    const n = this.left, note = document.querySelector<HTMLElement>('#cases-note'), tab = document.querySelector<HTMLElement>('#menu [data-tab="cases"] small')
    if (note) { note.hidden = n === 0; note.innerHTML = `<b>${n}</b><span>${n === 1 ? 'case' : 'cases'} to open</span>` }
    if (tab) tab.textContent = n ? `${n} to open` : 'Open what you earned'
  }

  private card(p: Prize, win = false) {
    const r = rarityOf(p.level)
    const pic = p.kind === 'boost' ? '<i class="kind boost">+</i>' : p.kind === 'camo' ? `<i style="background-image: url(${this.base}camos/${esc(p.key)}.jpg)"></i>` : `<i class="kind">${esc(KINDS[p.kind] ?? '')}</i>`
    return `<div class="case-card ${win ? 'win' : ''}" style="--r: ${hex(r.colour)}">${pic}<b>${esc(p.name)}</b><small>${r.name} · ${esc(KINDS[p.kind] ?? '')}</small></div>`
  }

  private draw(result: Prize | null = null, crate: Crate | null = null) {
    const n = this.left, pool = Earned.prizes(), boosts = BOOSTS.length
    const recent = this.book.won.slice(-8).reverse().map(w => { const [, name = w] = w.split('|'); return `<li>${esc(name)}</li>` }).join('')
    const crates = CRATES.map(c => {
      const left = c.key === 'boost' ? boosts : inCrate(c, pool).length
      return `<button class="crate" data-crate="${c.key}" style="--r: ${hex(c.colour)}" ${n && !this.spinning ? '' : 'disabled'}><i></i><b>${esc(c.name)}</b><small>${esc(c.line)}</small><em>${c.key === 'boost' ? `${boosts} boosts` : `${left} still to win`}</em><u>Open</u></button>`
    }).join('')
    this.root.innerHTML = `
      <div class="case-top"><div><b>${n}</b><span>${n === 1 ? 'case' : 'cases'} to open</span></div><p class="how">Pick a crate: each case opens one.</p></div>
      <div class="crates">${crates}</div>
      ${result ? '' : `<div class="case-reel"><div class="case-strip">${(crate ? inCrate(crate, pool) : pool).slice(0, 7).map(p => this.card(p)).join('')}</div><u></u></div>`}
      <div class="case-result">${result ? `<p class="kicker">Yours for good</p>${this.card(result, true)}<p class="how">${result.kind === 'boost' ? 'Use it in a run: G puts it in (B picks which).' : `Wear or use it from the ${result.kind === 'camo' || result.kind === 'skin' || result.kind === 'finish' || result.kind === 'tattoo' || result.kind === 'knife' ? 'Loadout' : 'Runner'} page.`}</p>` : ''}</div>
      <ul class="case-from">${caseSources(Earned.standing.level, Earned.progress).map(s => `<li><b>${s.count}</b><span>${esc(s.name)}</span><small>${esc(s.how)}</small></li>`).join('')}</ul>
      <p class="how">Cases come from levels, golds, feats, challenges, surfing and tag. Camos and special skins come only from crates (${pool.length} things still to come): the rarer a thing, the less often it comes. The butterfly knife is in the Weapon crate alone, Mythic, the rarest thing there is. Never sold.</p>
      ${recent ? `<h3>Last opened</h3><ul class="case-won">${recent}</ul>` : ''}`
    this.badge()
  }

  /** Open one: the prize is decided and kept first, then the reel is run to it. */
  private spin(crate: Crate) {
    if (this.spinning || !this.left) return
    const all = Earned.prizes(), boosts: Prize[] = BOOSTS.map(b => ({ kind: 'boost', key: b.key, name: b.name, level: b.level }))
    const things = crate.key === 'boost' ? [] : inCrate(crate, all)
    const pool = things.length ? things : boosts, win = openCrate(crate, all, boosts, Math.random(), Math.random(), Math.random(), Math.random())
    if (!win) return
    if (win.kind === 'boost') {
      // (A boost is kept as a count, used up in a run.)
      let book = {}; try { book = cleanBoosts(JSON.parse(localStorage.getItem(BOOST_KEY) ?? 'null')) } catch { /* a fresh one */ }
      const b = book as Record<string, number>; b[win.key] = Math.min(99, (b[win.key] ?? 0) + 1)
      try { localStorage.setItem(BOOST_KEY, JSON.stringify(b)) } catch { /* not kept */ }
    } else Earned.own([`${win.kind}:${win.key}`])
    this.book = { opened: this.book.opened + 1, won: [...this.book.won, `${win.kind}:${win.key}|${win.name}`].slice(-200) }
    try { localStorage.setItem(CASE_KEY, JSON.stringify(this.book)) } catch { /* not kept */ }
    this.spinning = true
    this.draw(null, crate)
    const strip = this.root.querySelector<HTMLElement>('.case-strip')!, reel = this.root.querySelector<HTMLElement>('.case-reel')!
    const at = 38, cards: Prize[] = []
    for (let i = 0; i < 44; i++) cards.push(i === at ? win : pick(pool, Math.random(), Math.random()) ?? win)
    strip.innerHTML = cards.map(p => this.card(p)).join('')
    strip.style.transition = 'none'; strip.style.transform = 'translateX(0)'
    const to = at * CARD + CARD / 2 - reel.clientWidth / 2 + (Math.random() - 0.5) * (CARD - 30)
    requestAnimationFrame(() => requestAnimationFrame(() => { strip.style.transition = 'transform 5.6s cubic-bezier(0.1, 0.72, 0.12, 1)'; strip.style.transform = `translateX(${-to}px)` }))
    const done = () => { if (!this.spinning) return; this.spinning = false; this.draw(win, crate) }
    strip.addEventListener('transitionend', done, { once: true })
    setTimeout(done, 6400)
  }
}
