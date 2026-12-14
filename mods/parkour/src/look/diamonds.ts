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
 *
 * And however many there are in a place, they are four things to draw, not three each: the clear stones are one
 * mesh drawn many times over, the rose stones another, and every glow and sparkle is a point in one cloud. A
 * diamond is only a place and a few numbers (`Gem`); each time the game moves them on (`animate`, after
 * `update`) they are set out again for the next picture.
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
const at = new THREE.Vector3(), place = new THREE.Vector3(), scale = new THREE.Vector3(), turned = new THREE.Quaternion(), tilt = new THREE.Euler(), matrix = new THREE.Matrix4(), buffer = new THREE.Vector2()

/** A diamond: where it is (`root`, which the game puts in its scene or a section's group; nothing of it is drawn there), and how far round it has turned. */
export type Gem = { root: THREE.Group; rare: boolean; phase: number; turn: number; bonus?: boolean }

// The glows and sparkles: points that are as big on the screen as a square that many metres across would be
// there, each with its own colour and its own turn.
const GLOW_VERTEX = /* glsl */ `
attribute float aSize; attribute vec4 aLook; attribute float aSpin;
uniform float uHalf;
varying vec4 vLook; varying vec2 vSpin;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uHalf * projectionMatrix[1][1] / max(0.05, -mv.z);
  vLook = aLook; vSpin = vec2(cos(aSpin), sin(aSpin));
}`
const GLOW_FRAGMENT = /* glsl */ `
uniform sampler2D map;
varying vec4 vLook; varying vec2 vSpin;
void main() {
  vec2 p = gl_PointCoord - 0.5, uv = vec2(p.x * vSpin.x - p.y * vSpin.y, p.x * vSpin.y + p.y * vSpin.x) + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  vec4 t = texture2D(map, uv);
  gl_FragColor = vec4(vLook.rgb * t.rgb, vLook.a * t.a);
}`
const HALO = new THREE.Color(0x8fdcff), ROSE_HALO = new THREE.Color(0xff9cc4)

