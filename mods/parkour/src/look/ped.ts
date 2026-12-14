/**
 * The ped: a real body for the runner (runner/ped.glb: made for Shay by a friend, his to use; rigged here to
 * 54 SKEL_ bones). It moves by Shay's Mixamo clips (look/clips.ts); until that file is here, or if it cannot be
 * had, by a stride worked out in code. Its clothes are plain models in the player's colours (look/clothes.ts).
 */
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { BARE, SLOTS, covers, piece, type Slot } from './clothes'
import { clipsReady, loadClips, sample, type Clip } from './clips'
import { design, hasDesign } from './designs'
import { assetUrl } from './asset'
import { artKey, artTexture, type Art } from './art'
import { gltfLoader } from './gltf'
import { MeshBVH } from 'three-mesh-bvh'


let template: THREE.Object3D | null = null
let loading: Promise<THREE.Object3D | null> | null = null
/** The ped's file, fetched once; null if it cannot be had (the figure of light stays). */
export function loadPed(): Promise<THREE.Object3D | null> {
  return loading ??= assetUrl(`${import.meta.env.BASE_URL}runner/ped.glb`).then(url => gltfLoader().loadAsync(url)).then(g => { template = g.scene; return template }, () => null)
}
export const pedReady = () => !!template
export const pedTemplate = () => template

// A piece of clothing: its mesh (geometry, the names of the bones it hangs on, their inverse binds), fetched once.
type Cut = { geometry: THREE.BufferGeometry; bones: string[]; inverses: THREE.Matrix4[] }
const cuts = new Map<string, Promise<Cut | null>>()
function loadCut(slot: Slot, key: string) {
  const id = `${slot}-${key}`
  let c = cuts.get(id)
  if (!c) cuts.set(id, c = assetUrl(`${import.meta.env.BASE_URL}runner/clothes/${id}.glb`).then(url => gltfLoader().loadAsync(url)).then(g => {
    let found: THREE.SkinnedMesh | null = null
    g.scene.traverse(o => { if (!found && (o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh })
    const m = found as THREE.SkinnedMesh | null
    return m ? { geometry: m.geometry, bones: m.skeleton.bones.map(b => b.name), inverses: m.skeleton.boneInverses } : null
  }, () => null))
  return c
}
// What is under the clothes is not drawn. A piece hides whole parts of the body by name (`covers`), and of the
// parts left showing, every triangle that lies inside a worn piece as the ped rests: the body and the clothes do
// not bend alike (the clothes were cut for another body's weights), so skin left under cloth comes through it
// when the runner moves. "Inside": from each corner, level rays to the four sides, and at least three meet the
// piece within arm's reach; or the piece is within 8 cm straight out from the skin. Worked out once for each part and set of pieces.
const TUCKS: Slot[] = ['top', 'legs', 'feet', 'socks'], TUCKED = new Set(['RW_torso', 'RW_upperarms', 'RW_forearms', 'RW_legs', 'RW_shins', 'RW_feet', 'RW_skin'])
// The head's part comes down over the shoulders and the top of the chest: that much of it can be under a collar.
// Nothing of it above the base of the neck is ever hidden (a hood up must not take the face).
const NECK = 0.58
const SIDES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]
const trees = new WeakMap<THREE.BufferGeometry, MeshBVH>(), tucks = new Map<string, THREE.BufferGeometry>()
function tucked(part: string, base: THREE.BufferGeometry, cloths: { id: string; geometry: THREE.BufferGeometry }[]) {
  const index = base.index
  if (!cloths.length || !index) return base
  const key = `${part}|${cloths.map(c => c.id).sort().join(',')}`
  const had = tucks.get(key)
  if (had) return had
  const top = part === 'RW_skin' ? NECK + 0.1 : Infinity
  const at = base.attributes.position, out = base.attributes.normal as THREE.BufferAttribute | undefined, under = new Uint8Array(at.count), ray = new THREE.Ray()
  for (const c of cloths) {
    let tree = trees.get(c.geometry)
    // (`indirect`: the piece's own triangles stay in their order; the studio counts on it.)
    if (!tree) trees.set(c.geometry, tree = new MeshBVH(c.geometry, { indirect: true }))
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i)
      if (under[i] || y > top) continue
      ray.origin.fromBufferAttribute(at, i)
      // (The back and sides of the neck go only by cloth lying close on them; the front of it and the jaw never go.)
      const neck = part === 'RW_skin' && y > NECK
      if (!neck) {
        let met = 0
        for (let d = 0; d < 4 && met + (4 - d) >= 3; d++) { ray.direction.copy(SIDES[d]); if (tree.raycastFirst(ray, THREE.DoubleSide, 0, 0.7)) met++ }
        if (met >= 3) { under[i] = 1; continue }
      }
      // Or cloth close over it, straight out from the skin (an open shirt's back by its armhole: two sides are open).
      if (out) { ray.direction.fromBufferAttribute(out, i).normalize(); if (!(neck && ray.direction.z > 0.2) && tree.raycastFirst(ray, THREE.DoubleSide, 0, 0.08)) under[i] = 1 }
    }
  }
  const keep: number[] = []
  for (let k = 0; k < index.count; k += 3) { const a = index.getX(k), b = index.getX(k + 1), c = index.getX(k + 2); if (!(under[a] && under[b] && under[c])) keep.push(a, b, c) }
  const g = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute)
  g.setIndex(keep); g.boundingBox = base.boundingBox; g.boundingSphere = base.boundingSphere
  if (tucks.size > 120) tucks.clear()
  tucks.set(key, g)
  return g
}
/** A colour held under the bloom: the paler it is the more it is held, or white cloth and pale skin blow out. */
export function held(hex: number) {
  const c = new THREE.Color(hex), lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  return c.multiplyScalar(0.72 * Math.min(1, (0.32 / Math.max(lum, 0.01)) ** 0.9))
}

