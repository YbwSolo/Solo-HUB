import * as THREE from 'three'
import type { Mover } from '../movement/mover'
import { assetUrl } from './asset'
import type { Tattoo } from './tattoos'
import { SkinPaint } from './skinpaint'
import { gltfLoader } from './gltf'
import { held } from './ped'
import { knifeOf, type Knife } from '../game/knives'
import { specialLight, specialOf, type Special } from './specials'
import { knifeMoves, poseAt, ALL_MOVES, REST, type Move, type Pose } from './knifemoves'

/** A fixed blade's material as the camo and finish see it: its own picture, and where it is coloured and where steel. */
type Dress = { mat: THREE.MeshPhysicalMaterial; own: HTMLCanvasElement; paint: Uint8Array; steel: Uint8Array; rough: THREE.Texture | null; metal: THREE.Texture | null }

const toEye = new THREE.Quaternion()
const cq = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion()
const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), sho = new THREE.Vector3(), elb = new THREE.Vector3(), wri = new THREE.Vector3()
const n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), n3 = new THREE.Vector3(), shift = new THREE.Vector3()
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4()
/** How much of a finger's curl each of its three joints takes. */
const CURL = [0.55, 0.7, 0.5]
/** How far each finger fans out as the hand opens (index, middle, ring, little; per unit opened). */
const SPREAD = [0.12, 0.02, -0.08, -0.16]
/** Turn bone `o` (and so what hangs on it) by `q` about the point `pivot`, then move it by `by`: all in the scene's own space. */
function about(o: THREE.Object3D, pivot: THREE.Vector3, q: THREE.Quaternion | null, by?: THREE.Vector3) {
  o.updateWorldMatrix(true, false)
  mA.copy(o.matrixWorld)
  if (q) { mA.premultiply(mB.makeTranslation(-pivot.x, -pivot.y, -pivot.z)).premultiply(mB.makeRotationFromQuaternion(q)).premultiply(mB.makeTranslation(pivot.x, pivot.y, pivot.z)) }
  if (by) mA.premultiply(mB.makeTranslation(by.x, by.y, by.z))
  mA.premultiply(mB.copy(o.parent!.matrixWorld).invert())
  mA.decompose(o.position, o.quaternion, o.scale)
  o.updateMatrixWorld(true)
}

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
        this.loadSyringe()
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
  draw() { if (this.holding) { this.startMove(knifeMoves(this.holding.k.key).draw, true); return } this.play('draw', 0) }
  /** A slash: the attacks take turns (`attack`, `attack2`, …). Not over another move, unless `now`. */
  attack(now = false) {
    if (this.holding) { const all = knifeMoves(this.holding.k.key).attacks; if (all.length) this.startMove(all[this.swing++ % all.length], now); return }
    if (this.busy && !now) return; const all = this.named('attack'); if (all.length) this.play(all[this.swing++ % all.length], now ? 0.04 : 0.08)
  }
  /** Show the knife off: the long flips, then closing it, putting it away and drawing it again, in turn. */
  inspect() { if (this.holding) { this.startMove(knifeMoves(this.holding.k.key).look); return } if (this.busy) return; const all = this.named('inspect'); if (all.length) this.play(all[this.looks++ % all.length], 0.2) }
  /** One of the tricks (`trick1`, `trick2`, …), at random. */
  trick() {
    if (this.holding) { this.startMove(knifeMoves(this.holding.k.key).trick); return }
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
  private wantSkin = 0xc68e6f
  /** The arms' own picture, on the whole: the colour of their skin as they come (null until they are in). */
  private ownSkin: THREE.Color | null = null
  private finish: Finish = { ...FACTORY }
  private clock = 0

  /**
   * The arms' skin: the colour it is to be, the same as the runner's body. The arms come with a picture of skin
   * (veins, knuckles, nails), so the picture is tinted by whatever takes its own colour, on the whole, to that one.
   */
  setSkin(colour: number) {
    this.wantSkin = colour
    if (!this.skin) return
    // (`held`: the body's skin is drawn held down from the colour chosen, so that it does not burn out in the sun; so is this.)
    for (const x of this.syr?.skin ?? []) x.color.copy(held(colour))
    const c = this.skin.color.copy(held(colour)), own = this.ownSkin
    if (own) c.setRGB(Math.min(2, c.r / own.r), Math.min(2, c.g / own.g), Math.min(2, c.b / own.b))
  }

  /**
   * Dress the knife in a camo (a tiling picture), `'steel'` for bare metal handles, or `null` for its own paint.
   * The camo goes where the knife is painted (its red handles), keeping the paint's own light and shade; `full`
   * puts it on the steel as well.
   */
  setCamo(url: string | null, full = false) {
    this.wantCamo = url ? { url, full } : null
    this.dressHeld()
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
    // (A special skin with a light of its own: that light, moving, in place of the finish's.)
    const sp = this.special
    if (sp?.light) { mat.emissiveMap = sp.light; mat.emissive.setHex(sp.s.glow); mat.emissiveIntensity = sp.s.power; mat.needsUpdate = true; return }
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
    if (JSON.stringify(was) !== JSON.stringify(this.finish)) this.dressHeld()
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

  // ---- The knives (from 0.78.0; game/knives.ts): a fixed blade held on the butterfly's own bone, which it hides.
  private knifeBone: THREE.Object3D | null = null
  private butterfly: THREE.Object3D[] = []
  private armsRoot: THREE.Object3D | null = null
  private wantKnife = 'butterfly'
  private holding: { k: Knife; holder: THREE.Group; spin: THREE.Group } | null = null
  private models = new Map<string, Promise<THREE.Object3D | null>>()
  /** A move of a fixed blade (look/knifemoves.ts): how far into it; `still`, held there (the stills). */
  private move: { m: Move; t: number; still?: boolean } | null = null
  private startMove(m: Move | undefined, now = false) {
    if (!m || (this.move && !now)) return
    this.move = { m, t: 0 }
    this.onPlay?.(m.sound, m.dur)
  }
  /** For the checks and the stills: hold the held knife's move `name` (look/knifemoves.ts ALL_MOVES) at `t` seconds; null lets go. */
  holdMove(name: string | null, t = 0) {
    const m = name && this.holding ? ALL_MOVES(this.holding.k.key)[name] : null
    this.move = m ? { m, t, still: true } : null
    return !!m
  }
  get moveNames() { return this.holding ? Object.keys(ALL_MOVES(this.holding.k.key)) : [] }
  /** Hold knife `key` (game/knives.ts). The butterfly is the arms' own; any other is fetched the first time. */
  setKnife(key: string) {
    this.wantKnife = key
    const bone = this.knifeBone, k = knifeOf(key)
    if (!bone || !this.armsRoot) return
    if (this.holding) { this.holding.holder.removeFromParent(); this.holding = null; this.dress = [] }
    this.move = null
    for (const m of this.butterfly) m.visible = !k.file
    if (!k.file) return
    // A fixed blade is held in the hand: the butterfly's clips (its flips) stop, and the arm stands in its idle.
    if (this.busy) { this.busy = false; this.loop('idle') }
    let got = this.models.get(k.key)
    if (!got) { got = assetUrl(k.file).then(where => new Promise<THREE.Object3D | null>(res => gltfLoader().load(where, g => res(g.scene), undefined, () => res(null)))); this.models.set(k.key, got) }
    void got.then(model => {
      if (!model || this.wantKnife !== key || this.holding) { if (!model && this.wantKnife === key) for (const m of this.butterfly) m.visible = true; return }
      // The bone carries the viewmodel's own scale: undone, so that the knife is in metres; laid so that its
      // blade comes out of the fist where the butterfly's does, flat the same way.
      this.armsRoot!.updateMatrixWorld(true)
      const on = this.grip ?? bone
      const ws = on.getWorldScale(new THREE.Vector3()).x / this.armsRoot!.getWorldScale(new THREE.Vector3()).x
      const holder = new THREE.Group(), spin = new THREE.Group()
      // The fist closes round the middle of the handle (`hilt`), on the handle's own centre line: found from the
      // model's points there, so that a guard, a curved blade or a ring does not push the handle off the palm.
      const size = k.size ?? 1, at = new THREE.Vector3(), mid = new THREE.Vector3(); let n = 0
      if (k.hilt) model.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i); if (at.x >= k.hilt![0] && at.x <= k.hilt![1]) { mid.add(at); n++ } } })
      if (n) mid.divideScalar(n); else mid.set(0, 0, 0)
      // (The fist's middle is 7.5 cm down the bone from the butterfly's pivot, towards its handle's end.)
      const fist = -0.075
      holder.rotation.set(0, Math.PI / 2, -Math.PI / 2); holder.position.set(0, (n ? fist + mid.x * size : 0) / ws + k.grip / ws, 0); holder.scale.setScalar(1 / ws)
      const copy = model.clone(); copy.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; m.castShadow = false } })
      if (k.size) copy.scale.setScalar(k.size)
      copy.position.set(0, -mid.y * size, -mid.z * size)
      spin.add(copy); holder.add(spin); on.add(holder)
      this.holding = { k, holder, spin }
      this.dress = this.dressOf(copy)
      this.dressHeld()
    })
  }
  // A fixed blade's camo and finish: each of its materials made physical (a coat and a pearl sheen can go on),
  // its own picture kept, and where it is coloured (saturated: a handle, a painted blade) or steel (grey).
  private dress: Dress[] = []
  private camoImages = new Map<string, Promise<HTMLImageElement | null>>()
  private dressOf(model: THREE.Object3D): Dress[] {
    const out: Dress[] = []
    model.traverse(o => {
      const mesh = o as THREE.Mesh, src = mesh.material as THREE.MeshStandardMaterial
      if (!mesh.isMesh || !src?.map) return
      const img = src.map.image as CanvasImageSource & { width: number; height: number }
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height
      const paint = new Uint8Array(n), steel = new Uint8Array(n), whole = /blade/i.test(src.name) ? 0 : /handle/i.test(src.name) ? 1 : -1
      for (let i = 0, t = 0; t < n; i += 4, t++) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), sat = mx ? (mx - mn) / mx : 0
        const p = whole >= 0 ? whole : Math.max(0, Math.min(1, (sat - 0.18) / 0.15))
        paint[t] = p * 255; steel[t] = (1 - p) * 255
      }
      const mat = new THREE.MeshPhysicalMaterial({ name: src.name, map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, aoMap: src.aoMap, roughness: 1, metalness: 1 })
      mesh.material = mat
      out.push({ mat, own: c, paint, steel, rough: src.roughnessMap, metal: src.metalnessMap })
    })
    return out
  }
  private camoImage(url: string) {
    let got = this.camoImages.get(url)
    if (!got) { got = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url }); this.camoImages.set(url, got) }
    return got
  }
  /** Put the camo and finish chosen on the fixed blade held (the butterfly's own are done by setCamo and setFinish). */
  private dressHeld() {
    const dress = this.dress, want = this.wantCamo, f = this.finish
    if (!dress.length) return
    const paintWith = (fill: CanvasPattern | string | null) => {
      for (const d of dress) {
        let c = d.own
        if (fill) {
          const W = d.own.width, H = d.own.height
          c = document.createElement('canvas'); c.width = W; c.height = H
          const g = c.getContext('2d', { willReadFrequently: true })!
          g.fillStyle = fill; g.fillRect(0, 0, W, H)
          const camo = g.getImageData(0, 0, W, H), base = d.own.getContext('2d')!.getImageData(0, 0, W, H), cc = camo.data, b = base.data
          for (let i = 0, t = 0; i < b.length; i += 4, t++) {
            const lum = (b[i] + b[i + 1] + b[i + 2]) / 765, k = d.paint[t] / 255 + (want?.full ? d.steel[t] / 255 : 0), shade = 0.4 + lum * 0.9
            for (let ch = 0; ch < 3; ch++) cc[i + ch] = b[i + ch] + (Math.min(255, cc[i + ch] * shade) - b[i + ch]) * Math.min(1, k)
            cc[i + 3] = 255
          }
          g.putImageData(camo, 0, 0)
        }
        const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
        if (d.mat.map !== d.own as unknown) d.mat.map?.dispose()
        d.mat.map = t
        // The finish: the knife as it comes keeps its own metal and roughness; any other is laid over all of it.
        const plain = f.metal === FACTORY.metal && f.polish === FACTORY.polish && f.tint === FACTORY.tint && f.coat === 0 && f.pearl === 0
        d.mat.roughnessMap = plain ? d.rough : null; d.mat.metalnessMap = plain ? d.metal : null
        d.mat.metalness = plain ? 1 : f.metal; d.mat.roughness = plain ? 1 : 0.96 - f.polish * 0.93
        d.mat.color.setHex(f.tint); d.mat.clearcoat = f.coat; d.mat.clearcoatRoughness = 0.06
        d.mat.iridescence = f.pearl; d.mat.iridescenceIOR = 1.7; d.mat.iridescenceThicknessRange = [180, 620]
        d.mat.envMapIntensity = 1 + f.polish * 0.6
        // The glow: a special skin's own moving light; or where the finish says (the coloured part, the steel, or all),
        // from the picture's own light and shade.
        const sp = this.special
        if (sp?.light) { if (d.mat.emissiveMap !== sp.light) d.mat.emissiveMap?.dispose(); d.mat.emissiveMap = sp.light; d.mat.emissive.setHex(sp.s.glow); d.mat.emissiveIntensity = sp.s.power }
        else if (f.glowPower > 0) {
          const W = c.width, H = c.height, gc = document.createElement('canvas'); gc.width = W; gc.height = H
          const g = gc.getContext('2d')!, src = c.getContext('2d')!.getImageData(0, 0, W, H), out = g.createImageData(W, H)
          for (let i = 0, t = 0; i < out.data.length; i += 4, t++) {
            const m = f.glowOn === 'all' ? 1 : f.glowOn === 'blade' ? d.steel[t] / 255 : d.paint[t] / 255, v = (0.35 + (src.data[i] + src.data[i + 1] + src.data[i + 2]) / 765 * 0.65) * m * 255
            out.data[i] = out.data[i + 1] = out.data[i + 2] = v; out.data[i + 3] = 255
          }
          g.putImageData(out, 0, 0)
          if (d.mat.emissiveMap !== this.special?.light) d.mat.emissiveMap?.dispose(); const et = new THREE.CanvasTexture(gc); et.flipY = false; d.mat.emissiveMap = et
          d.mat.emissive.setHex(f.glow); d.mat.emissiveIntensity = f.glowPower
        } else { if (!this.lightsShared(d.mat.emissiveMap)) d.mat.emissiveMap?.dispose(); d.mat.emissiveMap = null; d.mat.emissive.setHex(0); d.mat.emissiveIntensity = 0 }
        d.mat.needsUpdate = true
      }
    }
    if (!want) { paintWith(null); return }
    if (want.url === 'steel') { paintWith('#b9bcc2'); return }
    const url = want.url
    void this.camoImage(url).then(img => {
      if (!img || this.wantCamo?.url !== url || this.dress !== dress) return
      const tile = document.createElement('canvas'); tile.width = tile.height = Math.round(dress[0].own.width * 0.42)
      tile.getContext('2d')!.drawImage(img, 0, 0, tile.width, tile.height)
      paintWith(tile.getContext('2d')!.createPattern(tile, 'repeat'))
    })
  }

  // ---- Special skins (from 0.81.0; look/specials.ts): their moving light, shared by every knife.
  private special: { s: Special; light: THREE.CanvasTexture | null } | null = null
  private lightsShared(t: THREE.Texture | null) { return !!t && t === this.special?.light }
  /** Wear special skin `key` (its picture comes through setCamo, as a camo's), or none. */
  setSpecial(key: string | null) {
    const s = key ? specialOf(key) : null
    if ((s?.key ?? '') === (this.special?.s.key ?? '')) return
    this.special = s ? { s, light: specialLight(s.key) } : null
    if (this.knife) { this.knife.emissiveMap = null; this.glowMap() }
    this.dressHeld()
  }
  private moveLight() {
    const sp = this.special
    if (!sp?.light) return
    if (sp.s.move === 'flow') sp.light.offset.x = (this.clock * sp.s.speed) % 1
    if (sp.s.move === 'scan') sp.light.offset.y = (this.clock * sp.s.speed) % 1
    const k = sp.s.move === 'pulse' ? sp.s.power * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.clock * sp.s.speed))) : sp.s.power
    if (this.knife) this.knife.emissiveIntensity = k
    for (const d of this.dress) d.mat.emissiveIntensity = k
  }

  /** Each frame: a fixed blade's move: the arm, wrist and fingers (look/knifemoves.ts), and the knife in the hand. */
  private moveKnife(dt: number) {
    const h = this.holding, mv = this.move
    if (!h) return
    const spin = h.spin
    spin.position.set(0, 0, 0); spin.rotation.set(0, 0, 0)
    if (mv && !mv.still) mv.t += dt
    // Each finger a little behind the one before it (index to little finger), as a hand does when it opens and closes.
    if (mv) for (let j = 0; j < 4; j++) { const f = poseAt(mv.m, Math.max(0, mv.t - j * 0.035), this.lagPose); this.fingerG[j] = f.g + (j === 0 ? f.gi : 0) }
    this.poseArm(mv ? poseAt(mv.m, mv.t, this.pose) : REST)
    const sp = mv?.m.spin
    if (mv && sp && mv.t > sp.at && mv.t < sp.at + sp.dur) {
      const u = (mv.t - sp.at) / sp.dur, ease = u * u * (3 - 2 * u), off = spin.children[0]?.position, sz = h.k.size ?? 1
      const px = h.k.pivot[0] * sz + (off?.x ?? 0), py = h.k.pivot[1] * sz + (off?.y ?? 0), pz = h.k.pivot[2] * sz + (off?.z ?? 0)
      h.holder.updateWorldMatrix(true, false)
      h.holder.getWorldQuaternion(q3).invert()
      if (sp.kind === 'toss') {
        // Thrown straight up over the hand (up as you see it), end over end, and back into it.
        this.camera.getWorldQuaternion(cq)
        n1.set(0, 1, 0).applyQuaternion(cq).applyQuaternion(q3).normalize()
        n2.set(0, 0, 1).applyQuaternion(cq).applyQuaternion(q3).normalize()
        const rise = (sp.height ?? 0.17) * 4 * u * (1 - u)
        q1.setFromAxisAngle(n3.set(0, 0, 1), -Math.PI * 2 * (sp.turns ?? 1) * ease)
        // Turned about its own middle, not the fist.
        n3.set(-0.06 * sz, 0, 0); wri.copy(n3).applyQuaternion(q1)
        spin.quaternion.copy(q1)
        spin.position.copy(n3).sub(wri).addScaledVector(n1, rise).addScaledVector(n2, rise * 0.25)
      } else if (sp.kind === 'ring' && this.bones) {
        // Round the index finger, through the ring: the ring is brought onto the finger, and the knife turns about
        // the finger's own line, as many times as the move says, and is let back into the fist.
        const f = this.bones.fingers[0]
        f[1].getWorldPosition(elb); h.holder.worldToLocal(elb)
        f[0].getWorldPosition(sho); f[f.length - 1].getWorldPosition(wri); h.holder.worldToLocal(sho); h.holder.worldToLocal(wri)
        n1.subVectors(wri, sho).normalize()
        const b = Math.min(1, u / 0.12, (1 - u) / 0.12), on = b * b * (3 - 2 * b)
        q1.setFromAxisAngle(n1, -Math.PI * 2 * (sp.turns ?? 2) * (1 - Math.pow(1 - u, 1.6)))
        // x' = R(x + on·(F - ring) - F) + F
        n2.set(elb.x - px, elb.y - py, elb.z - pz).multiplyScalar(on).sub(elb).applyQuaternion(q1).add(elb)
        spin.quaternion.copy(q1); spin.position.copy(n2)
      } else if (sp.kind === 'twirl') {
        // Lifted, and turned over along its length: the heavy blade on both sides.
        spin.position.x = 0.06 * Math.sin(u * Math.PI); spin.rotation.x = Math.PI * 2 * ease
      }
    }
    if (mv && !mv.still && mv.t >= mv.m.dur) this.move = null
  }

  // ---- The knife arm's bones (from 0.85.0). The hand hangs on its own bone (IK_Hand_r), not on the forearm, so
  // the arm is moved as one: the upper arm and the hand turned together about the shoulder, the forearm and the
  // hand about the elbow, then the hand about the wrist, then the fingers about their knuckles.
  private grip: THREE.Group | null = null
  private bones: { upper: THREE.Object3D; fore: THREE.Object3D; ik: THREE.Object3D; hand: THREE.Object3D; fingers: THREE.Object3D[][]; index: THREE.Object3D; pinky: THREE.Object3D } | null = null
  private pose: Pose = { ...REST }
  private lagPose: Pose = { ...REST }
  /** Each finger's own curl this frame (index, middle, ring, little). */
  private fingerG = [0, 0, 0, 0]
  /** What the moves change, as the clip left it: put back before the clip poses the arm again (a bone it has no track for would drift). */
  private saved: { o: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }[] = []
  private unpose() { for (const v of this.saved) { v.o.position.copy(v.p); v.o.quaternion.copy(v.q); v.o.scale.copy(v.s) } this.saved.length = 0 }
  private keep(o: THREE.Object3D) { if (!this.saved.some(v => v.o === o)) this.saved.push({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }) }
  private findBones(root: THREE.Object3D) {
    const n = (s: string) => root.getObjectByName(s)
    const upper = n('mixamorigRightArm'), fore = n('mixamorigRightForeArm'), ik = n('IK_Hand_r'), hand = n('mixamorigRightHand')
    const index = n('mixamorigRightHandIndex1'), pinky = n('mixamorigRightHandPinky1')
    if (!upper || !fore || !ik || !hand || !index || !pinky) return
    const fingers = ['Index', 'Middle', 'Ring', 'Pinky'].map(f => [1, 2, 3].map(i => n(`mixamorigRightHand${f}${i}`)).filter((b): b is THREE.Object3D => !!b))
    this.bones = { upper, fore, ik, hand, fingers, index, pinky }
  }
  private poseArm(p: Pose) {
    const b = this.bones
    if (!b) return
    let still = true
    for (const k in p) if (Math.abs(p[k as keyof Pose]) > 1e-4) { still = false; break }
    if (still) return
    for (const o of [b.upper, b.fore, b.ik, b.hand, ...b.fingers.flat()]) this.keep(o)
    this.camera.getWorldQuaternion(cq)
    ax.set(1, 0, 0).applyQuaternion(cq); ay.set(0, 1, 0).applyQuaternion(cq); az.set(0, 0, 1).applyQuaternion(cq)
    b.upper.getWorldPosition(sho); b.fore.getWorldPosition(elb); b.hand.getWorldPosition(wri)
    const reach = sho.distanceTo(elb) + elb.distanceTo(wri)
    // The shoulder.
    q1.setFromAxisAngle(ay, p.y).multiply(q2.setFromAxisAngle(ax, p.p)).multiply(q3.setFromAxisAngle(az, p.r))
    about(b.upper, sho, q1); about(b.ik, sho, q1)
    // The elbow, about the line across the arm's own bend.
    b.fore.getWorldPosition(elb); b.hand.getWorldPosition(wri)
    n1.subVectors(elb, sho); n2.subVectors(wri, elb); n3.crossVectors(n1, n2)
    if (n3.lengthSq() < 1e-12) n3.copy(ax); n3.normalize()
    if (p.e) { q1.setFromAxisAngle(n3, p.e); about(b.fore, elb, q1); about(b.ik, elb, q1) }
    // The wrist.
    b.hand.getWorldPosition(wri); n2.subVectors(wri, elb).normalize()
    q1.setFromAxisAngle(ay, p.wy).multiply(q2.setFromAxisAngle(ax, p.wp)).multiply(q3.setFromAxisAngle(n2, p.wr))
    about(b.hand, wri, q1)
    // Moved (as parts of a 0.6 m arm).
    if (p.x || p.yy || p.z) {
      shift.set(0, 0, 0).addScaledVector(ax, p.x).addScaledVector(ay, p.yy).addScaledVector(az, p.z).multiplyScalar(reach / 0.6)
      about(b.upper, sho, null, shift); about(b.ik, sho, null, shift)
    }
    // The fingers, about the line across the knuckles.
    if (p.g || p.gi) {
      b.index.getWorldPosition(n1); b.pinky.getWorldPosition(n2); n1.sub(n2).normalize()
      for (const [j, f] of b.fingers.entries()) {
        const g = this.move ? this.fingerG[j] : p.g + (j === 0 ? p.gi : 0)
        if (!g || !f.length) continue
        // An open hand spreads its fingers a little (about the palm's own line), the little finger most.
        if (g < 0) { f[0].getWorldPosition(n2); f[f.length - 1].getWorldPosition(n3); n3.sub(n2).cross(n1).normalize(); about(f[0], n2, q1.setFromAxisAngle(n3, -g * SPREAD[j])) }
        f.forEach((o, i) => { o.getWorldPosition(n2); about(o, n2, q1.setFromAxisAngle(n1, g * CURL[i])) })
      }
    }
  }

  // ---- The syringe (from 0.78.0; game/boosts.ts): its own arms, shown in place of these while it goes in.
  private syr: { root: THREE.Object3D; holder: THREE.Group; mixer: THREE.AnimationMixer; action: THREE.AnimationAction; skin: THREE.MeshStandardMaterial[] } | null = null
  private syrWant = false
  private injecting = 0
  /** How fast the injection plays, and when (seconds of its own) the needle goes in. */
  static INJECT = { speed: 1.6, inAt: 2.2 }
  private loadSyringe() {
    if (this.syrWant) return
    this.syrWant = true
    void assetUrl('fps/syringe.glb').then(where => gltfLoader().load(where, g => {
      const holder = new THREE.Group()
      // (Made in centimetres, facing the other way: turned round and brought to the eye as the knife's arms are.)
      holder.rotation.y = Math.PI; holder.scale.setScalar(0.01); holder.position.set(-0.015, -0.008, 0.06)
      holder.add(g.scene); holder.visible = false; this.sway.add(holder)
      const skin: THREE.MeshStandardMaterial[] = []
      g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; for (const x of [].concat(m.material as never) as THREE.MeshStandardMaterial[]) if (x.name === 'Textura') { x.roughness = 0.62; x.envMapIntensity = 0.3; skin.push(x) } } })
      const mixer = new THREE.AnimationMixer(g.scene), action = mixer.clipAction(g.animations[0])
      action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true
      this.syr = { root: g.scene, holder, mixer, action, skin }
      for (const x of skin) x.color.copy(held(this.wantSkin))
    }, undefined, () => { /* no syringe: the boost still works */ }))
  }
  /** The syringe into the forearm. Seconds until the needle goes in (the boost begins then), or 0 if there are no arms for it. */
  inject() {
    this.loadSyringe()
    const s = this.syr
    if (!s || this.injecting > 0) return 0
    s.action.reset(); s.action.timeScale = Viewmodel.INJECT.speed; s.action.play()
    this.injecting = s.action.getClip().duration / Viewmodel.INJECT.speed
    s.holder.visible = true; if (this.armsRoot) this.armsRoot.visible = false
    this.onPlay?.('inject', this.injecting)
    return Viewmodel.INJECT.inAt / Viewmodel.INJECT.speed
  }
  get busyInjecting() { return this.injecting > 0 }
  private stepSyringe(dt: number) {
    const s = this.syr
    if (!s || this.injecting <= 0) return
    s.mixer.update(dt); this.injecting -= dt
    if (this.injecting <= 0) { s.holder.visible = false; if (this.armsRoot) this.armsRoot.visible = true; this.draw() }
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
          // (As much of the sky in it as the body's own skin has, and as much shine.)
          m.envMapIntensity = 0.3; m.roughness = 0.62
          if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.arms = o as THREE.SkinnedMesh
          const img = m.map.image as CanvasImageSource & { width: number; height: number }
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          const g2 = c.getContext('2d', { willReadFrequently: true })!
          g2.drawImage(img, 0, 0)
          this.ownSkin = skinOf(g2.getImageData(0, 0, c.width, c.height), o as THREE.SkinnedMesh)
          if (this.arms) {
            this.paint = new SkinPaint(this.arms, c)
            m.map.dispose(); m.map = this.paint.texture
            m.emissiveMap = this.paint.glowTexture; m.emissive.setHex(0xffffff); m.emissiveIntensity = 1.7
            m.needsUpdate = true
          }
        }
      }
    })
    this.knifeBone = root.getObjectByName('Navaja') ?? null
    // Where the butterfly's bone is in the hand when the arms stand still: a fixed blade is held there, on the hand.
    this.findBones(root)
    if (this.knifeBone && this.bones && this.clips.get('idle')) {
      this.seek('idle', 0); root.updateMatrixWorld(true)
      const rel = this.bones.hand.matrixWorld.clone().invert().multiply(this.knifeBone.matrixWorld)
      this.grip = new THREE.Group(); rel.decompose(this.grip.position, this.grip.quaternion, this.grip.scale); this.bones.hand.add(this.grip)
    }
    root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && [].concat(m.material as never).some((x: THREE.Material) => x.name === 'Balisong_Tex')) this.butterfly.push(m) })
    this.armsRoot = root
    this.setKnife(this.wantKnife)
    if (this.wantTattoo) this.setTattoo(this.wantTattoo)
    this.setSkin(this.wantSkin)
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
    this.scene.environmentIntensity = 0.6; this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x444444); this.hemi.position.set(0, 1, 0); this.hemi.intensity = 0.7; this.key.color.setHex(0xffffff); this.key.position.set(0.6, 1, 0.4); this.key.intensity = 1.3
    if (!this.loaded) return
    this.unpose(); this.mixer!.update(dt)
    this.moveKnife(dt); this.stepSyringe(dt)
    this.clock += dt
    this.pulse()
    const k = Math.min(1, dt * 8)
    this.low += (0 - this.low) * k; this.roll += (0 - this.roll) * k
    this.sway.position.set(this.offset.x, this.offset.y + Math.sin(this.clock * 1.3) * 0.002, this.offset.z)
    this.sway.rotation.set(turn.y, turn.x, 0)
  }

  private pulse() {
    if (this.special?.light) { this.moveLight(); return }
    const mat = this.knife, f = this.finish
    if (f.glowPower > 0) { const k = f.glowPower * (f.pulse ? 0.55 + 0.45 * Math.sin(this.clock * 3.2) : 1); if (mat) mat.emissiveIntensity = k; for (const d of this.dress) d.mat.emissiveIntensity = k }
  }

  /** A wider view sets the arms further off, as other games do: their own field of view follows yours. */
  followFov(fov: number) {
    const want = THREE.MathUtils.clamp(58 + (fov - 92) * 0.6, 44, 74)
    if (Math.abs(this.camera.fov - want) > 0.01) { this.camera.fov = want; this.camera.updateProjectionMatrix() }
  }

  /**
   * The light of the place you are in, to fall on your arms as it falls on the rest of you: its sky and ground
   * light, and its sun from where the sun is (as the eye sees it), less as you stand in shadow (`sunlit`, 0 to 1).
   * Without it (`sky` null) the arms have their own plain lamps. They are drawn in a scene of their own, so
   * they had those always, and beside your own body's hand (on a wall, on an edge) they were another colour.
   */
  light(sky: THREE.HemisphereLight | null, sun: THREE.DirectionalLight | null, eye: THREE.Camera, sunlit: number, env: number) {
    this.placed = !!sky
    if (!sky) return
    toEye.copy(eye.quaternion).invert()
    this.hemi.color.copy(sky.color); this.hemi.groundColor.copy(sky.groundColor); this.hemi.intensity = sky.intensity
    this.hemi.position.set(0, 1, 0).applyQuaternion(toEye)
    if (sun) { this.key.color.copy(sun.color); this.key.intensity = sun.intensity * sunlit; this.key.position.subVectors(sun.position, sun.target.position).normalize().applyQuaternion(toEye) } else this.key.intensity = 0
    this.scene.environmentIntensity = env
  }
  private placed = false

  /** Sway with looking, bob with running, dip in a slide, lean on a wall. */
  update(dt: number, mover: Mover, yaw: number, pitch: number, environment: THREE.Texture | null, away = 0, leftAway = 0) {
    this.scene.environment = environment
    if (!this.placed) { this.scene.environmentIntensity = 1; this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x444444); this.hemi.position.set(0, 1, 0); this.hemi.intensity = 1.6; this.key.color.setHex(0xffffff); this.key.position.set(0.6, 1, 0.4); this.key.intensity = 2.2 }
    if (!this.loaded) return
    this.unpose(); this.mixer!.update(dt)
    this.moveKnife(dt); this.stepSyringe(dt)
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

