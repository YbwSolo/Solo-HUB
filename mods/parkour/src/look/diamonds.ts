import * as THREE from 'three'

/**
 * The diamonds you collect: a brilliant cut (a flat table, a crown of facets, the girdle, a pavilion down to a
 * point), every facet a little mirror with a film of colour on it, lit from inside. Each turns slowly and bobs;
 * a sparkle flashes on it now and then; taken, it bursts into shards. One in five is a rose diamond, worth more.
 *
 * They do not let the world show through them (they did, up to 0.38.4): a see-through thing makes the renderer
 * draw the whole place a second time, every frame one is in sight, to have something to bend. That was a
 * quarter of all the triangles drawn. And taking one makes nothing new: the shards are a few dozen made once
 * and used again, with two looks between them (they were twelve new materials a diamond, and a stutter).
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

/** How many shards there are to go round (twelve a diamond, each gone in under a second). */
const SHARDS = 72
const at = new THREE.Vector3()

export type Gem = { root: THREE.Group; rare: boolean; phase: number; bonus?: boolean }

export class Diamonds {
  private shape = brilliant()
  private clear = new THREE.MeshPhysicalMaterial({
    color: 0xcfeeff, metalness: 0.9, roughness: 0.03, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [180, 620],
    specularIntensity: 1, envMapIntensity: 3.4, emissive: 0x2f8fb4, emissiveIntensity: 0.95, flatShading: true,
  })
  private rose = this.clear.clone()
  private sparkle = new THREE.SpriteMaterial({ map: sparkleTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: 0xffffff })
  /** A soft glow round each one, so it reads from a distance against any sky. */
  private halo = new THREE.SpriteMaterial({ map: sparkleTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.45 })
  private roseHalo = this.halo.clone()
  // The shards: made once, shown when a diamond is taken and put away again (they shrink to nothing as they go).
  private shards: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; whole: number }[] = []
  private next = 0
  private shardShape = new THREE.OctahedronGeometry(0.07, 0)
  private shardLook = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 3.2, 3.6), transparent: true })
  private roseShardLook = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.6, 2.4), transparent: true })
  /** Seconds still to go in which one shard of each look is drawn (too small to see), so their shader is made at the start of a run and not at the first diamond. */
  private prime = 0.5

  constructor(scene: THREE.Scene) {
    this.rose.color.set(0xffd0e4); this.rose.emissive.set(0xc0406e)
    this.halo.color.set(0x8fdcff); this.roseHalo.color.set(0xff9cc4)
    for (let i = 0; i < SHARDS; i++) {
      const mesh = new THREE.Mesh(this.shardShape, this.shardLook)
      mesh.visible = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = true
      scene.add(mesh)
      this.shards.push({ mesh, vel: new THREE.Vector3(), life: 0, whole: 1 })
    }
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
    gem.root.getWorldPosition(at)
    for (let i = 0; i < 12; i++) {
      const s = this.shards[this.next]; this.next = (this.next + 1) % SHARDS
      s.mesh.material = gem.rare ? this.roseShardLook : this.shardLook
      s.mesh.position.copy(at); s.mesh.scale.setScalar(1); s.mesh.visible = true
      s.vel.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(3 + Math.random() * 3)
      s.life = s.whole = 0.5 + Math.random() * 0.3
    }
  }

  update(dt: number) {
    for (const s of this.shards) {
      if (s.life <= 0) continue
      s.life -= dt
      if (s.life <= 0) { s.mesh.visible = false; continue }
      s.vel.y -= 9 * dt
      s.mesh.position.addScaledVector(s.vel, dt)
      s.mesh.rotation.x += dt * 9; s.mesh.rotation.y += dt * 7
      s.mesh.scale.setScalar(Math.min(1, s.life / s.whole * 2))
    }
    if (this.prime > 0) {
      this.prime -= dt
      const a = this.shards[SHARDS - 1], b = this.shards[SHARDS - 2]
      if (a.life <= 0 && b.life <= 0) { a.mesh.material = this.shardLook; b.mesh.material = this.roseShardLook; for (const s of [a, b]) { s.mesh.scale.setScalar(1e-4); s.mesh.visible = this.prime > 0 } }
    }
  }
}
