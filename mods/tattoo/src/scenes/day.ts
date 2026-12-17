import * as THREE from 'three'
import type { App, Stage } from '../engine/app'
import { B } from '../engine/assets'
import * as sfx from '../engine/audio'
import type { Shop } from './shop'
import { el, hud } from '../ui/dom'
import { INKS, type Design } from '../game/designs'
import { type Career, save, startDay, endDay, recordInfection, buyMachine, buyUpgrade } from '../game/career'
import { levelOf, MACHINES, UPGRADES } from '../game/rules'
import { Session, type Client, type SessionResult } from './session'
import { Ped } from '../look/ped'
import { applyHair } from '../look/hair'
import { applyClothes } from '../look/clothes'

export function flash(d: Design, size = 120): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d')!; g.fillStyle = '#efe6d2'; g.fillRect(0, 0, size, size)
  const s = size / 120; g.setTransform(s, 0, 0, s, 10 * s, 10 * s)
  for (const f of d.fills) { g.fillStyle = INKS[f.ink].hex; g.fill(new Path2D(f.d), 'evenodd') }
  g.lineWidth = 1.8; g.strokeStyle = '#111'; g.lineJoin = 'round'; g.lineCap = 'round'; for (const p of d.lines) g.stroke(new Path2D(p))
  return c
}

export class Day implements Stage {
  private box!: HTMLElement
  private t0 = 0
  private waiting: Ped[] = []
  private crowd = new THREE.Group()
  constructor(private app: App, private shop: Shop, private career: Career, private quit: () => void) {}

  enter() {
    this.shop.night(false)
    if (!this.career.queue.length && this.career.servedToday === 0) startDay(this.career)
    save(this.career)
    this.app.camera.fov = 55; this.app.camera.updateProjectionMatrix()
    this.render()
    sfx.music(true)
    this.app.scene.add(this.crowd)
    void this.showWaiting()
  }
  // the people in the queue, standing about in the shop
  private async showWaiting() {
    const spots = [B(5.0, 0.6, -4.72), B(5.55, 1.5, -4.72), B(7.3, 1.2, -4.72)]
    const list = this.career.queue.slice(0, 3)
    for (let i = 0; i < list.length; i++) {
      const p = await new Ped(list[i].look).load()
      await Promise.all([applyHair(p), applyClothes(p)])
      if (!this.box?.isConnected) return
      p.root.position.copy(spots[i]); p.root.rotation.y = [0.5, 0.25, -0.45][i]   // facing the front of the shop, half turned to you
      this.crowd.add(p.root); this.waiting.push(p)
    }
  }
  update(_dt: number, t: number) {
    if (!this.t0) this.t0 = t
    this.waiting.forEach((p, i) => p.stand(t, i * 1.7))
    const k = (t - this.t0) * 0.05
    const c = this.app.camera
    // the shop floor from the front, drifting slowly along the booths
    c.position.copy(B(6.3 + Math.sin(k) * 0.5, -3.4 + Math.cos(k * 0.7) * 0.25, -3.05))
    c.lookAt(B(6.0 + Math.sin(k * 0.8) * 1.2, 4.0, -3.7))
  }
  exit() { this.box?.remove(); this.app.scene.remove(this.crowd); this.crowd.clear(); this.waiting = [] }

