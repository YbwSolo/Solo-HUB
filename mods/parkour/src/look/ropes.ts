/**
 * The hanging lines you swing on: each a rope from its hook with a lit grip at the end. At rest it hangs
 * straight; while you are on it its end is in your hands; let go and it swings back and settles.
 */
import * as THREE from 'three'

const UP = new THREE.Vector3(0, 1, 0), REST = 8.6
type Rope = { pivot: THREE.Vector3; end: THREE.Vector3; vel: THREE.Vector3; line: THREE.Mesh; grip: THREE.Mesh }

export class Ropes {
  readonly group = new THREE.Group()
  private ropes: Rope[] = []
  private cord = new THREE.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.7, metalness: 0.2 })
  private lit: THREE.MeshBasicMaterial
  private lineShape = new THREE.CylinderGeometry(0.035, 0.035, 1, 6)
  private gripShape = new THREE.TorusGeometry(0.2, 0.045, 8, 20)
  private dir = new THREE.Vector3()

  constructor(colour = new THREE.Color(4, 2.6, 0.5)) { this.lit = new THREE.MeshBasicMaterial({ color: colour }) }

  /** The lines of the place you are in. */
  set(hooks: { at: THREE.Vector3 }[]) {
    this.group.clear()
    this.ropes = hooks.map(h => {
      const line = new THREE.Mesh(this.lineShape, this.cord), grip = new THREE.Mesh(this.gripShape, this.lit)
      line.castShadow = true
      this.group.add(line, grip)
      return { pivot: h.at.clone(), end: h.at.clone().setY(h.at.y - REST), vel: new THREE.Vector3(), line, grip }
    })
    this.update(0, null, UP)
  }

  /** `held`: the hook of the line you are swinging on (if any); `hands`: where your hands are. */
  update(dt: number, held: THREE.Vector3 | null, hands: THREE.Vector3) {
    for (const r of this.ropes) {
      if (held && held.distanceToSquared(r.pivot) < 0.01) { r.vel.copy(hands).sub(r.end).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 30); r.end.copy(hands) }
      else if (dt > 0) {
        // Let go: it falls back under its hook and sways itself still.
        const rest = this.dir.copy(r.pivot).setY(r.pivot.y - REST)
        r.vel.addScaledVector(rest.sub(r.end), 7 * dt).multiplyScalar(Math.max(0, 1 - 1.1 * dt))
        r.end.addScaledVector(r.vel, dt)
      }
      const len = r.pivot.distanceTo(r.end)
      this.dir.copy(r.end).sub(r.pivot).divideScalar(len || 1)
      r.line.position.copy(r.pivot).addScaledVector(this.dir, len / 2)
      r.line.scale.set(1, len, 1)
      r.line.quaternion.setFromUnitVectors(UP, this.dir)
      r.grip.position.copy(r.end)
      // (While you hold it your hands are the grip: the lit ring would be right in front of your eyes.)
      r.grip.visible = !(held && held.distanceToSquared(r.pivot) < 0.01)
      r.grip.quaternion.setFromUnitVectors(UP, this.dir)
    }
  }
}
