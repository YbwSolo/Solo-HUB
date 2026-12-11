import * as THREE from 'three'

/**
 * The guide (Solo Hub, our own): what to do next, and where. A short list under the quest line, and a marker
 * in the world for each thing on it, seen through walls and pinned to the edge of the screen with an arrow
 * when it is behind you, with how far away it is. New players did not know the gates could be bought, or that
 * there was a quest at all; this tells them, without stopping the game to do it. J turns it off and on.
 */
export type GuideTone = 'ink' | 'red' | 'green' | 'dim'
export type GuideItem = { id: string; tone: GuideTone; text: string; label: string; point: THREE.Vector3 | null }

const ICONS: Record<GuideTone, string> = {
  ink: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 10-8 10-8-10z"/></svg>',
  red: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 10-8 10-8-10z"/></svg>',
  green: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5l8-3 8 3v16h-5v-7H9v7z"/></svg>',
  dim: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5l8-3 8 3v16h-5v-7H9v7z"/></svg>',
}
const KEY = 'dead-ink-guide'

type Mark = { root: HTMLDivElement; icon: HTMLSpanElement; label: HTMLSpanElement; far: HTMLElement; arrow: HTMLElement; tone: GuideTone | '' }

export class Guide {
  readonly list = document.createElement('ul')
  private marks = new Map<string, Mark>()
  private projected = new THREE.Vector3()
  private shown = ''
  on = true

  constructor(private parent: HTMLElement) {
    try { this.on = localStorage.getItem(KEY) !== '0' } catch { /* it stays on */ }
    this.list.className = 'guide-list'
    this.list.hidden = true
    parent.append(this.list)
  }

  toggle() {
    this.on = !this.on
    try { localStorage.setItem(KEY, this.on ? '1' : '0') } catch { /* for this game only */ }
    return this.on
  }

  private mark(id: string) {
    let mark = this.marks.get(id)
    if (mark) return mark
    const root = document.createElement('div'), icon = document.createElement('span'), label = document.createElement('span'), far = document.createElement('em'), arrow = document.createElement('i')
    root.className = 'guide-marker'
    root.hidden = true
    label.className = 'guide-marker-label'
    root.append(arrow, icon, label, far)
    this.parent.append(root)
    mark = { root, icon, label, far, arrow, tone: '' }
    this.marks.set(id, mark)
    return mark
  }

  /** Show these, or nothing (`show` false: in a menu, dead, watching the ending). */
  update(camera: THREE.PerspectiveCamera, items: readonly GuideItem[], show: boolean) {
    const visible = show && this.on ? items : []
    const text = visible.map(item => `${item.tone}|${item.text}`).join('\n')
    if (text !== this.shown) {
      this.shown = text
      this.list.replaceChildren(...visible.map(item => Object.assign(document.createElement('li'), { textContent: item.text, className: `tone-${item.tone}` })))
      this.list.hidden = !visible.length
    }
    for (const [id, mark] of this.marks) if (!visible.some(item => item.id === id && item.point)) mark.root.hidden = true
    for (const item of visible) {
      if (!item.point) continue
      const mark = this.mark(item.id)
      const distance = camera.position.distanceTo(item.point)
      mark.root.hidden = distance < 3.2
      if (mark.root.hidden) continue
      if (mark.tone !== item.tone) { mark.tone = item.tone; mark.root.dataset.tone = item.tone; mark.icon.innerHTML = ICONS[item.tone] }
      if (mark.label.textContent !== item.label) mark.label.textContent = item.label
      const metres = `${Math.round(distance)} m`
      if (mark.far.textContent !== metres) mark.far.textContent = metres
      const p = this.projected.copy(item.point).project(camera)
      const behind = p.z > 1
      let x = p.x, y = p.y
      if (behind) { x = -x; y = -y }
      const edge = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.8
      if (edge) { const scale = 1 / Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8, 1e-3); x *= scale; y *= scale }
      mark.root.style.transform = `translate(${((x + 1) / 2 * window.innerWidth).toFixed(1)}px, ${((1 - y) / 2 * window.innerHeight).toFixed(1)}px)`
      mark.root.classList.toggle('edge', edge)
      mark.arrow.style.transform = edge ? `rotate(${Math.atan2(-y, x).toFixed(3)}rad)` : ''
    }
  }

  dispose() { this.list.remove(); for (const mark of this.marks.values()) mark.root.remove() }
}
