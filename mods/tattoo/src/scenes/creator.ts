import * as THREE from 'three'
import type { App, Stage } from '../engine/app'
import * as sfx from '../engine/audio'
import { el, hud } from '../ui/dom'
import { Ped, FACE_SHAPES, skinColour, type Look } from '../look/ped'
import { applyHair, HAIRS, BROWS, BEARDS, hairId, browId } from '../look/hair'
import { applyClothes, OUTFITS, FITTED_SHOES } from '../look/clothes'
import { twoBone } from '../look/ik'

// The character creator: a studio away from the shop, the body on a turntable, and every control a click away.
// Faces are moulded two ways: MakeHuman's own controls as sliders, and a brush that pushes and pulls the face itself.

const STUDIO = new THREE.Vector3(0, 0, 400)
const HAIR_COLOURS = ['#0d0b0a', '#2a1c14', '#4a3020', '#6e4a2c', '#9a6b3f', '#c9a06a', '#e4cf9c', '#b8b8b8', '#8a1f1f', '#d8582a', '#3c56a8', '#e07ab8']
const TINTS = ['#ffffff', '#1d1d22', '#3a3f4a', '#6b7b8c', '#8c2b2b', '#2d4d36', '#c9b28c', '#d9a1b6', '#3a4a7a', '#e2c34a']
const TONE_STOPS = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9]

type Tab = 'body' | 'face' | 'sculpt' | 'hair' | 'beard' | 'clothes'

export class Creator implements Stage {
  private group = new THREE.Group()
  private ped!: Ped
  private box!: HTMLElement
  private panel!: HTMLElement
  private tab: Tab = 'body'
  private yaw = 0
  private yawTarget = 0
  private zoom = 0      // 0 whole body .. 1 the face
  private zoomTarget = 0
  private drag: { x: number; yaw: number } | null = null
  private brush: 'push' | 'pull' | 'smooth' = 'pull'
  private brushSize = 0.18
  private sculpting = false
  private ray = new THREE.Raycaster()
  private mouse = new THREE.Vector2()
  private ring!: THREE.Mesh
  private blinkAt = 2
  private busy = false
  private boundsFresh = false
  private look: Look

  constructor(private app: App, look: Look, private done: (look: Look | null) => void) { this.look = { ...look, face: { ...look.face } } }

