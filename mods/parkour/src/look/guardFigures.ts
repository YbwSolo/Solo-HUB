import * as THREE from 'three'
import type { Guard } from '../game/guards'

/**
 * The guards as you see them: figures in dark kit built of simple solids (a helmet with a lit visor, a vest,
 * pads, a baton), standing easy until you come near, then turning to face you with the baton up; an arm out
 * when they shove; thrown onto their backs when taken out.
 */
const kit = new THREE.MeshStandardMaterial({ color: 0x242831, roughness: 0.62, metalness: 0.15 })
const plate = new THREE.MeshStandardMaterial({ color: 0x4a5160, roughness: 0.5, metalness: 0.3 })
const cloth = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.9 })
const stick = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.4 })
const limb = (r: number, len: number) => new THREE.CapsuleGeometry(r, len - r * 2, 4, 10).translate(0, -len / 2, 0)
const GEO = {
  thigh: limb(0.1, 0.5), shin: limb(0.085, 0.48), boot: new THREE.BoxGeometry(0.17, 0.12, 0.3), upper: limb(0.075, 0.34), fore: limb(0.065, 0.33),
  torso: new THREE.BoxGeometry(0.46, 0.6, 0.27), vest: new THREE.BoxGeometry(0.42, 0.42, 0.07), pelvis: new THREE.BoxGeometry(0.42, 0.2, 0.25), pad: new THREE.SphereGeometry(0.125, 12, 8),
  head: new THREE.SphereGeometry(0.115, 14, 10), helmet: new THREE.SphereGeometry(0.155, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), visor: new THREE.BoxGeometry(0.23, 0.075, 0.05),
  pack: new THREE.BoxGeometry(0.3, 0.36, 0.12), knee: new THREE.SphereGeometry(0.095, 10, 8), baton: new THREE.CylinderGeometry(0.022, 0.026, 0.62, 8).translate(0, 0.2, 0), tip: new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8).translate(0, 0.5, 0),
}

type Figure = {
  root: THREE.Group; body: THREE.Group; chest: THREE.Group; head: THREE.Group
  armL: THREE.Group; armR: THREE.Group; foreL: THREE.Group; foreR: THREE.Group; legL: THREE.Group; legR: THREE.Group; shinL: THREE.Group; shinR: THREE.Group
  face: number; alert: number
}

export class GuardFigures {
  readonly group = new THREE.Group()
  private figures: Figure[] = []
  private glow: THREE.MeshStandardMaterial