type Driven = { bone: THREE.Bone; rest: THREE.Quaternion; at: THREE.Vector3; world: THREE.Quaternion; inv: THREE.Quaternion; up: THREE.Quaternion }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), t = new THREE.Quaternion(), v = new THREE.Vector3()
const NONE = {}
export type PedParts = { skin: THREE.Material; eye: THREE.Material }

/** Folded away on your own body: the neck and all above it, and both arms. */
const FOLDED = ['SKEL_Neck_1', 'SKEL_L_UpperArm', 'SKEL_R_UpperArm']
/** Held as they rest on your own body, so the chest stays under you however far a clip leans it. */
const UPRIGHT = ['SKEL_Spine0', 'SKEL_Spine1', 'SKEL_Spine2', 'SKEL_Spine3']

export class PedRig {
  /** Stands with its feet at the origin, facing -z like everything that runs here. */
  readonly root = new THREE.Group()
  private bones = new Map<string, Driven>()
  private meshes: THREE.SkinnedMesh[] = []
  private worn = new Map<Slot, { id: string; mesh: THREE.SkinnedMesh; material: THREE.MeshStandardMaterial }>()
  private want = new Map<Slot, string>()
  private art: Art | null = null
  /** Dressed: a piece is on in every slot. Until then the ped is not shown at all. */
  get dressed() { return SLOTS.every(s => this.worn.has(s) || (BARE[s] && !this.want.get(s))) }
  /** A piece could not be had: the ped cannot be shown dressed, so it is not shown. */
  broken = false

