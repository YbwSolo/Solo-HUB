import { IMAGE_SIDE } from '../game/edit'
import { INKS } from './studio'
import { shrink } from '../look/edit-flats'

/**
 * The editor's drawing pad, for graffiti: a square to draw on with a spray, a marker and an eraser, in the
 * tattoo studio's inks. What is drawn is kept in the map as a small PNG (look/edit-flats.ts, `shrink`), as a
 * picture brought in from a file is. The pad is a page element of its own, over the editor.
 */
type Tool = 'spray' | 'marker' | 'erase'
const SIZES: [string, number][] = [['Thin', 4], ['Medium', 10], ['Fat', 24]]
const EXTRA: [string, number][] = [['Chrome', 0xd8dde3], ['Lime', 0x9dff3a]]
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`

export class GraffitiPad {
  private el: HTMLElement
  private canvas: HTMLCanvasElement
  private g: CanvasRenderingContext2D
  private tool: Tool = 'spray'
  private colour = INKS[5][1]
  private size = 10
  private last: [number, number] | null = null
  private undos: ImageData[] = []
  private done: ((png: { image: string; w: number; h: number } | null) => void) | null = null
  /** Is the pad open? */
  get open() { return !this.el.hidden }

  constructor() {
    this.el = document.createElement('div')
    this.el.id = 'ed-pad'; this.el.hidden = true
    this.el.innerHTML = `
      <div class="pad-box">
        <b>Graffiti</b>
        <div class="pad-row" data-row="tool"><button data-tool="spray">Spray</button><button data-tool="marker">Marker</button><button data-tool="erase">Eraser</button></div>
        <div class="pad-row" data-row="size">${SIZES.map(([n, s]) => `<button data-size="${s}">${n}</button>`).join('')}</div>
        <div class="pad-inks">${[...INKS, ...EXTRA].map(([n, c]) => `<button data-ink="${c}" title="${n}" aria-label="${n}" style="background:${hex(c)}"></button>`).join('')}<input type="color" data-own aria-label="Any colour" title="Any colour"></div>
        <canvas width="${IMAGE_SIDE}" height="${IMAGE_SIDE}"></canvas>
        <div class="pad-row"><button data-act="undo">Undo</button><button data-act="clear">Clear</button><span></span><button data-act="cancel">Cancel</button><button data-act="keep" class="go">Put it in the map</button></div>
        <p>Draw with the left mouse button. Only see-through where nothing is drawn.</p>
      </div>`
    document.body.append(this.el)
    this.canvas = this.el.querySelector('canvas')!
    this.g = this.canvas.getContext('2d', { willReadFrequently: true })!
    this.el.addEventListener('click', e => this.click(e.target as HTMLElement))
    this.el.querySelector<HTMLInputElement>('[data-own]')!.addEventListener('input', e => { this.colour = parseInt((e.target as HTMLInputElement).value.slice(1), 16); this.show() })
    const at = (e: PointerEvent): [number, number] => { const r = this.canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * IMAGE_SIDE, (e.clientY - r.top) / r.height * IMAGE_SIDE] }
    this.canvas.addEventListener('pointerdown', e => { if (e.button !== 0) return; this.canvas.setPointerCapture(e.pointerId); this.keepUndo(); this.last = at(e); this.stroke(this.last, this.last) })
    this.canvas.addEventListener('pointermove', e => { if (!this.last) return; const p = at(e); this.stroke(this.last, p); this.last = p })
    const up = () => { this.last = null }
    this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up)
    addEventListener('keydown', e => { if (this.open && e.key === 'Escape') { e.stopPropagation(); this.close(null) } }, true)
  }

  /** Open the pad (on a picture to go on drawing on, or blank); `then` hears the drawing kept, or null. */
  start(from: string | null, then: (png: { image: string; w: number; h: number } | null) => void) {
    this.done = then; this.undos = []
    this.g.clearRect(0, 0, IMAGE_SIDE, IMAGE_SIDE)
    if (from) { const img = new Image(); img.onload = () => this.g.drawImage(img, 0, 0, IMAGE_SIDE, IMAGE_SIDE); img.src = from }
    this.el.hidden = false
    this.el.querySelector('p')!.textContent = 'Draw with the left mouse button. Only see-through where nothing is drawn.'
    this.show()
  }
  private close(got: { image: string; w: number; h: number } | null) {
    this.el.hidden = true
    const then = this.done; this.done = null
    then?.(got)
  }
  private click(t: HTMLElement) {
    const b = t.closest<HTMLElement>('button')
    if (!b) return
    if (b.dataset.tool) this.tool = b.dataset.tool as Tool
    if (b.dataset.size) this.size = Number(b.dataset.size)
    if (b.dataset.ink) { this.colour = Number(b.dataset.ink); if (this.tool === 'erase') this.tool = 'spray' }
    const act = b.dataset.act
    if (act === 'undo') { const was = this.undos.pop(); if (was) this.g.putImageData(was, 0, 0) }
    if (act === 'clear') { this.keepUndo(); this.g.clearRect(0, 0, IMAGE_SIDE, IMAGE_SIDE) }
    if (act === 'cancel') { this.close(null); return }
    if (act === 'keep') {
      const got = shrink(this.canvas, IMAGE_SIDE, IMAGE_SIDE)
      if (got) { this.close(got); return }
      this.el.querySelector('p')!.textContent = 'That has too much in it to keep in a map. Try the marker, or fewer colours.'
    }
    this.show()
  }
  private show() {
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-tool]')) b.classList.toggle('on', b.dataset.tool === this.tool)
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-size]')) b.classList.toggle('on', Number(b.dataset.size) === this.size)
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-ink]')) b.classList.toggle('on', this.tool !== 'erase' && Number(b.dataset.ink) === this.colour)
  }
  private keepUndo() { this.undos.push(this.g.getImageData(0, 0, IMAGE_SIDE, IMAGE_SIDE)); if (this.undos.length > 30) this.undos.shift() }
  /** A stroke from one point to the next: dabs along the way, a spray's soft and scattered, a marker's hard. */
  private stroke(a: [number, number], b: [number, number]) {
    const g = this.g, r = this.size / 2, steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1, r * 0.35)))
    g.save()
    g.globalCompositeOperation = this.tool === 'erase' ? 'destination-out' : 'source-over'
    g.fillStyle = hex(this.colour)
    for (let i = 0; i <= steps; i++) {
      const x = a[0] + (b[0] - a[0]) * i / steps, y = a[1] + (b[1] - a[1]) * i / steps
      if (this.tool === 'spray') {
        // (A can's mist: many small dots, thicker in the middle.)
        g.globalAlpha = 0.55
        for (let k = 0; k < 6 + r; k++) { const t = Math.random() * Math.PI * 2, d = Math.random() ** 1.6 * r * 1.6; g.fillRect(x + Math.cos(t) * d, y + Math.sin(t) * d, 1.2, 1.2) }
      } else { g.globalAlpha = 1; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill() }
    }
    g.restore()
  }
}
