/**
 * The Runner studio: your runner on a turntable, running on the spot with its trail streaming, and everything
 * about how it looks under your hand. What you make here is what the others see when you race, the shape of
 * your ghost, and who stands in your photographs.
 */
import * as THREE from 'three'
import { RunnerFigure, SKIN_TONES, cleanLook, type RunnerLook } from '../look/runner'
import { CLOTHES, type Slot } from '../look/clothes'

const SWATCHES = [0x8fe6ff, 0xffffff, 0xff2d46, 0xff7a2a, 0xffd36a, 0x8dff9a, 0x3dff8a, 0x4a7dff, 0xb26bff, 0xff5cc0, 0x20242c]
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

/** The turntable the studio draws. */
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
    this.figure = new RunnerFigure(look)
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
    this.figure.run(dt, 11, this.drift)
  }
}

export class RunnerPage {
  private root = document.querySelector<HTMLElement>('#runner-page')!
  /** Making the runner for the first time: `done` is called when the player says it is ready. */
  making: (() => void) | null = null
  constructor(private look: RunnerLook, private changed: (look: RunnerLook) => void, private stage: () => RunnerStage) {
    this.draw()
    this.root.addEventListener('click', e => {
      const t = e.target as HTMLElement
      if (t.closest('#runner-done')) { const done = this.making; this.making = null; this.draw(); done?.(); return }
      const w = t.closest<HTMLElement>('[data-wear]')
      if (w) { const [slot, key, variant] = w.dataset.wear!.split(':'); this.set({ [slot]: `${key}:${variant}` } as Partial<RunnerLook>); return }
      const b = t.closest<HTMLElement>('[data-set]')
      if (!b) return
      const [key, value] = b.dataset.set!.split(':')
      this.set({ [key]: /^\d+$/.test(value) ? Number(value) : value } as Partial<RunnerLook>)
    })
    this.root.addEventListener('input', e => {
      const t = e.target as HTMLInputElement
      if (t.dataset.hue) this.set({ [t.dataset.hue]: new THREE.Color().setHSL(Number(t.value) / 360, 0.95, 0.62).getHex() } as Partial<RunnerLook>, false)
      if (t.id === 'runner-aura') this.set({ aura: Number(t.value) / 100 }, false)
    })
    this.root.addEventListener('change', () => this.draw())
    // Drag anywhere off the panel to turn it.
    let drag: number | null = null
    addEventListener('pointerdown', e => { if (this.root.offsetParent && !(e.target as HTMLElement).closest('.panel, .rail, button, input')) drag = e.clientX })
    addEventListener('pointermove', e => { if (drag !== null && this.root.offsetParent) { this.stage().turn += (e.clientX - drag) * 0.01; drag = e.clientX } })
    addEventListener('pointerup', () => { drag = null })
  }

  /** Start the first-run creator: the ped, in the first outfit, and a Done button. */
  create(done: () => void) { this.making = done; this.set({ figure: 'ped', style: 'light' }) }

  private set(part: Partial<RunnerLook>, redraw = true) {
    this.look = cleanLook({ ...this.look, ...part })
    this.stage().apply(this.look)
    this.changed(this.look)
    if (redraw) this.draw()
  }

  private draw() {
    const l = this.look
    const swatches = (key: 'body' | 'trim' | 'trailColour') => `<div class="swatches">${SWATCHES.map(c => `<button data-set="${key}:${c}" class="${l[key] === c ? 'on' : ''}" style="--c: ${hex(c)}" aria-label="${hex(c)}"></button>`).join('')}<input type="range" class="hue" data-hue="${key}" min="0" max="360" value="${Math.round(new THREE.Color(l[key]).getHSL({ h: 0, s: 0, l: 0 }).h * 360)}"></div>`
    const ped = l.figure === 'ped'
    const pick = (key: 'figure' | 'style' | 'head' | 'trail', options: [string, string][]) => `<div class="picks">${options.map(([v, name]) => `<button data-set="${key}:${v}" class="${l[key] === v ? 'on' : ''}">${name}</button>`).join('')}</div>`
    const wear = (slot: Slot, title: string) => {
      const [key, variant] = l[slot].split(':'), piece = CLOTHES[slot].find(p => p.key === key) ?? CLOTHES[slot][0]
      return `<h3>${title}</h3><div class="picks">${CLOTHES[slot].map(p => `<button data-wear="${slot}:${p.key}:${p.key === key ? variant : p.variants[0]}" class="${p.key === key ? 'on' : ''}">${p.name}</button>`).join('')}</div>`
        + (piece.variants.length > 1 ? `<div class="swatches cloth">${piece.variants.map((v, i) => `<button data-wear="${slot}:${piece.key}:${v}" class="${v === variant ? 'on' : ''}" style="--c: ${hex(piece.tints[i])}" aria-label="${piece.name} ${i + 1}"></button>`).join('')}</div>` : '')
    }
    this.root.innerHTML = `
      <h3>Figure</h3>${pick('figure', [['ped', 'Runner'], ['light', 'Of light']])}
      ${ped ? `<h3>Skin</h3><div class="swatches">${SKIN_TONES.map(c => `<button data-set="skin:${c}" class="${l.skin === c ? 'on' : ''}" style="--c: ${hex(c)}" aria-label="${hex(c)}"></button>`).join('')}</div>${wear('top', 'Top')}${wear('legs', 'Trousers')}${wear('feet', 'Shoes')}` : ''}
      <h3>${ped ? 'Your colour' : 'Colour'}</h3>${swatches('body')}
      ${ped ? '' : `<h3>Trim</h3>${swatches('trim')}`}
      <h3>Made of</h3>${pick('style', [['light', ped ? 'Itself' : 'Light'], ['glass', 'Glass'], ['chrome', 'Chrome'], ['wire', 'Wire']])}
      ${ped ? '' : `<h3>Head</h3>${pick('head', [['bare', 'Bare'], ['hood', 'Hood'], ['cap', 'Cap']])}`}
      <h3>Trail at speed</h3>${pick('trail', [['off', 'None'], ['ribbon', 'Ribbon'], ['sparks', 'Sparks'], ['echo', 'Echoes']])}
      ${l.trail === 'off' ? '' : swatches('trailColour')}
      <h3>Glow</h3><div class="sliders"><label><b>Aura</b><input id="runner-aura" type="range" min="0" max="100" value="${Math.round(l.aura * 100)}"><span></span></label></div>
      <p class="how">This is you to everyone you race, your ghost on your own runs, and who stands in your photographs (<kbd>P</kbd> while playing). Drag beside the panel to turn it.</p>
      ${this.making ? '<button id="runner-done" class="go"><b>Done</b><small>You can change it any time on the Runner page</small></button>' : ''}`
  }
}
