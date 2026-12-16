import { ghostKey } from '../game/ownghost'
import * as THREE from 'three'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { FLAT_SIZES, FONTS, PICTURES_MOST, isFlat, type FontKey, BLANK_MAP, EDIT_MAPS, History, LIMITS, MATERIALS, OWN_MOST, PORTAL_COLOUR, PROP_NAMES, SIZES, add, addPortal, changed, cleanEdit, editKey, emptyEdit, isDoer, isOwnId, isPiece, isSized, isSolid, itemsOf, newOwn, ownKey, pairOf, place, readEdit, relook, remove, rename, repeat, REPEAT, restore, setAll, setDrop, tune, writeEdit, type Edit, type Given, type Item, type Kind, type MatName, type Own, type PieceKind, type Vec } from '../game/edit'
import { makeDoer } from '../look/edit-things'
import { FONT_FACE, makeFlat, pictureFrom, printOf } from '../look/edit-flats'
import { GraffitiPad } from './graffiti'
import { communityOn, post } from './community'

/**
 * The map editor (the page opened with ?edit): fly about a map, pick a thing, move it, turn it, size it; build
 * with the kit's pieces (blocks, ramps, floors, walls, pillars, planes, each in a material and a tint of its
 * own, solid or not); add models, lamps and diamonds; undo; play from where you are; and keep the edit as a
 * file. It is drawn by the game itself, so what is placed is what is played.
 *
 * What it edits is an `Edit` (game/edit.ts): plain data, kept on this computer under the map's name. Nothing
 * here changes what players get.
 *
 * A map is either one of the game's places (the edit is what was changed in it) or a map of one's own: the
 * blank base, a name, a sky, and everything on it built by its maker. Several of those are kept, each under
 * its own id.
 */
export type EditHost = {
  /** The maps there are, by key and name. */
  maps: { key: string; name: string }[]
  /** The skies a map of one's own can have, by key and plain name. */
  looks: { key: string; name: string }[]
  /** Go to a map (`blank`, with whose it is, for a map of one's own): what it came with, the group that what is added goes into, and where it starts. */
  enter(map: string, own?: Own): { given: Given[]; group: THREE.Group; start: { at: THREE.Vector3; yaw: number } }
  /** Where a ray first meets the map (as it stands, with what the edit has added to stand on): null if nowhere. */
  ground(from: THREE.Vector3, dir: THREE.Vector3, far: number): THREE.Vector3 | null
  /** Each frame the editor is open: the light, the sky and the weather as they are where the camera is. */
  frame(camera: THREE.Camera, dt: number): void
  /** The view from `camera` as it is now, drawn once, as a small picture for Community maps (null if it could not be taken). */
  snap(camera: THREE.Camera): string | null
  /** A model by itself, now or when it has loaded. */
  model(name: string, then: (model: THREE.Object3D) => void): void
  /** One of the kit's pieces to draw: its mesh, in its material (or that of the place `skin` names) and its tint. */
  piece(piece: { kind: PieceKind; size?: Vec; mat?: MatName; tint?: number }, skin: string): THREE.Mesh
  /** The edit as it now is: the lamps are lit and what there is to stand on is stood on. */
  changed(edit: Edit): void
  /** Play with the edit in place, from `at` (`timed`: from the map's start, against the clock); and stop (giving back where the player was). */
  play(at: THREE.Vector3, yaw: number, edit: Edit, timed: boolean): void
  stop(): { at: THREE.Vector3; yaw: number }
}

