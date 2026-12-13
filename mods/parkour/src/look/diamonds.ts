import * as THREE from 'three'

/**
 * The diamonds you collect: a brilliant cut (a flat table, a crown of facets, the girdle, a pavilion down to a
 * point), clear and fiery: they bend the city behind them, split the light into colours and catch the sky. Each
 * turns slowly and bobs; a sparkle flashes on it now and then; taken, it bursts into shards. One in five is a
 * rose diamond, worth more.
 */

function brilliant(): THREE.BufferGeometry {
  const sides = 16, table = 0.56, girdle = 1, top = 0.34, waist = 0.1, culet = -0.86
  const p: number[] = []
  const ring = (r: number, y: number, k: number, offset = 0) => {
    const a = (k / sides + offset) * Math.PI * 2
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  const tri = (a: number[], b: number[], c: number[]) => p.push(...a, ...b, ...c)
  for (let k = 0; k < sides; k++) {
    const t0 = ring(table, top, k, 0.5 / sides), t1 = ring(table, top, k + 1, 0.5 / sides)
    const g0 = ring(girdle, waist, k), g1 = ring(girdle, waist, k + 1)
    const gm = ring(girdle * 0.98, waist + 0.02, k + 0.5)
    const l0 = ring(girdle, waist - 0.06, k), l1 = ring(girdle, waist - 0.06, k + 1)
    // The table, the crown's star and kite facets, the girdle band, the pavilion's long facets to the culet.
    tri([0, top, 0], t1, t0)
    tri(t0, t1, gm); tri(t0, gm, g0); tri(t1, g1, gm)
    tri(g0, g1, l1); tri(g0, l1, l0)
    tri(l0, l1, [0, culet, 0])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.computeVertexNormals()
  return g
}

function sparkleTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')!
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.12, 'rgba(220,245,255,0.7)'); glow.addColorStop(0.4, 'rgba(160,220,255,0.12)'); glow.addColorStop(1, 'rgba(160,220,255,0)')
  g.fillStyle = glow; g.fillRect(0, 0, 128, 128)
  // A four-pointed star of light.
  g.fillStyle = 'rgba(255,255,255,0.95)'
  for (const [w, h] of [[3, 60], [60, 3]]) { g.beginPath(); g.ellipse(64, 64, w, h, 0, 0, Math.PI * 2); g.fill() }
  return new THREE.CanvasTexture(c)
}

export type Gem = { root: THREE.Group; rare: boolean; phase: number; bonus?: boolean }

export class Diamonds {
  private shape = brilliant()
  private clear = new THREE.MeshPhysicalMaterial({
    color: 0xd8f4ff, metalness: 0.1, roughness: 0, transmission: 0.82, thickness: 0.8, ior: 2.4, dispersion: 5,
    attenuationColor: new THREE.Color(0x7fd8ff), attenuationDistance: 0.6,
    iridescence: 0.5, iridescenceIOR: 1.7, specularIntensity: 1, envMapIntensity: 3.2, emissive: 0x2f8fb4, emissiveIntensity: 0.9,
  })
  private rose = this.clear.clone()
  private sparkle = new THREE.SpriteMaterial({ map: sparkleTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: 0xffffff })
  /** A soft glow round each one, so it reads from a distance against any sky. */
  private halo = new THREE.SpriteMaterial({ map: sparkleTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.45 })
  private roseHalo = this.halo.clone()
  private shards: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = []
  private shardShape = new THREE.OctahedronGeometry(0.07, 0)
  private shardLook = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 3.2, 3.6), transparent: true })
  private roseShardLook = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.6, 2.4), transparent: true })

  constructor(private scene: THREE.Scene) {
    this.rose.color.set(0xffd0e4); this.rose.emissive.set(0xc0406e); this.rose.attenuationColor.set(0xff7fb0)
    this.halo.color.set(0x8fdcff); this.roseHalo.color.set(0xff9cc4)
  }

  make(at: THREE.Vector3, rare: boolean): Gem {
    const root = new THREE.Group()
    const gem = new THREE.Mesh(this.shape, rare ? this.rose : this.clear)
    gem.scale.setScalar(rare ? 0.48 : 0.4)
    gem.rotation.z = 0.12
    const glint = new THREE.Sprite(this.sparkle); glint.scale.setScalar(0); glint.position.set(0.1, 0.14, 0.12)
    const glow = new THREE.Sprite(rare ? this.roseHalo : this.halo); glow.scale.setScalar(1.5)
    root.add(gem, glint, glow)
    root.position.copy(at)
    return { root, rare, phase: Math.random() * 10 }
  }

  /** Turn, bob and twinkle. */
  animate(gem: Gem, clock: number, dt: number) {
    const [mesh, glint] = gem.root.children as [THREE.Mesh, THREE.Sprite]
    mesh.rotation.y += dt * 1.4
    mesh.position.y = Math.sin(clock * 2 + gem.phase) * 0.09
    // A sparkle: a quick flash every couple of seconds, at its own time.
    const t = (clock * 0.55 + gem.phase) % 1
    const flash = t < 0.12 ? Math.sin((t / 0.12) * Math.PI) : 0
    glint.scale.setScalar(0.3 + flash * 1.4)
    glint.material.rotation = clock
  }

  /** Taken: shards fly out of it. */
  burst(gem: Gem) {
    const at = gem.root.getWorldPosition(new THREE.Vector3())
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(this.shardShape, (gem.rare ? this.roseShardLook : this.shardLook).clone())
      mesh.position.copy(at)
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize()
      this.shards.push({ mesh, vel: dir.multiplyScalar(3 + Math.random() * 3), life: 0.5 + Math.random() * 0.3 })
      this.scene.add(mesh)
    }
  }

  update(dt: number) {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]
      s.life -= dt
      s.vel.y -= 9 * dt
      s.mesh.position.addScaledVector(s.vel, dt)
      s.mesh.rotation.x += dt * 9; s.mesh.rotation.y += dt * 7
      ;(s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life * 2)
      if (s.life <= 0) { this.scene.remove(s.mesh); (s.mesh.material as THREE.Material).dispose(); this.shards.splice(i, 1) }
    }
  }
}
