/**
 * The ped: a real body for the runner (runner/ped.glb: made for Shay by a friend, his to use; rigged here to
 * 54 SKEL_ bones, with a pair of shorts made here). There are no animation files: the bones are turned in code
 * by the same stride the figure of light runs with.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { COVERS, SLOTS, type Slot } from './clothes'

let template: THREE.Object3D | null = null
let loading: Promise<THREE.Object3D | null> | null = null
/** The ped's file, fetched once; null if it cannot be had (the figure of light stays). */
export function loadPed(): Promise<THREE.Object3D | null> {
  return loading ??= new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}runner/ped.glb`).then(g => { template = g.scene; return template }, () => null)
}
export const pedReady = () => !!template

// A piece of clothing: its mesh (geometry, the names of the bones it hangs on, their inverse binds), fetched once.
type Cut = { geometry: THREE.BufferGeometry; bones: string[]; inverses: THREE.Matrix4[] }
const cuts = new Map<string, Promise<Cut | null>>()
function loadCut(slot: Slot, key: string) {
  const id = `${slot}-${key}`
  let c = cuts.get(id)
  if (!c) cuts.set(id, c = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}runner/clothes/${id}.glb`).then(g => {
    let found: THREE.SkinnedMesh | null = null
    g.scene.traverse(o => { if (!found && (o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh })
    const m = found as THREE.SkinnedMesh | null
    return m ? { geometry: m.geometry, bones: m.skeleton.bones.map(b => b.name), inverses: m.skeleton.boneInverses } : null
  }, () => null))
  return c
}
const cloths = new Map<string, THREE.Texture>()
function cloth(slot: Slot, key: string, variant: string) {
  const id = `${slot}-${key}-${variant}`
  let t = cloths.get(id)
  if (!t) { t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}runner/clothes/${id}.jpg`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping /* GTA pieces lay islands outside the square */; cloths.set(id, t) }
  return t
}

type Driven = { bone: THREE.Bone; rest: THREE.Quaternion; world: THREE.Quaternion; inv: THREE.Quaternion }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), t = new THREE.Quaternion()
export type PedParts = { skin: THREE.Material; cloth: THREE.Material; eye: THREE.Material }

export class PedRig {
  /** Stands with its feet at the origin, facing -z like everything that runs here. */
  readonly root = new THREE.Group()
  private bones = new Map<string, Driven>()
  private meshes: THREE.SkinnedMesh[] = []
  private worn = new Map<Slot, { id: string; mesh: THREE.SkinnedMesh; material: THREE.MeshStandardMaterial }>()
  private want = new Map<Slot, string>()
  /** Dressed: a piece is on in every slot. Until then the ped is not shown at all. */
  get dressed() { return SLOTS.every(s => this.worn.has(s)) }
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
        this.bones.set(b.name, { bone: b, rest: b.quaternion.clone(), world, inv: world.clone().invert() })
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
    for (const s of SLOTS) if (this.worn.has(s)) for (const n of COVERS[s]) hidden.add(n)
    for (const m of this.meshes) m.visible = !hidden.has(m.userData.was as string)
  }

  /**
   * Put on a top, trousers and shoes ("key:variant" each). Pieces come in as they load; `changed` is called
   * each time one goes on. `over`: a material to make every piece of (glass, chrome...), or null for its own cloth.
   */
  dress(wear: Record<Slot, string>, over: THREE.Material | null, changed: () => void) {
    for (const slot of SLOTS) {
      const id = wear[slot], [key, variant] = id.split(':')
      this.want.set(slot, id)
      const have = this.worn.get(slot)
      if (have?.id === id) { have.mesh.material = over ?? have.material; continue }
      void loadCut(slot, key).then(cut => {
        if (!cut) { this.broken = true; changed(); return }
        if (this.want.get(slot) !== id) return
        const old = this.worn.get(slot)
        if (old) { old.mesh.removeFromParent(); old.material.dispose() }
        const material = new THREE.MeshStandardMaterial({ map: cloth(slot, key, variant), color: 0xc4c4c4, roughness: 0.9, metalness: 0, envMapIntensity: 0.3, side: THREE.DoubleSide })
        const mesh = new THREE.SkinnedMesh(cut.geometry, over ?? material)
        const bones = cut.bones.map(n => this.bones.get(n)?.bone).filter((b): b is THREE.Bone => !!b)
        if (bones.length !== cut.bones.length) { this.broken = true; changed(); return }
        // On the ped's own bones, beside its own body, so one stride moves both.
        this.meshes[0].parent!.add(mesh)
        mesh.bind(new THREE.Skeleton(bones, cut.inverses), this.meshes[0].bindMatrix)
        mesh.frustumCulled = false; mesh.renderOrder = 5
        this.worn.set(slot, { id, mesh, material })
        this.cover(); changed()
      })
    }
  }
  /** Every material on it that is its own cloth (for fading a ghost). */
  get cloths() { return [...this.worn.values()].map(w => w.material) }

  /** Turn a bone from its rest by a rotation given in the model's space (x: its left, y: up, z: ahead). */
  private turn(name: string, by: THREE.Quaternion) {
    const b = this.bones.get(name)
    if (b) b.bone.quaternion.copy(b.rest).multiply(t.copy(b.inv).multiply(by).multiply(b.world))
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