export class Diamonds {
  private shape = brilliant()
  private clear = new THREE.MeshPhysicalMaterial({
    color: 0xcfeeff, metalness: 0.9, roughness: 0.03, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [180, 620],
    specularIntensity: 1, envMapIntensity: 3.4, emissive: 0x2f8fb4, emissiveIntensity: 0.95, flatShading: true,
  })
  private rose = this.clear.clone()
  // The stones (clear, rose), each one mesh drawn as many times as there are of them; and the cloud of glows.
  private room = 128
  private stones: [THREE.InstancedMesh, THREE.InstancedMesh]
  private counts: [number, number] = [0, 0]
  private glows: THREE.Points
  private glowAt!: THREE.BufferAttribute
  private glowSize!: THREE.BufferAttribute
  private glowLook!: THREE.BufferAttribute
  private glowSpin!: THREE.BufferAttribute
  private glowCount = 0
  // The shards: made once, shown when a diamond is taken and put away again (they shrink to nothing as they go).
  private shards: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; whole: number }[] = []
  private next = 0
  private shardShape = new THREE.OctahedronGeometry(0.07, 0)
  private shardLook = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 3.2, 3.6), transparent: true })
  private roseShardLook = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.6, 2.4), transparent: true })
  /** Seconds still to go in which one shard of each look is drawn (too small to see), so their shader is made at the start of a run and not at the first diamond. */
  private prime = 0.5

  constructor(private scene: THREE.Scene) {
    this.rose.color.set(0xffd0e4); this.rose.emissive.set(0xc0406e)
    this.stones = [this.stonesOf(this.clear), this.stonesOf(this.rose)]
    const glow = new THREE.ShaderMaterial({ vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT, uniforms: { map: { value: sparkleTexture() }, uHalf: { value: 360 } }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })
    this.glows = new THREE.Points(new THREE.BufferGeometry(), glow)
    this.glows.frustumCulled = false
    // (As big as the picture being drawn is tall, whichever picture that is.)
    this.glows.onBeforeRender = renderer => { const target = renderer.getRenderTarget(); glow.uniforms.uHalf.value = (target ? target.height : renderer.getDrawingBufferSize(buffer).y) / 2 }
    this.cloud()
    scene.add(this.glows)
    for (let i = 0; i < SHARDS; i++) {
      const mesh = new THREE.Mesh(this.shardShape, this.shardLook)
      mesh.visible = false; mesh.frustumCulled = false
      scene.add(mesh)
      this.shards.push({ mesh, vel: new THREE.Vector3(), life: 0, whole: 1 })
    }
  }
  private stonesOf(material: THREE.Material) {
    const m = new THREE.InstancedMesh(this.shape, material, this.room)
    m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.scene.add(m)
    return m
  }
  /** The cloud's points: two a diamond (its glow, its sparkle), room for `room` diamonds. */
  private cloud() {
    const g = this.glows.geometry, n = this.room * 2
    g.dispose()
    const attribute = (name: string, width: number) => { const a = new THREE.BufferAttribute(new Float32Array(n * width), width); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a }
    this.glowAt = attribute('position', 3); this.glowSize = attribute('aSize', 1); this.glowLook = attribute('aLook', 4); this.glowSpin = attribute('aSpin', 1)
    g.setDrawRange(0, 0)
  }
  /** More diamonds than there was room for: twice the room. */
  private grow() {
    this.room *= 2
    for (const k of [0, 1] as const) { const old = this.stones[k]; this.scene.remove(old); old.dispose(); this.stones[k] = this.stonesOf(k ? this.rose : this.clear) }
    this.counts = [0, 0]; this.glowCount = 0
    this.cloud()
  }

  make(at: THREE.Vector3, rare: boolean): Gem {
    const root = new THREE.Group()
    root.position.copy(at)
    return { root, rare, phase: Math.random() * 10, turn: 0 }
  }

  /** Turn, bob and twinkle; and set it out to be drawn. (Every diamond there is, each time the game moves on, after `update`.) */
  animate(gem: Gem, clock: number, dt: number) {
    gem.turn += dt * 1.4
    if (!gem.root.visible) return
    const k = gem.rare ? 1 : 0, stones = this.stones[k]
    if (this.counts[k] >= this.room || this.glowCount + 2 > this.room * 2) { this.grow(); return }
    gem.root.getWorldPosition(at)
    // The stone: turning, a little tipped, bobbing.
    const s = gem.rare ? 0.48 : 0.4
    matrix.compose(place.set(at.x, at.y + Math.sin(clock * 2 + gem.phase) * 0.09, at.z), turned.setFromEuler(tilt.set(0, gem.turn, 0.12)), scale.set(s, s, s))
    stones.setMatrixAt(this.counts[k]++, matrix)
    // A soft glow round it, so it reads from a distance against any sky; and a sparkle: a quick flash every
    // couple of seconds, at its own time.
    const t = (clock * 0.55 + gem.phase) % 1, flash = t < 0.12 ? Math.sin((t / 0.12) * Math.PI) : 0, halo = gem.rare ? ROSE_HALO : HALO
    let i = this.glowCount++
    this.glowAt.setXYZ(i, at.x, at.y, at.z); this.glowSize.setX(i, 1.5); this.glowLook.setXYZW(i, halo.r, halo.g, halo.b, 0.45); this.glowSpin.setX(i, 0)
    i = this.glowCount++
    this.glowAt.setXYZ(i, at.x + 0.1, at.y + 0.14, at.z + 0.12); this.glowSize.setX(i, 0.3 + flash * 1.4); this.glowLook.setXYZW(i, 1, 1, 1, 1); this.glowSpin.setX(i, clock)
    this.set()
  }
  /** What has been set out so far is what is drawn. */
  private set() {
    for (const k of [0, 1] as const) { const m = this.stones[k]; m.count = this.counts[k]; m.instanceMatrix.needsUpdate = true }
    this.glows.geometry.setDrawRange(0, this.glowCount)
    this.glowAt.needsUpdate = this.glowSize.needsUpdate = this.glowLook.needsUpdate = this.glowSpin.needsUpdate = true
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

  /** The game moves on: the diamonds are set out afresh (by `animate`, one at a time, after this), the shards fly. */
  update(dt: number) {
    this.counts[0] = this.counts[1] = 0; this.glowCount = 0
    this.set()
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
