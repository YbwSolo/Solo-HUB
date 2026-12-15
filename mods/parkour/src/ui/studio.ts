import * as THREE from 'three'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { SkinPaint, type Brush, type Sticker } from '../look/skinpaint'
import { dropStamp, saveStamp, stamps } from '../look/stamps'

/**
 * The tattoo studio: your arms on a stand, to draw on. The brush paints where you point, on the arm itself;
 * pictures you bring in are thrown onto the arm where you click and can be moved, sized and turned after. Drag
 * off the arm (or with the right button) to turn it, scroll to come closer. The page's elements are in
 * index.html (#studio); the game draws this scene in place of its own while the studio is open.
 */
export const INKS: [string, number][] = [
  ['Black', 0x161e26], ['Blue-black', 0x1d2c4a], ['Graphite', 0x5a606a], ['White', 0xf4f1ea], ['Blood', 0xb3122a], ['Red', 0xff3b30],
  ['Orange', 0xff8a1f], ['Gold', 0xffc93c], ['Green', 0x2fbf5b], ['Teal', 0x16b8a6], ['Cyan', 0x2ad8ff], ['Blue', 0x2f6bff],
  ['Violet', 0x8a4dff], ['Pink', 0xff2aa0],
]
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255]
type Tool = 'brush' | 'erase' | 'image'

