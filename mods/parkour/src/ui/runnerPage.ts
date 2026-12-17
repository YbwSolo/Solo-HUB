/**
 * The Runner studio: your runner on a turntable, running on the spot with its trail streaming, and everything
 * about how it looks under your hand. What you make here is what the others see when you race, the shape of
 * your ghost, and who stands in your photographs.
 */
import { EMOTES } from '../look/emotes'
import * as THREE from 'three'
import { RunnerFigure, SKIN_TONES, cleanLook, type RunnerLook } from '../look/runner'
import { BARE, CLOTHES, DEFAULT_DYE, SLOTS, SLOT_NAMES, WORN, piece, type Slot } from '../look/clothes'
import { OUTFITS_MOST, outfitCode, outfitFrom, outfitIs, outfits, randomOutfit, removeOutfit, saveOutfit } from '../look/outfits'
import { clearDesign, hasDesign } from '../look/designs'
import { hasBodyInk } from '../look/bodyink'

const SWATCHES = [0x8fe6ff, 0xffffff, 0xff2d46, 0xff7a2a, 0xffd36a, 0x8dff9a, 0x3dff8a, 0x4a7dff, 0xb26bff, 0xff5cc0, 0x20242c]
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

/** The turntable the studio draws. */
import { Earned } from '../game/earned'

export class RunnerStage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60)
  readonly figure: RunnerFigure
  private ring: THREE.Mesh
  private clock = 0
  private drift = new THREE.Vector3()
  /** Dragged round by hand, on top of its slow turn. */
  turn = 0

  constructor(look: RunnerLook) {
    this.figure = new RunnerFigure(look, true)
    this.scene.add(this.figure.root, new THREE.HemisphereLight(0xdfe8ff, 0x20222a, 1.0))
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 4, 3); this.scene.add(key)
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.78, 64), new THREE.MeshBasicMaterial({ color: look.body, transparent: true, opacity: 0.8, side: THREE.DoubleSide }))
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.005
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), new THREE.MeshBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.55 }))
    disc.rotation.x = -Math.PI / 2
    this.scene.add(disc, this.ring)
    this.camera.position.set(0, 1.25, 5.5); this.camera.lookAt(0, 0.98, 0)
  }

  apply(look: RunnerLook) { this.figure.apply(look); (this.ring.material as THREE.MeshBasicMaterial).color.setHex(look.body) }

  update(dt: number, env: THREE.Texture, width: number, height: number) {
    this.scene.environment = env
    this.clock += dt
    // Off to the right of the page's panel, three-quarters on, turning a little.
    this.camera.aspect = width / height; this.camera.setViewOffset(width, height, -width * 0.35, 0, width, height); this.camera.updateProjectionMatrix()
    const yaw = 2.5 + Math.sin(this.clock * 0.35) * 0.5 + this.turn
    this.figure.pivot.rotation.y = yaw
    // The ground goes by behind it: the way it faces is (-sin, 0, -cos), so the trail drifts the other way.
    this.drift.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(6.5)
    // (An emote is shown standing, turned to face you; then it runs again.)
    if (this.figure.cheering) { this.figure.pivot.rotation.y = Math.PI + this.turn; this.figure.run(dt, 0, this.drift.set(0, 0, 0)) }
    else this.figure.run(dt, 11, this.drift)
  }
  /** Show an emote (look/emotes.ts) on the figure. */
  emote(key: string) { this.figure.cheer(key) }
}