/**
 * The colour of the skin in a picture of arms, on the whole (in the renderer's own working colours). The picture
 * is of a whole character, clothes and all, and the model has more of that character in it than is ever seen:
 * so it is read where the triangles that hang on the forearms' and hands' bones are in it (what is seen of the
 * arms in play), each counting for as much
 * as there is of it.
 */
function skinOf(picture: ImageData, arms: THREE.SkinnedMesh) {
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }
  const geometry = arms.geometry, uv = geometry.attributes.uv as THREE.BufferAttribute | undefined, at = geometry.attributes.position as THREE.BufferAttribute, index = geometry.index
  const joints = geometry.attributes.skinIndex as THREE.BufferAttribute | undefined, weights = geometry.attributes.skinWeight as THREE.BufferAttribute | undefined
  const d = picture.data, W = picture.width, H = picture.height
  if (!uv) return null
  const armBone = arms.skeleton ? arms.skeleton.bones.map(b => /forearm|hand/i.test(b.name)) : null
  /** Is this point on a forearm or a hand (by the bone it hangs on most)? */
  const onArm = (i: number) => {
    if (!armBone || !joints || !weights) return true
    let best = 0, most = -1
    for (let c = 0; c < 4; c++) { const w = weights.getComponent(i, c); if (w > most) { most = w; best = joints.getComponent(i, c) } }
    return armBone[best]
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  let r = 0, g = 0, bl = 0, n = 0
  for (let t = 0, count = index ? index.count : at.count; t < count; t += 3) {
    const i = index ? index.getX(t) : t, j = index ? index.getX(t + 1) : t + 1, k = index ? index.getX(t + 2) : t + 2
    if (!onArm(i) || !onArm(j) || !onArm(k)) continue
    const area = b.fromBufferAttribute(at, j).sub(a.fromBufferAttribute(at, i)).cross(c.fromBufferAttribute(at, k).sub(a)).length()
    if (!(area > 0)) continue
    const u = (uv.getX(i) + uv.getX(j) + uv.getX(k)) / 3, v = (uv.getY(i) + uv.getY(j) + uv.getY(k)) / 3
    const x = Math.min(W - 1, Math.max(0, Math.floor((u % 1 + 1) % 1 * W))), y = Math.min(H - 1, Math.max(0, Math.floor((v % 1 + 1) % 1 * H))), p = (y * W + x) * 4
    r += lin(d[p]) * area; g += lin(d[p + 1]) * area; bl += lin(d[p + 2]) * area; n += area
  }
  return n ? new THREE.Color(r / n, g / n, bl / n) : null
}
