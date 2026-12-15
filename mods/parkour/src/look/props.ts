import * as THREE from 'three'
import type { Prop } from '../world/endless/decor'
import { assetUrl } from './asset'
import { gltfLoader } from './gltf'
import { PROP_NAMES } from '../game/edit'

/**
 * The 3D models (CC0, from Poly Haven; public/props): loaded once, each with its base at its origin. A place's
 * props of one kind are then one thing to draw per part of the model, drawn as many times over as the place has
 * of them (they were a copy of the model each: twelve cement bags were twelve draws in every pass, now one).
 * Placements asked for before a model has loaded are made as soon as it arrives.
 */
const NAMES = PROP_NAMES

export class Props {
  private models = new Map<string, THREE.Object3D>()
  private waiting: { name: string; props: Prop[]; into: THREE.Group }[] = []
  private asked = new Map<string, ((model: THREE.Object3D) => void)[]>()
  /** A model by itself (the editor moves them one at a time): a copy with its base at its origin, now or when it has loaded. */
  /** A model's own box (its base at its origin): null until it has loaded. */
  private boxes = new Map<string, THREE.Box3>()
  bounds(name: string) {
    const model = this.models.get(name)
    if (!model) return null
    let box = this.boxes.get(name)
    if (!box) { model.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(model); this.boxes.set(name, box) }
    return box
  }
  one(name: string, then: (model: THREE.Object3D) => void) {
    const model = this.models.get(name)
    if (model) then(model.clone(true)); else this.asked.set(name, [...(this.asked.get(name) ?? []), then])
  }

  constructor() {
    const loader = gltfLoader()
    for (const name of NAMES) {
      assetUrl(`${import.meta.env.BASE_URL}props/${name}.glb`).then(url => loader.load(url, gltf => {
        const model = gltf.scene
        // Its base at its origin, so a placement's y is where it stands.
        const box = new THREE.Box3().setFromObject(model)
        model.position.y -= box.min.y
        model.traverse(o => {
          if (!(o as THREE.Mesh).isMesh) return
          o.castShadow = true; o.receiveShadow = true
          // Glass that shows the world through it would have the renderer draw the whole place twice (see
          // look/diamonds.ts): it is plain see-through glass here.
          for (const m of [(o as THREE.Mesh).material].flat() as THREE.MeshPhysicalMaterial[]) if (m.transmission > 0) { m.transmission = 0; m.thickness = 0; m.transparent = true; m.opacity = 0.35; m.depthWrite = false; m.needsUpdate = true }
        })
        const holder = new THREE.Group(); holder.add(model)
        holder.updateMatrixWorld(true)
        this.models.set(name, holder)
        for (const w of this.asked.get(name) ?? []) w(holder.clone(true))
        this.asked.delete(name)
        this.waiting = this.waiting.filter(w => w.name !== name || (this.put(w.name, w.props, w.into), false))
      }, undefined, () => { /* a prop that will not load is left out */ }))
    }
  }

  private put(name: string, props: Prop[], into: THREE.Group) {
    const model = this.models.get(name)
    if (!model) { this.waiting.push({ name, props, into }); return }
    model.traverse(o => {
      const part = o as THREE.Mesh
      if (!part.isMesh) return
      const many = new THREE.InstancedMesh(part.geometry, part.material, props.length)
      many.name = part.name; many.castShadow = part.castShadow; many.receiveShadow = part.receiveShadow
      // (Marked as what the map came with: the editor puts these away and shows each by itself.)
      many.userData.given = true
      props.forEach((p, i) => many.setMatrixAt(i, where.compose(at.set(p.x, p.y, p.z), turn.setFromAxisAngle(UP, p.turn), size.setScalar(p.scale)).multiply(part.matrixWorld)))
      many.instanceMatrix.needsUpdate = true
      into.add(many)
    })
  }

  /** Put a section's models into its group. */
  place(props: Prop[], into: THREE.Group) {
    const kinds = new Map<string, Prop[]>()
    for (const p of props) { const l = kinds.get(p.name); if (l) l.push(p); else kinds.set(p.name, [p]) }
    for (const [name, list] of kinds) this.put(name, list, into)
  }
  /** Forget placements still waiting for a group that has gone. */
  drop(into: THREE.Group) { this.waiting = this.waiting.filter(w => w.into !== into) }
}
const where = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