  constructor(colour = 0xff5a2a) {
    this.glow = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: colour, emissiveIntensity: 3.2, roughness: 0.3 })
  }

  private build(): Figure {
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, into?: THREE.Object3D) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; into?.add(m); return m }
    const joint = (x: number, y: number, z: number, into: THREE.Object3D) => { const g = new THREE.Group(); g.position.set(x, y, z); into.add(g); return g }
    const root = new THREE.Group(), body = joint(0, 0, 0, root)
    part(GEO.pelvis, cloth, 0, 0.94, 0, body)
    const chest = joint(0, 1.04, 0, body)
    part(GEO.torso, kit, 0, 0.3, 0, chest); part(GEO.vest, plate, 0, 0.33, 0.13, chest); part(GEO.pack, plate, 0, 0.34, -0.19, chest)
    for (const s of [-1, 1]) { const p = part(GEO.pad, plate, s * 0.27, 0.56, 0, chest); p.scale.set(1, 0.7, 1.1) }
    const head = joint(0, 0.66, 0, chest)
    part(GEO.head, cloth, 0, 0.1, 0, head)
    const helmet = part(GEO.helmet, kit, 0, 0.1, -0.01, head); helmet.scale.set(1, 1.05, 1.12)
    part(GEO.visor, this.glow, 0, 0.1, 0.125, head)
    const arm = (s: number) => {
      const up = joint(s * 0.29, 0.52, 0, chest); part(GEO.upper, kit, 0, 0, 0, up)
      const fore = joint(0, -0.34, 0, up); part(GEO.fore, cloth, 0, 0, 0, fore)
      return [up, fore] as const
    }
    const [armL, foreL] = arm(-1), [armR, foreR] = arm(1)
    // The baton in the right hand, along the forearm and on past the fist.
    const baton = joint(0, -0.33, 0.02, foreR); baton.rotation.x = -1.5
    part(GEO.baton, stick, 0, 0, 0, baton); part(GEO.tip, this.glow, 0, 0, 0, baton)
    const leg = (s: number) => {
      const thigh = joint(s * 0.12, 0.92, 0, body); part(GEO.thigh, cloth, 0, 0, 0, thigh)
      const shin = joint(0, -0.5, 0, thigh); part(GEO.shin, cloth, 0, 0, 0, shin); part(GEO.knee, plate, 0, -0.02, 0.05, shin); part(GEO.boot, kit, 0, -0.44, 0.06, shin)
      return [thigh, shin] as const
    }
    const [legL, shinL] = leg(-1), [legR, shinR] = leg(1)
    return { root, body, chest, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR, face: 0, alert: 0 }
  }

  /** As many figures as there are guards, standing at their posts. */
  set(guards: Guard[]) {
    while (this.figures.length < guards.length) { const f = this.build(); this.figures.push(f); this.group.add(f.root) }
    this.figures.forEach((f, i) => {
      f.root.visible = i < guards.length
      if (i < guards.length) { f.face = guards[i].yaw; f.alert = 0; f.root.position.copy(guards[i].at); f.root.rotation.set(0, f.face, 0) }
    })
  }

  /** Pose every figure for now: `clock` is the guards' clock, `you` where the runner is. */
  update(guards: Guard[], clock: number, dt: number, you: THREE.Vector3) {
    guards.forEach((g, i) => {
      const f = this.figures[i]
      if (!f) return
      const k = Math.min(1, dt * 7), ease = (o: THREE.Object3D, x: number, y = 0, z = 0) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k }
      if (g.state === 'down') {
        // Thrown back off his feet: over onto his back, sliding, arms and legs flung out, a bounce as he lands.
        const t = Math.max(0, clock - g.fell), fall = Math.min(1, t / 0.42), e = 1 - (1 - fall) * (1 - fall)
        f.root.rotation.y = Math.atan2(-g.thrown.x, -g.thrown.z)
        f.root.position.copy(g.at).addScaledVector(g.thrown, 2.6 * (1 - Math.exp(-t * 3.5)))
        f.body.rotation.x = -Math.PI / 2 * e
        f.body.position.y = 0.16 * e + Math.sin(Math.min(1, t / 0.3) * Math.PI) * 0.5 + (t > 0.42 && t < 0.7 ? Math.sin((t - 0.42) / 0.28 * Math.PI) * 0.08 : 0)
        f.chest.rotation.set(0.25 * e, 0, 0); f.head.rotation.set(-0.5 * e, 0.4 * e, 0)
        f.armL.rotation.set(-2.6 * e, 0, -0.9 * e); f.armR.rotation.set(-2.2 * e, 0, 1.1 * e); f.foreL.rotation.set(-0.5 * e, 0, 0); f.foreR.rotation.set(-0.8 * e, 0, 0)
        f.legL.rotation.set(-0.5 * e, 0, -0.25 * e); f.legR.rotation.set(-0.15 * e, 0, 0.3 * e); f.shinL.rotation.set(0.9 * e, 0, 0); f.shinR.rotation.set(0.3 * e, 0, 0)
        return
      }
      const dx = you.x - g.at.x, dz = you.z - g.at.z, near = Math.hypot(dx, dz)
      const seen = near < 22 && Math.abs(you.y - g.at.y) < 8
      f.alert += ((seen ? 1 : 0) - f.alert) * Math.min(1, dt * 5)
      // Turn to face you when you are near; back to his post when you are gone.
      const want = seen ? Math.atan2(dx, dz) : g.yaw
      f.face += Math.atan2(Math.sin(want - f.face), Math.cos(want - f.face)) * Math.min(1, dt * 6)
      f.root.rotation.y = f.face; f.root.position.copy(g.at)
      f.body.position.y = 0; f.body.rotation.x = 0
      const a = f.alert, breath = Math.sin(clock * 1.7 + i * 2.1), shove = Math.max(0, 1 - (clock - g.shoved) / 0.45)
      f.chest.rotation.set(0.04 + a * 0.16 + shove * 0.25, shove * -0.5, breath * 0.012)
      f.head.rotation.set(-a * 0.1, Math.sin(clock * 0.4 + i) * 0.5 * (1 - a), 0)
      // Easy: arms down, the baton tapping at his side. Alert: knees bent, left hand out, the baton back to swing.
      ease(f.armL, -0.1 - a * 1.0 - shove * 0.7, 0, -0.12 - a * 0.1); ease(f.foreL, -0.15 - a * 0.9 + shove * 0.8)
      ease(f.armR, -0.2 - a * 1.5 + (1 - a) * Math.max(0, breath) * 0.12, 0, 0.14 + a * 0.3); ease(f.foreR, -0.5 - a * 1.1)
      ease(f.legL, -0.05 - a * 0.42, 0, -0.05); ease(f.shinL, a * 0.55)
      ease(f.legR, 0.05 + a * 0.3, 0, 0.05); ease(f.shinR, a * 0.35)
      f.body.position.y = -a * 0.06
    })
  }
}