export class RunnerPage {
  private root = document.querySelector<HTMLElement>('#runner-page')!
  private tab = 'body'
  /** The outfit code in the box, and what was last said about it. */
  private code = ''
  private said = ''
  /** Which slot the Clothes part is showing. */
  private slot: Slot = 'top'
  /** The player wants to tattoo the runner's body (the tattoo studio's Full body half). */
  onInk: () => void = () => {}
  /** Making the runner for the first time: `done` is called when the player says it is ready. */
  making: (() => void) | null = null
  constructor(private look: RunnerLook, private changed: (look: RunnerLook) => void, private stage: () => RunnerStage) {
    this.draw()
    this.root.addEventListener('click', e => {
      const t = e.target as HTMLElement
      if (t.closest('#runner-done')) { const done = this.making; this.making = null; this.draw(); done?.(); return }
      const w = t.closest<HTMLElement>('[data-wear]')
      if (w) {
        const [slot, key] = w.dataset.wear!.split(':'), part = { wear: { ...this.look.wear, [slot]: key } }
        // Not yet earned: it is tried on for a moment, and what it takes is said.
        if (key && !Earned.has('wear', `${slot}-${key}`)) this.tryOn(part, `${piece(slot as Slot, key)?.name ?? 'This'}: ${Earned.wants('wear', `${slot}-${key}`)} to wear it`)
        else this.set(part)
        return
      }
      const who = t.closest<HTMLElement>('[data-who]')
      if (who) {
        const w = who.dataset.who === 'jooka' || who.dataset.who === 'shory' ? who.dataset.who : ''
        if (!w) this.set({ figure: 'ped', who: '' })
        else if (Earned.has('runner', w)) this.set({ figure: 'ped', who: w, style: 'light' })
        else this.tryOn({ figure: 'ped', who: w, style: 'light' }, w === 'jooka' ? `Jooka, the rarest runner: ${Earned.wants('runner', 'jooka')}` : `S Hory: ${Earned.wants('runner', 'shory')} (Epic)`)
        return
      }
      const d = t.closest<HTMLElement>('[data-dye]')
      if (d) { const [slot, c] = d.dataset.dye!.split(':'); this.set({ dye: { ...this.look.dye, [slot]: Number(c) } }); return }
      const pt = t.closest<HTMLElement>('[data-part]')
      if (pt) { this.tab = pt.dataset.part!; this.draw(); const el = this.root.querySelector('.runner-part'); if (el) el.scrollTop = 0; return }
      if (t.closest('[data-ink]')) { this.onInk(); return }
      const sl = t.closest<HTMLElement>('[data-slot]')
      if (sl) { this.slot = sl.dataset.slot as Slot; this.draw(); return }
      const ds = t.closest<HTMLElement>('[data-design]')
      if (ds) { this.onDesign(ds.dataset.design as Slot); return }
      const of = t.closest<HTMLElement>('[data-outfit]')
      if (of) {
        const what = of.dataset.outfit!
        if (what === 'save') { saveOutfit(this.look.wear, this.look.dye); this.draw() }
        else if (what === 'random') { const o = randomOutfit(Math.random, (slot, key) => Earned.has('wear', `${slot}-${key}`)); this.set({ wear: { ...this.look.wear, ...o.wear }, dye: { ...this.look.dye, ...o.dye } }) }
        else if (what === 'white') this.set({ dye: { ...this.look.dye, ...Object.fromEntries(WORN.map(sl => [sl, piece(sl, this.look.wear[sl])?.metal ? DEFAULT_DYE[sl] : 0xffffff])) } })
        else if (what === 'copy') {
          // The code is put in the box as well, for where the clipboard is not allowed.
          const code = outfitCode(this.look.wear, this.look.dye); this.code = code; this.said = 'Copied: send it to a friend'
          try { void navigator.clipboard?.writeText(code).catch(() => { this.said = 'Copy it from the box'; this.draw() }) } catch { this.said = 'Copy it from the box' }
          this.draw(); this.root.querySelector<HTMLInputElement>('#fit-code')?.select()
        }
        else if (what === 'paste') {
          const o = outfitFrom(this.root.querySelector<HTMLInputElement>('#fit-code')?.value ?? '')
          if (o) { this.code = ''; this.said = 'Wearing it'; this.set({ wear: { ...this.look.wear, ...o.wear }, dye: { ...this.look.dye, ...o.dye } }) } else { this.said = 'That is not an outfit code'; this.draw() }
        }
        else if (what.startsWith('x')) { removeOutfit(Number(what.slice(1))); this.draw() }
        else { const o = outfits()[Number(what)]; if (o) this.set({ wear: { ...this.look.wear, ...o.wear }, dye: { ...this.look.dye, ...o.dye } }) }
        return
      }
      const pl = t.closest<HTMLElement>('[data-plain]')
      if (pl) { const slot = pl.dataset.plain as Slot; clearDesign(slot, this.look.wear[slot]); this.set({}); return }
      const em = t.closest<HTMLElement>('[data-emote]')
      if (em) {
        const key = em.dataset.emote ?? ''
        // Not yet earned: it is shown once, and what it takes is said; nothing is kept.
        if (key && !Earned.has('emote', key)) { this.note = `${em.textContent}: ${Earned.wants('emote', key)} to have it`; this.draw() }
        else { this.note = ''; this.set({ emote: key }) }
        this.stage().emote(key)
        return
      }
      const mv = t.closest<HTMLElement>('[data-move]')
      if (mv) { this.stage().figure.show(mv.dataset.move!); return }
      const b = t.closest<HTMLElement>('[data-set]')
      if (!b) return
      const [key, value] = b.dataset.set!.split(':')
      const part = { [key]: /^\d+$/.test(value) ? Number(value) : value } as Partial<RunnerLook>
      if ((key === 'style' || key === 'trail') && !Earned.has(key, value)) { this.tryOn(part, `${b.textContent}: ${Earned.wants(key, value)} to have it`); return }
      this.set(part)
    })
    this.root.addEventListener('input', e => {
      const t = e.target as HTMLInputElement
      if (t.dataset.dyeHue) { this.set({ dye: { ...this.look.dye, [t.dataset.dyeHue]: new THREE.Color().setHSL(Number(t.value) / 360, 0.85, 0.5).getHex() } }, false); return }
      if (t.dataset.hue) this.set({ [t.dataset.hue]: new THREE.Color().setHSL(Number(t.value) / 360, 0.95, 0.62).getHex() } as Partial<RunnerLook>, false)
      if (t.id === 'runner-aura') this.set({ aura: Number(t.value) / 100 }, false)
    })
    this.root.addEventListener('change', e => { if ((e.target as HTMLElement).id === 'fit-code') { this.code = (e.target as HTMLInputElement).value.replace(/[^A-Za-z0-9.~-]/g, '').slice(0, 200); return } this.draw() })
    // Drag anywhere off the panel to turn it.
    let drag: number | null = null
    addEventListener('pointerdown', e => { if (this.root.offsetParent && !(e.target as HTMLElement).closest('.panel, .rail, button, input')) drag = e.clientX })
    addEventListener('pointermove', e => { if (drag !== null && this.root.offsetParent) { this.stage().turn += (e.clientX - drag) * 0.01; drag = e.clientX } })
    addEventListener('pointerup', () => { drag = null })
  }

