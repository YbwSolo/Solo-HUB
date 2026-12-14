import * as THREE from 'three'
import type { Mover } from '../movement/mover'
import { assetUrl } from './asset'
import type { Tattoo } from './tattoos'
import { SkinPaint } from './skinpaint'
import { gltfLoader } from './gltf'

/** How the knife is finished. */
export type Finish = {
  /** 0 (painted) to 1 (bare metal). */
  metal: number
  /** 0 (matt) to 1 (a mirror). */
  polish: number
  tint: number
  /** A clear lacquer over it, 0 to 1. */
  coat: number
  /** A pearl sheen that shifts colour with the angle, 0 to 1. */
  pearl: number
  glow: number
  glowPower: number
  glowOn: 'paint' | 'inlay' | 'blade' | 'all'
  pulse: boolean
}
export const FACTORY: Finish = { metal: 0.55, polish: 0.62, tint: 0xffffff, coat: 0, pearl: 0, glow: 0xff2aa0, glowPower: 0, glowOn: 'paint', pulse: false }

type Cuts = { fps?: number; clips?: Record<string, [number, number]>; speed?: Record<string, number>; materials?: Record<string, Partial<THREE.MeshStandardMaterial>> }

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

  /** The left arm's bones that carry its skin from the shoulder and from the hand (folded when your own left hand is out). */
  private leftArm: THREE.Object3D[] = []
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
    assetUrl(url).then(where => gltfLoader().load(where, gltf => {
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
        this.speeds = cuts?.speed ?? {}
        if (cuts?.materials) gltf.scene.traverse(o => {
          const mats = (o as THREE.Mesh).material
          for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) Object.assign(m, cuts.materials![m.name] ?? {})
        })
        for (const name of ['mixamorigLeftShoulder', 'IK_Hand_l']) { const b = gltf.scene.getObjectByName(name); if (b) this.leftArm.push(b) }
        this.adopt(gltf.scene)
        this.loaded = true
        this.draw()
        this.onReady()
      })
    }, undefined, () => { /* no arms: fine */ }))
  }

  /** Told each time a clip starts (its name, how long it runs): the sound follows the knife. */
  onPlay: ((name: string, seconds: number) => void) | null = null
  /** Play a clip once; after it, the idle loop (or its last pose, if there is no idle). */
  play(name: string, fade = 0.08) {
    const clip = this.clips.get(name)
    if (!this.mixer || !clip) return false
    const action = this.mixer.clipAction(clip)
    action.reset(); action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true
    action.timeScale = this.speeds[name] ?? 1
    this.crossTo(action, fade)
    this.busy = true
    this.onPlay?.(name, clip.duration / (this.speeds[name] ?? 1))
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

  private speeds: Record<string, number> = {}
  private named(start: string) { return [...this.clips.keys()].filter(k => k.startsWith(start)).sort() }
  private looks = 0
  draw() { this.play('draw', 0) }
  /** A slash: the attacks take turns (`attack`, `attack2`, …). Not over another move, unless `now`. */
  attack(now = false) { if (this.busy && !now) return; const all = this.named('attack'); if (all.length) this.play(all[this.swing++ % all.length], now ? 0.04 : 0.08) }
  /** Show the knife off: the long flips, then closing it, putting it away and drawing it again, in turn. */
  inspect() { if (this.busy) return; const all = this.named('inspect'); if (all.length) this.play(all[this.looks++ % all.length], 0.2) }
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

  private knife: THREE.MeshPhysicalMaterial | null = null
  private skin: THREE.MeshStandardMaterial | null = null
  private knifeOwn: HTMLCanvasElement | null = null
  /** Where the knife is painted (its handles) and where it is bare steel: one byte a texel of its picture. */
  private maskPaint: Uint8Array | null = null
  private maskSteel: Uint8Array | null = null
  private knifeGlow: THREE.CanvasTexture | null = null
  private wantCamo: { url: string; full: boolean } | null = null
  private wantSkin = 0xffffff
  private finish: Finish = { ...FACTORY }
  private clock = 0

  /** The arms' skin: their own colour times this. */
  setSkin(tint: number) { this.wantSkin = tint; this.skin?.color.setHex(tint) }

  /**
   * Dress the knife in a camo (a tiling picture), `'steel'` for bare metal handles, or `null` for its own paint.
   * The camo goes where the knife is painted (its red handles), keeping the paint's own light and shade; `full`
   * puts it on the steel as well.
   */
  setCamo(url: string | null, full = false) {
    this.wantCamo = url ? { url, full } : null
    const mat = this.knife, own = this.knifeOwn, mp = this.maskPaint, ms = this.maskSteel
    if (!mat || !own || !mp || !ms) return
    const put = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c)
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8
      mat.map?.dispose(); mat.map = t; mat.needsUpdate = true
      this.glowMap(c)
    }
    if (!url) { put(own); return }
    const W = own.width, H = own.height
    const wrap = (pattern: CanvasPattern | string) => {
      const out = document.createElement('canvas'); out.width = W; out.height = H
      const g = out.getContext('2d', { willReadFrequently: true })!
      g.fillStyle = pattern; g.fillRect(0, 0, W, H)
      const camo = g.getImageData(0, 0, W, H), base = own.getContext('2d')!.getImageData(0, 0, W, H)
      const c = camo.data, b = base.data
      for (let i = 0, t = 0; i < b.length; i += 4, t++) {
        const r = b[i], paint = mp[t] / 255, steel = full ? ms[t] / 255 * (1 - paint) : 0
        const k = paint + steel, shade = paint > 0 ? 0.45 + r / 255 * 0.75 : 0.35 + r / 255 * 0.8
        c[i] = b[i] + (Math.min(255, c[i] * shade) - b[i]) * k
        c[i + 1] = b[i + 1] + (Math.min(255, c[i + 1] * shade) - b[i + 1]) * k
        c[i + 2] = b[i + 2] + (Math.min(255, c[i + 2] * shade) - b[i + 2]) * k
        c[i + 3] = 255
      }
      g.putImageData(camo, 0, 0)
      put(out)
    }
    if (url === 'steel') { wrap('#b9bcc2'); return }
    const img = new Image()
    img.onload = () => {
      if (this.wantCamo?.url !== url) return
      // The camo, tiled a little under half the sheet across.
      const tile = document.createElement('canvas'); tile.width = tile.height = Math.round(W * 0.42)
      tile.getContext('2d')!.drawImage(img, 0, 0, tile.width, tile.height)
      wrap(tile.getContext('2d')!.createPattern(tile, 'repeat')!)
    }
    img.src = url
  }

  /** The knife's emissive map: its own picture's light and shade, where the finish says it glows. */
  private glowMap(map: HTMLCanvasElement | null = null) {
    const mat = this.knife, mp = this.maskPaint, ms = this.maskSteel
    if (!mat || !mp || !ms) return
    const f = this.finish
    if (f.glowPower <= 0) { mat.emissiveIntensity = 0; return }
    const src = map ?? (mat.map?.image as HTMLCanvasElement | undefined)
    if (!src) return
    const W = src.width, H = src.height, c = document.createElement('canvas')
    c.width = W; c.height = H
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(src, 0, 0)
    const img = g.getImageData(0, 0, W, H), d = img.data
    for (let i = 0, t = 0; i < d.length; i += 4, t++) {
      // Lit from within: the picture's own colours where it glows (the grooves and holes of the inlay are dark
      // in the picture, so they are given a light of their own).
      const inlay = Math.max(0, 255 - mp[t] - ms[t]) / 255
      const m = f.glowOn === 'all' ? 1 : f.glowOn === 'blade' ? ms[t] / 255 : f.glowOn === 'inlay' ? inlay : mp[t] / 255
      const lift = f.glowOn === 'inlay' ? 150 : f.glowOn === 'all' ? 60 * inlay : 0
      d[i] = Math.min(255, d[i] + lift) * m; d[i + 1] = Math.min(255, d[i + 1] + lift) * m; d[i + 2] = Math.min(255, d[i + 2] + lift) * m
    }
    g.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
    this.knifeGlow?.dispose(); this.knifeGlow = t
    mat.emissiveMap = t; mat.emissive.setHex(f.glow); mat.emissiveIntensity = f.glowPower; mat.needsUpdate = true
  }

  /** How the knife is finished: how like metal, how polished, its tint, a clear coat, a pearl sheen, a glow. */
  setFinish(finish: Finish) {
    const was = this.finish
    this.finish = { ...finish }
    const mat = this.knife
    if (!mat) return
    mat.metalness = finish.metal
    mat.roughness = 0.96 - finish.polish * 0.93
    mat.color.setHex(finish.tint)
    const coated = mat.clearcoat > 0, pearly = mat.iridescence > 0
    mat.clearcoat = finish.coat; mat.clearcoatRoughness = 0.06
    mat.iridescence = finish.pearl; mat.iridescenceIOR = 1.7; mat.iridescenceThicknessRange = [180, 620]
    mat.envMapIntensity = 1 + finish.polish * 0.6
    if (coated !== finish.coat > 0 || pearly !== finish.pearl > 0) mat.needsUpdate = true
    mat.emissive.setHex(finish.glow)
    if (!mat.emissiveMap || was.glowOn !== finish.glowOn || (was.glowPower <= 0) !== (finish.glowPower <= 0)) this.glowMap()
    else mat.emissiveIntensity = finish.glowPower
  }

  private arms: THREE.SkinnedMesh | null = null
  private wantTattoo: Tattoo | null = null
  /** The skin as something to draw on (once the arms are in). */
  paint: SkinPaint | null = null
  /** The arms' skin material, for the studio to show the same skin. */
  get skinMaterial() { return this.skin }
  /** Called once the model and its skin are ready. */
  onReady: () => void = () => {}

  /** Ink the arms with a ready-made sleeve, or `null` for none. What the player drew stays on top. */
  setTattoo(tattoo: Tattoo | null) {
    this.wantTattoo = tattoo
    this.paint?.setSleeve(tattoo)
  }

  /** Find the knife's and the arms' materials once the model is in, and keep the knife's own paint. */
  private adopt(root: THREE.Object3D) {
    root.traverse(o => {
      const mesh = o as THREE.Mesh
      const mats = mesh.material
      for (const m of (Array.isArray(mats) ? mats : mats ? [mats] : []) as THREE.MeshStandardMaterial[]) {
        if (m.name === 'Balisong_Tex' && m.map && !this.knife) {
          // A physical material: the finish can add a clear coat and a pearl sheen.
          const phys = new THREE.MeshPhysicalMaterial({ name: m.name, map: m.map, normalMap: m.normalMap, roughness: m.roughness, metalness: m.metalness })
          if (m.normalMap) phys.normalScale.copy(m.normalScale)
          mesh.material = phys
          this.knife = phys
          const img = m.map.image as CanvasImageSource & { width: number; height: number }
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          const g = c.getContext('2d', { willReadFrequently: true })!
          g.drawImage(img, 0, 0)
          this.knifeOwn = c
          const d = g.getImageData(0, 0, c.width, c.height).data
          this.maskPaint = new Uint8Array(c.width * c.height); this.maskSteel = new Uint8Array(c.width * c.height)
          for (let i = 0, t = 0; i < d.length; i += 4, t++) {
            const r = d[i], gr = d[i + 1], bl = d[i + 2]
            // Paint: clearly red. Steel: light grey. Everything else (the dark backing, pins) is neither.
            const paint = Math.max(0, Math.min(1, (r - Math.max(gr, bl) * 1.35 - 20) / 50))
            this.maskPaint[t] = paint * 255
            this.maskSteel[t] = Math.max(0, Math.min(1, (Math.min(r, gr, bl) - 110) / 50)) * (1 - paint) * 255
          }
        }
        if (m.name === 'Textura' && m.map && !this.skin) {
          this.skin = m
          if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.arms = o as THREE.SkinnedMesh
          const img = m.map.image as CanvasImageSource & { width: number; height: number }
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0)
          if (this.arms) {
            this.paint = new SkinPaint(this.arms, c)
            m.map.dispose(); m.map = this.paint.texture
            m.emissiveMap = this.paint.glowTexture; m.emissive.setHex(0xffffff); m.emissiveIntensity = 1.7
            m.needsUpdate = true
          }
        }
      }
    })
    if (this.wantTattoo) this.setTattoo(this.wantTattoo)
    this.skin?.color.setHex(this.wantSkin)
    this.setCamo(this.wantCamo?.url ?? null, this.wantCamo?.full)
    this.setFinish(this.finish)
  }

  /**
   * Show the arms off instead of playing: the point `of` of the game's view (0 to 1 across and down; the knife
   * hand is about 0.72, 0.78) goes to `at` on the screen, drawn `scale` times the size. `null`: the game's view.
   */
  showAt(show: { of: [number, number]; at: [number, number]; scale: number } | null, width = 1, height = 1) {
    if (!show) { if (this.camera.view?.enabled) this.camera.clearViewOffset(); return }
    const { of, at, scale } = show
    this.camera.setViewOffset(width, height, (of[0] - at[0] / scale) * width, (of[1] - at[1] / scale) * height, width / scale, height / scale)
  }

  /** In the showroom: the moves play, the arms hang still and turn a little with `turn` (radians, yaw and pitch). */
  present(dt: number, environment: THREE.Texture | null, turn: { x: number; y: number }) {
    this.scene.environment = environment
    // A dark room: less light on the skin than out under a sky, so nothing burns out.
    this.scene.environmentIntensity = 0.6; this.hemi.intensity = 0.7; this.key.intensity = 1.3
    if (!this.loaded) return
    this.mixer!.update(dt)
    this.clock += dt
    this.pulse()
    const k = Math.min(1, dt * 8)
    this.low += (0 - this.low) * k; this.roll += (0 - this.roll) * k
    this.sway.position.set(this.offset.x, this.offset.y + Math.sin(this.clock * 1.3) * 0.002, this.offset.z)
    this.sway.rotation.set(turn.y, turn.x, 0)
  }

  private pulse() {
    const mat = this.knife, f = this.finish
    if (mat && f.glowPower > 0) mat.emissiveIntensity = f.glowPower * (f.pulse ? 0.55 + 0.45 * Math.sin(this.clock * 3.2) : 1)
  }

  /** A wider view sets the arms further off, as other games do: their own field of view follows yours. */
  followFov(fov: number) {
    const want = THREE.MathUtils.clamp(58 + (fov - 92) * 0.6, 44, 74)
    if (Math.abs(this.camera.fov - want) > 0.01) { this.camera.fov = want; this.camera.updateProjectionMatrix() }
  }

  /** Sway with looking, bob with running, dip in a slide, lean on a wall. */
  update(dt: number, mover: Mover, yaw: number, pitch: number, environment: THREE.Texture | null, away = 0, leftAway = 0) {
    this.scene.environment = environment
    this.scene.environmentIntensity = 1; this.hemi.intensity = 1.6; this.key.intensity = 2.2
    if (!this.loaded) return
    this.mixer!.update(dt)
    // `leftAway`: your own left hand is out on a wall, so this left arm is folded to nothing (after the clip has
    // posed it, each frame).
    for (const b of this.leftArm) b.scale.setScalar(Math.max(1e-4, 1 - leftAway))
    this.clock += dt
    this.pulse()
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
    // `away`: your own hands are out on an edge or a wall, so these (and the knife) drop out of sight.
    this.sway.position.set(this.offset.x + this.lag.x * 0.4 + Math.sin(this.phase) * 0.012 * bob, this.offset.y - this.lag.y * 0.4 - Math.abs(Math.cos(this.phase)) * 0.014 * bob - this.low - away * 0.55, this.offset.z)
    this.sway.rotation.set(this.lag.y * 0.8 - away * 0.7, this.lag.x * 0.8, this.roll)
  }
}
