import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Mover } from '../movement/mover'
import { assetUrl } from './asset'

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
        if (m.name === 'Textura') this.skin = m
      }
    })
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