  private render() {
    this.box?.remove()
    const C = this.career, lvl = levelOf(C.rep)
    this.box = hud('day')
    const top = el('div', 'day-top', this.box)
    top.innerHTML = `<div class="brand">TATTOO CAREER SIMULATOR</div>
      <div class="stats"><span>Day <b>${C.day}</b></span><span>£<b>${C.money}</b></span><span>Level <b>${lvl}</b></span><span>Rep <b>${C.rep}</b></span><span class="${C.needleFresh ? 'ok' : 'warn'}">${C.needleFresh ? 'Fresh needle ready' : 'Needle used'}</span></div>`
    const side = el('div', 'day-side', this.box)
    const unread = C.letters.filter(l => !l.read).length
    for (const [label, fn] of [['Laptop', () => this.laptop()], [`Letters${unread ? ` (${unread})` : ''}`, () => this.letters()], ['Portfolio', () => this.gallery()], ['End the day', () => this.endTheDay()], ['Main menu', () => this.quit()]] as const) {
      const b = el('button', 'pill', side); b.textContent = label; b.onclick = () => { sfx.tap(0.3); fn() }; b.onmouseenter = () => sfx.hover()
    }
    const q = el('div', 'day-queue', this.box)
    el('div', 'day-h', q).textContent = C.queue.length ? 'Waiting in the shop' : 'Nobody waiting. End the day when you are ready.'
    const row = el('div', 'day-cards', q)
    C.queue.forEach((cl, i) => {
      const card = el('div', 'client-card', row)
      card.appendChild(flash(cl.design, 140))
      const info = el('div', 'cc-info', card)
      info.innerHTML = `<div class="cc-name">${cl.name}</div><div class="cc-design">${cl.design.name}</div><div class="cc-price">£${cl.price}</div><div class="cc-note">"${cl.chat[0]}"</div>`
      const go = el('button', 'cc-go', card); go.textContent = 'Take them through'
      go.onmouseenter = () => sfx.hover()
      go.onclick = () => { sfx.doorBell(); this.startSession(i) }
    })
  }

  private startSession(i: number) {
    const C = this.career, cl = C.queue[i]
    C.queue.splice(i, 1)
    const kit = { machine: C.machine, needleFresh: C.needleFresh, stationClean: C.stationClean, lastCarrier: C.lastCarrier, upgrades: C.upgrades }
    const s = new Session(this.app, this.shop, C.look, cl, kit, (r) => this.results(cl, r, kit))
    this.app.go(s)
  }

  private results(cl: Client, r: SessionResult, kit: { needleFresh: boolean; stationClean: boolean; lastCarrier: boolean }) {
    const C = this.career
    C.money += cl.price + r.tip; C.rep = Math.max(0, C.rep + r.rep); C.servedToday++; C.pieces++
    C.needleFresh = kit.needleFresh; C.stationClean = kit.stationClean; C.lastCarrier = kit.lastCarrier
    if (r.infected) recordInfection(C, cl.name)
    const img = r.photo.toDataURL('image/jpeg', 0.7)
    C.gallery.push({ day: C.day, design: cl.design.name, stars: r.stars, client: cl.name, img })
    save(C)
    this.app.go(this)
    const ov = el('div', 'overlay results', this.box)
    const pol = el('div', 'polaroid', ov)
    const im = new Image(); im.src = img; pol.appendChild(im)
    el('div', 'pol-cap', pol).textContent = `${cl.name} · ${cl.design.name}`
    const card = el('div', 'res-card', ov)
    const said = r.stars >= 5 ? "That's unreal. I'm telling everyone." : r.stars >= 4 ? 'Love it. Proper clean.' : r.stars >= 3 ? "Yeah, I like it. It'll settle." : r.stars >= 2 ? "It's... a tattoo. Cheers." : "Hm. I'll get it looked at."
    const missed = [!r.hygiene.gloves && 'no gloves', !r.hygiene.newNeedle && 'old needle', !r.hygiene.wrapped && 'machine not wrapped', !r.hygiene.skinCleaned && 'skin not cleaned', !r.hygiene.stationWiped && 'station not wiped'].filter(Boolean)
    card.innerHTML = `<div class="stars">${'★'.repeat(r.stars)}<span>${'★'.repeat(5 - r.stars)}</span></div>
      <div class="said">"${said}"</div>
      <div class="lines"><div>Price <b>£${cl.price}</b></div><div>Tip <b>£${r.tip}</b></div><div>Reputation <b>${r.rep >= 0 ? '+' : ''}${r.rep}</b></div><div>Lines ${Math.round(r.lines * 100)}% · Shading ${Math.round(r.fill * 100)}%</div></div>
      ${missed.length ? `<div class="hyg-warn">Skipped: ${missed.join(', ')}</div>` : '<div class="hyg-ok">Clean job, start to finish.</div>'}`
    const b = el('button', 'pill gold', card); b.textContent = 'Next'; b.onclick = () => { sfx.tap(0.3); ov.remove() }
    sfx.chime(r.stars >= 3)
  }

