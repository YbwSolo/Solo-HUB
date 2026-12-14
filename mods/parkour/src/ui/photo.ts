/**
 * Photo mode: the run held still, the camera yours. Fly it with the keys, look by dragging, zoom with the
 * wheel, pick a filter, and save what you see as a picture. Your runner stands where you stood.
 */
import * as THREE from 'three'

export const FILTERS: [string, string][] = [['none', 'None'], ['contrast(1.25) saturate(1.35)', 'Punch'], ['grayscale(1) contrast(1.3)', 'Noir'], ['sepia(0.45) saturate(1.3) hue-rotate(-12deg)', 'Warm'], ['saturate(0.85) hue-rotate(14deg) brightness(1.05) contrast(1.08)', 'Cold'], ['saturate(1.9) contrast(1.1) brightness(1.04)', 'Vivid']]

export class Photo {
  open = false
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000)
  private keys = new Set<string>()
  private yaw = 0
  private pitch = 0
  private filter = 'none'
  private bar = document.querySelector<HTMLElement>('#photo-bar')!
  private drag: [number, number] | null = null
  /** Told when it closes; asked to draw one clean frame and hand over the canvas when a picture is saved. */
  onClose: () => void = () => {}
  onRunner: (shown: boolean) => void = () => {}
  private runner = true

  constructor(private canvas: HTMLCanvasElement, private frame: () => void) {
    addEventListener('keydown', e => { if (!this.open) return; this.keys.add(e.code); if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); this.close() } }, true)
    addEventListener('keyup', e => this.keys.delete(e.code))
    canvas.addEventListener('pointerdown', e => { if (this.open) { this.drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId) } })
    canvas.addEventListener('pointermove', e => { if (!this.open || !this.drag) return; this.yaw -= (e.clientX - this.drag[0]) * 0.004; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - (e.clientY - this.drag[1]) * 0.004)); this.drag = [e.clientX, e.clientY] })
    canvas.addEventListener('pointerup', () => { this.drag = null })
    canvas.addEventListener('wheel', e => { if (this.open) { this.camera.fov = Math.max(12, Math.min(110, this.camera.fov + Math.sign(e.deltaY) * 3)); this.camera.updateProjectionMatrix() } }, { passive: true })
    this.bar.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-photo]')
      if (!b) return
      const act = b.dataset.photo!
      if (act === 'save') this.save()
      else if (act === 'close') this.close()
      else if (act === 'runner') { this.runner = !this.runner; this.onRunner(this.runner); this.draw() }
      else { this.filter = act; this.canvas.style.filter = act === 'none' ? '' : act; this.draw() }
    })
  }

  /** Begin from where the player's eye is, a little behind and above, looking the same way. */
  enter(from: THREE.PerspectiveCamera, yaw: number, pitch: number) {
    this.open = true; this.keys.clear(); this.runner = true
    this.yaw = yaw; this.pitch = Math.min(0.2, pitch) - 0.12
    this.camera.fov = 60; this.camera.aspect = from.aspect; this.camera.updateProjectionMatrix()
    this.camera.position.copy(from.position).add(new THREE.Vector3(Math.sin(yaw) * 3.6 + Math.cos(yaw) * 1.1, 0.7, Math.cos(yaw) * 3.6 - Math.sin(yaw) * 1.1))
    document.body.classList.add('photo')
    this.draw()
  }
  close() {
    if (!this.open) return
    this.open = false; this.canvas.style.filter = ''; this.filter = 'none'
    document.body.classList.remove('photo')
    this.onClose()
  }

  update(dt: number, aspect: number) {
    const k = this.keys, fast = k.has('ShiftLeft') || k.has('ShiftRight') ? 22 : 7
    const f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0), r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), u = (k.has('KeyE') || k.has('Space') ? 1 : 0) - (k.has('KeyQ') || k.has('KeyC') ? 1 : 0)
    const cp = Math.cos(this.pitch)
    this.camera.position.x += (-Math.sin(this.yaw) * cp * f + Math.cos(this.yaw) * r) * fast * dt
    this.camera.position.y += (Math.sin(this.pitch) * f + u) * fast * dt
    this.camera.position.z += (-Math.cos(this.yaw) * cp * f - Math.sin(this.yaw) * r) * fast * dt
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    if (this.camera.aspect !== aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix() }
  }

  private draw() {
    this.bar.innerHTML = `<div>${FILTERS.map(([css, name]) => `<button data-photo="${css}" class="${this.filter === css ? 'on' : ''}">${name}</button>`).join('')}</div>
      <div><button data-photo="runner" class="${this.runner ? 'on' : ''}">Runner</button><button data-photo="save" class="go">Save picture</button><button data-photo="close">Back</button></div>
      <small><kbd>W A S D</kbd> fly · <kbd>Q</kbd> <kbd>E</kbd> down, up · <kbd>Shift</kbd> faster · drag to look · wheel to zoom · <kbd>Esc</kbd> back</small>`
  }

  /** One clean frame, the filter baked in, saved as a PNG. */
  private save() {
    this.frame()
    const out = Object.assign(document.createElement('canvas'), { width: this.canvas.width, height: this.canvas.height }), g = out.getContext('2d')!
    if (this.filter !== 'none') g.filter = this.filter
    g.drawImage(this.canvas, 0, 0)
    out.toBlob(blob => {
      if (!blob) return
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `runaway-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png` })
      document.body.append(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      const b = this.bar.querySelector<HTMLElement>('[data-photo="save"]'); if (b) { b.textContent = 'Saved'; setTimeout(() => { b.textContent = 'Save picture' }, 1400) }
    }, 'image/png')
  }
}
