import * as THREE from 'three'
import type { App, Stage } from '../engine/app'
import { gltf, B } from '../engine/assets'
import * as sfx from '../engine/audio'
import type { Shop } from './shop'
import { el, hud } from '../ui/dom'
import { neonSign, Rain } from './intro'

export type MenuAction = 'continue' | 'new' | 'character' | 'settings' | 'quit'
type Item = { id: MenuAction; label: string; sub: string; obj: THREE.Object3D; base: THREE.Vector3; lift: number; tag: HTMLElement }

export class Menu implements Stage {
  private group = new THREE.Group()
  private items: Item[] = []
  private box!: HTMLElement
  private mouse = new THREE.Vector2(9, 9)
  private ray = new THREE.Raycaster()
  private hover: Item | null = null
  private t = 0
  private glow = new THREE.PointLight(0xffb070, 0, 1.2, 2)
  private camFrom = B(1.25, -10.05, -3.02)
  private lookAt = B(1.2, -8.75, -3.98)
  private push = 0
  private rain = new Rain(900, 14)
  private onMove = (e: PointerEvent) => this.mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
  private onDown = (e: PointerEvent) => { if (e.button === 0 && this.hover) { sfx.tap(0.4); this.pick(this.hover.id) } }

  constructor(private app: App, private shop: Shop, private hasSave: boolean, private pick: (a: MenuAction) => void) {}