  async enter() {
    const app = this.app
    app.scene.add(this.group)
    this.group.position.copy(STUDIO)
    app.scene.background = new THREE.Color(0x0e0d10)
    app.camera.fov = 30; app.camera.updateProjectionMatrix()
    // the studio: a curved backdrop, a turntable, a key light, a rim, a soft fill
    const back = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 8, 48, 1, true, Math.PI * 0.6, Math.PI * 0.8), new THREE.MeshStandardMaterial({ color: 0x1a181c, roughness: 0.95, side: THREE.BackSide }))
    back.position.set(0, 3.5, 0); this.group.add(back)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x141316, roughness: 0.8 }))
    floor.receiveShadow = true; this.group.add(floor)
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.06, 48), new THREE.MeshStandardMaterial({ color: 0x232026, roughness: 0.4, metalness: 0.3 }))
    table.position.y = 0.03; table.receiveShadow = true; this.group.add(table)
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.006, 8, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8c27a, toneMapped: false }))
    glow.position.y = 0.06; this.group.add(glow)
    const key = new THREE.SpotLight(0xfff0e0, 40, 12, 0.5, 0.6, 1.5); key.position.set(1.6, 3.2, 2.6); key.target.position.set(0, 1.2, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024)
    const rim = new THREE.SpotLight(0x9ec7ff, 30, 10, 0.5, 0.7, 1.5); rim.position.set(-2, 2.6, -2.2); rim.target.position.set(0, 1.3, 0)
    const fill = new THREE.HemisphereLight(0xfff4ea, 0x201c22, 0.6)
    this.group.add(key, key.target, rim, rim.target, fill)
    // the brush's ring, shown over the face while sculpting
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xe8c27a, transparent: true, opacity: 0.8, depthTest: false, toneMapped: false }))
    this.ring.visible = false; this.ring.renderOrder = 10; app.scene.add(this.ring)
    await this.loadPed()
    this.buildUi()
    this.events(true)
    sfx.music(true)
  }

  private async loadPed() {
    this.busy = true
    if (this.ped) this.group.remove(this.ped.root)
    this.ped = await new Ped(this.look).load()
    this.ped.look = this.look
    this._headSet = null
    this.boundsFresh = false
    this.ped.root.position.y = 0.06
    this.group.add(this.ped.root)
    await Promise.all([applyHair(this.ped), applyClothes(this.ped)])
    this.busy = false
  }

  update(dt: number, t: number) {
    if (!this.ped) return
    const p = this.ped
    // a living stand: breathing, a little weight shift
    p.rest('Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand')
    const b = Math.sin(t * 1.6) * 0.012, sway = Math.sin(t * 0.45) * 0.02
    p.bone('Spine1')?.rotateX(b); p.bone('Spine2')?.rotateZ(sway * 0.5); p.bone('Head')?.rotateY(Math.sin(t * 0.3) * 0.06)
    p.root.updateMatrixWorld(true)
    // arms hang easy at the sides, not out in the rest pose
    for (const S of ['Left', 'Right']) {
      const sh = p.bone(S + 'Arm').getWorldPosition(new THREE.Vector3())
      const side = new THREE.Vector3(S === 'Left' ? 1 : -1, 0, 0).applyQuaternion(p.root.quaternion)
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(p.root.quaternion)
      const hand = sh.clone().addScaledVector(side, 0.1).add(new THREE.Vector3(0, -0.56 * p.look.height, 0)).addScaledVector(fwd, 0.04 + Math.sin(t * 1.6 + (S === 'Left' ? 0 : 1)) * 0.004)
      twoBone(p.bone(S + 'Arm'), p.bone(S + 'ForeArm'), p.bone(S + 'Hand'), hand, sh.clone().addScaledVector(fwd, -0.4).addScaledVector(side, 0.2))
    }
    // blink now and then
    if (t > this.blinkAt) { const k = (t - this.blinkAt) / 0.16; p.setExpr('blink', k < 1 ? Math.sin(k * Math.PI) : 0); if (k >= 1) this.blinkAt = t + 2 + Math.random() * 3 }
    // turntable
    this.yaw += (this.yawTarget - this.yaw) * Math.min(1, dt * 8)
    p.root.rotation.y = this.yaw
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 5)
    const head = p.bone('Head').getWorldPosition(new THREE.Vector3())
    const whole = new THREE.Vector3(STUDIO.x, STUDIO.y + 1.0, STUDIO.z)
    const look = whole.clone().lerp(head.clone().add(new THREE.Vector3(0, 0.07, 0)), this.zoom)
    const dist = THREE.MathUtils.lerp(5.2, 1.15, this.zoom)
    const cam = this.app.camera
    // the body stands left of centre, leaving room for the panel
    cam.position.set(look.x + dist * 0.17, look.y + THREE.MathUtils.lerp(0.25, 0.02, this.zoom), look.z + dist)
    cam.lookAt(look.x + dist * 0.17, look.y, look.z)
    void dt
  }

  exit() { this.events(false); this.app.scene.remove(this.group); this.app.scene.remove(this.ring); this.box.remove() }

  // --- input ---
  private onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('.cr-panel, .cr-top, .cr-bottom')) return
    if (this.tab === 'sculpt' && e.button === 0 && this.hitFace()) { this.sculpting = true; this.stroke(); return }
    this.drag = { x: e.clientX, yaw: this.yawTarget }
  }
  private onMove = (e: PointerEvent) => {
    this.mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
    if (this.drag) this.yawTarget = this.drag.yaw + (e.clientX - this.drag.x) * 0.01
    if (this.tab === 'sculpt') { const h = this.hitFace(); this.ring.visible = !!h; if (h) this.placeRing(h); if (this.sculpting && h) this.stroke() }
  }
  private onUp = () => { this.drag = null; if (this.sculpting) { this.sculpting = false; this.look.sculpt = this.ped.getSculpt() } }
  private onWheel = (e: WheelEvent) => { if ((e.target as HTMLElement).closest('.cr-panel')) return; this.zoomTarget = THREE.MathUtils.clamp(this.zoomTarget - Math.sign(e.deltaY) * 0.15, 0, 1) }
  private events(on: boolean) {
    const f = on ? addEventListener : removeEventListener
    f('pointerdown', this.onDown as EventListener); f('pointermove', this.onMove as EventListener); f('pointerup', this.onUp as EventListener); f('wheel', this.onWheel as EventListener)
  }

  private hitFace() {
    this.ray.setFromCamera(this.mouse, this.app.camera)
    const m = this.ped.mesh
    if (!this.boundsFresh) { m.computeBoundingSphere(); m.computeBoundingBox(); this.boundsFresh = true }
    const h = this.ray.intersectObject(m, false)[0]
    if (!h || h.face == null) return null
    // only the head's own skin can be moulded
    const verts = [h.face.a, h.face.b, h.face.c]
    const vi = verts.find(v => this.headSet.has(v))
    if (vi === undefined) return null
    return { point: h.point, normal: h.face.normal.clone().transformDirection(m.matrixWorld), vertex: vi }
  }
  private _headSet: Set<number> | null = null
  private get headSet() { return this._headSet ??= new Set(this.ped.head.verts) }
  private placeRing(h: { point: THREE.Vector3; normal: THREE.Vector3 }) {
    this.ring.position.copy(h.point).addScaledVector(h.normal, 0.004)
    this.ring.lookAt(h.point.clone().add(h.normal))
    this.ring.scale.setScalar(this.brushSize * this.ped.head.size.y)
  }
  private lastStroke = 0
  private stroke() {
    const now = performance.now(); if (now - this.lastStroke < 30) return; this.lastStroke = now
    const h = this.hitFace(); if (!h) return
    if (this.brush === 'smooth') this.ped.smoothSculpt(h.vertex, this.brushSize)
    else this.ped.sculptAt(h.vertex, this.brush === 'pull' ? 0.35 : -0.35, this.brushSize)
  }

  // --- the panel ---
  private buildUi() {
    this.box = hud('creator')
    const top = el('div', 'cr-top', this.box)
    el('div', 'cr-title', top).textContent = 'WHO ARE YOU?'
    const tabs = el('div', 'cr-tabs', top)
    const names: [Tab, string][] = [['body', 'Body'], ['face', 'Face'], ['sculpt', 'Sculpt'], ['hair', 'Hair & brows'], ['beard', 'Facial hair'], ['clothes', 'Clothes']]
    for (const [id, label] of names) {
      const b = el('button', 'cr-tab' + (id === this.tab ? ' on' : ''), tabs); b.textContent = label
      b.onclick = () => { sfx.tap(0.25); this.tab = id; tabs.querySelectorAll('.cr-tab').forEach(x => x.classList.toggle('on', x === b)); this.zoomTarget = id === 'face' || id === 'sculpt' || id === 'hair' || id === 'beard' ? 1 : 0; this.ring.visible = false; this.fill() }
    }
    this.panel = el('div', 'cr-panel', this.box)
    const bottom = el('div', 'cr-bottom', this.box)
    const rand = el('button', 'pill', bottom); rand.textContent = 'Surprise me'; rand.onclick = () => this.randomise()
    const back = el('button', 'pill', bottom); back.textContent = 'Back'; back.onclick = () => this.done(null)
    const ok = el('button', 'pill gold', bottom); ok.textContent = 'This is me'; ok.onclick = () => { sfx.chime(); this.look.sculpt = this.ped.getSculpt(); this.done(this.look) }
    el('div', 'cr-help', this.box).textContent = 'Drag to turn · Scroll to get closer'
    this.fill()
  }
  private fill() {
    const P = this.panel; P.innerHTML = ''
    const L = this.look
    const sec = (t: string) => { el('div', 'cr-sec', P).textContent = t }
    const slider = (label: string, value: number, min: number, max: number, on: (v: number) => void, step = 0.01) => {
      const f = el('label', 'cr-slider', P)
      el('span', '', f).textContent = label
      const r = el('input', '', f); r.type = 'range'; r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(value)
      r.oninput = () => on(Number(r.value))
      r.ondblclick = () => { r.value = String((min + max) / 2 === 0 ? 0 : value); on(Number(r.value)) }
      return r
    }
    const chips = (items: readonly (readonly [string, string, ...unknown[]])[], cur: string, on: (id: string) => void) => {
      const w = el('div', 'cr-chips', P)
      for (const [id, label] of items) { const b = el('button', 'cr-chip' + (id === cur ? ' on' : ''), w); b.textContent = label; b.onclick = () => { if (this.busy) return; sfx.tap(0.2); w.querySelectorAll('.cr-chip').forEach(x => x.classList.toggle('on', x === b)); on(id) } }
    }
    const swatches = (cols: string[], cur: string, on: (c: string) => void) => {
      const w = el('div', 'cr-swatches', P)
      for (const c of cols) { const b = el('button', 'cr-sw' + (c === cur ? ' on' : ''), w); b.style.background = c; b.onclick = () => { sfx.tap(0.2); w.querySelectorAll('.cr-sw').forEach(x => x.classList.toggle('on', x === b)); on(c) } }
      const pick = el('input', 'cr-pick', w); pick.type = 'color'; pick.value = cur; pick.oninput = () => on(pick.value)
    }
    const hairNow = () => { this.ped.look = this.look; void applyHair(this.ped) }
    const clothesNow = () => { this.ped.look = this.look; void applyClothes(this.ped) }
    switch (this.tab) {
      case 'body': {
        sec('Body')
        chips([['male', 'Masculine'], ['female', 'Feminine']], L.body, async id => { if (id === L.body) return; L.body = id as Look['body']; if (L.body === 'female' && L.beard !== 'none') L.beard = 'none'; L.sculpt = undefined; await this.loadPed(); this.fill() })
        sec('Skin')
        const tones = el('div', 'cr-swatches', P)
        for (const s of TONE_STOPS) { const b = el('button', 'cr-sw', tones); const c = skinColour(s).clone().convertLinearToSRGB(); b.style.background = '#' + c.getHexString(); b.onclick = () => { L.skin = s; this.ped.look.skin = s; this.ped.apply(); toneSlider.value = String(s) } }
        const toneSlider = slider('Tone', L.skin, 0, 1, v => { L.skin = v; this.ped.look.skin = v; this.ped.apply() })
        slider('Height', L.height, 0.92, 1.08, v => { L.height = v; this.ped.look.height = v; this.ped.apply() })
        sec('Age and build')
        slider('Age', (L.face.age ?? 0), -1, 1, v => { L.face.age = v; this.ped.look.face.age = v; this.ped.syncExtras() })
        slider('Neck', (L.face.neck ?? 0), -1, 1, v => { L.face.neck = v; this.ped.look.face.neck = v; this.ped.syncExtras() })
        break
      }
      case 'face': {
        const groups = [...new Set(FACE_SHAPES.map(f => f[2]))]
        for (const g of groups) {
          sec(g)
          for (const [k, label] of FACE_SHAPES.filter(f => f[2] === g)) {
            if (k === 'age' || k === 'neck') continue
            slider(label, L.face[k] ?? 0, -1, 1, v => { L.face[k] = v; this.ped.look.face[k] = v; this.ped.syncExtras() })
          }
        }
        const reset = el('button', 'pill', P); reset.textContent = 'Reset the face'; reset.onclick = () => { L.face = {}; this.ped.look.face = {}; this.ped.syncExtras(); this.fill() }
        break
      }
      case 'sculpt': {
        sec('Mould the face')
        el('div', 'cr-note', P).textContent = 'Click and drag on the face. Pull brings it out, push takes it in, smooth softens a lump.'
        chips([['pull', 'Pull'], ['push', 'Push'], ['smooth', 'Smooth']], this.brush, id => { this.brush = id as typeof this.brush })
        slider('Brush size', this.brushSize, 0.08, 0.4, v => { this.brushSize = v })
        const clear = el('button', 'pill', P); clear.textContent = 'Undo all moulding'; clear.onclick = () => { this.ped.clearSculpt(); L.sculpt = [] }
        break
      }
      case 'hair': {
        sec('Hair')
        chips(HAIRS, hairId(L.hair), id => { L.hair = id; hairNow() })
        sec('Colour')
        swatches(HAIR_COLOURS, L.hairColour, c => { L.hairColour = c; hairNow() })
        sec('Brows')
        chips(BROWS, browId(L.brows), id => { L.brows = id; hairNow() })
        break
      }
      case 'beard': {
        sec('Facial hair')
        chips(BEARDS, L.beard, id => { L.beard = id; hairNow() })
        sec('Colour')
        swatches(HAIR_COLOURS, L.beardColour, c => { L.beardColour = c; hairNow() })
        break
      }
      case 'clothes': {
        sec('Outfit')
        chips(OUTFITS.filter(o => o[0] !== 'none'), L.outfit ?? 'tee', id => { L.outfit = id; clothesNow() })
        sec('Dye')
        swatches(TINTS, L.outfitTint ?? '#ffffff', c => { L.outfitTint = c; clothesNow() })
        sec('Shoes')
        chips(FITTED_SHOES, /^shoes\d+$/.test(L.shoes) ? L.shoes : 'shoes05', id => { L.shoes = id; clothesNow() })
        break
      }
    }
  }

  private async randomise() {
    sfx.whoosh(0.6)
    const L = this.look, pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
    L.face = {}
    for (const [k] of FACE_SHAPES) if (Math.random() < 0.7) L.face[k] = (Math.random() * 2 - 1) * 0.55
    L.skin = Math.random(); L.height = 0.95 + Math.random() * 0.1
    L.hair = pick(HAIRS)[0]; L.hairColour = pick(HAIR_COLOURS.slice(0, 8)); L.brows = pick(BROWS.slice(1))[0]
    L.beard = L.body === 'male' ? pick(BEARDS)[0] : 'none'; L.beardColour = L.hairColour
    L.outfit = pick(OUTFITS.filter(o => o[0] !== 'none'))[0]; L.outfitTint = Math.random() < 0.6 ? '#ffffff' : pick(TINTS); L.shoes = pick(FITTED_SHOES)[0]
    L.sculpt = undefined
    this.ped.look = L; this.ped.clearSculpt(); this.ped.apply()
    await Promise.all([applyHair(this.ped), applyClothes(this.ped)])
    this.fill()
  }
}
