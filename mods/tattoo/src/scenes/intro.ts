import * as THREE from 'three'
import type { App, Stage } from '../engine/app'
import { B, progress } from '../engine/assets'
import * as sfx from '../engine/audio'
import type { Shop } from './shop'
import { el, hud } from '../ui/dom'
import { buildStreet, nightSky } from './street'

// The neon over the door: our own lettering, drawn here.
export function neonSign(text: string, sub = ''): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 320
  const g = c.getContext('2d')!
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const glow = (col: string, blur: number, a = 1) => { g.shadowColor = col; g.shadowBlur = blur; g.globalAlpha = a }
  g.font = '700 170px "Bebas Neue", Inter, sans-serif'
  for (const [b, a] of [[60, 0.6], [24, 0.9], [6, 1]] as const) { glow('#ff3d6e', b, a); g.fillStyle = '#ffd6e1'; g.fillText(text, 1024, sub ? 130 : 160) }
  if (sub) { g.font = '600 64px Caveat, cursive'; for (const b of [30, 6]) { glow('#5fe1ff', b); g.fillStyle = '#e8fbff'; g.fillText(sub, 1024, 260) } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false })
  return new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.3 * 320 / 2048), m)
}

// Rain: thin streaks falling round the camera.
export class Rain {
  mesh: THREE.InstancedMesh
  private pos: Float32Array
  constructor(n = 3500, private range = 30) {
    const g = new THREE.PlaneGeometry(0.008, 0.5)
    const m = new THREE.MeshBasicMaterial({ color: 0xbcd3ff, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false })
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false
    this.pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { this.pos[i * 3] = (Math.random() - 0.5) * range; this.pos[i * 3 + 1] = Math.random() * 18; this.pos[i * 3 + 2] = (Math.random() - 0.5) * range }
  }
  update(dt: number, cam: THREE.Camera) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3()
    const e = new THREE.Euler(0, Math.atan2(cam.position.x, cam.position.z), 0.08); q.setFromEuler(e)
    for (let i = 0; i < this.mesh.count; i++) {
      let y = this.pos[i * 3 + 1] - dt * 16; if (y < 0) { y += 18; this.pos[i * 3] = (Math.random() - 0.5) * this.range } this.pos[i * 3 + 1] = y
      p.set(cam.position.x + this.pos[i * 3], cam.position.y - 9 + y, cam.position.z + this.pos[i * 3 + 2])
      m.compose(p, q, s); this.mesh.setMatrixAt(i, m)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

type Key = { at: number; pos: THREE.Vector3; look: THREE.Vector3 }

export class Intro implements Stage {
  private box!: HTMLElement
  private bar!: HTMLElement
  private lines!: HTMLElement
  private group = new THREE.Group()
  private rain = new Rain()
  private sign!: THREE.Mesh
  private t = 0
  private t0 = 0
  private started = false
  private ready = false
  private keys: Key[] = [
    { at: 0, pos: B(46, -34, 14), look: B(6, -8, -1) },
    { at: 6, pos: B(30, -20, 4), look: B(6, -8, -2) },
    { at: 11, pos: B(17, -9.5, -3.0), look: B(8, -8.2, -2.2) },
    { at: 15, pos: B(13.2, -8.3, -3.25), look: B(9, -8.2, -1.6) },
    { at: 19, pos: B(6.5, -8.0, -3.3), look: B(1.0, -7.8, -3.4) },
  ]
  private skipKey = () => { if (this.ready && this.t > 1.5) this.finish() }
  constructor(private app: App, private shopPromise: Promise<Shop>, private done: () => void) {}

  async enter() {
    this.box = hud('intro')
    el('div', 'intro-black', this.box)
    this.lines = el('div', 'intro-lines', this.box)
    const lb = el('div', 'intro-load', this.box); this.bar = el('i', '', lb)
    el('div', 'intro-skip', this.box).textContent = 'Any key to skip'
    this.app.scene.add(this.group)
    this.group.add(this.rain.mesh)
    this.app.scene.fog = new THREE.FogExp2(0x0d0c12, 0.012)
    this.group.add(buildStreet(), nightSky())
    this.app.scene.background = new THREE.Color(0x070910)
    this.say(['A small shop, a long road.', 'Every line you lay down, somebody carries for life.', 'Steady hands.'])
    addEventListener('keydown', this.skipKey); addEventListener('pointerdown', this.skipKey)
    try { sfx.rain(true, 1) } catch { /* audio waits for a click */ }
    this.shopPromise.then(shop => this.withShop(shop))
  }
  private say(ls: string[]) {
    ls.forEach((l, i) => setTimeout(() => { const d = el('div', 'intro-line', this.lines); d.textContent = l; setTimeout(() => d.classList.add('out'), 3600) }, 600 + i * 2600))
  }
  private withShop(shop: Shop) {
    shop.night(true)
    // the street at night: lamps along the pavement, a cold moon light
    for (const y of [-22, -8, 6, 20]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.5, metalness: 0.7 }))
      pole.position.copy(B(15.4, y, -1.8)); this.group.add(pole)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.3), new THREE.MeshStandardMaterial({ color: 0x15161a, emissive: 0xffc98a, emissiveIntensity: 2.5 }))
      head.position.copy(B(15.0, y, 1.2)); this.group.add(head)
      const l = new THREE.PointLight(0xffc28a, 30, 18, 1.8); l.position.copy(B(14.8, y, 1.0)); this.group.add(l)
    }
    const moon = new THREE.DirectionalLight(0x6f8fd6, 0.6); moon.position.set(-20, 30, 20); this.group.add(moon)
    // wet: the road and pavement shine
    shop.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m && /asphalt|paving|concrete/i.test(m.name || '')) { m.roughness = 0.25; m.envMapIntensity = 1.4 } })
    // the sign over the main door
    this.sign = neonSign('TATTOO CAREER SIMULATOR')
    this.sign.position.copy(B(9.52, -8.21, 3.3)); this.sign.rotation.y = Math.PI / 2
    ;(this.sign.material as THREE.MeshBasicMaterial).opacity = 0
    this.group.add(this.sign)
    this.ready = true
  }
  update(dt: number) {
    const loaded = progress.total ? progress.done / progress.total : 0
    this.bar.style.width = `${Math.round((this.ready ? 1 : loaded * 0.9) * 100)}%`
    if (this.ready && !this.started) { this.started = true; this.t0 = performance.now(); this.box.querySelector('.intro-black')!.classList.add('gone') }
    if (this.started) this.t = (performance.now() - this.t0) / 1000
    const k = this.keys, t = this.t
    let i = 0; while (i < k.length - 2 && t > k[i + 1].at) i++
    const a = k[i], b = k[i + 1], u = THREE.MathUtils.clamp((t - a.at) / (b.at - a.at), 0, 1)
    const s = u * u * (3 - 2 * u)
    const cam = this.app.camera
    if (this.started) {
      cam.position.lerpVectors(a.pos, b.pos, s)
      const look = a.look.clone().lerp(b.look, s)
      cam.lookAt(look)
    } else { cam.position.copy(k[0].pos); cam.lookAt(k[0].look) }
    this.rain.update(dt, cam)
    // the sign: dead, a stutter, then on
    if (this.sign && t > 9) {
      const f = t - 9
      const on = f < 1.2 ? (Math.sin(f * 37) > 0.4 && Math.random() > 0.3 ? 1 : 0.1) : 1
      ;(this.sign.material as THREE.MeshBasicMaterial).opacity = on * Math.min(1, f * 2)
      if (f > 0.2 && f < 0.25) sfx.tap(0.15)
    }
    if (this.started && t > k[k.length - 1].at + 0.5) this.finish()
  }
  private finished = false
  private finish() {
    if (this.finished) return
    this.finished = true
    sfx.whoosh(1.2)
    this.box.classList.add('fadeout')
    setTimeout(() => this.done(), 700)
  }
  exit() {
    removeEventListener('keydown', this.skipKey); removeEventListener('pointerdown', this.skipKey)
    this.app.scene.remove(this.group)
    this.app.scene.fog = null
    sfx.rain(false)
    this.box.remove()
  }
}