  /** The player wants to design the piece in a slot (the clothes studio). */
  onDesign: (slot: Slot) => void = () => {}
  /** The skin, chosen from outside (the Arms page): the runner's body and the arms are one skin. The stage is not made for it. */
  skin(colour: number) { this.look = cleanLook({ ...this.look, skin: colour }); this.changed(this.look); if (this.root.offsetParent) this.draw() }
  /** The look as it now is; and a colour for a slot's piece from outside (the studio's cloth colour). */
  get current() { return this.look }
  dye(slot: Slot, colour: number) { this.set({ dye: { ...this.look.dye, [slot]: colour } }, false) }
  /** Draw the page again and dress the runner again (a design was made or taken off). */
  again() { this.set({}) }

  /** Start the first-run creator: the ped, in the first outfit, and a Done button. */
  create(done: () => void) { this.making = done; this.set({ figure: 'ped', style: 'light' }) }

  /** Something not yet earned, shown on the stage for a few seconds; nothing is kept, and it is taken off again. */
  private trying: ReturnType<typeof setTimeout> | null = null
  private note = ''
  private tryOn(part: Partial<RunnerLook>, note: string) {
    if (this.trying) clearTimeout(this.trying)
    this.stage().apply(cleanLook({ ...this.look, ...part }))
    this.note = note
    this.trying = setTimeout(() => { this.trying = null; this.note = ''; this.stage().apply(this.look); this.draw() }, 9000)
    this.draw()
  }