  constructor() {
    const model = clone(template!)
    // In the file it faces +z with its hips at the origin and its soles a metre under them.
    model.rotation.y = Math.PI; model.position.y = 1.0
    this.root.add(model)
    model.updateMatrixWorld(true)
    const turn = new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI)
    model.traverse(o => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh) { m.frustumCulled = false; m.renderOrder = 5; this.meshes.push(m) }
      const b = o as THREE.Bone
      if (b.isBone) {
        // Its rest, here and in the model's own space (the root's half turn taken back off).
        const world = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn)
        this.bones.set(b.name, { bone: b, rest: b.quaternion.clone(), at: b.position.clone(), world, inv: world.clone().invert(), up: b.parent!.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn).invert() })
      }
    })
  }

  /** Its own body: each mesh by the name of the material it came with. What a worn piece covers is not drawn. */
  wear(parts: PedParts) {
    for (const m of this.meshes) {
      const name = ((m.userData.was ??= (m.material as THREE.Material).name) as string)
      m.material = name.includes('eye') ? parts.eye : parts.skin
    }
    this.cover()
  }
  private cover() {
    const hidden = new Set<string>()
    for (const s of SLOTS) { const w = this.worn.get(s); if (w) for (const n of covers(s, w.id)) hidden.add(n) }
    for (const m of this.meshes) m.visible = !hidden.has(m.userData.was as string)
    const cloths = TUCKS.flatMap(slot => { const w = this.worn.get(slot); return w ? [{ id: `${slot}-${w.id}`, geometry: w.mesh.geometry }] : [] })
    for (const m of this.meshes) {
      const base = (m.userData.base ??= m.geometry) as THREE.BufferGeometry, part = m.userData.was as string | undefined
      m.geometry = m.visible && part && TUCKED.has(part) ? tucked(part, base, cloths) : base
    }
  }

  /**
   * Put on what `wear` names in each slot ('' for none, where a slot may be bare), each in its colour. Pieces
   * come in as they load; `changed` is called each time one goes on. `over`: a material to make every piece
   * of (glass, chrome...), or null for its own cloth.
   */
  dress(wear: Record<Slot, string>, dye: Record<Slot, number>, over: THREE.Material | null, changed: () => void, mine = false, art: Art | null = null) {
    this.art = art

    for (const slot of SLOTS) {
      const key = wear[slot]
      this.want.set(slot, key)
      const have = this.worn.get(slot)
      if (!key) { if (have) { have.mesh.removeFromParent(); have.material.dispose(); this.worn.delete(slot); this.cover() } continue }
      if (have?.id === key) { this.colour(have.material, slot, key, have.mesh.geometry, dye[slot], mine); have.mesh.material = over ?? have.material; continue }
      void loadCut(slot, key).then(cut => {
        if (!cut) { this.broken = true; changed(); return }
        if (this.want.get(slot) !== key) return
        const old = this.worn.get(slot)
        if (old) { old.mesh.removeFromParent(); old.material.dispose() }
        const metal = !!piece(slot, key)?.metal
        const material = new THREE.MeshStandardMaterial({ roughness: metal ? 0.28 : slot === 'hair' ? 0.6 : 0.9, metalness: metal ? 0.95 : 0, envMapIntensity: metal ? 1.1 : 0.3, side: piece(slot, key)?.side === 'front' ? THREE.FrontSide : THREE.DoubleSide })
        this.colour(material, slot, key, cut.geometry, dye[slot], mine)
        const mesh = new THREE.SkinnedMesh(cut.geometry, over ?? material)
        const bones = cut.bones.map(n => this.bones.get(n)?.bone).filter((b): b is THREE.Bone => !!b)
        if (bones.length !== cut.bones.length) { this.broken = true; changed(); return }
        // On the ped's own bones, beside its own body, so one move moves both.
        this.meshes[0].parent!.add(mesh)
        mesh.bind(new THREE.Skeleton(bones, cut.inverses), this.meshes[0].bindMatrix)
        mesh.frustumCulled = false; mesh.renderOrder = 5
        this.worn.set(slot, { id: key, mesh, material })
        this.cover(); changed()
      })
    }
  }
  /** A piece's cloth: its plain colour, or (on the player's own runner) what they have made on it. */
  private colour(material: THREE.MeshStandardMaterial, slot: Slot, key: string, geometry: THREE.BufferGeometry, dye: number, mine: boolean) {
    const sent = this.art?.[artKey(slot, key)]
    if (mine && slot !== 'hair' && hasDesign(slot, key)) {
      const d = design(slot, key, geometry, dye)
      if (material.map !== d.texture) { material.map = d.texture; material.needsUpdate = true }
      material.color.setHex(0xffffff)
    } else if (sent) {
      // Another runner's piece, with the picture they sent of what they made on it.
      const t = artTexture(sent)
      if (material.map !== t) { material.map = t; material.needsUpdate = true }
      material.color.setHex(0xffffff)
    } else {
      if (material.map) { material.map = null; material.needsUpdate = true }
      material.color.copy(held(dye))
    }
  }
  /** The geometry of what is worn in a slot (for the clothes studio), once it is on. */
  wornGeometry(slot: Slot) { return this.worn.get(slot)?.mesh.geometry ?? null }
  /** Every material on it that is its own cloth (for fading a ghost). */
  get cloths() { return [...this.worn.values()].map(w => w.material) }

  /** Turn a bone from its rest by a rotation given in the model's space (x: its left, y: up, z: ahead). */
  private turn(name: string, by: THREE.Quaternion) {
    const b = this.bones.get(name)
    if (b) b.bone.quaternion.copy(b.rest).multiply(t.copy(b.inv).multiply(by).multiply(b.world))
  }

  // The clip being played, and the pose it is leaving (for a moment the two are mixed).
  private clip: Clip | null = null
  private time = 0
  private pose: Float32Array | null = null
  private left: Float32Array | null = null
  private mix = 1
  private driven: (Driven | undefined)[] | null = null
  /** The clip being played, and whether a clip that does not loop has run out. */
  get playing() { return this.clip?.name ?? '' }
  get over() { return !!this.clip && !this.clip.loop && this.time >= this.clip.length }
  /** How far into its clip it is, in the clip's own seconds. */
  get at() { return this.time }
  /** Start the clip it is playing again from the top. */
  restart() { this.time = 0 }

  /**
   * Play a move by name for `dt` more seconds at `rate`. A new name starts that clip (over a short mix from
   * the pose it was in); the same name carries on. False if the clips are not here (the stride in code is used).
   */
  move(name: string, dt: number, rate = 1, mixTime = 0.16, how: { from?: number; to?: number; hold?: number; soft?: boolean } = NONE) {
    const all = clipsReady()
    if (!all) { void loadClips(); return false }
    const clip = all.clips.get(name)
    if (!clip) return false
    const n = all.bones.length * 4 + 3
    this.driven ??= all.bones.map(b => this.bones.get(b))
    this.pose ??= new Float32Array(n)
    const leave = () => { if (this.clip) { this.left ??= new Float32Array(n); this.left.set(this.pose!); this.mix = 0 } }
    if (clip !== this.clip) { leave(); this.clip = clip; this.time = how.from ?? 0 }
    else this.time += dt * rate
    if (clip.loop) this.time %= clip.length
    // Held where it is told to wait; or, for a clip that is not a loop but is played like one, round again softly.
    else if (how.hold !== undefined) this.time = Math.min(this.time, how.hold)
    else if (how.soft && this.time >= (how.to ?? clip.length)) { leave(); this.time = how.from ?? 0 }
    sample(all, clip, this.time, this.pose)
    if (this.mix < 1 && this.left) {
      this.mix = Math.min(1, this.mix + dt / mixTime)
      const u = this.mix * this.mix * (3 - 2 * this.mix), p = this.pose, l = this.left
      for (let i = 0; i < n - 3; i += 4) {
        const s = l[i] * p[i] + l[i + 1] * p[i + 1] + l[i + 2] * p[i + 2] + l[i + 3] * p[i + 3] < 0 ? -u : u
        let x = l[i] * (1 - u) + p[i] * s, y = l[i + 1] * (1 - u) + p[i + 1] * s, z = l[i + 2] * (1 - u) + p[i + 2] * s, w = l[i + 3] * (1 - u) + p[i + 3] * s
        const len = Math.hypot(x, y, z, w) || 1; x /= len; y /= len; z /= len; w /= len
        p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = w
      }
      for (let i = n - 3; i < n; i++) p[i] = l[i] * (1 - u) + p[i] * u
    }
    const p = this.pose
    this.driven.forEach((d, i) => {
      if (!d) return
      d.bone.quaternion.set(p[i * 4], p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3])
      // The hips' travel goes on the two bones the whole body hangs from.
      if (i < 2) d.bone.position.copy(d.at).add(v.set(p[n - 3], p[n - 2], p[n - 1]).applyQuaternion(d.up))
    })
    return true
  }

  /**
   * For your own body under your own eyes: the head and neck and both arms are folded away to nothing (the
   * camera is where the head would be; the first-person arms are drawn apart), and the back is held straight
   * over the hips, so that when you look down you see your chest, your legs and your shoes, never down your
   * own collar.
   */
  firstPerson() {
    for (const name of FOLDED) this.bones.get(name)?.bone.scale.setScalar(1e-4)
    for (const name of UPRIGHT) { const b = this.bones.get(name); if (b) b.bone.quaternion.copy(b.rest) }
  }

  private breath = 0
  /** Standing: the chest rises and falls a little, on top of the pose it is in. */
  breathe(dt: number) {
    this.breath += dt
    const s = Math.sin(this.breath * 1.7)
    for (const [name, by] of [['SKEL_Spine2', -0.02], ['SKEL_Spine3', -0.016], ['SKEL_Neck_1', 0.022], ['SKEL_L_Clavicle', -0.012], ['SKEL_R_Clavicle', -0.012]] as const) {
      const b = this.bones.get(name)
      if (b) b.bone.quaternion.multiply(t.copy(b.inv).multiply(q.setFromAxisAngle(X, s * by)).multiply(b.world))
    }
  }

  /**
   * A stride: `phase` goes round as the ground goes by, `run` is 0 standing to 1 flat out, `air` tucks it up.
   * About x, a limb that hangs swings ahead with a negative angle; a knee folds back with a positive one.
   */
  animate(phase: number, run: number, air: boolean) {
    const lean = 0.06 + 0.16 * run
    this.turn('SKEL_Spine0', q.setFromAxisAngle(X, lean))
    this.turn('SKEL_Spine2', q.setFromAxisAngle(Y, Math.sin(phase) * 0.16 * run))
    this.turn('SKEL_Neck_1', q.setFromAxisAngle(X, -lean * 0.7))
    for (const [side, s] of [['L', -1], ['R', 1]] as const) {
      const at = phase + (s > 0 ? 0 : Math.PI), swing = Math.sin(at) * run
      // The leg: the thigh swings, the knee folds as the foot comes through.
      this.turn(`SKEL_${side}_Thigh`, q.setFromAxisAngle(X, -(air ? 0.85 + s * 0.25 : swing * 0.95 + 0.08 * run)))
      this.turn(`SKEL_${side}_Calf`, q.setFromAxisAngle(X, air ? 1.45 : Math.max(0, -Math.sin(at - 0.9)) * 1.5 * run + 0.08))
      this.turn(`SKEL_${side}_Foot`, q.setFromAxisAngle(X, air ? 0.5 : Math.max(0, Math.sin(at)) * 0.35 * run))
      // The arm: down from where it rests to the side of the body, swinging against its own leg, the elbow bent.
      const arm = -swing
      q.setFromAxisAngle(X, -(air ? 0.9 + s * 0.3 : arm * (arm > 0 ? 0.85 : 0.6) - 0.05))
      this.turn(`SKEL_${side}_UpperArm`, q.multiply(q2.setFromAxisAngle(Z, s * 0.62)))
      this.turn(`SKEL_${side}_Forearm`, q.setFromAxisAngle(X, -(air ? 1.3 : 0.45 + 0.95 * run + Math.max(0, arm) * 0.4 * run)))
    }
  }
}