  private panel(title: string) {
    const ov = el('div', 'overlay', this.box)
    const p = el('div', 'panel', ov)
    const h = el('div', 'panel-h', p); h.innerHTML = `<span>${title}</span>`
    const x = el('button', 'panel-x', h); x.textContent = '×'; x.onclick = () => { ov.remove(); this.render() }
    return el('div', 'panel-body', p)
  }
  private laptop() {
    const C = this.career, lvl = levelOf(C.rep)
    const body = this.panel('Supplies & upgrades')
    el('div', 'sec', body).textContent = 'Machines'
    for (const m of MACHINES) {
      const r = el('div', 'buy', body), own = C.owned.includes(m.id)
      r.innerHTML = `<div><b>${m.name}</b><div class="note">${m.note}</div></div><div class="price">${m.price ? '£' + m.price : 'Yours'}</div>`
      const b = el('button', 'pill', r); b.textContent = C.machine === m.id ? 'In use' : own ? 'Use' : 'Buy'
      b.disabled = C.machine === m.id || (!own && C.money < m.price)
      b.onclick = () => { if (own) { C.machine = m.id; save(C) } else if (buyMachine(C, m.id)) sfx.chime(); this.laptop() }
    }
    el('div', 'sec', body).textContent = 'The shop'
    for (const u of UPGRADES) {
      const r = el('div', 'buy', body), own = C.upgrades.includes(u.id), locked = lvl < u.level
      r.innerHTML = `<div><b>${u.name}</b><div class="note">${u.note}${locked ? ` · needs level ${u.level}` : ''}</div></div><div class="price">£${u.price}</div>`
      const b = el('button', 'pill', r); b.textContent = own ? 'Owned' : 'Buy'
      b.disabled = own || locked || C.money < u.price
      b.onclick = () => { if (buyUpgrade(C, u.id)) sfx.chime(); this.laptop() }
    }
  }
  private letters() {
    const body = this.panel('Letters')
    for (const l of [...this.career.letters].reverse()) {
      const d = el('div', 'letter' + (l.read ? '' : ' unread'), body)
      d.innerHTML = `<div class="lt">${l.title}</div><div class="ld">Day ${l.day}</div><div class="lb">${l.body}</div>`
      l.read = true
    }
    save(this.career)
  }
  private gallery() {
    const body = this.panel('Portfolio')
    const g = el('div', 'gallery', body)
    if (!this.career.gallery.length) g.textContent = 'Your finished pieces will hang here.'
    for (const p of [...this.career.gallery].reverse()) {
      const f = el('div', 'polaroid small', g); const im = new Image(); im.src = p.img; f.appendChild(im)
      el('div', 'pol-cap', f).textContent = `${p.design} · ${'★'.repeat(p.stars)}`
    }
  }
  private endTheDay() {
    const C = this.career
    const { rent } = endDay(C)
    startDay(C)
    save(C)
    this.render()
    const ov = el('div', 'overlay', this.box)
    const card = el('div', 'res-card dayend', ov)
    card.innerHTML = `<div class="big">Day ${C.day - 1} done</div><div class="lines"><div>Rent and bills <b>-£${rent}</b></div><div>In the account <b>£${C.money}</b></div><div>Reputation <b>${C.rep}</b> · level ${levelOf(C.rep)}</div></div>`
    const b = el('button', 'pill gold', card); b.textContent = `Open up for day ${C.day}`; b.onclick = () => { sfx.doorBell(); ov.remove() }
  }
}
void THREE