  async enter() {
    this.shop.night(true)
    this.app.scene.background = new THREE.Color(0x07080d)
    this.app.camera.fov = 50; this.app.camera.updateProjectionMatrix()
    this.app.scene.add(this.group)
    const wood = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.55 })
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.7), wood); table.position.copy(B(1.2, -8.75, -4.0)); table.castShadow = table.receiveShadow = true; this.group.add(table)
    for (const [dx, dy] of [[-0.68, -0.3], [0.68, -0.3], [-0.68, 0.3], [0.68, 0.3]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), wood); leg.position.copy(B(1.2 + dx, -8.75 + dy, -4.41)); this.group.add(leg) }
    const top = table.position.y + 0.025
    const lamp = new THREE.SpotLight(0xffd7a8, 14, 4, 0.7, 0.7, 1.4); lamp.position.copy(B(1.3, -9.0, -2.5)); lamp.target = table; lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); this.group.add(lamp)
    this.group.add(this.glow)
    const at = (dx: number, dy: number) => { const p = B(1.2 + dx, -8.75 + dy, 0); p.y = top; return p }
    const label = (text: string, sub: string) => { const t = el('div', 'menu-tag', this.box); t.innerHTML = `<b>${text}</b><span>${sub}</span>`; return t }
    this.box = hud('menu')
    const title = el('div', 'menu-title', this.box); title.innerHTML = 'TATTOO CAREER<br>SIMULATOR'
    el('div', 'menu-ver', this.box).textContent = 'v' + __VERSION__
    // the things on the table
    const machine = (await gltf('assets/gun.glb')).scene.clone(true)
    fit(machine, 0.16); machine.rotation.set(0, 0.6, Math.PI / 2 - 0.05)
    const book = sketchbook()
    const mirror = handMirror()
    const ink = (await gltf('assets/inkbottle.glb')).scene.clone(true); fit(ink, 0.11, true)
    ink.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = new THREE.MeshPhysicalMaterial({ color: 0x0b0b0e, roughness: 0.08, clearcoat: 1, metalness: 0 }) } })
    const keys = keyRing()
    const add = (id: MenuAction, labelText: string, sub: string, obj: THREE.Object3D, p: THREE.Vector3) => {
      const g = new THREE.Group(); g.add(obj); g.position.copy(p); obj.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true } })
      this.group.add(g); this.items.push({ id, label: labelText, sub, obj: g, base: p.clone(), lift: 0, tag: label(labelText, sub) })
    }
    add('new', 'New career', 'a blank sketchbook', book, at(-0.52, 0.05))
    add('continue', this.hasSave ? 'Continue' : 'Start', this.hasSave ? 'back to the shop' : 'pick up the machine', machine, at(-0.18, -0.02))
    add('character', 'Character', 'who you are', mirror, at(0.14, 0.04))
    add('settings', 'Settings', 'sound, picture', ink, at(0.4, -0.04))
    add('quit', 'Lock up', 'close the shop', keys, at(0.6, 0.12))
    const sign = neonSign('TATTOO CAREER SIMULATOR', 'walk-ins welcome'); sign.position.copy(B(0.6, -6.2, -1.6)); sign.scale.setScalar(0.62); this.group.add(sign)
    const signGlow = new THREE.PointLight(0xff3d6e, 6, 6, 2); signGlow.position.copy(B(0.6, -6.4, -1.6)); this.group.add(signGlow)
    this.group.add(this.rain.mesh)
    addEventListener('pointermove', this.onMove); addEventListener('pointerdown', this.onDown)
    sfx.music(true); sfx.rain(true, 0.35)
  }
  update(dt: number, t: number) {
    this.t += dt
    const cam = this.app.camera
    // a slow breathe and a lean towards the mouse
    const lean = new THREE.Vector3(this.mouse.x * 0.08, this.mouse.y * 0.04, 0)
    this.push += ((this.hover ? 1 : 0) - this.push) * Math.min(1, dt * 3)
    cam.position.copy(this.camFrom).add(new THREE.Vector3(Math.sin(t * 0.3) * 0.03 + lean.x, Math.sin(t * 0.4) * 0.015 + lean.y, 0))
    const look = this.lookAt.clone().add(new THREE.Vector3(this.mouse.x * 0.12, this.mouse.y * 0.05, 0))
    if (this.hover) { look.lerp(this.hover.base, 0.25 * this.push); cam.position.lerp(this.hover.base.clone().add(new THREE.Vector3(0, 0.35, 0.6)), 0.12 * this.push) }
    cam.lookAt(look)
    // hover
    this.ray.setFromCamera(this.mouse, cam)
    const hits = this.ray.intersectObjects(this.items.map(i => i.obj), true)
    let h: Item | null = null
    if (hits.length) { let o: THREE.Object3D | null = hits[0].object; while (o && !this.items.find(i => i.obj === o)) o = o.parent; h = this.items.find(i => i.obj === o) ?? null }
    if (h !== this.hover) { this.hover = h; if (h) sfx.hover() }
    this.app.renderer.domElement.style.cursor = h ? 'pointer' : 'default'
    for (const it of this.items) {
      const want = it === h ? 1 : 0
      it.lift += (want - it.lift) * Math.min(1, dt * 8)
      it.obj.position.copy(it.base).add(new THREE.Vector3(0, 0.035 * it.lift + Math.sin(t * 1.4 + it.base.x * 9) * 0.002 * it.lift, 0))
      it.obj.rotation.y = Math.sin(t * 0.8) * 0.12 * it.lift
      const p = it.base.clone().add(new THREE.Vector3(0, 0.16, 0)).project(cam)
      it.tag.style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth}px, ${(-p.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`
      it.tag.classList.toggle('on', it === h)
    }
    if (h) { this.glow.position.copy(h.base).add(new THREE.Vector3(0, 0.2, 0.15)); this.glow.intensity += (3 - this.glow.intensity) * dt * 6 } else this.glow.intensity *= 0.9
    this.rain.update(dt, cam)
  }
  exit() {
    removeEventListener('pointermove', this.onMove); removeEventListener('pointerdown', this.onDown)
    this.app.scene.remove(this.group); this.box.remove(); sfx.rain(false)
    this.app.renderer.domElement.style.cursor = 'default'
  }
}

function fit(o: THREE.Object3D, size: number, upright = false) {
  const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3())
  o.scale.multiplyScalar(size / (upright ? s.y : Math.max(s.x, s.y, s.z)))
  o.updateMatrixWorld(true)
  const b2 = new THREE.Box3().setFromObject(o), c = b2.getCenter(new THREE.Vector3())
  o.position.sub(new THREE.Vector3(c.x, b2.min.y, c.z))
}
function sketchbook() {
  const g = new THREE.Group()
  const c = document.createElement('canvas'); c.width = 512; c.height = 640
  const x = c.getContext('2d')!; x.fillStyle = '#1d1a17'; x.fillRect(0, 0, 512, 640)
  x.strokeStyle = '#c9a05a'; x.lineWidth = 6; x.strokeRect(30, 30, 452, 580)
  x.fillStyle = '#e8d2a6'; x.font = '600 60px Caveat'; x.textAlign = 'center'; x.fillText('flash & ideas', 256, 320)
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  const cover = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), pages = new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.9 })
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.25), [pages, pages, cover, pages, pages, pages]); b.position.y = 0.0125; b.rotation.y = 0.25; g.add(b)
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14), new THREE.MeshStandardMaterial({ color: 0x111, roughness: 0.3 })); pen.rotation.set(Math.PI / 2, 0, 0.6); pen.position.set(0.04, 0.03, 0); g.add(pen)
  return g
}
function handMirror() {
  const g = new THREE.Group()
  const frame = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.3, metalness: 0.6 })
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.02, metalness: 1 })
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 12, 40), frame); rim.rotation.x = -Math.PI / 2 + 0.25
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.06, 40), glass); face.rotation.x = -Math.PI / 2 + 0.25; face.position.y = 0.001
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.1), frame); handle.rotation.z = Math.PI / 2 - 0.1; handle.position.set(0.11, 0, 0)
  const up = new THREE.Group(); up.add(rim, face); up.position.y = 0.02; g.add(up, handle)
  return g
}
function keyRing() {
  const g = new THREE.Group()
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a05a, roughness: 0.3, metalness: 1 })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0025, 8, 30), brass); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003; g.add(ring)
  for (let i = 0; i < 2; i++) {
    const k = new THREE.Group()
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.003, 20), brass); k.add(bow)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.003, 0.007), brass); blade.position.x = 0.035; k.add(blade)
    k.position.set(0.02 + i * 0.006, 0.004 + i * 0.003, 0); k.rotation.y = -0.6 + i * 0.9; g.add(k)
  }
  return g
}
