import * as THREE from 'three'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { BLOCK, EDIT_MAPS, History, PROP_NAMES, RAMP, add, changed, cleanEdit, editKey, emptyEdit, itemsOf, place, readEdit, remove, restore, tune, writeEdit, type Edit, type Given, type Item, type Kind, type Vec } from '../game/edit'

/**
 * The map editor (the page opened with ?edit): fly about a map, pick a thing, move it, turn it, size it; add
 * models, blocks and ramps to stand on, lamps and diamonds; undo; play from where you are; and keep the edit
 * as a file. It is drawn by the game itself, so what is placed is what is played.
 *
 * What it edits is an `Edit` (game/edit.ts): plain data, kept on this computer under the map's name. Nothing
 * here changes what players get.
 */
export type EditHost = {
  /** The maps there are, by key and name. */
  maps: { key: string; name: string }[]
  /** Go to a map: what it came with, and the group that what is added goes into. */
  enter(map: string): { given: Given[]; group: THREE.Group; start: { at: THREE.Vector3; yaw: number } }
  /** Where a ray first meets the map (as it stands, with what the edit has added to stand on): null if nowhere. */
  ground(from: THREE.Vector3, dir: THREE.Vector3, far: number): THREE.Vector3 | null
  /** Each frame the editor is open: the light, the sky and the weather as they are where the camera is. */
  frame(camera: THREE.Camera, dt: number): void
  /** A model by itself, now or when it has loaded. */
  model(name: string, then: (model: THREE.Object3D) => void): void
  /** A block or a ramp to draw: its mesh, in the map's own materials. */
  solid(kind: 'box' | 'ramp', size: Vec, map: string): THREE.Mesh
  /** The edit as it now is: the lamps are lit and what there is to stand on is stood on. */
  changed(edit: Edit): void
  /** Play from here with the edit in place; and stop (giving back where the player was). */
  play(at: THREE.Vector3, yaw: number, edit: Edit): void
  stop(): { at: THREE.Vector3; yaw: number }
}