export class Studio {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.02, 60)
  /** Showing the arms as they are in the game instead of on the stand. */
  hands = false
  private mesh: THREE.Mesh
  private ring: THREE.Mesh
  private ray = new THREE.Raycaster()
  private target = new THREE.Vector3()
  private goal = new THREE.Vector3()
  private theta = 0.5
  private phi = 0.95
  private dist = 2.5
  private arm: 'left' | 'right' = 'right'
  private tool: Tool = 'brush'
  private colour = INKS[0][1]
  private size = 22
  private opacity = 0.9
  private soft = 0.35
  private glow = false
  private mirror = false
  private selected: Sticker | null = null
  private placing: Sticker | null = null
  private drag: 'paint' | 'orbit' | 'pan' | 'move' | null = null
  private last = new THREE.Vector2()
  private sticking = false
  private stickAgain = false
  private width = 1
  private height = 1
  private el = $('#studio')
  private view = $('#st-view')

  /** What is on the stand: the arms (the tattoos you see in your own hands), the runner's whole body, or a piece of clothing. */
  kind: 'arms' | 'body' | 'cloth' = 'arms'
  /** The tattoo studio's two halves: the other one was asked for. */
  onPart: (part: 'arms' | 'body') => void = () => {}
  /** The clothes studio: another of the pieces worn was asked for. */
  onPiece: (slot: string) => void = () => {}
  /** The pieces worn that can be drawn on, and which is on the stand (the clothes studio's switch between them). */
  pieces(list: { slot: string; name: string }[], now: string) {
    const el = $('#st-piece')
    el.replaceChildren(...list.map(p => { const b = document.createElement('button'); b.dataset.piece = p.slot; b.textContent = p.name; b.classList.toggle('on', p.slot === now); return b }))
    el.hidden = list.length < 2
  }
  /** For a piece of clothing: its colour was changed here. */
  onBase: (colour: number) => void = () => {}
  private far = 2.5
  /** What stands with it and is not painted: the body under a piece of clothing, the eyes in a face. */
  private under: THREE.Mesh[] = []

  constructor(private paint: SkinPaint, material: THREE.Material, private host: { onClose(): void }) {
    this.mesh = new THREE.Mesh(paint.geometry, material)
    this.mesh.raycast = acceleratedRaycast
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
    this.use(paint, material, 'arms')
    this.ray.firstHitOnly = true
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x54505c, 0.55))
    const head = new THREE.DirectionalLight(0xffffff, 0.9)
    head.position.set(0.4, 0.8, 1)
    this.camera.add(head)
    this.scene.add(this.camera)
    // The brush, shown on the skin: a ring lying where it will paint.
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }))
    this.ring.renderOrder = 10; this.ring.visible = false
    this.scene.add(this.ring)
    this.wire()
  }

  /** Put something else on the stand: the arms, or a piece of clothing with its own painting and material. */
  use(paint: SkinPaint, material: THREE.Material, kind: 'arms' | 'body' | 'cloth', name = '', base = 0xffffff, under: { geometry: THREE.BufferGeometry; colour: THREE.Color; rough: number }[] = []) {
    this.paint = paint; this.kind = kind
    for (const u of this.under) { u.removeFromParent(); u.geometry.dispose(); (u.material as THREE.Material).dispose() }
    this.under = under.map(u => { const m = new THREE.Mesh(u.geometry, new THREE.MeshStandardMaterial({ color: u.colour, roughness: u.rough, metalness: 0, envMapIntensity: 0.3 })); m.scale.setScalar(1 / paint.forearm); m.frustumCulled = false; this.scene.add(m); return m })
    this.selected = null; this.placing = null
    paint.geometry.boundsTree ??= new MeshBVH(paint.geometry)
    this.mesh.geometry = paint.geometry; this.mesh.material = material
    this.mesh.scale.setScalar(1 / paint.forearm)
    // Far enough back to see the whole of it.
    paint.geometry.computeBoundingSphere()
    this.far = kind !== 'arms' ? Math.max(2.5, (paint.geometry.boundingSphere?.radius ?? 0.6) / paint.forearm * 3.7) : 2.5
    this.el.dataset.kind = kind
    $('.st-title b').textContent = kind === 'cloth' ? `Clothes studio: ${name}` : 'Tattoo studio'
    $('.st-title span').textContent = kind === 'cloth' ? 'Draw on it, add images and text. Drag off it to turn it, scroll to zoom.' : kind === 'body' ? 'Your runner, as the others see it: face, neck, anywhere. Scroll to come close.' : 'Paint on the arm. Drag off it to turn it, scroll to zoom.'
    $('#st-mirror-label').textContent = kind === 'arms' ? ' Mirror onto the other arm' : ' Mirror onto the other side'
    document.querySelectorAll<HTMLElement>('#st-part button').forEach(b => b.classList.toggle('on', b.dataset.part === kind))
    $<HTMLInputElement>('#st-base').value = `#${base.toString(16).padStart(6, '0')}`
    this.focus(this.arm, true)
  }

  get open() { return !this.el.hidden }

  show() {
    this.el.hidden = false; this.hands = false
    this.focus(this.arm, true)
    this.refresh()
  }

  close() {
    if (this.placing) { this.placing = null; void this.restick() }
    this.endDrag()
    this.el.hidden = true; this.hands = false
    this.host.onClose()
  }

  resize(width: number, height: number) {
    this.width = width; this.height = height
    this.camera.aspect = width / height
    // The dock takes the left of the screen: the arm sits in the middle of what is left.
    const dock = Math.min(340, width * 0.3)
    this.camera.setViewOffset(width, height, -dock / 2, 0, width, height)
    this.camera.updateProjectionMatrix()
  }

  /** Each frame while open. */
  update(dt: number, environment: THREE.Texture | null) {
    this.scene.environment = environment; this.scene.environmentIntensity = 0.45
    this.target.lerp(this.goal, Math.min(1, dt * 8))
    const sp = Math.sin(this.phi)
    this.camera.position.set(this.target.x + this.dist * sp * Math.sin(this.theta), this.target.y + this.dist * Math.cos(this.phi), this.target.z + this.dist * sp * Math.cos(this.theta))
    this.camera.lookAt(this.target)
    this.paint.flush()
  }

  private focus(arm: 'left' | 'right', now = false) {
    this.arm = arm
    this.goal.copy(this.paint.focus[arm]).multiplyScalar(1 / this.paint.forearm)
    if (now) { this.target.copy(this.goal); this.theta = this.kind !== 'arms' ? 0.35 : arm === 'left' ? 0.45 : -0.45; this.phi = this.kind !== 'arms' ? 1.35 : 0.9; this.dist = this.far }
    document.querySelectorAll<HTMLElement>('#st-arm button').forEach(b => b.classList.toggle('on', b.dataset.arm === arm))
  }

  private get radius() { return this.paint.forearm * (0.004 + Math.pow(this.size / 100, 1.6) * 0.13) }

  private brush(): Brush {
    return { colour: rgb(this.colour), radius: this.radius, opacity: this.opacity, hardness: 1 - this.soft, erase: this.tool === 'erase', glow: this.glow }
  }

  /** What is under a point of the screen: where on the arm (in its rest pose) and which way the skin faces. */
  private hit(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x / this.width * 2 - 1, 1 - y / this.height * 2), this.camera)
    const h = this.ray.intersectObject(this.mesh, false)[0]
    if (!h || !h.face) return null
    return { world: h.point, p: this.mesh.worldToLocal(h.point.clone()), n: h.face.normal.clone().normalize() }
  }

  private dab(x: number, y: number) {
    const h = this.hit(x, y)
    if (!h) return
    const brush = this.brush()
    this.paint.stamp(h.p, h.n, brush)
    if (this.mirror) { const m = this.paint.mirror(h.p, h.n); this.paint.stamp(m.p, m.n, brush) }
  }

  private async restick() {
    if (this.sticking) { this.stickAgain = true; return }
    this.sticking = true
    do { this.stickAgain = false; await this.paint.restick(this.placing) } while (this.stickAgain)
    this.sticking = false
  }

  private aim(s: Sticker, h: { p: THREE.Vector3; n: THREE.Vector3 }) {
    s.p = h.p.toArray(); s.n = h.n.toArray()
    // Its top is up on the screen as you see it now.
    s.t = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).toArray()
  }

  private endDrag() {
    if (this.drag === 'paint') this.paint.endStroke()
    if (this.drag === 'move') this.paint.commitStickers()
    this.drag = null
  }

  private wire() {
    const v = this.view
    v.addEventListener('contextmenu', e => e.preventDefault())
    v.addEventListener('pointerdown', e => {
      if (this.hands) return
      v.setPointerCapture(e.pointerId)
      this.last.set(e.clientX, e.clientY)
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) { this.drag = 'pan'; return }
      if (e.button === 2) { this.drag = 'orbit'; return }
      const h = this.hit(e.clientX, e.clientY)
      if (!h) { this.drag = 'orbit'; return }
      if (this.tool === 'image') {
        if (this.placing) {
          const s = this.placing
          this.aim(s, h)
          this.placing = null
          this.paint.stickers.push(s); this.selected = s
          void this.restick().then(() => this.paint.commitStickers())
          this.refresh()
        } else if (this.selected) { this.aim(this.selected, h); void this.restick(); this.drag = 'move' } else this.drag = 'orbit'
        return
      }
      this.paint.beginStroke()
      this.drag = 'paint'
      this.dab(e.clientX, e.clientY)
    })
    v.addEventListener('pointermove', e => {
      if (this.hands) return
      const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y
      if (this.drag === 'orbit') { this.theta -= dx * 0.008; this.phi = THREE.MathUtils.clamp(this.phi - dy * 0.008, 0.12, Math.PI - 0.12) }
      else if (this.drag === 'pan') {
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion), k = this.dist * 0.0012
        this.goal.addScaledVector(right, -dx * k).addScaledVector(up, dy * k); this.target.copy(this.goal)
      } else if (this.drag === 'paint') {
        // Dabs every few pixels along the way the pointer came, each aimed afresh: the stroke follows the arm round.
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3))
        for (let i = 1; i <= steps; i++) this.dab(this.last.x + dx * i / steps, this.last.y + dy * i / steps)
      }
      const h = this.drag === 'orbit' || this.drag === 'pan' ? null : this.hit(e.clientX, e.clientY)
      if (h && this.drag === 'move' && this.selected) { const t = this.selected.t; this.aim(this.selected, h); this.selected.t = t; void this.restick() }
      if (h && this.placing) { this.aim(this.placing, h); void this.restick() }
      this.ring.visible = !!h && this.tool !== 'image'
      if (h) {
        this.ring.position.copy(h.world).addScaledVector(h.n, 0.004)
        this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), h.n)
        this.ring.scale.setScalar(this.radius / this.paint.forearm)
        ;(this.ring.material as THREE.MeshBasicMaterial).color.setHex(this.tool === 'erase' ? 0xffffff : this.colour)
      }
      v.style.cursor = this.drag === 'orbit' || this.drag === 'pan' ? 'grabbing' : h ? (this.tool === 'image' ? (this.placing ? 'copy' : 'move') : 'crosshair') : 'grab'
      this.last.set(e.clientX, e.clientY)
    })
    const up = () => this.endDrag()
    v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up)
    v.addEventListener('pointerleave', () => { this.ring.visible = false })
    v.addEventListener('wheel', e => { e.preventDefault(); this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(e.deltaY * 0.0012), 0.55, Math.max(6, this.far * 1.6)) }, { passive: false })

    addEventListener('keydown', e => {
      if (!this.open || (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type === 'text') return
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) this.paint.redo(); else this.paint.undo(); this.refresh(); return }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); this.paint.redo(); this.refresh(); return }
      if ((e.target as HTMLElement).tagName === 'SELECT') return
      if (e.code === 'KeyB') this.setTool('brush')
      if (e.code === 'KeyE') this.setTool('erase')
      if (e.code === 'KeyI') this.setTool('image')
      if (e.code === 'BracketLeft') this.setSize(this.size - 4)
      if (e.code === 'BracketRight') this.setSize(this.size + 4)
      if (e.code === 'Delete' && this.selected) this.remove(this.selected)
      if (e.code === 'Escape') { e.preventDefault(); if (this.placing) { this.placing = null; void this.restick(); this.refresh() } else this.close() }
    })

    // The dock.
    document.querySelectorAll<HTMLElement>('#st-tool button').forEach(b => b.addEventListener('click', () => this.setTool(b.dataset.tool as Tool)))
    document.querySelectorAll<HTMLElement>('#st-arm button').forEach(b => b.addEventListener('click', () => this.focus(b.dataset.arm as 'left' | 'right', true)))
    const inks = $('#st-inks')
    for (const [name, c] of INKS) {
      const b = document.createElement('button')
      b.title = name; b.style.background = `#${c.toString(16).padStart(6, '0')}`; b.dataset.c = String(c)
      b.addEventListener('click', () => this.setColour(c))
      inks.append(b)
    }
    const custom = $<HTMLInputElement>('#st-colour')
    custom.addEventListener('input', () => this.setColour(parseInt(custom.value.slice(1), 16)))
    const slider = (id: string, get: () => number, set: (v: number) => void) => {
      const input = $<HTMLInputElement>(id)
      input.value = String(get())
      input.addEventListener('input', () => { set(Number(input.value)); this.refresh() })
    }
    slider('#st-size', () => this.size, v => { this.size = v })
    slider('#st-opacity', () => this.opacity * 100, v => { this.opacity = v / 100 })
    slider('#st-soft', () => this.soft * 100, v => { this.soft = v / 100 })
    const check = (id: string, get: () => boolean, set: (v: boolean) => void) => {
      const input = $<HTMLInputElement>(id)
      input.checked = get()
      input.addEventListener('change', () => { set(input.checked); this.refresh() })
    }
    check('#st-glow', () => this.glow, v => { this.glow = v })
    check('#st-mirror', () => this.mirror, v => { this.mirror = v })
    $('#st-undo').addEventListener('click', () => { this.paint.undo(); this.refresh() })
    $('#st-redo').addEventListener('click', () => { this.paint.redo(); this.refresh() })
    $('#st-clear').addEventListener('click', () => { this.paint.clearPaint(); this.refresh() })
    $('#st-done').addEventListener('click', () => this.close())
    $('#st-hands').addEventListener('click', () => { this.hands = !this.hands; this.ring.visible = false; this.refresh() })

    // A piece of clothing: its own colour, and words to put on it.
    const base = $<HTMLInputElement>('#st-base')
    base.addEventListener('input', () => { const c = parseInt(base.value.slice(1), 16); this.paint.setBase(c); this.onBase(c) })
    const words = $<HTMLInputElement>('#st-text')
    const write = () => { const t = words.value.trim(); if (t) void this.bringText(t, $<HTMLSelectElement>('#st-font').value) }
    $('#st-addtext').addEventListener('click', write)
    words.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Enter') write() })

    // On the body: straight to a part of it.
    const ZONES: Record<string, [number, number, number, number]> = { head: [0.72, 1.5, 0.3, 1.4], chest: [0.36, 2.4, 0.3, 1.4], back: [0.36, 2.4, Math.PI - 0.3, 1.4], arm: [0.2, 2.6, 1.3, 1.3], legs: [-0.5, 3.4, 0.3, 1.45], whole: [-0.1, 0, 0.35, 1.35] }
    document.querySelectorAll<HTMLElement>('#st-zone button').forEach(b => b.addEventListener('click', () => {
      const [y, dist, theta, phi] = ZONES[b.dataset.zone!]
      this.goal.set(b.dataset.zone === 'arm' ? 0.38 / this.paint.forearm : 0, y / this.paint.forearm, 0); this.dist = dist || this.far; this.theta = theta; this.phi = phi
    }))
    $('#st-piece').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-piece]'); if (b && !b.classList.contains('on')) this.onPiece(b.dataset.piece!) })
    // The tattoo studio's two halves, and the shelf of saved tattoos.
    document.querySelectorAll<HTMLElement>('#st-part button').forEach(b => b.addEventListener('click', () => { if (b.dataset.part !== this.kind) this.onPart(b.dataset.part as 'arms' | 'body') }))
    $('#st-lift').addEventListener('click', () => {
      const h = this.hit(this.width / 2 + Math.min(340, this.width * 0.3) / 2, this.height / 2)
      if (!h) { this.say('Turn it so what you drew is in the middle, then save.'); return }
      const half = this.dist * Math.tan(this.camera.fov * Math.PI / 360) * 0.78 * this.paint.forearm
      const src = this.paint.lift(h.p, h.n, new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion), half)
      if (!src) { this.say('Nothing drawn in the middle of the view to save.'); return }
      saveStamp(src); this.refresh(); this.say('Saved to your tattoos: put it on anything from the Image tab.')
    })

    // Images.
    const file = $<HTMLInputElement>('#st-file')
    $('#st-import').addEventListener('click', () => file.click())
    file.addEventListener('change', async () => {
      const f = file.files?.[0]
      file.value = ''
      if (f) await this.bring(f)
    })
    // A picture dropped on the window, or pasted, comes in the same way.
    this.el.addEventListener('dragover', e => e.preventDefault())
    this.el.addEventListener('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])].find(x => x.type.startsWith('image/')); if (f) void this.bring(f) })
    addEventListener('paste', e => { if (!this.open) return; const f = [...(e.clipboardData?.files ?? [])].find(x => x.type.startsWith('image/')); if (f) void this.bring(f) })
    const mine = (set: (s: Sticker, v: number) => void) => (v: number) => { if (this.selected) { set(this.selected, v); void this.restick().then(() => this.paint.commitStickers()) } }
    slider('#st-isize', () => 45, mine((s, v) => { s.size = v / 100 * (this.kind === 'cloth' ? 2.5 : 1) }))
    slider('#st-irot', () => 0, mine((s, v) => { s.rot = v * Math.PI / 180 }))
    slider('#st-ialpha', () => 90, mine((s, v) => { s.alpha = v / 100 }))
    const flag = (id: string, set: (s: Sticker, v: boolean) => void) => $<HTMLInputElement>(id).addEventListener('change', e => { if (this.selected) { set(this.selected, (e.target as HTMLInputElement).checked); void this.restick().then(() => this.paint.commitStickers()) } })
    flag('#st-iink', (s, v) => { s.ink = v }); flag('#st-iglow', (s, v) => { s.glow = v })
    $('#st-itint').addEventListener('click', () => { if (this.selected) { this.selected.tint = rgb(this.colour); this.selected.ink = true; void this.restick().then(() => this.paint.commitStickers()); this.refresh() } })
    $('#st-idel').addEventListener('click', () => { if (this.selected) this.remove(this.selected) })
  }

  /** A picture comes in: it rides the pointer until it is clicked onto the arm. */
  private async bring(file: Blob) {
    let src: string
    try { src = await SkinPaint.prepare(file) } catch { this.say('That file is not a picture this can read.'); return }
    if (this.paint.stickers.length >= 16) { this.say('Sixteen images is the most: remove one first.'); return }
    const cut = await this.paint.hasAlpha(src)
    saveStamp(src)
    this.placing = { id: `s${Date.now().toString(36)}`, src, p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, -1], size: this.kind === 'cloth' ? 0.9 : 0.45, rot: 0, alpha: this.kind === 'cloth' ? 1 : 0.9, ink: this.kind === 'cloth' ? false : !cut, tint: rgb(INKS[0][1]), glow: false }
    this.setTool('image')
    this.say(this.kind === 'cloth' ? 'Click on it to put it there.' : 'Click on the arm to put it there.')
  }

  /** A saved tattoo rides the pointer until it is clicked onto what is on the stand. */
  private async place(src: string) {
    if (this.paint.stickers.length >= 16) { this.say('Sixteen images is the most: remove one first.'); return }
    const cloth = this.kind === 'cloth', cut = await this.paint.hasAlpha(src)
    this.placing = { id: `s${Date.now().toString(36)}`, src, p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, -1], size: cloth ? 0.9 : 0.5, rot: 0, alpha: cloth ? 1 : 0.92, ink: cloth ? false : !cut, tint: rgb(INKS[0][1]), glow: false }
    this.setTool('image')
    this.say('Click where it should go.')
  }

  /** Words come in as a picture of themselves, in the ink colour, and are placed like any image. */
  private async bringText(text: string, font: string) {
    if (this.paint.stickers.length >= 16) { this.say('Sixteen images and texts is the most: remove one first.'); return }
    const size = 120, family = font === 'serif' ? 'Georgia, "Times New Roman", serif' : font === 'hand' ? '"Segoe Script", "Brush Script MT", "Comic Sans MS", cursive' : font === 'block' ? 'Impact, "Arial Black", sans-serif' : '"Barlow Condensed", "Arial Narrow", sans-serif'
    const style = `${font === 'game' ? 'italic 800' : font === 'serif' ? '700' : '400'} ${size}px ${family}`
    const c = document.createElement('canvas'), g = c.getContext('2d')!
    g.font = style
    const w = Math.ceil(g.measureText(text).width) + 40
    c.width = Math.min(1400, w); c.height = Math.round(size * 1.5)
    g.font = style; g.textBaseline = 'middle'; g.textAlign = 'center'
    g.fillStyle = `#${this.colour.toString(16).padStart(6, '0')}`
    g.fillText(text, c.width / 2, c.height / 2, c.width - 20)
    saveStamp(c.toDataURL('image/png'))
    this.placing = { id: `t${Date.now().toString(36)}`, src: c.toDataURL('image/png'), p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, -1], size: Math.min(1.4, 0.25 + text.length * 0.07), rot: 0, alpha: 1, ink: false, tint: rgb(this.colour), glow: false }
    this.setTool('image')
    this.say(this.kind === 'cloth' ? 'Click on it to put the words there.' : 'Click on the arm to put the words there.')
  }

  private remove(s: Sticker) {
    this.paint.stickers = this.paint.stickers.filter(x => x !== s)
    if (this.selected === s) this.selected = null
    void this.restick().then(() => this.paint.commitStickers())
    this.refresh()
  }

  private say(text: string) { const n = $('#st-note'); n.textContent = text; n.classList.add('on'); clearTimeout(this.noteTimer); this.noteTimer = window.setTimeout(() => n.classList.remove('on'), 3200) }
  private noteTimer = 0

  private setTool(tool: Tool) { this.tool = tool; this.ring.visible = false; this.refresh() }
  private setSize(v: number) { this.size = THREE.MathUtils.clamp(v, 1, 100); $<HTMLInputElement>('#st-size').value = String(this.size); this.refresh() }
  private setColour(c: number) { this.colour = c; if (this.tool === 'erase') this.tool = 'brush'; this.refresh() }

  /** Bring the dock in line with what is chosen. */
  private refresh() {
    document.querySelectorAll<HTMLElement>('#st-tool button').forEach(b => b.classList.toggle('on', b.dataset.tool === this.tool))
    this.el.dataset.tool = this.tool
    this.el.classList.toggle('hands', this.hands)
    $('#st-hands').textContent = this.hands ? 'Back to painting' : 'See it in your hands'
    document.querySelectorAll<HTMLElement>('#st-inks button').forEach(b => b.classList.toggle('on', Number(b.dataset.c) === this.colour))
    $<HTMLInputElement>('#st-colour').value = `#${this.colour.toString(16).padStart(6, '0')}`
    $('#st-size-v').textContent = `${Math.round(this.radius / this.paint.forearm * 250 * 2)} mm`
    $('#st-opacity-v').textContent = `${Math.round(this.opacity * 100)}%`
    $('#st-soft-v').textContent = `${Math.round(this.soft * 100)}%`
    ;($('#st-undo') as HTMLButtonElement).disabled = !this.paint.canUndo
    ;($('#st-redo') as HTMLButtonElement).disabled = !this.paint.canRedo
    const list = $('#st-stickers')
    list.textContent = ''
    for (const s of this.paint.stickers) {
      const b = document.createElement('button')
      b.style.backgroundImage = `url(${s.src})`
      b.classList.toggle('on', s === this.selected)
      b.addEventListener('click', () => { this.selected = s; this.setTool('image') })
      list.append(b)
    }
    if (this.placing) { const b = document.createElement('button'); b.style.backgroundImage = `url(${this.placing.src})`; b.classList.add('placing'); list.append(b) }
    // The saved tattoos: click one to carry it onto what is on the stand.
    const shelf = $('#st-shelf')
    shelf.textContent = ''
    for (const k of stamps()) {
      const b = document.createElement('button')
      b.style.backgroundImage = `url(${k.src})`; b.title = 'Put it on'
      b.addEventListener('click', () => { void this.place(k.src) })
      const x = document.createElement('i'); x.textContent = '×'; x.title = 'Forget it'
      x.addEventListener('click', e => { e.stopPropagation(); dropStamp(k.id); this.refresh() })
      b.append(x); shelf.append(b)
    }
    $('#st-shelf-none').hidden = shelf.childElementCount > 0
    const s = this.selected
    $('#st-ictl').hidden = !s
    $('#st-empty').hidden = this.paint.stickers.length > 0 || !!this.placing
    if (s) {
      $<HTMLInputElement>('#st-isize').value = String(Math.round(s.size * 100 / (this.kind === 'cloth' ? 2.5 : 1))); $<HTMLInputElement>('#st-irot').value = String(Math.round(s.rot * 180 / Math.PI)); $<HTMLInputElement>('#st-ialpha').value = String(Math.round(s.alpha * 100))
      $<HTMLInputElement>('#st-iink').checked = s.ink; $<HTMLInputElement>('#st-iglow').checked = s.glow
    }
  }
}
