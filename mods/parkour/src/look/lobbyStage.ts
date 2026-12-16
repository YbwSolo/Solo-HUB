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

export class LobbyStage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120)
  private figures: ({ key: string; fig: RunnerFigure; v: number; cheered: boolean; ready: boolean } | null)[] = [null, null, null, null]
  private rings: THREE.Mesh[] = []
  private beams: THREE.Mesh[] = []
  private clock = 0
  private head = new THREE.Vector3()

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xc8d4ff, 0x1a1420, 0.75))
    const key = new THREE.DirectionalLight(0xffe2f0, 1.5); key.position.set(-3, 5, 4); this.scene.add(key)
    const rim = new THREE.DirectionalLight(0x8fe6ff, 1.1); rim.position.set(4, 3, -4); this.scene.add(rim)
    // The roof: a dark slab with a lip at its edge, the city beyond it.
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.4, 7), new THREE.MeshStandardMaterial({ color: 0x0c0b12, roughness: 0.9 }))
    roof.position.set(0, -0.2, -1.2); this.scene.add(roof)
    const lip = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 0.25), new THREE.MeshStandardMaterial({ color: 0x1f1d28, roughness: 0.8 }))
    lip.position.set(0, 0.25, -4.6); this.scene.add(lip)
    const strip = new THREE.Mesh(new THREE.BoxGeometry(14, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0x8a1a2a }))
    strip.position.set(0, 0.52, -4.48); this.scene.add(strip)
    this.city()
    const padGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.12, 48), padMat = new THREE.MeshStandardMaterial({ color: 0x24222e, roughness: 0.4, metalness: 0.6 })
    const ringGeo = new THREE.RingGeometry(0.44, 0.5, 64), beamGeo = new THREE.CylinderGeometry(0.42, 0.46, 2.6, 32, 1, true)
    PADS.forEach(x => {
      const pad = new THREE.Mesh(padGeo, padMat); pad.position.set(x, 0.06, 0); this.scene.add(pad)
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x3a3848, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.125, 0); this.scene.add(ring); this.rings.push(ring)
      const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0x3dff8a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))
      beam.position.set(x, 1.4, 0); beam.visible = false; this.scene.add(beam); this.beams.push(beam)
    })
  }

  /** Towers beyond the roof, and their windows: one mesh each, made once. */
  private city() {
    const n = 46, towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x07070c, roughness: 1, metalness: 0.2 }), n)
    const lit = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.13), new THREE.MeshBasicMaterial({ color: 0xffffff }), 900)
    const m = new THREE.Matrix4(), c = new THREE.Color()
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    let w = 0
    for (let i = 0; i < n; i++) {
      const x = -30 + i * 1.32 + rnd() * 0.6, z = -14 - rnd() * 26, h = 4 + rnd() * 16, wd = 0.8 + rnd() * 1.4
      m.makeScale(wd, h, wd).setPosition(x, h / 2 - 3, z); towers.setMatrixAt(i, m)
      for (let k = 0; k < 26 && w < 900; k++) {
        if (rnd() < 0.45) continue
        m.makeTranslation(x - wd * 0.35 + rnd() * wd * 0.7, -2 + rnd() * h, z + wd / 2 + 0.01); lit.setMatrixAt(w, m)
        lit.setColorAt(w++, c.setHex(rnd() < 0.15 ? 0xff5c7a : rnd() < 0.3 ? 0x8fe6ff : 0xffd9a0).multiplyScalar(0.4))
      }
    }
    lit.count = w
    this.scene.add(towers, lit)
  }

  /**
   * Draw the party. `tags`: the name tags (children with `data-slot`), put over each runner's head.
   */
  update(dt: number, env: THREE.Texture, width: number, height: number, members: Member[], tags: HTMLElement | null) {
    this.scene.environment = env
    this.clock += dt
    this.camera.aspect = width / height; this.camera.fov = width / height < 1.5 ? 32 : 27; this.camera.updateProjectionMatrix()
    this.camera.position.set(Math.sin(this.clock * 0.12) * 0.25, 1.9, 11.5); this.camera.lookAt(0, 1.08, 0)
    for (let s = 0; s < 4; s++) {
      const pad = ORDER[s], m = members[s] ?? null, ring = this.rings[pad].material as THREE.MeshBasicMaterial, beam = this.beams[pad]
      let f = this.figures[s]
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
        this.head.set(PADS[pad], 2.12, 0).project(this.camera)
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