const PRETTY: Record<string, string> = { exterior_aircon_unit: 'Air conditioner', potted_plant_02: 'Potted plant', painted_wooden_bench: 'Bench', Barrel_01: 'Barrel', plastic_crate_01: 'Plastic crate', portable_generator: 'Generator', cardboard_box_01: 'Cardboard box', metal_trash_can: 'Bin', concrete_road_barrier: 'Road barrier', utility_box_01: 'Utility box', power_box_01: 'Power box', propane_tank: 'Gas bottle', cement_bag: 'Cement bag', security_camera_01: 'Camera', street_lamp_01: 'Street lamp', trashbag: 'Bin bag', old_tyre: 'Tyre', wooden_crate_02: 'Wooden crate' }
const KIND_NAME: Record<Kind, string> = { prop: 'Model', box: 'Block', ramp: 'Ramp', lamp: 'Lamp', diamond: 'Diamond' }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`
const UP = new THREE.Vector3(0, 1, 0)

export class Editor {
  /** Is the editor what is on the screen (not the game being played from it, not the menu)? */
  open = false
  /** Playing from the editor: Esc comes back to it. */
  playing = false
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000)
  map = ''
  private root: HTMLElement
  private history = new History(emptyEdit('yard'))
  private given: Given[] = []
  private group: THREE.Group | null = null
  /** What is drawn for each thing, by its id. */
  private things = new Map<string, THREE.Object3D>()
  private layer = new THREE.Group()
  private picked: string | null = null
  private box = new THREE.BoxHelper(new THREE.Object3D(), 0xffd36a)
  private gizmo: TransformControls
  private gizmoRoot: THREE.Object3D
  private mode: 'translate' | 'rotate' | 'scale' = 'translate'
  private yaw = 0
  private pitch = -0.35
  private keys = new Set<string>()
  private looking = false
  private dragging = false
  private said = ''
  private ray = new THREE.Raycaster()
  /** The menu is wanted (its button): the editor steps aside until it is asked back. */
  onMenu: () => void = () => {}

  constructor(private host: EditHost, private scene: THREE.Scene, canvas: HTMLCanvasElement, private lock: () => void) {
    this.root = document.querySelector<HTMLElement>('#editor')!
    this.camera.rotation.order = 'YXZ'
    this.box.visible = false
    ;(this.box.material as THREE.LineBasicMaterial).depthTest = false
    this.gizmo = new TransformControls(this.camera, canvas)
    this.gizmo.setSize(0.9)
    this.gizmoRoot = this.gizmo.getHelper()
    this.gizmoRoot.visible = false; this.gizmo.enabled = false
    this.gizmo.addEventListener('dragging-changed', e => { this.dragging = e.value === true; if (!this.dragging) this.dropped() })
    this.gizmo.addEventListener('objectChange', () => { this.keepEven(); this.box.update() })
    this.root.addEventListener('click', e => this.click(e.target as HTMLElement))
    this.root.addEventListener('change', e => this.input(e.target as HTMLInputElement))
    // Picking: a click on the map that was not a drag of the view or of the gizmo.
    let downAt: [number, number] | null = null
    canvas.addEventListener('pointerdown', e => { if (!this.open) return; if (e.button === 2) { this.looking = true; canvas.setPointerCapture(e.pointerId) } else if (e.button === 0) downAt = [e.clientX, e.clientY] })
    canvas.addEventListener('pointerup', e => {
      if (!this.open) return
      if (e.button === 2) { this.looking = false; canvas.releasePointerCapture?.(e.pointerId) }
      if (e.button === 0 && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4 && !this.dragging && !this.gizmo.axis) this.pickAt(e.clientX, e.clientY)
      downAt = null
    })
    canvas.addEventListener('pointermove', e => { if (this.open && this.looking) { this.yaw -= e.movementX * 0.0032; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * 0.0032)) } })
    canvas.addEventListener('wheel', e => { if (this.open) { this.camera.position.addScaledVector(this.forward(), -Math.sign(e.deltaY) * (e.shiftKey ? 12 : 3)); e.preventDefault() } }, { passive: false })
    addEventListener('keydown', e => this.key(e))
    addEventListener('keyup', e => this.keys.delete(e.code))
    addEventListener('blur', () => { this.keys.clear(); this.looking = false })
  }

  get edit() { return this.history.now }
  private forward() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)) }

  /** Open the editor on a map (the one last edited, or the first). */
  start(map = (() => { try { return localStorage.getItem('runaway-edit-map') ?? '' } catch { return '' } })()) {
    this.enter(this.host.maps.some(m => m.key === map) ? map : this.host.maps[this.host.maps.length - 1].key)
    this.show(true)
  }
  /** Show the editor, or put it away (for the game played from it, or the menu). */
  show(on: boolean) {
    this.open = on
    this.root.hidden = !on
    document.body.classList.toggle('editing', on)
    this.gizmo.enabled = on && !!this.picked
    this.gizmoRoot.visible = on && !!this.picked
    this.box.visible = on && !!this.picked
    for (const [id, o] of this.things) if (this.item(id)?.kind === 'diamond' || this.item(id)?.kind === 'lamp') o.visible = on
    if (on) this.draw()
  }

  private enter(map: string) {
    this.pick(null)
    if (this.group) this.group.remove(this.layer)
    for (const o of this.things.values()) this.layer.remove(o)
    this.things.clear()
    this.map = map
    try { localStorage.setItem('runaway-edit-map', map) } catch { /* not kept */ }
    const got = this.host.enter(map)
    this.given = got.given; this.group = got.group
    // What the map came with is put away (it is drawn many at once) and each is shown by itself, to be picked.
    got.group.traverse(o => { if (o.userData.given) o.visible = false })
    got.group.add(this.layer)
    if (!this.scene.children.includes(this.box)) this.scene.add(this.box, this.gizmoRoot)
    let kept: Edit | null = null
    try { kept = readEdit(localStorage.getItem(editKey(map)), map) } catch { /* none */ }
    this.history = new History(kept ?? emptyEdit(map))
    this.build()
    this.host.changed(this.edit)
    // Over the map's start, looking along it.
    // Behind and above where the map starts, looking along it.
    const s = got.start
    this.camera.position.copy(s.at).addScaledVector(new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), 7).setY(s.at.y + 5.5)
    this.yaw = s.yaw; this.pitch = -0.32
    this.draw()
  }

  private items() { return itemsOf(this.given, this.edit) }
  private item(id: string) { return this.items().find(i => i.id === id) }

  /** Make what is drawn agree with the edit: new things made, gone things taken away, everything put where it is. */
  private build() {
    const items = this.items(), live = new Set(items.filter(i => !i.hidden).map(i => i.id))
    for (const [id, o] of [...this.things]) if (!live.has(id)) { this.layer.remove(o); this.things.delete(id); if (this.picked === id) this.pick(null) }
    for (const it of items) {
      if (it.hidden) continue
      let o = this.things.get(it.id)
      // (A block or a ramp is made again when its size changes: its texture keeps its scale.)
      if (o && (it.kind === 'box' || it.kind === 'ramp') && o.userData.size !== (it.size ?? []).join()) { this.layer.remove(o); this.things.delete(it.id); o = undefined }
      if (!o) { o = this.make(it); this.things.set(it.id, o); this.layer.add(o); if (this.picked === it.id) { this.gizmo.attach(o); this.box.setFromObject(o) } }
      o.position.set(it.at[0], it.at[1], it.at[2]); o.rotation.set(0, it.turn, 0)
      o.scale.setScalar(it.kind === 'prop' ? it.scale : 1)
      if (it.kind === 'lamp') ((o.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(it.colour ?? 0xffe0b0)
      if (it.kind === 'diamond') ((o.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(it.rare ? 0xff7ab8 : 0x7fe6ff)
    }
    this.box.update()
  }
  private make(it: Item) {
    const o = new THREE.Group()
    o.userData.item = it.id; o.rotation.order = 'YXZ'
    if (it.kind === 'prop') {
      // (A stand-in until the model is here.)
      const wait = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: 0x7fe6ff, wireframe: true }))
      o.add(wait)
      this.host.model(it.name!, model => { o.remove(wait); o.add(model); if (this.picked === it.id) this.box.setFromObject(o) })
    } else if (it.kind === 'box' || it.kind === 'ramp') {
      o.add(this.host.solid(it.kind, it.size ?? (it.kind === 'box' ? BLOCK : RAMP), this.map)); o.userData.size = (it.size ?? []).join()
    } else if (it.kind === 'lamp') {
      o.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), new THREE.MeshBasicMaterial({ color: it.colour ?? 0xffe0b0 })), new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.25 })))
    } else {
      o.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.3).translate(0, 0.9, 0), new THREE.MeshBasicMaterial({ color: it.rare ? 0xff7ab8 : 0x7fe6ff })))
    }
    return o
  }

  private pick(id: string | null) {
    this.picked = id
    const o = id ? this.things.get(id) : null
    if (o) { this.gizmo.attach(o); this.box.setFromObject(o) } else this.gizmo.detach()
    this.box.visible = this.open && !!o; this.gizmoRoot.visible = this.open && !!o; this.gizmo.enabled = this.open && !!o
    this.setMode(this.mode)
    if (this.open) this.draw()
  }
  private pickAt(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), this.camera)
    // (Nothing is picked through a wall: the map itself stops the click.)
    const wall = this.host.ground(this.ray.ray.origin, this.ray.ray.direction, 4000), far = wall ? wall.distanceTo(this.ray.ray.origin) + 0.5 : Infinity
    for (const hit of this.ray.intersectObjects([...this.things.values()], true)) {
      if (hit.distance > far) break
      let o: THREE.Object3D | null = hit.object
      while (o && !o.userData.item) o = o.parent
      if (o) { this.pick(o.userData.item as string); return }
    }
    this.pick(null)
  }
  private setMode(mode: 'translate' | 'rotate' | 'scale') {
    this.mode = mode
    const it = this.picked ? this.item(this.picked) : null
    // (A lamp and a diamond are only moved; everything turns about the vertical alone.)
    const real = it && (it.kind === 'lamp' || it.kind === 'diamond') ? 'translate' : mode
    this.gizmo.setMode(real)
    this.gizmo.showX = real !== 'rotate'; this.gizmo.showZ = real !== 'rotate'; this.gizmo.showY = true
    this.gizmo.setSpace(real === 'translate' ? 'world' : 'local')
  }
  /** A model keeps its shape: sized on one axis, it is sized on all three. */
  private was = new THREE.Vector3(1, 1, 1)
  private keepEven() {
    const o = this.picked ? this.things.get(this.picked) : null, it = this.picked ? this.item(this.picked) : null
    if (!o || !it || it.kind !== 'prop' || this.mode !== 'scale') return
    const s = o.scale, d = [Math.abs(s.x - this.was.x), Math.abs(s.y - this.was.y), Math.abs(s.z - this.was.z)], k = d.indexOf(Math.max(...d))
    const to = Math.max(0.1, Math.min(20, [s.x, s.y, s.z][k]))
    s.setScalar(to); this.was.copy(s)
  }
  /** The gizmo was let go: what it did goes into the edit. */
  private dropped() {
    const id = this.picked, o = id ? this.things.get(id) : null, it = id ? this.item(id) : null
    if (!id || !o || !it) return
    // (To the centimetre, so that the numbers are ones a person can read and type.)
    const cm = (v: number) => Math.round(v * 100) / 100
    const size = it.size ? [cm(it.size[0] * Math.abs(o.scale.x)), cm(it.size[1] * Math.abs(o.scale.y)), cm(it.size[2] * Math.abs(o.scale.z))] as Vec : undefined
    this.did(place(this.edit, id, { at: [cm(o.position.x), cm(o.position.y), cm(o.position.z)], turn: Math.round(o.rotation.y * 1e4) / 1e4, scale: it.kind === 'prop' ? cm(o.scale.x) : 1, size }))
    this.was.copy(this.things.get(id)?.scale ?? this.was)
  }

  /** A change was made: remembered (to undo), kept, drawn, and told to the game. */
  private did(edit: Edit, say = '') {
    this.history.did(edit); this.after(say)
  }
  private after(say = '') {
    try { if (changed(this.edit)) localStorage.setItem(editKey(this.map), writeEdit(this.edit)); else localStorage.removeItem(editKey(this.map)) } catch { /* not kept */ }
    this.build(); this.host.changed(this.edit)
    this.said = say
    this.draw()
  }

  /** Add a thing where the middle of the view meets the map (or a little way ahead, in the air). */
  private addThing(kind: Kind, name?: string) {
    const from = this.camera.position.clone(), dir = this.forward()
    const at = this.host.ground(from, dir, 120) ?? from.clone().addScaledVector(dir, 10)
    const y = kind === 'lamp' ? at.y + 3.2 : kind === 'diamond' ? at.y + 0.2 : at.y
    const got = add(this.edit, { kind, name, at: [Math.round(at.x * 2) / 2, Math.round(y * 100) / 100, Math.round(at.z * 2) / 2], turn: kind === 'ramp' || kind === 'box' ? Math.round(this.yaw / (Math.PI / 12)) * (Math.PI / 12) : 0, scale: 1, size: kind === 'box' ? [...BLOCK] : kind === 'ramp' ? [...RAMP] : undefined, colour: 0xffe0b0, power: 14 })
    if (!got) { this.said = 'No room for more: an edit holds two thousand things.'; this.draw(); return }
    this.did(got.edit); this.pick(got.id)
  }
  private removePicked() {
    if (!this.picked) return
    const id = this.picked
    this.pick(null); this.did(remove(this.edit, id), /^a/.test(id) ? '' : 'Hidden. It came with the map, so it can be brought back.')
  }
  private duplicate() {
    const it = this.picked ? this.item(this.picked) : null
    if (!it) return
    const got = add(this.edit, { kind: it.kind, name: it.name, at: [it.at[0] + 1, it.at[1], it.at[2] + 1], turn: it.turn, scale: it.scale, size: it.size, colour: it.colour, power: it.power, rare: it.rare })
    if (got) { this.did(got.edit); this.pick(got.id) }
  }
  undo() { if (this.history.undo()) { const p = this.picked; this.after(); this.pick(p && this.things.has(p) ? p : null) } }
  redo() { if (this.history.redo()) { const p = this.picked; this.after(); this.pick(p && this.things.has(p) ? p : null) } }

  private play() {
    this.playing = true
    const at = this.host.ground(this.camera.position, new THREE.Vector3(0, -1, 0), 400) ?? this.camera.position.clone()
    this.show(false)
    this.host.play(at.setY(at.y + 0.05), this.yaw, this.edit)
    this.lock()
  }
  /** The game let go of the pointer while playing from the editor: back to editing, where the player stood. */
  back() {
    if (!this.playing) return
    this.playing = false
    if (document.pointerLockElement) document.exitPointerLock()
    const was = this.host.stop()
    this.camera.position.copy(was.at).setY(was.at.y + 2.2).addScaledVector(new THREE.Vector3(Math.sin(was.yaw), 0, Math.cos(was.yaw)), 3)
    this.yaw = was.yaw; this.pitch = -0.2
    this.host.changed(this.edit)
    this.show(true)
  }

  private export() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.edit, null, 1)], { type: 'application/json' }))
    a.download = `${this.map}.runaway-edit.json`
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    this.said = `Saved as ${a.download}`; this.draw()
  }
  /** Take an edit from a file's text: it must be an edit of a map there is. Returns what was said. */
  import(text: string) {
    let got: Edit | null = null
    try { got = cleanEdit(JSON.parse(text)) } catch { /* not an edit */ }
    if (!got) { this.said = 'That file is not a Runaway map edit.'; this.draw(); return this.said }
    if (got.map !== this.map) this.enter(got.map)
    this.did(got, `Opened: ${got.added.length} added, ${got.moved.length} moved, ${got.hidden.length} hidden.`)
    return this.said
  }

  private key(e: KeyboardEvent) {
    if (!this.open) return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return
    this.keys.add(e.code)
    const ctrl = e.ctrlKey || e.metaKey
    if (ctrl && e.code === 'KeyZ') { if (e.shiftKey) this.redo(); else this.undo(); e.preventDefault(); return }
    if (ctrl && e.code === 'KeyY') { this.redo(); e.preventDefault(); return }
    if (ctrl && e.code === 'KeyD') { this.duplicate(); e.preventDefault(); return }
    // (While the right button is held the keys fly the camera; otherwise they are the tools, as in Blender.)
    if (this.looking || ctrl) return
    if (e.code === 'KeyG') { this.setMode('translate'); this.draw() }
    if (e.code === 'KeyR') { this.setMode('rotate'); this.draw() }
    if (e.code === 'KeyS') { this.setMode('scale'); this.draw() }
    if (e.code === 'Delete' || e.code === 'Backspace' || e.code === 'KeyX') this.removePicked()
    if (e.code === 'Escape') this.pick(null)
    if (e.code === 'KeyF' && this.picked) { const o = this.things.get(this.picked)!; this.camera.position.copy(o.position).addScaledVector(this.forward(), -8) }
  }

  /** Each frame while the editor is open: the camera flies, the gizmo snaps while Ctrl is held. */
  update(dt: number, aspect: number) {
    const k = this.keys, fast = k.has('ShiftLeft') || k.has('ShiftRight') ? 42 : 14
    if (this.looking) {
      const f = this.forward(), r = new THREE.Vector3().crossVectors(f, UP).normalize(), p = this.camera.position
      p.addScaledVector(f, ((k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0)) * fast * dt)
      p.addScaledVector(r, ((k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0)) * fast * dt)
      p.y += ((k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0)) * fast * dt
    }
    const snap = k.has('ControlLeft') || k.has('ControlRight')
    this.gizmo.setTranslationSnap(snap ? 0.5 : null); this.gizmo.setRotationSnap(snap ? Math.PI / 12 : null); this.gizmo.setScaleSnap(snap ? 0.25 : null)
    this.camera.rotation.set(this.pitch, this.yaw, 0)
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix()
    this.host.frame(this.camera, dt)
    if (this.picked && this.box.visible) this.box.update()
  }

  private click(t: HTMLElement) {
    const b = t.closest<HTMLElement>('[data-ed]')
    if (!b) return
    const [what, arg] = b.dataset.ed!.split(':')
    if (what === 'add') this.addThing(arg as Kind, b.dataset.name)
    if (what === 'mode') { this.setMode(arg as 'translate' | 'rotate' | 'scale'); this.draw() }
    if (what === 'undo') this.undo()
    if (what === 'redo') this.redo()
    if (what === 'delete') this.removePicked()
    if (what === 'copy') this.duplicate()
    if (what === 'restore' && this.picked) this.did(restore(this.edit, this.picked))
    if (what === 'unhide') { let e = this.edit; for (const h of this.edit.hidden) e = restore(e, h); this.did(e, 'Everything the map came with is back.') }
    if (what === 'rare' && this.picked) this.did(tune(this.edit, this.picked, { rare: !this.item(this.picked)?.rare }))
    if (what === 'play') this.play()
    if (what === 'export') this.export()
    if (what === 'import') this.root.querySelector<HTMLInputElement>('#ed-file')?.click()
    if (what === 'clear' && changed(this.edit)) { this.pick(null); this.did(emptyEdit(this.map), 'The map as it came. Ctrl+Z brings your edit back.') }
    if (what === 'menu') { this.show(false); this.onMenu() }
  }
  private input(t: HTMLInputElement) {
    if (t.id === 'ed-map') { this.enter(t.value); return }
    if (t.id === 'ed-file' && t.files?.[0]) { void t.files[0].text().then(text => this.import(text)); t.value = ''; return }
    if (!this.picked) return
    // A number typed in: where it is, how it is turned, how big.
    const it = this.item(this.picked), f = t.dataset.f, v = Number(t.value)
    if (it && f && Number.isFinite(v)) {
      const at: Vec = [...it.at], size: Vec | undefined = it.size ? [...it.size] : undefined
      let turn = it.turn, scale = it.scale
      if (f === 'x') at[0] = v; if (f === 'y') at[1] = v; if (f === 'z') at[2] = v
      if (f === 'turn') turn = v * Math.PI / 180
      if (f === 'scale') scale = v
      if (size) { if (f === 'w') size[0] = v; if (f === 'h') size[1] = v; if (f === 'd') size[2] = v }
      this.did(place(this.edit, this.picked, { at, turn, scale, size }))
      return
    }
    if (t.id === 'ed-colour') this.did(tune(this.edit, this.picked, { colour: parseInt(t.value.slice(1), 16) }))
    if (t.id === 'ed-power') this.did(tune(this.edit, this.picked, { power: Number(t.value) }))
  }

  private draw() {
    if (!this.open) return
    const e = this.edit, it = this.picked ? this.item(this.picked) : null
    const name = it ? (it.kind === 'prop' ? PRETTY[it.name!] ?? it.name! : KIND_NAME[it.kind]) : ''
    const n = (v: number) => (Math.round(v * 100) / 100).toString()
    const num = (f: string, v: number, step: number) => `<input type="number" data-f="${f}" value="${n(v)}" step="${step}" aria-label="${f}">`
    const tool = (m: string, label: string, key: string) => `<button data-ed="mode:${m}" class="${this.mode === m ? 'on' : ''}">${label}<kbd>${key}</kbd></button>`
    this.root.innerHTML = `
      <div class="ed-top">
        <b>Map editor</b>
        <select id="ed-map" aria-label="Map">${this.host.maps.map(m => `<option value="${m.key}" ${m.key === this.map ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
        <button data-ed="undo" ${this.history.canUndo ? '' : 'disabled'}>Undo</button><button data-ed="redo" ${this.history.canRedo ? '' : 'disabled'}>Redo</button>
        <span class="ed-count">${e.added.length} added · ${e.moved.length} moved · ${e.hidden.length} hidden</span>
        <button data-ed="play" class="go">Play from here</button>
        <button data-ed="export">Save to a file</button><button data-ed="import">Open a file</button><input id="ed-file" type="file" accept=".json,application/json" hidden>
        <button data-ed="clear" class="quiet" ${changed(e) ? '' : 'disabled'}>Start again</button>
        <button data-ed="menu" class="quiet">Menu</button>
      </div>
      <div class="ed-left">
        <h4>Add</h4>
        <div class="ed-add"><button data-ed="add:box">Block</button><button data-ed="add:ramp">Ramp</button><button data-ed="add:lamp">Lamp</button><button data-ed="add:diamond">Diamond</button></div>
        <h4>Models</h4>
        <div class="ed-add models">${PROP_NAMES.map(p => `<button data-ed="add:prop" data-name="${p}">${PRETTY[p] ?? p}</button>`).join('')}</div>
        <p>Things are put where the middle of your view meets the map. Blocks and ramps are solid; models are only looked at.</p>
      </div>
      <div class="ed-right">${it ? `
        <h4>${esc(name)}${it.given ? ' <small>came with the map</small>' : ''}</h4>
        <div class="ed-tools">${tool('translate', 'Move', 'G')}${it.kind === 'lamp' || it.kind === 'diamond' ? '' : tool('rotate', 'Turn', 'R') + tool('scale', 'Size', 'S')}</div>
        <dl><dt>At</dt><dd>${num('x', it.at[0], 0.5)}${num('y', it.at[1], 0.25)}${num('z', it.at[2], 0.5)}</dd>${it.kind === 'lamp' || it.kind === 'diamond' ? '' : `<dt>Turned</dt><dd>${num('turn', Math.round(it.turn * 180 / Math.PI), 15)}<i>°</i></dd>`}${it.size ? `<dt>Size</dt><dd>${num('w', it.size[0], 0.5)}${num('h', it.size[1], 0.25)}${num('d', it.size[2], 0.5)}</dd>` : it.kind === 'prop' ? `<dt>Size</dt><dd>${num('scale', it.scale, 0.1)}<i>×</i></dd>` : ''}</dl>
        ${it.kind === 'lamp' ? `<label>Colour <input id="ed-colour" type="color" value="${hex(it.colour ?? 0xffe0b0)}"></label><label>Power <input id="ed-power" type="range" min="2" max="40" step="1" value="${it.power ?? 14}"></label>` : ''}
        ${it.kind === 'diamond' ? `<button data-ed="rare">${it.rare ? 'A rose one: make it plain' : 'Make it a rose one'}</button>` : ''}
        <div class="ed-acts"><button data-ed="copy">Copy<kbd>Ctrl D</kbd></button><button data-ed="delete">${it.given ? 'Hide' : 'Delete'}<kbd>Del</kbd></button>${it.given && it.moved ? '<button data-ed="restore">Put it back</button>' : ''}</div>` : `
        <h4>Nothing picked</h4><p>Click a thing to pick it.</p>`}
        ${e.hidden.length ? `<button data-ed="unhide" class="quiet">Bring back the ${e.hidden.length} hidden</button>` : ''}
      </div>
      <div class="ed-foot">
        <span><kbd>Right mouse</kbd> held: look, and fly with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <kbd>Q</kbd><kbd>E</kbd> (<kbd>Shift</kbd> fast) · wheel: forward and back</span>
        <span><kbd>G</kbd> move <kbd>R</kbd> turn <kbd>S</kbd> size · <kbd>Ctrl</kbd> held snaps · <kbd>F</kbd> go to it · <kbd>Del</kbd> · <kbd>Ctrl Z</kbd> <kbd>Ctrl Y</kbd></span>
        <span class="ed-note">${esc(this.said) || 'The roofs and walls of a map are built by code and cannot be edited yet: only what stands on them, and what you add. Nothing here changes the game for anyone else.'}</span>
      </div>`
  }
}
export const EDITABLE = EDIT_MAPS