const PRETTY: Record<string, string> = { exterior_aircon_unit: 'Air conditioner', potted_plant_02: 'Potted plant', painted_wooden_bench: 'Bench', Barrel_01: 'Barrel', plastic_crate_01: 'Plastic crate', portable_generator: 'Generator', cardboard_box_01: 'Cardboard box', metal_trash_can: 'Bin', concrete_road_barrier: 'Road barrier', utility_box_01: 'Utility box', power_box_01: 'Power box', propane_tank: 'Gas bottle', cement_bag: 'Cement bag', security_camera_01: 'Camera', street_lamp_01: 'Street lamp', trashbag: 'Bin bag', old_tyre: 'Tyre', wooden_crate_02: 'Wooden crate' }
const KIND_NAME: Record<Kind, string> = { prop: 'Model', box: 'Block', ramp: 'Ramp', lamp: 'Lamp', diamond: 'Diamond', floor: 'Floor', wall: 'Wall', pillar: 'Pillar', plane: 'Plane', start: 'Start', checkpoint: 'Checkpoint', finish: 'Finish', portal: 'Portal', exit: 'Portal exit', boost: 'Booster', bounce: 'Bounce pad', words: 'Words', picture: 'Picture' }
/** What each of the things that do something does, in a line. */
const DOES: Record<string, string> = { start: 'Where the map is played from. There is one to a map.', checkpoint: 'Reach it, and it is where a fall (or R) puts you back, facing the way it faces.', finish: 'Through it, the run is over and the clock stops.', portal: 'Through it you come out at its exit, as fast as you went in.', exit: 'Where its portal lets out: you come out facing the way its arrow points.', boost: 'Sends you along its arrows at the speed set. Give it a lift and it is a speed jump.', bounce: 'Throws you up by the height set.' }
const MAT_NAME: Record<MatName, string> = { concrete: 'Concrete', pale: 'Pale concrete', tiles: 'Tiles', panel: 'Panel', asphalt: 'Asphalt', steel: 'Steel', plate: 'Metal plate', grate: 'Grate', rust: 'Rusty iron', wood: 'Wood', stone: 'Stone', rock: 'Rock', snow: 'Snow', plaster: 'Plaster', 'ribbed-blue': 'Ribbed, blue', 'ribbed-red': 'Ribbed, red', 'ribbed-white': 'Ribbed, white', red: 'Red wall', dark: 'Dark', glass: 'Glass', 'glow-warm': 'Glow, warm', 'glow-cool': 'Glow, cool', 'glow-red': 'Glow, red', 'glow-cyan': 'Glow, cyan', 'glow-pink': 'Glow, pink', 'glow-gold': 'Glow, gold' }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`
const UP = new THREE.Vector3(0, 1, 0)
/** What a deadly piece is made of, if it is made of nothing of its own yet: lava (a glow, tinted). */
const LAVA = 0xff5010
const DEG = Math.PI / 180
/** The edge lines of every piece added, so that one can be told from what it stands on while editing. */
const OUTLINE = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false })
/** Where a piece that moves goes: its outline there, and the line to it. */
const FAR = new THREE.LineBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.75, depthWrite: false, depthTest: false, toneMapped: false })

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
  /** The maps of one's own that are kept on this computer. */
  private mine: { id: string; name: string }[] = []
  /** Where the map itself starts (when there is no start of the maker's own on it). */
  private begin = { at: new THREE.Vector3(), yaw: 0 }
  /** A line from each portal to its exit, while editing. */
  private linked = 0
  private links = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff2d7a, depthTest: false, toneMapped: false }))
  /** Delete was pressed once: the next press deletes the map. */
  private sure = false
  private ray = new THREE.Raycaster()
  /** The drawing pad, for graffiti. */
  private pad = new GraffitiPad()
  /** A picture asked for from a file: for the thing with this id (a picture to change), or a new one (null). */
  private picFor: string | null = null
  /** Only to be played (My maps): the editor itself is never shown, and leaving play goes to `onAway`. */
  only = false
  onAway: () => void = () => {}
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
    // Tab from one number to the next: the number is taken, and the next one is ready to type over.
    this.root.addEventListener('keydown', e => {
      const t = e.target as HTMLInputElement
      if (e.key !== 'Tab' || !t.dataset?.f) return
      e.preventDefault()
      const order = [...this.root.querySelectorAll<HTMLInputElement>('.ed-right [data-f]')].map(el => el.dataset.f!), next = order[(order.indexOf(t.dataset.f) + (e.shiftKey ? order.length - 1 : 1)) % order.length]
      this.input(t, next)
    })
    // Picking: a click on the map that was not a drag of the view or of the gizmo.
    let downAt: [number, number] | null = null
    canvas.addEventListener('pointerdown', e => { if (!this.open) return; (document.activeElement as HTMLElement | null)?.blur?.(); if (e.button === 2) { this.looking = true; canvas.setPointerCapture(e.pointerId) } else if (e.button === 0) downAt = [e.clientX, e.clientY] })
    canvas.addEventListener('pointerup', e => {
      if (!this.open) return
      if (e.button === 2) { this.looking = false; canvas.releasePointerCapture?.(e.pointerId) }
      if (e.button === 0 && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4 && !this.dragging && !this.gizmo.axis) this.pickAt(e.clientX, e.clientY, e.shiftKey)
      downAt = null
    })
    canvas.addEventListener('pointermove', e => { if (this.open && this.looking) { this.yaw -= e.movementX * 0.0032; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * 0.0032)) } })
    canvas.addEventListener('wheel', e => { if (this.open) { this.camera.position.addScaledVector(this.forward(), -Math.sign(e.deltaY) * (e.shiftKey ? 12 : 3)); e.preventDefault() } }, { passive: false })
    addEventListener('keydown', e => this.key(e))
    addEventListener('keyup', e => this.keys.delete(e.code))
    addEventListener('blur', () => { this.keys.clear(); this.looking = false })
  }

  get edit() { return this.history.now }
  /** Which place's materials a piece with none of its own is made of: the place, or the one a map of one's own takes its sky from. */
  private get skin() { return this.edit.own?.look ?? this.map }
  private list() {
    this.mine = []
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) ?? '', id = key.startsWith('runaway-edit-own-') ? key.slice(17) : ''
        const e = isOwnId(id) ? readEdit(localStorage.getItem(key), BLANK_MAP) : null
        if (e?.own && e.own.id === id) this.mine.push({ id, name: e.own.name })
      }
    } catch { /* none */ }
    this.mine.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  }
  private forward() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)) }

  /** Open the editor on a map (the one last edited, or The Yard). */
  start(map = (() => { try { return localStorage.getItem('runaway-edit-map') ?? '' } catch { return '' } })()) {
    this.enter(map)
    this.show(!this.only)
  }
  /** Show the editor, or put it away (for the game played from it, or the menu). */
  show(on: boolean) {
    this.open = on
    this.root.hidden = !on
    document.body.classList.toggle('editing', on)
    this.gizmo.enabled = on && !!this.picked
    this.gizmoRoot.visible = on && !!this.picked
    this.box.visible = on && !!this.picked
    this.links.visible = on
    this.alsoBoxes.visible = on
    // (What is only there to edit by is put away while the map is played: the marks of lamps and diamonds, the pieces' edge lines.)
    for (const [id, o] of this.things) {
      const kind = this.item(id)?.kind
      if (kind === 'diamond' || kind === 'lamp') o.visible = on
      for (const c of o.children) if (c.userData.outline) c.visible = on && (!(c.userData.far || c.userData.path) || !!this.item(id)?.go)
    }
    if (on) this.draw()
  }

  /** Go to a map: a place by its key, or a map of one's own as `own:<id>`. Anything else is The Yard. */
  private enter(target: string) {
    this.pick(null)
    if (this.group) this.group.remove(this.layer)
    for (const o of this.things.values()) this.layer.remove(o)
    this.things.clear()
    this.sure = false
    let own: Edit | null = null
    const id = target.startsWith('own:') ? target.slice(4) : ''
    try { if (isOwnId(id)) own = readEdit(localStorage.getItem(ownKey(id)), BLANK_MAP) } catch { /* none */ }
    if (own?.own?.id !== id) own = null
    const map = own ? BLANK_MAP : this.host.maps.some(m => m.key === target) ? target : this.host.maps[this.host.maps.length - 1].key
    this.map = map
    try { localStorage.setItem('runaway-edit-map', own ? target : map) } catch { /* not kept */ }
    this.list()
    const got = this.host.enter(map, own?.own)
    this.given = got.given; this.group = got.group
    // What the map came with is put away (it is drawn many at once) and each is shown by itself, to be picked.
    got.group.traverse(o => { if (o.userData.given) o.visible = false })
    got.group.add(this.layer)
    if (!this.scene.children.includes(this.box)) { this.links.frustumCulled = false; this.scene.add(this.box, this.gizmoRoot, this.links, this.alsoBoxes) }
    this.begin = { at: got.start.at.clone(), yaw: got.start.yaw }
    let kept: Edit | null = own
    try { kept ??= readEdit(localStorage.getItem(editKey(map)), map) } catch { /* none */ }
    this.history = new History(kept ?? emptyEdit(map))
    this.build()
    this.host.changed(this.edit)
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
    for (const [id, o] of [...this.things]) if (!live.has(id)) { this.layer.remove(o); (o.userData.dispose as (() => void) | undefined)?.(); this.things.delete(id); if (this.picked === id) this.pick(null) }
    for (const it of items) {
      if (it.hidden) continue
      let o = this.things.get(it.id)
      // (A piece is made again when its size, its material or its tint changes: its texture keeps its scale.)
      // (A portal and its exit are made again when the portal's colour changes.)
      const made = isPiece(it.kind) ? `${(it.size ?? []).join()}|${it.mat ?? ''}|${it.tint ?? ''}|${it.mat ? '' : this.skin}` : it.kind === 'portal' || it.kind === 'exit' ? String(this.colourOf(it)) : isFlat(it.kind) ? `${(it.size ?? []).join()}|${it.text ?? ''}|${it.font ?? ''}|${it.colour ?? ''}|${it.glow ? 1 : 0}|${printOf(it.image)}` : ''
      if (o && o.userData.made !== made) { this.layer.remove(o); (o.userData.dispose as (() => void) | undefined)?.(); this.things.delete(it.id); o = undefined }
      if (!o) { o = this.make(it); o.userData.made = made; this.things.set(it.id, o); this.layer.add(o); if (this.picked === it.id) { this.gizmo.attach(o); this.box.setFromObject(o) } }
      o.position.set(it.at[0], it.at[1], it.at[2]); o.rotation.set(it.tilt?.[0] ?? 0, it.turn, it.tilt?.[1] ?? 0)
      o.scale.setScalar(it.kind === 'prop' || isSized(it.kind) ? it.scale : 1)
      if (isPiece(it.kind)) {
        // (A far end is given in the world's frame: in the piece's own, it is turned back by the piece's turn.)
        const go = new THREE.Vector3(...(it.go ?? [0, 0, 0])).applyQuaternion(o.quaternion.clone().invert())
        for (const c of o.children) {
          if (c.userData.far) { c.position.copy(go); c.visible = this.open && !!it.go }
          if (c.userData.path) { const pos = (c as THREE.Line).geometry.getAttribute('position') as THREE.BufferAttribute; pos.setXYZ(1, go.x, go.y, go.z); pos.needsUpdate = true; c.visible = this.open && !!it.go }
        }
      }
      if (it.kind === 'lamp') ((o.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(it.colour ?? 0xffe0b0)
      if (it.kind === 'diamond') ((o.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(it.rare ? 0xff7ab8 : 0x7fe6ff)
    }
    this.box.update()
    if (this.also.size) this.showAlso()
  }
  private make(it: Item) {
    const o = new THREE.Group()
    o.userData.item = it.id; o.rotation.order = 'YXZ'
    if (it.kind === 'prop') {
      // (A stand-in until the model is here.)
      const wait = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: 0x7fe6ff, wireframe: true }))
      o.add(wait)
      this.host.model(it.name!, model => { o.remove(wait); o.add(model); if (this.picked === it.id) this.box.setFromObject(o) })
    } else if (isPiece(it.kind)) {
      const mesh = this.host.piece({ kind: it.kind, size: it.size, mat: it.mat, tint: it.tint }, this.skin)
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), OUTLINE)
      lines.userData.outline = true; lines.visible = this.open; lines.raycast = () => {}
      // (Where it goes, if it moves: its outline there, and a line to it. Only while editing.)
      const far = new THREE.LineSegments(lines.geometry, FAR), path = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), FAR)
      far.userData.outline = true; far.userData.far = true; far.raycast = () => {}
      path.userData.outline = true; path.userData.path = true; path.raycast = () => {}
      o.add(mesh, lines, far, path)
    } else if (isDoer(it.kind)) {
      o.add(makeDoer(it.kind, this.colourOf(it)))
    } else if (isFlat(it.kind)) {
      const flat = makeFlat({ kind: it.kind, size: it.size, text: it.text, font: it.font, colour: it.colour, image: it.image, glow: it.glow })
      // (Its edge, to find it by while editing: words and graffiti are mostly see-through.)
      const [w, h] = it.size ?? FLAT_SIZES[it.kind], edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)), OUTLINE)
      edge.userData.outline = true; edge.visible = this.open; edge.raycast = () => {}
      o.add(flat, edge)
      o.userData.dispose = flat.userData.dispose
    } else if (it.kind === 'lamp') {
      o.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), new THREE.MeshBasicMaterial({ color: it.colour ?? 0xffe0b0 })), new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.25 })))
    } else {
      o.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.3).translate(0, 0.9, 0), new THREE.MeshBasicMaterial({ color: it.rare ? 0xff7ab8 : 0x7fe6ff })))
    }
    return o
  }

  /** A portal's colour, and its exit's (which is its portal's). */
  private colourOf(it: { kind: Kind; colour?: number; of?: string }) {
    const portal = it.kind === 'exit' ? this.edit.added.find(a => a.id === it.of) : it
    return portal?.colour ?? PORTAL_COLOUR
  }
  /**
   * Several at once (from 0.69.0): Shift-click adds a thing to what is picked, or takes it out again. The first one
   * picked keeps the gizmo; the rest are shown by their boxes. Delete, Copy and Move by act on all of them.
   */
  private also = new Set<string>()
  private alsoBoxes = new THREE.Group()
  private shift = { x: 0, y: 0, z: 0 }
  /** Everything picked: the one with the gizmo first. */
  private picks() { return this.picked ? [this.picked, ...[...this.also].filter(id => id !== this.picked && this.item(id))] : [] }
  private toggle(id: string) {
    if (!this.picked) { this.pick(id); return }
    if (id === this.picked) { const rest = [...this.also]; this.also.clear(); this.pick(rest[0] ?? null); for (const r of rest.slice(1)) this.also.add(r); this.showAlso(); if (this.open) this.draw(); return }
    if (this.also.has(id)) this.also.delete(id); else this.also.add(id)
    this.showAlso()
    if (this.open) this.draw()
  }
  private showAlso() {
    for (const c of [...this.alsoBoxes.children]) { this.alsoBoxes.remove(c); (c as THREE.Box3Helper).geometry?.dispose() }
    for (const id of this.also) { const o = this.things.get(id); if (!o || !this.item(id)) continue; const b = new THREE.Box3Helper(new THREE.Box3().setFromObject(o).expandByScalar(0.06), 0x6fd8ff); const m = b.material as THREE.LineBasicMaterial; m.depthTest = false; m.transparent = true; b.renderOrder = 10; b.userData.also = id; this.alsoBoxes.add(b) }
    this.alsoBoxes.visible = this.open
  }
  private pick(id: string | null) {
    this.picked = id
    // (A plain pick is one thing again; Shift-click and Copy all put the rest back after.)
    this.also.clear()
    this.showAlso()
    const o = id ? this.things.get(id) : null
    if (o) { this.gizmo.attach(o); this.box.setFromObject(o); this.was.copy(o.scale) } else this.gizmo.detach()
    this.box.visible = this.open && !!o; this.gizmoRoot.visible = this.open && !!o; this.gizmo.enabled = this.open && !!o
    this.setMode(this.mode)
    if (this.open) this.draw()
  }
  private pickAt(x: number, y: number, add = false) {
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), this.camera)
    // (Nothing is picked through a wall: the map itself stops the click.)
    const wall = this.host.ground(this.ray.ray.origin, this.ray.ray.direction, 4000), far = wall ? wall.distanceTo(this.ray.ray.origin) + 0.5 : Infinity
    for (const hit of this.ray.intersectObjects([...this.things.values()], true)) {
      if (hit.distance > far) break
      let o: THREE.Object3D | null = hit.object
      while (o && !o.userData.item) o = o.parent
      if (o) { if (add) this.toggle(o.userData.item as string); else this.pick(o.userData.item as string); return }
    }
    if (!add) this.pick(null)
  }
  private setMode(mode: 'translate' | 'rotate' | 'scale') {
    this.mode = mode
    const it = this.picked ? this.item(this.picked) : null
    // (A lamp and a diamond are only moved; a model turns about the vertical alone; a piece turns any way; of the
    // things that do something, only a gate, a ring and a pad have a size.)
    const real = it && (it.kind === 'lamp' || it.kind === 'diamond' || (mode === 'scale' && isDoer(it.kind) && !isSized(it.kind))) ? 'translate' : mode, free = !!it && (isPiece(it.kind) || isFlat(it.kind))
    this.gizmo.setMode(real)
    this.gizmo.showX = real !== 'rotate' || free; this.gizmo.showZ = real !== 'rotate' || free; this.gizmo.showY = true
    this.gizmo.setSpace(real === 'translate' ? 'world' : 'local')
  }
  /** A model keeps its shape: sized on one axis, it is sized on all three. */
  private was = new THREE.Vector3(1, 1, 1)
  private keepEven() {
    const o = this.picked ? this.things.get(this.picked) : null, it = this.picked ? this.item(this.picked) : null
    if (!o || !it || !(it.kind === 'prop' || isSized(it.kind)) || this.mode !== 'scale') return
    const s = o.scale, d = [Math.abs(s.x - this.was.x), Math.abs(s.y - this.was.y), Math.abs(s.z - this.was.z)], k = d.indexOf(Math.max(...d))
    const to = it.kind === 'prop' ? Math.max(0.1, Math.min(20, [s.x, s.y, s.z][k])) : Math.max(LIMITS.size[0], Math.min(LIMITS.size[1], [s.x, s.y, s.z][k]))
    s.setScalar(to); this.was.copy(s)
  }
  /** The gizmo was let go: what it did goes into the edit. */
  private dropped() {
    const id = this.picked, o = id ? this.things.get(id) : null, it = id ? this.item(id) : null
    if (!id || !o || !it) return
    // (To the centimetre, so that the numbers are ones a person can read and type.)
    const cm = (v: number) => Math.round(v * 100) / 100, fine = (v: number) => Math.round(v * 1e4) / 1e4
    const size = it.size ? [cm(it.size[0] * Math.abs(o.scale.x)), cm(it.size[1] * Math.abs(o.scale.y)), cm(it.size[2] * Math.abs(o.scale.z))] as Vec : undefined
    const tilt: [number, number] | undefined = isPiece(it.kind) || isFlat(it.kind) ? [fine(o.rotation.x), fine(o.rotation.z)] : undefined
    this.did(place(this.edit, id, { at: [cm(o.position.x), cm(o.position.y), cm(o.position.z)], turn: fine(o.rotation.y), tilt, scale: it.kind === 'prop' || isSized(it.kind) ? cm(o.scale.x) : 1, size }))
    this.was.copy(this.things.get(id)?.scale ?? this.was)
  }

  /** A change was made: remembered (to undo), kept, drawn, and told to the game. */
  private did(edit: Edit, say = '') {
    this.history.did(edit); this.after(say)
  }
  private after(say = '') {
    // (A map of one's own is kept even with nothing on it; an edit of a place is kept only while it changes something.)
    const own = this.edit.own
    try { if (own) localStorage.setItem(ownKey(own.id), writeEdit(this.edit)); else if (changed(this.edit)) localStorage.setItem(editKey(this.map), writeEdit(this.edit)); else localStorage.removeItem(editKey(this.map)) } catch { say = 'There is no room left on this computer to keep that (pictures take the most). Save the map to a file, or take a picture out.' }
    if (own) { const m = this.mine.find(q => q.id === own.id); if (m) m.name = own.name }
    this.sure = false
    this.build(); this.host.changed(this.edit)
    this.said = say
    this.draw()
  }

  /**
   * Where a flat thing goes: on the wall the middle of the view meets, flat against it and facing out; or
   * standing on the floor it meets, facing you; or in the air ahead.
   */
  private flatSpot(h: number): { at: Vec; turn: number } {
    const from = this.camera.position.clone(), dir = this.forward(), hit = this.host.ground(from, dir, 120), r2 = (v: number) => Math.round(v * 100) / 100
    let turn = Math.round(this.yaw / (15 * DEG)) * 15 * DEG
    if (!hit) { const p = from.addScaledVector(dir, 8); return { at: [r2(p.x), r2(p.y - h / 2), r2(p.z)], turn } }
    const before = hit.clone().addScaledVector(dir, -0.3), below = this.host.ground(before.clone(), new THREE.Vector3(0, -1, 0), 0.6)
    if (below && Math.abs(below.y - hit.y) < 0.15) return { at: [r2(hit.x), r2(hit.y), r2(hit.z)], turn }
    // A wall: which way it runs, from two more looks at it a little to each side.
    const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize(), side = new THREE.Vector3(-flat.z, 0, flat.x).multiplyScalar(0.3)
    const l = this.host.ground(before.clone().add(side), flat, 1.5), r = this.host.ground(before.clone().sub(side), flat, 1.5)
    if (l && r) {
      const along = l.clone().sub(r).setY(0)
      if (along.lengthSq() > 1e-4) { const out = new THREE.Vector3(along.z, 0, -along.x).normalize(); if (out.dot(flat) > 0) out.negate(); turn = Math.round(Math.atan2(out.x, out.z) * 1e4) / 1e4 }
    }
    const at = hit.clone().addScaledVector(new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)), 0.03)
    return { at: [r2(at.x), r2(at.y - h / 2), r2(at.z)], turn }
  }
  /** Add words, or a picture (`image`, `w` by `h` pixels: it is made two metres on its long side). */
  private addFlat(kind: 'words' | 'picture', image?: { image: string; w: number; h: number }) {
    const big = image ? 2 / Math.max(image.w, image.h) : 0, size: Vec = image ? [Math.round(image.w * big * 100) / 100, Math.round(image.h * big * 100) / 100, 0.2] : [...FLAT_SIZES.words]
    const spot = this.flatSpot(size[1])
    const got = add(this.edit, { kind, at: spot.at, turn: spot.turn, scale: 1, size, image: image?.image })
    if (!got) { this.said = kind === 'picture' && this.edit.added.filter(a => a.kind === 'picture').length >= PICTURES_MOST ? `A map holds ${PICTURES_MOST} pictures at most: they are what makes a map big.` : 'No room for more: an edit holds two thousand things.'; this.draw(); return }
    this.did(got.edit, kind === 'words' ? 'Words: type yours on the right.' : 'A picture. Size it, turn it, lay it flat, or draw on it.'); this.pick(got.id)
  }
  /** A picture was brought in, or drawn: a new one, or put on the picture `on`. */
  private pictured(got: { image: string; w: number; h: number } | null, on: string | null, what: string) {
    if (!got) { this.said = what; this.draw(); return }
    if (on && this.item(on)?.kind === 'picture') this.did(tune(this.edit, on, { image: got.image }))
    else this.addFlat('picture', got)
  }
  /** Add a thing where the middle of the view meets the map (or a little way ahead, in the air). */
  private addThing(kind: Kind, name?: string) {
    if (kind === 'words' || kind === 'picture') { this.addFlat(kind); return }
    const from = this.camera.position.clone(), dir = this.forward()
    const at = this.host.ground(from, dir, 120) ?? from.clone().addScaledVector(dir, 10)
    const y = kind === 'lamp' ? at.y + 3.2 : kind === 'diamond' ? at.y + 0.2 : at.y
    // (A piece is laid square to the way you are looking, to the nearest fifteen degrees; a thing that does something faces that way.)
    const spot: Vec = [Math.round(at.x * 2) / 2, Math.round(y * 100) / 100, Math.round(at.z * 2) / 2], turn = isPiece(kind) || isDoer(kind) ? Math.round(this.yaw / (15 * DEG)) * 15 * DEG : 0
    // There is one start to a map: asked for again, it is moved here.
    const start = kind === 'start' ? this.edit.added.find(a => a.kind === 'start') : null
    if (start) { this.did(place(this.edit, start.id, { at: spot, turn, scale: 1 }), 'A map has one start: it is moved here.'); this.pick(start.id); return }
    // A portal comes with its exit, a few metres on the way you are looking (and on the ground there, if there is any).
    if (kind === 'portal') {
      const on = new THREE.Vector3(spot[0] - Math.sin(turn) * 6, spot[1] + 3, spot[2] - Math.cos(turn) * 6), land = this.host.ground(on, new THREE.Vector3(0, -1, 0), 40)
      const pair = addPortal(this.edit, { at: spot, turn, scale: 1 }, { at: [Math.round(on.x * 2) / 2, Math.round((land?.y ?? spot[1]) * 100) / 100, Math.round(on.z * 2) / 2], turn })
      if (!pair) { this.said = 'No room for more: an edit holds two thousand things.'; this.draw(); return }
      this.did(pair.edit, 'A portal and its exit (the ring on the ground). Pick either to move it.'); this.pick(pair.id)
      return
    }
    const got = add(this.edit, { kind, name, at: spot, turn, scale: 1, size: isPiece(kind) ? [...SIZES[kind]] : undefined, colour: 0xffe0b0, power: 14 })
    if (!got) { this.said = 'No room for more: an edit holds two thousand things.'; this.draw(); return }
    this.did(got.edit); this.pick(got.id)
  }
  private removePicked() {
    if (!this.picked) return
    // (Several: all of them, as one step to undo.)
    if (this.also.size) {
      const ids = this.picks(); let e = this.edit
      for (const id of ids) e = remove(e, id)
      this.pick(null); this.did(e, `${ids.length} things taken away. Undo brings them all back.`); return
    }
    const id = this.picked
    this.pick(null); this.did(remove(this.edit, id), /^a/.test(id) ? '' : 'Hidden. It came with the map, so it can be brought back.')
  }
  /** Repeat (from 0.68.0): what was last asked for, kept while the editor is open, so the next is one click. */
  private rep = { n: 5, x: 0, y: 0.5, z: -2, t: 0 }
  private repeatOpen = false
  private repeatIt() {
    const it = this.picked ? this.item(this.picked) : null
    if (!it) return
    const read = (k: string) => Number(this.root.querySelector<HTMLInputElement>(`.ed-repeat [data-r="${k}"]`)?.value)
    const r = { n: read('n'), x: read('x'), y: read('y'), z: read('z'), t: read('t') }
    for (const k of ['n', 'x', 'y', 'z', 't'] as const) if (Number.isFinite(r[k])) this.rep[k] = r[k]
    this.repeatOpen = true
    const got = repeat(this.edit, it.id, this.rep.n, [this.rep.x, this.rep.y, this.rep.z], this.rep.t)
    if (!got) { this.said = 'No copies: there is no more room in this map, or nothing to repeat.'; this.draw(); return }
    this.did(got.edit, `${got.ids.length} ${got.ids.length === 1 ? 'copy' : 'copies'} made. Undo takes them all away.`)
  }
  /** Move everything picked by so many metres (several at once). */
  private moveGroup() {
    const read = (k: string) => Number(this.root.querySelector<HTMLInputElement>(`.ed-group [data-g="${k}"]`)?.value)
    for (const k of ['x', 'y', 'z'] as const) { const v = read(k); if (Number.isFinite(v)) this.shift[k] = v }
    let e = this.edit
    for (const id of this.picks()) {
      const it = this.item(id); if (!it) continue
      e = place(e, id, { at: [Math.round((it.at[0] + this.shift.x) * 100) / 100, Math.round((it.at[1] + this.shift.y) * 100) / 100, Math.round((it.at[2] + this.shift.z) * 100) / 100], turn: it.turn, scale: it.scale, size: it.size, tilt: it.tilt })
    }
    this.did(e, `${this.picks().length} things moved.`)
    this.showAlso()
  }
  /** Copy everything picked, a metre over: the copies are what is picked after (a start, a portal and an exit stay behind). */
  private copyGroup() {
    let e = this.edit; const made: string[] = []
    for (const id of this.picks()) {
      const it = this.item(id); if (!it || it.kind === 'start' || it.kind === 'portal' || it.kind === 'exit') continue
      const got = add(e, { kind: it.kind, label: it.label, speed: it.speed, lift: it.lift, name: it.name, at: [it.at[0] + 1, it.at[1], it.at[2] + 1], turn: it.turn, tilt: it.tilt, scale: it.scale, size: it.size, colour: it.colour, power: it.power, rare: it.rare, mat: it.mat, tint: it.tint, solid: it.given ? undefined : it.solid, text: it.text, font: it.font, image: it.image, glow: it.glow, go: it.go, rate: it.rate, wait: it.wait, deadly: it.deadly, spin: it.spin })
      if (!got) break
      e = got.edit; made.push(got.id)
    }
    if (!made.length) return
    this.did(e, `${made.length} copied.`)
    this.pick(made[0]); for (const id of made.slice(1)) this.also.add(id); this.showAlso(); this.draw()
  }
  private duplicate() {
    if (this.also.size) { this.copyGroup(); return }
    const it = this.picked ? this.item(this.picked) : null
    if (!it) return
    // (A portal is copied with its exit; a start is not copied: there is one.)
    if (it.kind === 'start') return
    if (it.kind === 'portal' || it.kind === 'exit') {
      const other = this.item(pairOf(this.edit, it.id) ?? ''), way = it.kind === 'portal' ? it : other, out = it.kind === 'portal' ? other : it
      if (!way || !out) return
      const pair = addPortal(this.edit, { at: [way.at[0] + 1, way.at[1], way.at[2] + 1], turn: way.turn, scale: way.scale, colour: way.colour }, { at: [out.at[0] + 1, out.at[1], out.at[2] + 1], turn: out.turn })
      if (pair) { this.did(pair.edit); this.pick(it.kind === 'portal' ? pair.id : pair.exit) }
      return
    }
    const got = add(this.edit, { kind: it.kind, label: it.label, speed: it.speed, lift: it.lift, name: it.name, at: [it.at[0] + 1, it.at[1], it.at[2] + 1], turn: it.turn, tilt: it.tilt, scale: it.scale, size: it.size, colour: it.colour, power: it.power, rare: it.rare, mat: it.mat, tint: it.tint, solid: it.given ? undefined : it.solid, text: it.text, font: it.font, image: it.image, glow: it.glow, go: it.go, rate: it.rate, wait: it.wait, deadly: it.deadly, spin: it.spin })
    if (got) { this.did(got.edit); this.pick(got.id) }
  }
  undo() { if (this.history.undo()) { const p = this.picked; this.after(); this.pick(p && this.things.has(p) ? p : null) } }
  redo() { if (this.history.redo()) { const p = this.picked; this.after(); this.pick(p && this.things.has(p) ? p : null) } }

  /** A piece that moves, while the map is played: drawn where it is now. */
  /** A piece that moves, where it is while a map is played (and, one that spins, how far round it has gone). */
  moveThing(id: string, at: THREE.Vector3, spun = 0) { const o = this.things.get(id); if (!o) return; o.position.copy(at); if (spun) o.rotation.y = (this.item(id)?.turn ?? 0) + spun }
  /** Run the map from its start against the clock (My maps). */
  run() { this.play(true) }
  /** Play: from where the camera is, or (`timed`) from the map's start, against the clock. */
  private play(timed = false) {
    this.playing = true
    const start = this.edit.added.find(a => a.kind === 'start')
    const from = timed ? start ? new THREE.Vector3(start.at[0], start.at[1], start.at[2]) : this.begin.at.clone() : this.host.ground(this.camera.position, new THREE.Vector3(0, -1, 0), 400) ?? this.camera.position.clone()
    this.show(false)
    this.host.play(from.setY(from.y + (timed && !start ? 0 : 0.05)), timed ? start ? start.turn : this.begin.yaw : this.yaw, this.edit, timed)
    this.lock()
  }
  /** The game let go of the pointer while playing from the editor: back to editing, where the player stood. */
  back() {
    if (!this.playing) return
    this.playing = false
    if (document.pointerLockElement) document.exitPointerLock()
    const was = this.host.stop()
    this.build()
    if (this.only) { this.onAway(); return }
    this.camera.position.copy(was.at).setY(was.at.y + 2.2).addScaledVector(new THREE.Vector3(Math.sin(was.yaw), 0, Math.cos(was.yaw)), 3)
    this.yaw = was.yaw; this.pitch = -0.2
    this.host.changed(this.edit)
    this.show(true)
  }

  // ---- Maps of one's own.
  private freshId() { for (;;) { const id = Math.random().toString(36).slice(2, 10).padEnd(8, '0'); if (isOwnId(id) && !this.mine.some(m => m.id === id)) return id } }
  /** A new map: `from` is one to copy (a duplicate, a file opened); otherwise the blank base and nothing on it. Returns whether there was room. */
  private newMap(from?: Edit, name?: string) {
    this.list()
    if (this.mine.length >= OWN_MOST) { this.said = `There is room for ${OWN_MOST} maps of your own. Delete one, or save one to a file, first.`; this.draw(); return false }
    const id = this.freshId(), names = new Set(this.mine.map(m => m.name))
    let n = this.mine.length + 1
    while (!name && names.has(`My map ${n}`)) n++
    const made = from?.own ? { ...from, own: { ...from.own, id, name: name ?? from.own.name } } : newOwn(id, name ?? `My map ${n}`, this.edit.own?.look ?? (this.host.looks.some(l => l.key === this.map) ? this.map : 'monolith'))
    const clean = cleanEdit(JSON.parse(writeEdit(made)), BLANK_MAP)
    if (!clean) return false
    try { localStorage.setItem(ownKey(id), writeEdit(clean)) } catch { this.said = 'There was no room to keep a new map on this computer.'; this.draw(); return false }
    this.enter(`own:${id}`)
    return true
  }
  private deleteMap() {
    const own = this.edit.own
    if (!own) return
    if (!this.sure) { this.sure = true; this.draw(); return }
    try { localStorage.removeItem(ownKey(own.id)); localStorage.removeItem(ghostKey(own.id)) } catch { /* it stays */ }
    this.list()
    this.enter(this.mine[0] ? `own:${this.mine[0].id}` : 'yard')
    this.said = `"${own.name}" is deleted.`; this.draw()
  }

  private export() {
    const a = document.createElement('a'), own = this.edit.own
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.edit, null, 1)], { type: 'application/json' }))
    a.download = own ? `${own.name.replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'my-map'}.runaway-map.json` : `${this.map}.runaway-edit.json`
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    this.said = `Saved as ${a.download}`; this.draw()
  }
  /** Take an edit from a file's text: it must be an edit of a map there is. Returns what was said. */
  import(text: string) {
    let got: Edit | null = null
    try { got = cleanEdit(JSON.parse(text)) } catch { /* not an edit */ }
    if (!got) { this.said = 'That file is not a Runaway map edit.'; this.draw(); return this.said }
    // A map of somebody's own comes in as a new one of yours (unless it is the very one that is open).
    if (got.own && got.own.id !== this.edit.own?.id) {
      if (this.newMap(got)) { this.said = `Opened "${got.own.name}" as a new map of yours: ${got.added.length} things.`; this.draw() }
      return this.said
    }
    if (!got.own && got.map !== this.map) this.enter(got.map)
    this.did(got, `Opened: ${got.added.length} added, ${got.moved.length} moved, ${got.hidden.length} hidden.`)
    return this.said
  }

  private key(e: KeyboardEvent) {
    if (!this.open || this.pad.open) return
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
    // Things go by half metres and fifteen degrees, so that what is built lines up; Ctrl held lets them go freely.
    const snap = !(k.has('ControlLeft') || k.has('ControlRight'))
    this.gizmo.setTranslationSnap(snap ? 0.5 : null); this.gizmo.setRotationSnap(snap ? Math.PI / 12 : null); this.gizmo.setScaleSnap(snap ? 0.25 : null)
    this.camera.rotation.set(this.pitch, this.yaw, 0)
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix()
    this.host.frame(this.camera, dt)
    if (this.picked && this.box.visible) this.box.update()
    this.link()
  }
  /** The lines from each portal to its exit, as they stand now (while one is being dragged too). */
  private link() {
    const points: THREE.Vector3[] = []
    for (const a of this.edit.added) if (a.kind === 'exit') { const out = this.things.get(a.id), way = this.things.get(a.of ?? ''); if (out && way) points.push(way.position.clone().setY(way.position.y + 1.5 * way.scale.y), out.position.clone().setY(out.position.y + 0.1)) }
    // (A line's corners can be moved where they are, but not added to: more or fewer portals is a new line.)
    if (points.length !== this.linked) { this.links.geometry.dispose(); this.links.geometry = new THREE.BufferGeometry().setFromPoints(points); this.linked = points.length } else if (points.length) this.links.geometry.setFromPoints(points)
  }

  private click(t: HTMLElement) {
    const b = t.closest<HTMLElement>('[data-ed]')
    if (!b) return
    const [what, arg] = b.dataset.ed!.split(':')
    if (what !== 'delmap' && this.sure) this.sure = false
    if (what === 'new') { this.newMap(); return }
    if (what === 'dupmap' && this.edit.own) { this.newMap(this.edit, rename(this.edit, `${this.edit.own.name} copy`).own!.name); return }
    if (what === 'delmap') { this.deleteMap(); return }
    if (what === 'post' && this.edit.own && !this.edit.own.from) {
      // (The picture is the map alone: nothing picked, no edge lines, no portal lines.)
      this.pick(null); this.links.visible = false
      for (const o of this.things.values()) for (const c of o.children) if (c.userData.outline) c.visible = false
      const own = this.edit.own, text = writeEdit(this.edit), pic = this.host.snap(this.camera)
      this.show(true)
      this.said = 'Posting…'; this.draw()
      void post(text, own.name, pic).then(r => { this.said = r.said; this.draw() })
      return
    }
    if (what === 'add') this.addThing(arg as Kind, b.dataset.name)
    if (what === 'picture' || what === 'repic') { this.picFor = what === 'repic' ? this.picked : null; this.root.querySelector<HTMLInputElement>('#ed-pic')?.click() }
    if (what === 'graffiti' || what === 'drawpic') {
      const on = what === 'drawpic' ? this.picked : null
      if (!on && this.edit.added.filter(a => a.kind === 'picture').length >= PICTURES_MOST) { this.said = `A map holds ${PICTURES_MOST} pictures at most: they are what makes a map big.`; this.draw(); return }
      this.pad.start(on ? this.item(on)?.image ?? null : null, got => { if (got) this.pictured(got, on, '') })
    }
    if (what === 'layflat' && this.picked) { const it = this.item(this.picked); if (it) this.did(place(this.edit, this.picked, { at: it.at, turn: it.turn, scale: it.scale, tilt: [-Math.PI / 2, 0] })) }
    if (what === 'mode') { this.setMode(arg as 'translate' | 'rotate' | 'scale'); this.draw() }
    if (what === 'undo') this.undo()
    if (what === 'redo') this.redo()
    if (what === 'delete') this.removePicked()
    if (what === 'copy') this.duplicate()
    if (what === 'repeat') this.repeatIt()
    if (what === 'gmove') this.moveGroup()
    if (what === 'gcopy') this.copyGroup()
    if (what === 'restore' && this.picked) this.did(restore(this.edit, this.picked))
    if (what === 'unhide') { let e = this.edit; for (const h of this.edit.hidden) e = restore(e, h); this.did(e, 'Everything the map came with is back.') }
    if (what === 'rare' && this.picked) this.did(tune(this.edit, this.picked, { rare: !this.item(this.picked)?.rare }))
    if (what === 'untint' && this.picked) this.did(tune(this.edit, this.picked, { tint: null }))
    if (what === 'flat' && this.picked) { const it = this.item(this.picked); if (it) this.did(place(this.edit, this.picked, { at: it.at, turn: it.turn, scale: it.scale, tilt: [0, 0] })) }
    if (what === 'play') this.play()
    if (what === 'playstart') this.play(true)
    if (what === 'pair' && this.picked) { const other = pairOf(this.edit, this.picked); if (other) { this.pick(other); const o = this.things.get(other)!; this.camera.position.copy(o.position).addScaledVector(this.forward(), -8) } }
    if (what === 'export') this.export()
    if (what === 'import') this.root.querySelector<HTMLInputElement>('#ed-file')?.click()
    if (what === 'clear' && changed(this.edit)) { const own = this.edit.own; this.pick(null); this.did(own ? { ...emptyEdit(BLANK_MAP), own } : emptyEdit(this.map), own ? 'Everything is taken off it. Ctrl+Z brings it back.' : 'The map as it came. Ctrl+Z brings your edit back.') }
    if (what === 'menu') { this.show(false); this.onMenu() }
  }
  /** A field of the panel was changed. `then`: the number field to go to next (Tab); otherwise the one typed in keeps the caret, if it had it. */
  private input(t: HTMLInputElement, then?: string) {
    if (t.id === 'ed-map') { this.enter(t.value); this.draw(); return }
    if (t.id === 'ed-pic' && t.files?.[0]) {
      const on = this.picFor; this.picFor = null
      void pictureFrom(t.files[0]).then(got => this.pictured(got, on, 'That is not a PNG or JPG picture that can be used.'))
      t.value = ''; return
    }
    if (t.id === 'ed-file' && t.files?.[0]) { void t.files[0].text().then(text => this.import(text)); t.value = ''; return }
    // A map of one's own: its name, its sky.
    if (t.id === 'ed-name') { const next = rename(this.edit, t.value); if (next.own?.name !== this.edit.own?.name) this.did(next); else this.draw(); return }
    if (t.id === 'ed-look') { this.did(relook(this.edit, t.value)); return }
    if (t.id === 'ed-all') { this.did(setAll(this.edit, t.checked), t.checked ? 'Its finish now lets a player through only with every diamond. Put some diamonds out.' : ''); return }
    if (t.id === 'ed-drop') { const next = setDrop(this.edit, t.value); if (writeEdit(next) !== writeEdit(this.edit)) this.did(next); else this.draw(); return }
    if (!this.picked) return
    const it = this.item(this.picked), f = t.dataset.f, v = Number(t.value)
    // A number typed in: where it is, how it is turned, how big.
    if (it && f) {
      const stay = then ?? (document.activeElement === t ? f : null)
      if (Number.isFinite(v) && t.value.trim() !== '') {
        const at: Vec = [...it.at], size: Vec | undefined = it.size ? [...it.size] : undefined, tilt: [number, number] = [it.tilt?.[0] ?? 0, it.tilt?.[1] ?? 0]
        let turn = it.turn, scale = it.scale
        if (f === 'x') at[0] = v; if (f === 'y') at[1] = v; if (f === 'z') at[2] = v
        if (f === 'turn') turn = v * DEG; if (f === 'tip') tilt[0] = v * DEG; if (f === 'lean') tilt[1] = v * DEG
        if (f === 'scale') scale = v
        if (size) { if (f === 'w') size[0] = v; if (f === 'h') size[1] = v; if (f === 'd') size[2] = v }
        // (A booster's speed and lift, a bounce pad's height: its settings, not where it is.)
        const go: Vec = [...(it.go ?? [0, 0, 0])]
        if (f === 'gx') go[0] = v; if (f === 'gy') go[1] = v; if (f === 'gz') go[2] = v
        const next = f === 'gx' || f === 'gy' || f === 'gz' ? tune(this.edit, this.picked, { go }) : f === 'spin' ? tune(this.edit, this.picked, { spin: v }) : f === 'rate' ? tune(this.edit, this.picked, { rate: v }) : f === 'wait' ? tune(this.edit, this.picked, { wait: v }) : f === 'speed' ? tune(this.edit, this.picked, { speed: v }) : f === 'lift' ? tune(this.edit, this.picked, { lift: v }) : place(this.edit, this.picked, { at, turn, scale, size, tilt: isPiece(it.kind) || isFlat(it.kind) ? tilt : undefined })
        // (A number that changes nothing is not a step to undo.)
        if (writeEdit(next) !== writeEdit(this.edit)) this.did(next); else this.draw()
      } else this.draw()
      if (stay) { const el = this.root.querySelector<HTMLInputElement>(`.ed-right [data-f="${stay}"]`); el?.focus(); el?.select() }
      return
    }
    if (t.id === 'ed-label') { const next = tune(this.edit, this.picked, { label: t.value }); if (writeEdit(next) !== writeEdit(this.edit)) this.did(next); else this.draw(); return }
    if (t.id === 'ed-colour') this.did(tune(this.edit, this.picked, { colour: parseInt(t.value.slice(1), 16) }))
    if (t.id === 'ed-power') this.did(tune(this.edit, this.picked, { power: Number(t.value) }))
    if (t.id === 'ed-mat') this.did(tune(this.edit, this.picked, { mat: (MATERIALS as readonly string[]).includes(t.value) ? t.value as MatName : null }))
    if (t.id === 'ed-tint') this.did(tune(this.edit, this.picked, { tint: parseInt(t.value.slice(1), 16) }))
    if (t.id === 'ed-solid') this.did(tune(this.edit, this.picked, { solid: t.checked }))
    if (t.id === 'ed-spins') this.did(tune(this.edit, this.picked, { spin: t.checked ? LIMITS.spin[2] : null }), t.checked ? 'It spins about its foot, carrying whoever stands on it round. Make a long thin one deadly for a sweeping bar.' : '')
    if (t.id === 'ed-deadly') { const it = this.edit.added.find(a => a.id === this.picked); this.did(tune(this.edit, this.picked, t.checked ? (it?.mat ? { deadly: true } : { deadly: true, mat: 'glow-pink', tint: LAVA }) : { deadly: false }), t.checked ? 'Deadly: touch it and you are back at the last checkpoint. Lava, a laser, a crusher: make it move to make it harder.' : '') }
    if (t.id === 'ed-glow') this.did(tune(this.edit, this.picked, { glow: t.checked }))
    if (t.id === 'ed-moves') this.did(tune(this.edit, this.picked, { go: t.checked ? [0, 0, -6] : null }), t.checked ? 'It moves: six metres the way it faces and back. Set where it goes, how fast, and how long it waits at each end.' : '')
    if (t.id === 'ed-font') this.did(tune(this.edit, this.picked, { font: t.value as FontKey }))
    if (t.id === 'ed-text') { const next = tune(this.edit, this.picked, { text: t.value }); if (writeEdit(next) !== writeEdit(this.edit)) this.did(next); else this.draw() }
  }

  private draw() {
    if (!this.open) return
    const e = this.edit, own = e.own, it = this.picked ? this.item(this.picked) : null
    const many = this.picks().length > 1
    const name = it ? (it.kind === 'prop' ? PRETTY[it.name!] ?? it.name! : KIND_NAME[it.kind]) : ''
    const n = (v: number) => (Math.round(v * 100) / 100).toString()
    const num = (f: string, v: number, step: number, label: string) => `<input type="number" data-f="${f}" value="${n(v)}" step="${step}" title="${label}" aria-label="${label}">`
    const tool = (m: string, label: string, key: string) => `<button data-ed="mode:${m}" class="${this.mode === m ? 'on' : ''}">${label}<kbd>${key}</kbd></button>`
    const piece = !!it && isPiece(it.kind), flat = !!it && isFlat(it.kind), fixed = !!it && (it.kind === 'lamp' || it.kind === 'diamond'), doer = !!it && isDoer(it.kind), sized = !!it && isSized(it.kind), deg = (r: number) => Math.round(r / DEG * 10) / 10
    this.root.innerHTML = `
      <div class="ed-top">
        <b>Map editor</b>
        <select id="ed-map" aria-label="Map">${this.mine.length ? `<optgroup label="My maps">${this.mine.map(m => `<option value="own:${m.id}" ${own?.id === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="The game's places">${this.host.maps.map(m => `<option value="${m.key}" ${!own && m.key === this.map ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup></select>
        <button data-ed="new">New map</button>
        <button data-ed="undo" ${this.history.canUndo ? '' : 'disabled'}>Undo</button><button data-ed="redo" ${this.history.canRedo ? '' : 'disabled'}>Redo</button>
        <span class="ed-count">${own ? `${e.added.length} ${e.added.length === 1 ? 'thing' : 'things'} built` : `${e.added.length} added · ${e.moved.length} moved · ${e.hidden.length} hidden`}</span>
        <button data-ed="playstart" class="go" title="From the map's start, against the clock">Play</button><button data-ed="play" title="From where the camera is">Play from here</button>
        <button data-ed="export">Save to a file</button><button data-ed="import">Open a file</button><input id="ed-file" type="file" accept=".json,application/json" hidden>
        <button data-ed="clear" class="quiet" ${changed(e) ? '' : 'disabled'}>Start again</button>
        <button data-ed="menu" class="quiet">Menu</button>
      </div>
      <div class="ed-left">
        <h4>Build</h4>
        <div class="ed-add three"><button data-ed="add:box">Block</button><button data-ed="add:floor">Floor</button><button data-ed="add:wall">Wall</button><button data-ed="add:ramp">Ramp</button><button data-ed="add:pillar">Pillar</button><button data-ed="add:plane">Plane</button></div>
        <h4>Makes things happen</h4>
        <div class="ed-add three"><button data-ed="add:start">Start</button><button data-ed="add:checkpoint">Checkpoint</button><button data-ed="add:finish">Finish</button><button data-ed="add:portal">Portal</button><button data-ed="add:boost">Booster</button><button data-ed="add:bounce">Bounce pad</button></div>
        <h4>To look at</h4>
        <div class="ed-add three"><button data-ed="add:words">Words</button><button data-ed="graffiti">Graffiti</button><button data-ed="picture">Picture</button></div><input id="ed-pic" type="file" accept="image/png,image/jpeg" hidden>
        <h4>Light and diamonds</h4>
        <div class="ed-add"><button data-ed="add:lamp">Lamp</button><button data-ed="add:diamond">Diamond</button></div>
        <h4>Models</h4>
        <div class="ed-add models">${PROP_NAMES.map(p => `<button data-ed="add:prop" data-name="${p}">${PRETTY[p] ?? p}</button>`).join('')}</div>
        <p>Things are put where the middle of your view meets the map. Pieces are solid (a plane is not, until you say so); models, words and pictures are only looked at, unless made solid. Aim at a wall to put words or a picture on it.</p>
      </div>
      <div class="ed-right">${many ? `
        <h4>${this.picks().length} things picked</h4>
        <p class="does">Shift-click adds a thing or takes it out. The first has the arrows; Move by moves them all.</p>
        <div class="ed-group"><dl><dt>Move by</dt><dd><input type="number" data-g="x" value="${this.shift.x}" step="0.5" title="Across, in metres" aria-label="Across, in metres"><input type="number" data-g="y" value="${this.shift.y}" step="0.5" title="Up, in metres" aria-label="Up, in metres"><input type="number" data-g="z" value="${this.shift.z}" step="0.5" title="Along, in metres" aria-label="Along, in metres"><i>m</i></dd></dl>
        <button data-ed="gmove">Move them</button></div>
        <div class="ed-acts"><button data-ed="gcopy">Copy all<kbd>Ctrl D</kbd></button><button data-ed="delete">Delete all<kbd>Del</kbd></button></div>` : it ? `
        <h4>${esc(name)}${it.given ? ' <small>came with the map</small>' : ''}</h4>
        ${doer ? `<p class="does">${DOES[it.kind]}</p>` : ''}
        <div class="ed-tools">${tool('translate', 'Move', 'G')}${fixed ? '' : tool('rotate', 'Turn', 'R') + (doer && !sized ? '' : tool('scale', 'Size', 'S'))}</div>
        <dl><dt>At</dt><dd>${num('x', it.at[0], 0.5, 'Across')}${num('y', it.at[1], 0.25, 'Height')}${num('z', it.at[2], 0.5, 'Along')}</dd>
          ${fixed ? '' : `<dt>Turned</dt><dd>${num('turn', deg(it.turn), 15, 'Turned about the vertical, in degrees')}${piece || flat ? num('tip', deg(it.tilt?.[0] ?? 0), 15, 'Tipped forward or back, in degrees') + num('lean', deg(it.tilt?.[1] ?? 0), 15, 'Leant to a side, in degrees') : ''}<i>°</i></dd>`}
          ${it.size ? `<dt>Size</dt><dd>${num('w', it.size[0], 0.5, 'Width in metres')}${num('h', it.size[1], 0.25, 'Height in metres')}${it.kind === 'plane' || flat ? '' : num('d', it.size[2], 0.5, 'Depth in metres')}<i>m</i></dd>` : it.kind === 'prop' || sized ? `<dt>Size</dt><dd>${num('scale', it.scale, sized ? 0.25 : 0.1, 'Times its own size')}<i>×</i></dd>` : ''}
          ${it.kind === 'boost' ? `<dt>Speed</dt><dd>${num('speed', it.speed ?? LIMITS.speed[2], 1, `How fast it sends you, ${LIMITS.speed[0]} to ${LIMITS.speed[1]} metres a second (a sprint is about 9)`)}<i>m/s</i></dd><dt>Lift</dt><dd>${num('lift', it.lift ?? 0, 1, `How high it also throws you, up to ${LIMITS.lift[1]} metres: with any, it is a speed jump`)}<i>m</i></dd>` : ''}
          ${it.kind === 'bounce' ? `<dt>Height</dt><dd>${num('lift', it.lift ?? LIMITS.bounce[2], 1, `How high it throws you, ${LIMITS.bounce[0]} to ${LIMITS.bounce[1]} metres`)}<i>m</i></dd>` : ''}</dl>
        ${it.kind === 'checkpoint' ? `<label>Name <input id="ed-label" type="text" maxlength="32" value="${esc(it.label ?? 'Checkpoint')}" spellcheck="false"></label>` : ''}
        ${it.kind === 'words' ? `<label class="text">Words <textarea id="ed-text" rows="2" maxlength="${80 + 1}" spellcheck="false" aria-label="The words: one or two lines">${esc(it.text ?? 'Words')}</textarea></label>
          <label>Font <select id="ed-font">${FONTS.map(f => `<option value="${f}" ${(it.font ?? 'runaway') === f ? 'selected' : ''}>${FONT_FACE[f].name}</option>`).join('')}</select></label>
          <label>Colour <input id="ed-colour" type="color" value="${hex(it.colour ?? 0xffffff)}"></label>` : ''}
        ${it.kind === 'picture' ? `<div class="ed-acts"><button data-ed="drawpic">Draw on it</button><button data-ed="repic">Another picture</button></div>
          <p class="does">Only use a picture that is yours, or one you are free to use: it goes wherever the map goes.</p>` : ''}
        ${flat ? `<label class="check"><input id="ed-glow" type="checkbox" ${it.glow ? 'checked' : ''}> Glows: bright in the dark</label>` : ''}
        ${it.kind === 'portal' ? `<label>Colour <input id="ed-colour" type="color" value="${hex(it.colour ?? PORTAL_COLOUR)}"></label>` : ''}
        ${it.kind === 'portal' || it.kind === 'exit' ? `<button data-ed="pair">${it.kind === 'portal' ? 'Go to its exit' : 'Go to its portal'}</button>` : ''}
        ${piece ? `<label>Made of <select id="ed-mat"><option value="">This place's own</option>${MATERIALS.map(m => `<option value="${m}" ${it.mat === m ? 'selected' : ''}>${MAT_NAME[m]}</option>`).join('')}</select></label>
          <label>Tint <span><input id="ed-tint" type="color" value="${hex(it.tint ?? 0xffffff)}">${it.tint !== undefined ? '<button data-ed="untint" class="quiet small">None</button>' : ''}</span></label>` : ''}
        ${(piece || flat || it.kind === 'prop') && !it.given ? `<label class="check"><input id="ed-solid" type="checkbox" ${isSolid(it) ? 'checked' : ''}> Solid: stood on and stopped by</label>` : ''}
        ${piece ? `<label class="check"><input id="ed-moves" type="checkbox" ${it.go ? 'checked' : ''}> Moves: there and back, carrying whoever stands on it</label>` : ''}
        ${piece ? `<label class="check"><input id="ed-spins" type="checkbox" ${it.spin ? 'checked' : ''}> Spins: round and round, turning whoever stands on it</label>` : ''}
        ${piece && it.spin ? `<dl><dt>Spins</dt><dd>${num('spin', it.spin, 5, `Degrees a second, ${LIMITS.spin[0]} to ${LIMITS.spin[1]}; less than nothing turns it the other way`)}<i>°/s</i></dd></dl>` : ''}
        ${piece ? `<label class="check"><input id="ed-deadly" type="checkbox" ${it.deadly ? 'checked' : ''}> Deadly: touching it sends a player back to the last checkpoint</label>` : ''}
        ${piece && it.go ? `<dl><dt>Goes</dt><dd>${num('gx', it.go[0], 0.5, 'Across, in metres')}${num('gy', it.go[1], 0.5, 'Up, in metres')}${num('gz', it.go[2], 0.5, 'Along, in metres')}<i>m</i></dd><dt>Speed</dt><dd>${num('rate', it.rate ?? LIMITS.rate[2], 0.5, `Metres a second, ${LIMITS.rate[0]} to ${LIMITS.rate[1]}`)}<i>m/s</i></dd><dt>Waits</dt><dd>${num('wait', it.wait ?? LIMITS.wait[2], 0.5, `Seconds at each end, up to ${LIMITS.wait[1]}`)}<i>s</i></dd></dl>` : ''}
        ${it.kind === 'lamp' ? `<label>Colour <input id="ed-colour" type="color" value="${hex(it.colour ?? 0xffe0b0)}"></label><label>Power <input id="ed-power" type="range" min="2" max="40" step="1" value="${it.power ?? 14}"></label>` : ''}
        ${it.kind === 'diamond' ? `<button data-ed="rare">${it.rare ? 'A rose one: make it plain' : 'Make it a rose one'}</button>` : ''}
        ${!it.given && it.kind !== 'start' && it.kind !== 'portal' && it.kind !== 'exit' ? `<details class="ed-repeat" ${this.repeatOpen ? 'open' : ''}><summary>Repeat</summary><dl><dt>Copies</dt><dd><input type="number" data-r="n" value="${this.rep.n}" min="1" max="${REPEAT.most}" step="1" title="How many copies" aria-label="How many copies"></dd><dt>Each</dt><dd><input type="number" data-r="x" value="${this.rep.x}" step="0.5" title="Across, in metres" aria-label="Across, in metres"><input type="number" data-r="y" value="${this.rep.y}" step="0.5" title="Up, in metres" aria-label="Up, in metres"><input type="number" data-r="z" value="${this.rep.z}" step="0.5" title="Along, in metres" aria-label="Along, in metres"><i>m</i></dd><dt>Turning</dt><dd><input type="number" data-r="t" value="${this.rep.t}" step="5" title="Degrees more for each copy" aria-label="Degrees more for each copy"><i>°</i></dd></dl><button data-ed="repeat">Make the copies</button></details>` : ''}
        <div class="ed-acts">${it.kind === 'start' ? '' : '<button data-ed="copy">Copy<kbd>Ctrl D</kbd></button>'}<button data-ed="delete">${it.given ? 'Hide' : 'Delete'}<kbd>Del</kbd></button>${(piece || flat) && it.tilt ? `<button data-ed="flat">${flat ? 'Stand it up' : 'Stand it straight'}</button>` : ''}${flat && !it.tilt ? '<button data-ed="layflat">Lay it flat</button>' : ''}${it.given && it.moved ? '<button data-ed="restore">Put it back</button>' : ''}</div>` : own ? `
        <h4>Your map</h4>
        <label>Name <input id="ed-name" type="text" maxlength="32" value="${esc(own.name)}" spellcheck="false"></label>
        <label>Sky <select id="ed-look">${this.host.looks.map(l => `<option value="${l.key}" ${l.key === own.look ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
        <label title="How far a player may fall before being put back where they last stood. The game's own is ${LIMITS.drop[0]} metres.">Longest fall <span><input id="ed-drop" type="number" min="${LIMITS.drop[0]}" max="${LIMITS.drop[1]}" step="1" value="${e.drop ?? LIMITS.drop[2]}"><i>m</i></span></label>
        <label class="check"><input id="ed-all" type="checkbox" ${e.all ? 'checked' : ''}> Every diamond before the finish</label>
        ${own.from ? `<p class="does">Made by ${esc(own.by ?? 'someone')}: yours to play and change, not to post as yours.</p>` : communityOn() ? '<button data-ed="post" title="Everyone with Runaway can then download and play it. The picture is taken from the view as it is now.">Post to Community maps</button>' : ''}
        <div class="ed-acts"><button data-ed="dupmap">Duplicate</button><button data-ed="delmap" class="${this.sure ? 'warn' : ''}">${this.sure ? 'Really delete it?' : 'Delete map'}</button></div>
        <p>Click a thing to pick it. The sky also decides what a piece with no material of its own is made of.</p>` : `
        <h4>Nothing picked</h4><p>Click a thing to pick it. For a map that is all your own, press New map.</p>`}
        ${e.hidden.length ? `<button data-ed="unhide" class="quiet">Bring back the ${e.hidden.length} hidden</button>` : ''}
      </div>
      <div class="ed-foot">
        <span><kbd>Right mouse</kbd> held: look, and fly with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <kbd>Q</kbd><kbd>E</kbd> (<kbd>Shift</kbd> fast) · wheel: forward and back</span>
        <span><kbd>G</kbd> move <kbd>R</kbd> turn <kbd>S</kbd> size, by half metres and 15° (<kbd>Ctrl</kbd> held: freely) · <kbd>F</kbd> go to it · <kbd>Del</kbd> · <kbd>Ctrl Z</kbd> <kbd>Ctrl Y</kbd></span>
        <span class="ed-note">${esc(this.said) || (own ? 'A map of your own, kept on this computer. Sharing maps with other players comes next.' : 'The roofs and walls a place came with are built by code and cannot be edited yet: only what stands on them, and what you build. Nothing here changes the game for anyone else.')}</span>
      </div>`
  }
}
export const EDITABLE = EDIT_MAPS
