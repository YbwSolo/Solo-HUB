/**
 * The lobby (from 0.75.0): a rooftop at night, four pads in a row, and on them the party: you and up to three
 * friends, each the runner they made. A pad's ring is its runner's colour; ready, a light rises from it. Nothing
 * here is made while it is shown but a figure for someone new: the pads, the roof and the city are made once.
 */
import * as THREE from 'three'
import { RunnerFigure, type RunnerLook } from './runner'
import type { Art } from './art'

export type Member = { key: string; look: RunnerLook; art: Art | null; artV: number; colour: number; ready: boolean; cheer: boolean }

/** Where the four pads are, left to right; the first member (you) stands on the second. */
const PADS = [-1.43, -0.48, 0.48, 1.43]
const ORDER = [1, 2, 0, 3]
const STILL = new THREE.Vector3()
const SPARKS = 26
const EMPTY = 0x7a5cff

export class LobbyStage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120)
  private figures: ({ key: string; fig: RunnerFigure; v: number; cheered: boolean; ready: boolean } | null)[] = [null, null, null, null]
  private rings: THREE.Mesh[] = []
  private beams: THREE.Mesh[] = []
  private clock = 0
  private glows: THREE.Mesh[] = []
  private floors: THREE.Mesh[] = []
  private sparks: THREE.Points[] = []
  private seeds: number[] = []
  private head = new THREE.Vector3()

  constructor(base = '') {
    this.scene.add(new THREE.HemisphereLight(0xc8d4ff, 0x1a1420, 0.75))
    const key = new THREE.DirectionalLight(0xffe2f0, 1.5); key.position.set(-3, 5, 4); this.scene.add(key)
    const rim = new THREE.DirectionalLight(0x8fe6ff, 1.1); rim.position.set(4, 3, -4); this.scene.add(rim)
    this.city(base)
    this.deck()
    const padGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.12, 48), padMat = new THREE.MeshStandardMaterial({ color: 0x0e0d14, roughness: 0.35, metalness: 0.7 })
    const glowGeo = new THREE.CylinderGeometry(0.5, 0.45, 2.2, 40, 1, true), floorGeo = new THREE.CircleGeometry(0.46, 48)
    // (The light fades as it rises; the floor is brightest at its rim.)
    const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); draw(c.getContext('2d')!); return new THREE.CanvasTexture(c) }
    const fade = paint(4, 128, g => { const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.06)'); gr.addColorStop(0.82, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128) })
    const disc = paint(128, 128, g => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.95, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128) })
    const ringGeo = new THREE.RingGeometry(0.44, 0.5, 64), beamGeo = new THREE.CylinderGeometry(0.42, 0.46, 2.6, 32, 1, true)
    PADS.forEach(x => {
      const pad = new THREE.Mesh(padGeo, padMat); pad.position.set(x, 0.06, 0); this.scene.add(pad)
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x3a3848, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.125, 0); this.scene.add(ring); this.rings.push(ring)
      const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0x3dff8a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))
      beam.position.set(x, 1.4, 0); beam.visible = false; this.scene.add(beam); this.beams.push(beam)
      // (0.77.0) Each pad a portal: light rising off it in its runner's colour, a bright floor, sparks going up.
      const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ map: fade, color: 0x8fe6ff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }))
      glow.position.set(x, 0.12 + 1.1, 0); this.scene.add(glow); this.glows.push(glow)
      const floor = new THREE.Mesh(floorGeo, new THREE.MeshBasicMaterial({ map: disc, color: 0x8fe6ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
      floor.rotation.x = -Math.PI / 2; floor.position.set(x, 0.13, 0); this.scene.add(floor); this.floors.push(floor)
      const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3)), new THREE.PointsMaterial({ color: 0x8fe6ff, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
      sparks.position.set(x, 0.12, 0); sparks.frustumCulled = false; this.scene.add(sparks); this.sparks.push(sparks)
    })
    for (let i = 0; i < SPARKS * 4; i++) this.seeds.push(Math.random(), Math.random(), Math.random())
  }

  /**
   * Beyond the roof (from 0.76.0): Shay's own skyline (public/menu/lobby.jpg) on a far plane that drifts, with
   * fog rolling across in front of it and a searchlight sweeping over: the roof and the party sway against it.
   */
  private city(base: string) {
    const tex = new THREE.TextureLoader().load(`${base}menu/lobby.jpg`); tex.colorSpace = THREE.SRGBColorSpace
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(52, 29.25), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, depthWrite: false }))
    this.sky.position.set(0, -1.2, -40); this.sky.renderOrder = -2; this.scene.add(this.sky)
    // Fog: soft blobs drawn once on a canvas, two layers sliding at their own speeds.
    const c = Object.assign(document.createElement('canvas'), { width: 512, height: 128 }), g = c.getContext('2d')!
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 70; i++) { const x = rnd() * 512, y = 40 + rnd() * 60, r = 20 + rnd() * 50, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(150,120,140,0.16)'); gr.addColorStop(1, 'rgba(150,120,140,0)'); g.fillStyle = gr; for (const dx of [-512, 0, 512]) g.fillRect(x - r + dx, y - r, r * 2, r * 2) }
    const fogTex = new THREE.CanvasTexture(c); fogTex.wrapS = THREE.RepeatWrapping
    for (const [z, y, w, o] of [[-26, -0.5, 60, 0.45], [-14, -0.6, 40, 0.25]] as const) {
      const t = fogTex.clone(); t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: o, depthWrite: false, toneMapped: false }))
      m.position.set(0, y, z); m.renderOrder = -1; this.scene.add(m); this.fogs.push(t)
    }
    // A searchlight from beyond the roof, swinging slowly.
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe6f0, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    beam.geometry.translate(0, -20, 0); this.light.add(beam); this.light.position.set(-14, -2, -30); this.scene.add(this.light)
  }
  /**
   * The stage (from 0.83.0): the party stands on the top of a tower, not in the sky. A dark polished deck, wide
   * and shallow, its rim lit, a fine grid in it and a step down to a wider tier, its sides running on down out
   * of sight; and a glow under the pads' row so they sit on it.
   */
  private deck() {
    const dark = new THREE.MeshStandardMaterial({ color: 0x050409, roughness: 0.3, metalness: 0.6, envMapIntensity: 0.28 })
    const side = new THREE.MeshStandardMaterial({ color: 0x07060b, roughness: 0.6, metalness: 0.4, envMapIntensity: 0.3 })
    const top = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.3, 96), [side, dark, side])
    top.scale.set(1, 1, 0.5); top.position.set(0, -0.15, 0.2); this.scene.add(top)
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.4, 4, 96), [side, dark, side])
    tier.scale.set(1, 1, 0.55); tier.position.set(0, -2.32, 0.2); this.scene.add(tier)
    // The rims, lit: the top's in the house red, the tier's fainter.
    for (const [r, y, z, c, w] of [[3.4, 0.0, 0.5, 0xff2d46, 0.025], [4.1, -0.3, 0.55, 0x8fe6ff, 0.015]] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 160), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }))
      ring.rotation.x = -Math.PI / 2; ring.scale.set(1, z, 1); ring.position.set(0, y, 0.2); this.scene.add(ring); this.rims.push(ring)
    }
    // A fine grid in the deck, brightest under the pads, fading to its edge.
    const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), g = c.getContext('2d')!
    g.strokeStyle = 'rgba(143,230,255,0.5)'; g.lineWidth = 1
    for (let i = 0; i <= 512; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke() }
    g.globalCompositeOperation = 'destination-in'
    const fade = g.createRadialGradient(256, 256, 30, 256, 256, 256); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = fade; g.fillRect(0, 0, 512, 512)
    const grid = new THREE.Mesh(new THREE.CircleGeometry(3.35, 96), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    grid.rotation.x = -Math.PI / 2; grid.scale.set(1, 0.5, 1); grid.position.set(0, 0.006, 0.2); this.scene.add(grid)
    // Under the row of pads: a soft pool of light.
    const p = Object.assign(document.createElement('canvas'), { width: 256, height: 64 }), pg = p.getContext('2d')!
    const pool = pg.createRadialGradient(128, 32, 4, 128, 32, 128); pool.addColorStop(0, 'rgba(255,90,140,0.55)'); pool.addColorStop(1, 'rgba(255,90,140,0)'); pg.fillStyle = pool; pg.fillRect(0, 0, 256, 64)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(p), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.008, 0); this.scene.add(glow)
  }
  private rims: THREE.Mesh[] = []
  private sky: THREE.Mesh | null = null
  private fogs: THREE.Texture[] = []
  private light = new THREE.Group()
  private strip: THREE.MeshBasicMaterial | null = null

  /** A pad's portal: its colour, how strong (an empty pad glows faintly), the sparks moved on. */
  private portal(pad: number, colour: number, k: number, t: number) {
    const glow = this.glows[pad].material as THREE.MeshBasicMaterial, floor = this.floors[pad].material as THREE.MeshBasicMaterial, sp = this.sparks[pad]
    glow.color.setHex(colour); floor.color.setHex(colour); (sp.material as THREE.PointsMaterial).color.setHex(colour)
    glow.opacity = k * (0.55 + Math.sin(t * 2.2 + pad) * 0.1); floor.opacity = k * (0.8 + Math.sin(t * 3.1 + pad) * 0.15)
    this.glows[pad].scale.set(1, 1 + Math.sin(t * 1.7 + pad) * 0.05, 1)
    const pos = sp.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < SPARKS; i++) {
      const s = (pad * SPARKS + i) * 3, a = this.seeds[s] * 6.283 + t * 0.4, r = 0.1 + this.seeds[s + 1] * 0.36, h = ((t * (0.25 + this.seeds[s + 2] * 0.35) + this.seeds[s + 2]) % 1) * 2
      pos.setXYZ(i, Math.cos(a) * r, h * k, Math.sin(a) * r)
    }
    pos.needsUpdate = true
  }

  /**
   * Draw the party. `tags`: the name tags (children with `data-slot`), put over each runner's head.
   */
  update(dt: number, env: THREE.Texture, width: number, height: number, members: Member[], tags: HTMLElement | null) {
    this.scene.environment = env
    this.clock += dt
    this.camera.aspect = width / height; this.camera.fov = width / height < 1.5 ? 32 : 27; this.camera.updateProjectionMatrix()
    // (Everything moves a little: the camera sways, the city drifts, the fog rolls, the light swings.)
    const t = this.clock
    this.camera.position.set(Math.sin(t * 0.12) * 0.6, 1.9 + Math.sin(t * 0.09) * 0.12, 11.5); this.camera.lookAt(0, 1.08, 0)
    if (this.sky) { this.sky.position.x = Math.sin(t * 0.045) * 1.0; this.sky.position.y = -1.2 + Math.sin(t * 0.06) * 0.3; this.sky.scale.setScalar(1.06 + Math.sin(t * 0.03) * 0.03) }
    this.fogs.forEach((f, i) => { f.offset.x = (t * (i ? 0.012 : 0.006)) % 1 })
    this.light.rotation.set(0, 0, -0.5 + Math.sin(t * 0.25) * 0.45)
    for (const [i, r] of this.rims.entries()) (r.material as THREE.MeshBasicMaterial).color.setHex(i ? 0x8fe6ff : 0xff2d46).multiplyScalar(0.8 + Math.sin(t * 1.4 + i) * 0.2)
    if (this.strip) this.strip.color.setRGB(1, 0.18, 0.27).multiplyScalar(0.75 + Math.sin(t * 2.1) * 0.08 + (Math.sin(t * 13) > 0.97 ? -0.4 : 0))
    for (let s = 0; s < 4; s++) {
      const pad = ORDER[s], m = members[s] ?? null, ring = this.rings[pad].material as THREE.MeshBasicMaterial, beam = this.beams[pad]
      let f = this.figures[s]
      this.portal(pad, m ? m.colour : EMPTY, m ? 1 : 0.55, t)
      if (!m) { if (f) f.fig.root.visible = false; ring.color.setHex(0x3a3848); beam.visible = false; continue }
      if (!f || f.key !== m.key) {
        if (f) this.scene.remove(f.fig.root)
        f = this.figures[s] = { key: m.key, fig: new RunnerFigure(m.look, s === 0, m.art), v: m.artV, cheered: false, ready: false }
        f.fig.root.userData.look = m.look
        this.scene.add(f.fig.root)
      } else if (f.v !== m.artV) { f.v = m.artV; f.fig.apply(m.look) }
      const fig = f.fig
      if (fig.root.userData.look !== m.look) { fig.root.userData.look = m.look; fig.apply(m.look) }
      fig.pivot.position.set(PADS[pad], 0.12, 0)
      // (Turned a little towards the middle, as people stand together.)
      fig.pivot.rotation.y = Math.PI - PADS[pad] * 0.09 + Math.sin(this.clock * 0.6 + s) * 0.04
      // Ready, or the winner of the last one: their own emote, once.
      if ((m.ready && !f.ready) || (m.cheer && !f.cheered)) fig.cheer(m.look.emote)
      f.ready = m.ready; f.cheered = m.cheer
      fig.run(dt, 0, STILL)
      ring.color.setHex(m.colour)
      beam.visible = m.ready; (beam.material as THREE.MeshBasicMaterial).opacity = m.ready ? 0.05 + Math.sin(this.clock * 3 + s) * 0.015 : 0
      const tag = tags?.querySelector<HTMLElement>(`[data-slot="${s}"]`)
      if (tag) {
        this.camera.updateMatrixWorld(); this.head.set(PADS[pad], 2.16, 0).project(this.camera)
        tag.style.transform = `translate(${((this.head.x + 1) / 2 * width).toFixed(1)}px, ${((1 - this.head.y) / 2 * height).toFixed(1)}px) translate(-50%, -100%)`
      }
    }
    // Empty pads: their invite tags at the pad's foot.
    for (let s = members.length; s < 4; s++) {
      const tag = tags?.querySelector<HTMLElement>(`[data-slot="${s}"]`)
      if (!tag) continue
      this.head.set(PADS[ORDER[s]], 0.9, 0).project(this.camera)
      tag.style.transform = `translate(${((this.head.x + 1) / 2 * width).toFixed(1)}px, ${((1 - this.head.y) / 2 * height).toFixed(1)}px) translate(-50%, -50%)`
    }
  }
}
