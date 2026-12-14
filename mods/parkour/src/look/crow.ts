/**
 * Jooka's crow: it keeps above his head wherever he runs. Made here from a few flat-shaded solids (no model
 * file): a body, a head and beak, a fan of a tail, and two wings of two leaves each that beat, the tips a
 * moment behind the roots. It lives in the world, not on the runner, so it trails a little when he takes off
 * and catches up when he stops.
 */
import * as THREE from 'three'


/** A flat leaf of a wing in the x, z plane: from its root along +x, `long` out, `wide` front to back, swept back at the tip. */
function leaf(long: number, wide: number, tip: number, sweep: number) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -wide * 0.5, 0, 0, wide * 0.5, long, 0, sweep - tip * 0.5, long, 0, sweep + tip * 0.5], 3))
  g.setIndex([0, 1, 2, 2, 1, 3]); g.computeVertexNormals()
  return g
}

export class Crow {
  readonly root = new THREE.Group()
  private wings: { root: THREE.Group; tip: THREE.Group; side: number }[] = []
  private phase = Math.random() * 6
  private at = new THREE.Vector3()
  private placed = false
  private heading = 0
  private tail: THREE.Mesh

  private feather = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.9, flatShading: true, side: THREE.DoubleSide })
  private horn = new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.35, metalness: 0.1, flatShading: true })
  private eye = new THREE.MeshBasicMaterial({ color: 0xff3b30, fog: false })

  constructor() {
    const feather = this.feather, horn = this.horn, eye = this.eye
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, into: THREE.Object3D = this.root) => { const m = new THREE.Mesh(geometry, material); m.renderOrder = 5; into.add(m); return m }
    // Facing -z, like everything that runs here.
    const body = add(new THREE.IcosahedronGeometry(0.1, 1), feather); body.scale.set(0.85, 0.8, 1.9)
    const head = add(new THREE.IcosahedronGeometry(0.062, 1), feather); head.position.set(0, 0.05, -0.2)
    const beak = add(new THREE.ConeGeometry(0.022, 0.1, 5), horn); beak.rotation.x = -Math.PI / 2; beak.position.set(0, 0.04, -0.29)
    for (const s of [-1, 1]) { const e = add(new THREE.SphereGeometry(0.011, 6, 5), eye); e.position.set(s * 0.045, 0.07, -0.225) }
    this.tail = add(leaf(0.22, 0.1, 0.2, 0), feather); this.tail.rotation.y = -Math.PI / 2; this.tail.position.set(0, 0.01, 0.15)
    for (const side of [-1, 1]) {
      const root = new THREE.Group(); root.position.set(side * 0.06, 0.03, -0.03); root.scale.x = side
      add(leaf(0.24, 0.2, 0.17, 0.02), feather, root)
      const tip = new THREE.Group(); tip.position.x = 0.24; root.add(tip)
      add(leaf(0.3, 0.17, 0.05, 0.09), feather, tip)
      this.root.add(root); this.wings.push({ root, tip, side })
    }
    this.root.visible = false
  }

  /** Keep above `head` (a place in the world), facing `yaw`; `speed` is how fast he is going. Hidden with `shown` false. */
  update(head: THREE.Vector3, yaw: number, speed: number, dt: number, shown: boolean, opacity = 1) {
    this.root.visible = shown && opacity > 0.02
    if (!shown) { this.placed = false; return }
    this.phase += dt * (8.5 + Math.min(18, speed) * 0.45)
    // Over his head and a little behind it, rising and falling as it beats.
    const beat = Math.sin(this.phase), back = 0.12 + Math.min(1, speed / 14) * 0.2
    const wantX = head.x + Math.sin(yaw) * back, wantY = head.y + 0.42 + beat * -0.025 + Math.sin(this.phase * 0.23) * 0.04, wantZ = head.z + Math.cos(yaw) * back
    if (!this.placed || Math.hypot(wantX - this.at.x, wantY - this.at.y, wantZ - this.at.z) > 6) { this.at.set(wantX, wantY, wantZ); this.heading = yaw; this.placed = true }
    else {
      const k = 1 - Math.exp(-dt * 11)
      this.at.x += (wantX - this.at.x) * k; this.at.y += (wantY - this.at.y) * Math.min(1, k * 1.6); this.at.z += (wantZ - this.at.z) * k
      // (However fast he goes it is never left more than a wing's length behind.)
      const behind = Math.hypot(wantX - this.at.x, wantZ - this.at.z)
      if (behind > 0.7) { this.at.x = wantX + (this.at.x - wantX) * 0.7 / behind; this.at.z = wantZ + (this.at.z - wantZ) * 0.7 / behind }
      this.heading += Math.atan2(Math.sin(yaw - this.heading), Math.cos(yaw - this.heading)) * Math.min(1, dt * 7)
    }
    this.root.position.copy(this.at)
    // Nose down into the wind the faster he goes.
    this.root.rotation.set(-Math.min(0.35, speed * 0.02), this.heading, 0, 'YXZ')
    for (const w of this.wings) {
      w.root.rotation.z = w.side * (0.12 + beat * 0.78)
      w.tip.rotation.z = (0.1 + Math.sin(this.phase - 0.95) * 0.62) - 0.12
    }
    this.tail.rotation.x = Math.sin(this.phase * 0.5) * 0.08
    if (this.feather.opacity !== opacity) { for (const m of [this.feather, this.horn, this.eye]) { m.transparent = opacity < 0.999; m.opacity = opacity } }
  }
}
