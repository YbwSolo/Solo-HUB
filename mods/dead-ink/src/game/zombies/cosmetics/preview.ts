import * as THREE from 'three'
import { disposeGun, type Gun } from '../../../lab/weapons/models'
import type { WeaponName } from '../../types'
import { createMissionGun } from '../../weapon-models'
import type { CamoId, CharmId, KnifeId } from './catalogue'
import { CHARM_ANCHORS, KNIFE_BUILDERS, animateCosmetics, applyCamo, buildCharm } from './models'
import { mountAttachments, type Fitted } from './attachments'

/** What the Armory's live model shows: a gun (with a camo and charm on it) or a knife. */
export type PreviewLook = { gun: WeaponName; camo: CamoId | null; charm: CharmId | null; fitted?: Fitted } | { knife: KnifeId }

const reducedMotion = () => document.body?.dataset.reducedMotion === 'true'

/**
 * The Armory's turntable: the real in-game model of a gun or knife, drawn live in its own small canvas.
 * It turns slowly by itself; drag to turn it yourself, wheel to come closer. It draws only while it is on
 * screen, so a closed menu costs nothing.
 */
export class ArmoryPreview {
  readonly element = document.createElement('div')
  private canvas = document.createElement('canvas')
  private renderer: THREE.WebGLRenderer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(26, 2, 0.01, 20)
  private pivot = new THREE.Group()
  private rack = new THREE.Group()
  private model: Gun | null = null
  private charm: THREE.Object3D | null = null
  private key = ''
  /** Side-on, the way a gun is shown on a rack. Dragging moves this; the idle sway swings either side of it. */
  private yaw = Math.PI / 2
  private sway = 1
  private phase = 0.9
  private pitch = 0.16
  private zoom = 1
  private length = 1
  private height = 1
  private held: { x: number; y: number } | null = null
  private restUntil = 0
  private frame = 0
  private last = 0
  private visible = false

  constructor() {
    this.element.className = 'armory-preview'
    this.canvas.setAttribute('aria-label', 'Live model. Drag to turn it.')
    const caption = document.createElement('small')
    caption.textContent = 'Drag to turn · wheel to zoom · point at an item to try it on'
    this.element.append(this.canvas, caption)
    this.pivot.add(this.rack)
    this.scene.add(this.pivot)
    this.canvas.addEventListener('pointerdown', event => {
      this.held = { x: event.clientX, y: event.clientY }
      try { this.canvas.setPointerCapture(event.pointerId) } catch { /* a synthetic pointer has nothing to capture */ }
    })
    this.canvas.addEventListener('pointermove', event => {
      if (!this.held) return
      this.yaw += (event.clientX - this.held.x) * 0.011
      this.pitch = THREE.MathUtils.clamp(this.pitch + (event.clientY - this.held.y) * 0.008, -1.1, 1.1)
      this.held = { x: event.clientX, y: event.clientY }
      this.restUntil = performance.now() + 2600
    })
    const release = () => { this.held = null }
    this.canvas.addEventListener('pointerup', release)
    this.canvas.addEventListener('pointercancel', release)
    this.canvas.addEventListener('wheel', event => {
      event.preventDefault()
      this.zoom = THREE.MathUtils.clamp(this.zoom * (event.deltaY > 0 ? 1.1 : 0.9), 0.55, 1.5)
    }, { passive: false })
    new IntersectionObserver(entries => {
      this.visible = entries.some(entry => entry.isIntersecting)
      if (this.visible) this.start()
      else this.stop()
    }).observe(this.canvas)
  }

  /** Show this look. Rebuilds the model only when something about it changed. */
  show(look: PreviewLook) {
    const key = JSON.stringify(look)
    if (key === this.key) return
    this.key = key
    this.clear()
    const model = 'knife' in look ? KNIFE_BUILDERS[look.knife]() : createMissionGun(look.gun)
    if (!('knife' in look)) {
      if (look.camo) applyCamo(model, look.camo)
      if (look.charm) {
        const hang = new THREE.Group()
        hang.position.set(...(CHARM_ANCHORS[look.gun] ?? CHARM_ANCHORS.ak))
        this.charm = buildCharm(look.charm)
        hang.add(this.charm)
        model.add(hang)
      }
    }
    // Centre it on the turntable and work out how far back the camera has to stand to see all of it.
    const box = new THREE.Box3().setFromObject(model)
    const centre = box.getCenter(new THREE.Vector3())
    model.position.sub(centre)
    const size = box.getSize(new THREE.Vector3())
    // A knife is built standing on its point: lay it down so it sits on the rack like the guns do.
    const standing = size.y > Math.max(size.x, size.z)
    this.rack.rotation.z = standing ? Math.PI / 2 : 0
    this.length = Math.max(0.04, standing ? size.y : Math.max(size.x, size.z))
    this.height = Math.max(0.03, standing ? Math.max(size.x, size.z) : size.y)
    this.rack.add(model)
    this.model = model
    if (!('knife' in look) && look.fitted) mountAttachments(model, look.gun, look.fitted)
    this.draw(performance.now())
  }

  private clear() {
    if (!this.model) return
    this.rack.remove(this.model)
    disposeGun(this.model)
    this.model = this.charm = null
  }

  private start() {
    if (this.frame) return
    this.last = performance.now()
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick)
      this.draw(now)
    }
    this.frame = requestAnimationFrame(tick)
  }

  private stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private draw(now: number) {
    if (!this.model || !this.visible) return
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight
    if (!width || !height) return
    try {
      this.renderer ??= new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
    } catch {
      // No second WebGL context to be had: the flat icons below still show everything.
      this.element.hidden = true
      this.stop()
      return
    }
    const ratio = Math.min(devicePixelRatio || 1, 2)
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.renderer.setPixelRatio(ratio)
      this.renderer.setSize(width, height, false)
      this.camera.aspect = width / height
    }
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const idle = !this.held && now > this.restUntil && !reducedMotion()
    this.sway = THREE.MathUtils.damp(this.sway, idle ? 1 : 0, idle ? 1.6 : 12, dt)
    if (idle) this.phase += dt * 0.55
    this.pivot.rotation.set(this.pitch, this.yaw + Math.sin(this.phase) * 0.85 * this.sway, 0, 'XYZ')
    // Far enough back that the whole gun fits side-on: its length across the canvas, its height up it.
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const distance = Math.max(this.length * 1.12 / (2 * half * this.camera.aspect), this.height * 1.5 / (2 * half))
    this.camera.position.set(0, 0, (distance + this.length / 2) * this.zoom)
    this.camera.lookAt(0, 0, 0)
    this.camera.updateProjectionMatrix()
    animateCosmetics(reducedMotion() ? 1.2 : now / 1000, [this.model, this.charm])
    this.renderer.render(this.scene, this.camera)
  }
}