  private set(part: Partial<RunnerLook>, redraw = true) {
    if (this.trying) { clearTimeout(this.trying); this.trying = null; this.note = '' }
    const next = cleanLook({ ...this.look, ...part })
    // Whatever way it came (an outfit, a code, a surprise): a piece not yet earned stays off, and it is said.
    const not: string[] = []
    for (const slot of SLOTS) {
      const key = next.wear[slot]
      if (key && key !== this.look.wear[slot] && !Earned.has('wear', `${slot}-${key}`)) { not.push(`${piece(slot, key)?.name ?? key} (${Earned.wants('wear', `${slot}-${key}`)})`); next.wear[slot] = this.look.wear[slot]; next.dye[slot] = this.look.dye[slot] }
    }
    if (not.length) this.said = `Not yours yet: ${not.join(', ')}`
    if (next.who && !Earned.has('runner', next.who)) next.who = ''
    if (!Earned.has('style', next.style)) next.style = this.look.style
    if (!Earned.has('trail', next.trail)) next.trail = this.look.trail
    this.look = next
    this.stage().apply(this.look)
    this.changed(this.look)
    if (redraw) this.draw()
  }

  private draw() {
    const l = this.look
    const swatches = (key: 'body' | 'trim' | 'trailColour') => `<div class="swatches">${SWATCHES.map(c => `<button data-set="${key}:${c}" class="${l[key] === c ? 'on' : ''}" style="--c: ${hex(c)}" aria-label="${hex(c)}"></button>`).join('')}<input type="range" class="hue" data-hue="${key}" min="0" max="360" value="${Math.round(new THREE.Color(l[key]).getHSL({ h: 0, s: 0, l: 0 }).h * 360)}"></div>`
    const ped = l.figure === 'ped', whole = ped && !!l.who, jooka = ped && l.who === 'jooka'
    // A thing not yet earned: marked, with what it takes.
    const lock = (kind: 'wear' | 'style' | 'trail' | 'runner' | 'emote', key: string) => { const w = Earned.wants(kind, key); return w ? ` locked" data-need="${w}` : '' }
    const pick = (key: 'figure' | 'style' | 'head' | 'trail', options: [string, string][]) => `<div class="picks">${options.map(([v, name]) => `<button data-set="${key}:${v}" class="${l[key] === v ? 'on' : ''}${key === 'style' || key === 'trail' ? lock(key, v) : ''}">${name}</button>`).join('')}</div>`
    const DYES = [0xffffff, 0xc9ccd1, 0x6c7078, 0x17181b, 0xb01030, 0xff7a2a, 0xffd36a, 0x2f8f4e, 0x1f6fff, 0x16207a, 0x7a3cff, 0xff5cc0, 0x6b4a2f]
    const wear = (slot: Slot) => {
      const key = l.wear[slot], c = l.dye[slot]
      return `<h3>${SLOT_NAMES[slot]}</h3><div class="picks">${BARE[slot] ? `<button data-wear="${slot}:" class="${key ? '' : 'on'}">None</button>` : ''}${CLOTHES[slot].map(p => `<button data-wear="${slot}:${p.key}" class="${p.key === key ? 'on' : ''}${lock('wear', `${slot}-${p.key}`)}">${p.name}</button>`).join('')}</div>`
        + (key ? `<div class="swatches cloth">${DYES.map(d => `<button data-dye="${slot}:${d}" class="${d === c ? 'on' : ''}" style="--c: ${hex(d)}" aria-label="${hex(d)}"></button>`).join('')}<input type="range" class="hue" data-dye-hue="${slot}" min="0" max="360" value="${Math.round(new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }).h * 360)}"></div>` : '')
        + (key && slot !== 'hair' ? `<div class="design"><button data-design="${slot}" class="feature"><b>${hasDesign(slot, key) ? 'Edit your design' : 'Design it'}</b><small>Draw on it, add images and text</small></button>${hasDesign(slot, key) ? `<button data-plain="${slot}" class="quiet">Plain again</button>` : ''}</div>` : '')
    }
    // The saved outfits: a chip each (its top's name, and the colours of the top, trousers and shoes), and the ways to start one.
    const fits = () => {
      const list = outfits(), on = outfitIs(l.wear, l.dye)
      const chip = (o: (typeof list)[number], i: number) => `<span class="fit${i === on ? ' on' : ''}"><button data-outfit="${i}" title="Wear this outfit">${(['top', 'legs', 'feet'] as Slot[]).map(sl => `<i style="--c: ${hex(o.dye[sl] ?? 0xffffff)}"></i>`).join('')}<b>${piece('top', o.wear.top ?? '')?.name ?? 'Outfit'}</b>${o.from ? `<small>from ${o.from}</small>` : ''}</button><button data-outfit="x${i}" class="x" aria-label="Forget this outfit" title="Forget this outfit">×</button></span>`
      return `<h3>Outfits</h3><div class="fits">${list.map(chip).join('')}${on < 0 && list.length < OUTFITS_MOST ? '<button data-outfit="save" class="add">Save this outfit</button>' : ''}<button data-outfit="random" class="quiet">Surprise me</button><button data-outfit="white" class="quiet">All white</button></div>
        <div class="fit-share"><button data-outfit="copy" class="quiet">Copy this outfit's code</button><input id="fit-code" type="text" spellcheck="false" autocomplete="off" maxlength="200" placeholder="Paste a friend's outfit code" value="${this.code}"><button data-outfit="paste" class="quiet">Wear it</button>${this.said ? `<small>${this.said}</small>` : '<small>Pieces and colours travel in a code; designs stay with whoever drew them.</small>'}</div>`
    }
    const MOVES = [['jump', 'Jump'], ['slide', 'Slide'], ['flip', 'Flip'], ['flip-twist', 'Twist'], ['flip-kick', 'Flip kick'], ['wall-r', 'Wall run'], ['wall-l', 'Wall run, left'], ['vault', 'Vault'], ['roll', 'Roll'], ['land-roll', 'Land and roll'], ['land', 'Hard landing']]
    // The page in parts, so nothing is a long way down: who it is, what it wears, how it shows, what it does.
    const tabs: [string, string][] = whole ? [['body', l.who === 'jooka' ? 'Jooka' : 'S Hory'], ['style', 'Style'], ['moves', 'Moves']] : ped ? [['body', 'Body'], ['clothes', 'Clothes'], ['style', 'Style'], ['moves', 'Moves']] : [['body', 'Figure'], ['style', 'Style']]
    // Who it is: the runner you dress, a figure of light, or (the rarest thing to earn) Jooka. Not while the first runner is being made.
    const figures = `<div class="picks"><button data-who="" class="${ped && !whole ? 'on' : ''}">Runner</button><button data-set="figure:light" class="${ped ? '' : 'on'}">Of light</button>${this.making ? '' : `<button data-who="shory" class="${l.who === 'shory' && ped ? 'on' : ''}${lock('runner', 'shory')}">S Hory</button><button data-who="jooka" class="${jooka ? 'on' : ''}${lock('runner', 'jooka')}">Jooka</button>`}</div>`
    const st = Earned.standing
    if (!tabs.some(([k]) => k === this.tab)) this.tab = 'body'
    const part: Record<string, string> = {
      body: `<h3>Figure</h3>${figures}`
        + (l.who === 'shory' && ped ? `<p class="how"><b>S Hory</b> comes as he is: his own white fit, his mask and the blade on his back. Won from a case (Epic). He runs like you do, so his runs count as yours.</p>` : jooka ? `<p class="how"><b>Jooka</b> comes as he is: his own clothes, his crow over his head, and a great deal more speed, which builds and builds. His runs are their own kind: they go on leaderboards of their own (Leaderboard, As Jooka) and do not count for your best or your medals. In a race he runs like everyone else.</p>` : ped ? `<h3>Skin</h3><div class="swatches">${SKIN_TONES.map(c => `<button data-set="skin:${c}" class="${l.skin === c ? 'on' : ''}" style="--c: ${hex(c)}" aria-label="${hex(c)}"></button>`).join('')}</div>${wear('hair')}
          <div class="design"><button data-ink class="feature"><b>${hasBodyInk() ? 'Edit your body tattoos' : 'Tattoo your body'}</b><small>Face, neck, chest, anywhere: the others' view of you</small></button></div>`
          : `<h3>Head</h3>${pick('head', [['bare', 'Bare'], ['hood', 'Hood'], ['cap', 'Cap']])}`),
      clothes: `${fits()}<div class="slots">${WORN.map(sl => `<button data-slot="${sl}" class="${sl === this.slot ? 'on' : ''}${l.wear[sl] ? '' : ' none'}">${SLOT_NAMES[sl]}</button>`).join('')}</div>${wear(this.slot)}`,
      style: `<h3>${ped ? 'Your colour' : 'Colour'}</h3>${swatches('body')}${ped ? '' : `<h3>Trim</h3>${swatches('trim')}`}
        ${jooka ? '' : `<h3>Made of</h3>${pick('style', [['light', ped ? 'Itself' : 'Light'], ['glass', 'Glass'], ['chrome', 'Chrome'], ['wire', 'Wire']])}`}
        <h3>Trail at speed</h3>${pick('trail', [['off', 'None'], ['ribbon', 'Ribbon'], ['sparks', 'Sparks'], ['echo', 'Echoes']])}${l.trail === 'off' ? '' : swatches('trailColour')}
        <h3>Glow</h3><div class="sliders"><label><b>Aura</b><input id="runner-aura" type="range" min="0" max="100" value="${Math.round(l.aura * 100)}"><span></span></label></div>`,
      moves: `<h3>Finish emote</h3><div class="picks emotes"><button data-emote="" class="${l.emote ? '' : 'on'}">None</button>${EMOTES.map(e => `<button data-emote="${e.key}" class="${l.emote === e.key ? 'on' : ''}${lock('emote', e.key)}">${e.name}</button>`).join('')}</div><p class="how">What your runner does when you cross the line in a race, when you win a round of tag, and at the end of a replay. Pick one to see it.</p><h3>See a move</h3><div class="picks">${MOVES.map(([m, name]) => `<button data-move="${m}">${name}</button>`).join('')}</div><p class="how">These are what the others see you do: you slide, wall-run and flip in their game, in your replays and as your ghost, where you did it.</p>`,
    }
    const scroll = this.root.querySelector('.runner-part')?.scrollTop ?? 0
    this.root.innerHTML = `
      <div class="runner-tabs">${tabs.map(([k, name]) => `<button data-part="${k}" class="${k === this.tab ? 'on' : ''}">${name}</button>`).join('')}</div>
      ${this.making ? '' : `<div class="level-line"><b>Level ${st.level}</b><i><u style="width: ${Math.round(st.into * 100)}%"></u></i><small>${st.next ? `${st.next} points to level ${st.level + 1}` : 'The top level'}</small></div>`}
      ${this.note ? `<p class="lock-note">${this.note}</p>` : ''}
      <div class="runner-part">${part[this.tab]}
        <p class="how">This is you to everyone you race, your ghost on your own runs, and who stands in your photographs (<kbd>P</kbd> while playing). Drag beside the panel to turn it.</p></div>
      ${this.making ? '<button id="runner-done" class="go"><b>Done</b><small>You can change it any time on the Runner page</small></button>' : ''}`
    const now = this.root.querySelector('.runner-part'); if (now) now.scrollTop = scroll
  }
}
