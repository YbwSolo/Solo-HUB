import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Mover } from '../movement/mover'
import { assetUrl } from './asset'
import type { Tattoo } from './tattoos'

type Cuts = { fps?: number; clips?: Record<string, [number, number]>; materials?: Record<string, Partial<THREE.MeshStandardMaterial>> }

/**
 * Your arms (and whatever they hold), drawn over the world with their own camera so they never clip into a
 * wall. The model is `fps/arms.glb` with its clips by name: `draw` plays when you spawn and every time you come
 * through to a new place, then `idle` loops; a click plays `attack` (or `attack2`, taking turns); F plays
 * `inspect`. A model whose moves are one long timeline comes with `fps/arms.json`, which cuts it into those clips
 * ({ "fps": 24, "clips": { "draw": [from, to], ... } }, in frames) and can set how its materials look
 * ({ "materials": { "<name>": { "roughness": 0.7 } } }). If there is no model the game runs without arms.
 *
 * The model's own space is a viewmodel's: the eye at the origin, up +y, looking along +z with the right hand at
 * -x (as Blender's glTF export leaves a Source-style viewmodel). It is turned round to look down -z like the camera.
 */
export class Viewmodel {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.01, 20)
  private root = new THREE.Group()
  private sway = new THREE.Group()
  private mixer: THREE.AnimationMixer | null = null
  private clips = new Map<string, THREE.AnimationClip>()
  private phase = 0
  private lag = new THREE.Vector2()
  private lastYaw = 0
  private lastPitch = 0
  private low = 0
  private roll = 0
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.6)
  readonly key = new THREE.DirectionalLight(0xffffff, 2.2)
  loaded = false
  /** Shown or hidden (the player's choice). */
  set shown(on: boolean) { this.root.visible = on }

  private busy = false
  private swing = 0
  /** Seconds until the next trick while sprinting. */
  private nextTrick = 4
  /** Where the arms sit in front of the eye: a little forward so they take less of the screen. */
  readonly offset = new THREE.Vector3(0.015, -0.012, -0.11)

  constructor(url: string) {
    this.scene.add(this.camera)
    this.camera.add(this.sway)
    this.sway.add(this.root)
    this.scene.add(this.hemi)
    this.key.position.set(0.6, 1, 0.4)
    this.camera.add(this.key)
    this.root.rotation.y = Math.PI
    assetUrl(url).then(where => new GLTFLoader().load(where, gltf => {
      this.root.add(gltf.scene)
      gltf.scene.traverse(o => {
        const mesh = o as THREE.SkinnedMesh
        if (mesh.isMesh) { mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false }
      })
      this.mixer = new THREE.AnimationMixer(gltf.scene)
      for (const clip of gltf.animations) this.clips.set(clip.name, clip)
      this.mixer.addEventListener('finished', () => { this.busy = false; this.loop('idle') })
      fetch(url.replace(/\.glb$/, '.json')).then(r => r.ok ? r.json() : null).catch(() => null).then((cuts: Cuts | null) => {
        if (cuts?.clips) {
          const whole = gltf.animations[0]
          for (const [name, [from, to]] of Object.entries(cuts.clips)) this.clips.set(name, THREE.AnimationUtils.subclip(whole, name, from, to, cuts.fps ?? 24))
        }
        if (cuts?.materials) gltf.scene.traverse(o => {
          const mats = (o as THREE.Mesh).material
          for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) Object.assign(m, cuts.materials![m.name] ?? {})
        })
        this.adopt(gltf.scene)
        this.loaded = true
        this.draw()
      })
    }, undefined, () => { /* no arms: fine */ }))
  }

  /** Play a clip once; after it, the idle loop (or its last pose, if there is no idle). */
  play(name: string, fade = 0.08) {
    const clip = this.clips.get(name)
    if (!this.mixer || !clip) return false
    const action = this.mixer.clipAction(clip)
    action.reset(); action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true
    this.crossTo(action, fade)
    this.busy = true
    return true
  }

  private loop(name: string) {
    const clip = this.clips.get(name)
    if (!this.mixer || !clip) return
    const action = this.mixer.clipAction(clip)
    action.reset(); action.setLoop(THREE.LoopRepeat, Infinity)
    this.crossTo(action, 0.2)
  }

  private current: THREE.AnimationAction | null = null
  private crossTo(action: THREE.AnimationAction, fade: number) {
    action.enabled = true; action.setEffectiveWeight(1); action.play()
    if (this.current && this.current !== action && fade > 0) this.current.crossFadeTo(action, fade, false)
    else if (this.current && this.current !== action) this.current.stop()
    this.current = action
  }

  draw() { this.play('draw', 0) }
  /** A slash: the two attacks take turns. Not over another move. */
  attack() { if (this.busy) return; this.play(this.swing++ % 2 === 0 || !this.clips.has('attack2') ? 'attack' : 'attack2') }
  inspect() { if (!this.busy) this.play('inspect', 0.2) }
  /** One of the tricks (`trick1`, `trick2`, …), at random. */
  trick() {
    const tricks = [...this.clips.keys()].filter(k => k.startsWith('trick'))
    if (!this.busy && tricks.length) this.play(tricks[Math.floor(Math.random() * tricks.length)], 0.25)
  }

  /** For the checks: hold clip `name` at `t` seconds. */
  seek(name: string, t: number) {
    const clip = this.clips.get(name)
    if (!this.mixer || !clip) return
    this.mixer.stopAllAction()
    const action = this.mixer.clipAction(clip)
    action.reset(); action.play(); action.paused = true; action.time = t
    this.mixer.update(0)
  }
  get clipNames() { return [...this.clips.keys()] }

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix() }

  private knife: THREE.MeshStandardMaterial | null = null
  private skin: THREE.MeshStandardMaterial | null = null
  private knifeOwn: HTMLCanvasElement | null = null
  private wantCamo: { url: string; full: boolean } | null = null
  private wantSkin = 0xffffff

  /** The arms' skin: their own colour times this. */
  setSkin(tint: number) { this.wantSkin = tint; this.skin?.color.setHex(tint) }

  /**
   * Dress the knife in a camo (a tiling picture), or `null` for its own paint. The camo goes where the knife is
   * painted (its red handles), keeping the paint's own light and shade; `full` puts it on the steel as well.
   */
  setCamo(url: string | null, full = false) {
    this.wantCamo = url ? { url, full } : null
    const mat = this.knife, own = this.knifeOwn
    if (!mat || !own) return
    const put = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c)
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8
      mat.map?.dispose(); mat.map = t; mat.needsUpdate = true
    }
    if (!url) { put(own); return }
    const img = new Image()
    img.onload = () => {
      if (this.wantCamo?.url !== url) return
      const W = own.width, H = own.height
      const out = document.createElement('canvas'); out.width = W; out.height = H
      const g = out.getContext('2d')!
      // The camo, tiled a little under half the sheet across.
      const tile = document.createElement('canvas'); tile.width = tile.height = Math.round(W * 0.42)
      tile.getContext('2d')!.drawImage(img, 0, 0, tile.width, tile.height)
      g.fillStyle = g.createPattern(tile, 'repeat')!; g.fillRect(0, 0, W, H)
      const camo = g.getImageData(0, 0, W, H), base = own.getContext('2d')!.getImageData(0, 0, W, H)
      const c = camo.data, b = base.data
      for (let i = 0; i < b.length; i += 4) {
        const r = b[i], gr = b[i + 1], bl = b[i + 2]
        // Paint: clearly red. Steel (for a full wrap): light grey. Everything else (the dark backing, pins) stays.
        const paint = Math.max(0, Math.min(1, (r - Math.max(gr, bl) * 1.35 - 20) / 50))
        const steel = full ? Math.max(0, Math.min(1, (Math.min(r, gr, bl) - 110) / 50)) * (1 - paint) : 0
        const k = paint + steel, shade = paint > 0 ? 0.45 + r / 255 * 0.75 : 0.35 + r / 255 * 0.8
        c[i] = b[i] + (Math.min(255, c[i] * shade) - b[i]) * k
        c[i + 1] = b[i + 1] + (Math.min(255, c[i + 1] * shade) - b[i + 1]) * k
        c[i + 2] = b[i + 2] + (Math.min(255, c[i + 2] * shade) - b[i + 2]) * k
        c[i + 3] = 255
      }
      g.putImageData(camo, 0, 0)
      put(out)
    }
    img.src = url
  }

  private arms: THREE.SkinnedMesh | null = null
  private skinOwn: HTMLCanvasElement | null = null
  private sleeve: { u: Float32Array; v: Float32Array; size: number } | null = null
  private wantTattoo: Tattoo | null = null

  /**
   * For every texel of the arms' skin: where on a forearm it is. `u`: how far round the arm (0 to 1), `v`: how
   * far down it (0 at the elbow, 1 at the wrist, on to the back of the hand); -1 where the texel is not on an arm.
   * Worked out once from the mesh: each triangle is drawn into the texture's space carrying its place on the arm.
   */
  private bakeSleeve() {
    const mesh = this.arms!, size = 1024
    const u = new Float32Array(size * size).fill(-1), v = new Float32Array(size * size).fill(-1)
    const pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv'), skinIndex = mesh.geometry.getAttribute('skinIndex'), index = mesh.geometry.getIndex()
    const bones = mesh.skeleton.bones, inverses = mesh.skeleton.boneInverses
    const at = (name: string) => { const i = bones.findIndex(b => b.name === name); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(inverses[i].clone().invert()) }
    const sides = (['Left', 'Right'] as const).map(side => {
      const elbow = at(`mixamorig${side}ForeArm`), wrist = at(`mixamorig${side}Hand`)
      if (!elbow || !wrist) return null
      const axis = wrist.clone().sub(elbow), len = axis.length()
      axis.divideScalar(len)
      const n = new THREE.Vector3(0, 1, 0).cross(axis)
      if (n.lengthSq() < 1e-4) n.set(1, 0, 0).cross(axis)
      n.normalize()
      return { side, elbow, axis, len, n, b: axis.clone().cross(n) }
    })
    if (!sides[0] || !sides[1]) return null
    const p = new THREE.Vector3(), q = new THREE.Vector3()
    const where = (i: number) => {
      const bone = bones[skinIndex.getX(i)]?.name ?? ''
      const s = bone.includes('Right') ? sides[1]! : sides[0]!
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix)
      q.copy(p).sub(s.elbow)
      const along = q.dot(s.axis)
      q.addScaledVector(s.axis, -along)
      return { u: Math.atan2(q.dot(s.b), q.dot(s.n)) / (Math.PI * 2) + 0.5, v: along / s.len, right: s.side === 'Right' }
    }
    const count = index ? index.count : pos.count
    for (let t = 0; t < count; t += 3) {
      const ia = index ? index.getX(t) : t, ib = index ? index.getX(t + 1) : t + 1, ic = index ? index.getX(t + 2) : t + 2
      const A = where(ia), B = where(ib), C = where(ic)
      if (Math.max(A.v, B.v, C.v) < -0.35 || Math.min(A.v, B.v, C.v) > 1.6) continue
      // Unwrap a triangle that straddles the seam round the back of the arm.
      const top = Math.max(A.u, B.u, C.u)
      for (const w of [A, B, C]) if (top - w.u > 0.5) w.u += 1
      const ax = uv.getX(ia) * size, ay = uv.getY(ia) * size, bx = uv.getX(ib) * size, by = uv.getY(ib) * size, cx = uv.getX(ic) * size, cy = uv.getY(ic) * size
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (Math.abs(area) < 1e-6) continue
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)) - 1), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)) + 1)
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)) + 1)
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5
        const wa = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, wb = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, wc = 1 - wa - wb
        // A texel just outside the triangle still takes its value (a one-texel skirt hides the seams).
        if (wa < -0.35 || wb < -0.35 || wc < -0.35) continue
        const inside = wa >= 0 && wb >= 0 && wc >= 0, k = y * size + x
        if (!inside && u[k] >= 0) continue
        let uu = (wa * A.u + wb * B.u + wc * C.u) % 1
        if (uu < 0) uu += 1
        // The right arm's sheet is mirrored, so a design reads the same way on both.
        u[k] = A.right ? 1 - uu : uu
        v[k] = wa * A.v + wb * B.v + wc * C.v
      }
    }
    return { u, v, size }
  }

  /** Ink the arms with a sleeve, or `null` for bare skin. */
  setTattoo(tattoo: Tattoo | null) {
    this.wantTattoo = tattoo
    const mat = this.skin, own = this.skinOwn
    if (!mat || !own || !this.arms) return
    const put = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c)
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8
      mat.map?.dispose(); mat.map = t; mat.needsUpdate = true
    }
    if (!tattoo) { put(own); return }
    this.sleeve ??= this.bakeSleeve()
    const sleeve = this.sleeve
    if (!sleeve) { put(own); return }
    // The design, drawn on its sheet: 512 round the arm by 1024 down it.
    const SW = 512, SH = 1024, sheet = document.createElement('canvas')
    sheet.width = SW; sheet.height = SH
    const sg = sheet.getContext('2d', { willReadFrequently: true })!
    tattoo.draw(sg, SW, SH)
    const inkData = sg.getImageData(0, 0, SW, SH).data
    const W = own.width, H = own.height, out = document.createElement('canvas')
    out.width = W; out.height = H
    const g = out.getContext('2d')!
    g.drawImage(own, 0, 0)
    const img = g.getImageData(0, 0, W, H), d = img.data, scale = sleeve.size / W
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      // The glTF's texture has its first row at the top; the mesh's v runs the same way (flipY is off).
      const k = Math.min(sleeve.size - 1, Math.floor(y * scale)) * sleeve.size + Math.min(sleeve.size - 1, Math.floor(x * scale))
      const su = sleeve.u[k], sv = sleeve.v[k]
      if (su < 0 || sv < 0.25 || sv > 1.5) continue
      // The sheet's forearm (its top two thirds) goes on the part of the forearm you can see: the wrist end.
      const down = sv < 1 ? (sv - 0.25) / 0.75 * 0.66 : 0.66 + (sv - 1) / 0.5 * 0.34
      const tx = Math.min(SW - 1, Math.floor(su * SW)), ty = Math.min(SH - 1, Math.floor(down * SH))
      const a = inkData[(ty * SW + tx) * 4 + 3] / 255
      if (a < 0.02) continue
      // Ink under skin: dark blue-black, never quite opaque, a little of the skin's own shade showing through.
      const i = (y * W + x) * 4, keep = 1 - a * 0.86
      d[i] = d[i] * keep + 22 * a * 0.86; d[i + 1] = d[i + 1] * keep + 30 * a * 0.86; d[i + 2] = d[i + 2] * keep + 38 * a * 0.86
    }
    g.putImageData(img, 0, 0)
    put(out)
  }

  /** Find the knife's and the arms' materials once the model is in, and keep the knife's own paint. */
  private adopt(root: THREE.Object3D) {
    root.traverse(o => {
      const mats = (o as THREE.Mesh).material
      for (const m of (Array.isArray(mats) ? mats : mats ? [mats] : []) as THREE.MeshStandardMaterial[]) {
        if (m.name === 'Balisong_Tex' && m.map && !this.knife) {
          this.knife = m
          const img = m.map.image as CanvasImageSource & { width: number; height: number }
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0)
          this.knifeOwn = c
        }
        if (m.name === 'Textura' && m.map && !this.skin) {
          this.skin = m
          if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.arms = o as THREE.SkinnedMesh
          const img = m.map.image as CanvasImageSource & { width: number; height: number }
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0)
          this.skinOwn = c
        }
      }
    })
    if (this.wantTattoo) this.setTattoo(this.wantTattoo)
    this.skin?.color.setHex(this.wantSkin)
    if (this.wantCamo) this.setCamo(this.wantCamo.url, this.wantCamo.full)
  }

  /** A wider view sets the arms further off, as other games do: their own field of view follows yours. */
  followFov(fov: number) {
    const want = THREE.MathUtils.clamp(58 + (fov - 92) * 0.6, 44, 74)
    if (Math.abs(this.camera.fov - want) > 0.01) { this.camera.fov = want; this.camera.updateProjectionMatrix() }
  }

  /** Sway with looking, bob with running, dip in a slide, lean on a wall. */
  update(dt: number, mover: Mover, yaw: number, pitch: number, environment: THREE.Texture | null) {
    this.scene.environment = environment
    if (!this.loaded) return
    this.mixer!.update(dt)
    const dyaw = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)), dpitch = pitch - this.lastPitch
    this.lastYaw = yaw; this.lastPitch = pitch
    const k = Math.min(1, dt * 10)
    this.lag.x += (Math.max(-0.06, Math.min(0.06, dyaw * 0.5)) - this.lag.x) * k
    this.lag.y += (Math.max(-0.05, Math.min(0.05, dpitch * 0.5)) - this.lag.y) * k
    const ground = mover.state === 'ground', speed = ground ? Math.min(mover.speed, 14) : 0
    // Sprinting: now and then a flip of the knife.
    if (ground && mover.speed > 8.5) { this.nextTrick -= dt; if (this.nextTrick <= 0) { this.trick(); this.nextTrick = 5 + Math.random() * 9 } }
    this.phase += dt * (4 + speed * 0.75)
    const bob = speed / 14
    const lowTarget = mover.state === 'slide' ? 0.05 : mover.state === 'mantle' ? 0.08 : 0
    this.low += (lowTarget - this.low) * k
    const rollTarget = mover.state === 'wallrun' ? -0.18 * Math.sign(mover.wallSide || 1) : 0
    this.roll += (rollTarget - this.roll) * k
    this.sway.position.set(this.offset.x + this.lag.x * 0.4 + Math.sin(this.phase) * 0.012 * bob, this.offset.y - this.lag.y * 0.4 - Math.abs(Math.cos(this.phase)) * 0.014 * bob - this.low, this.offset.z)
    this.sway.rotation.set(this.lag.y * 0.8, this.lag.x * 0.8, this.roll)
  }
}
