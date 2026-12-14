import * as THREE from 'three'
import type { Prop } from '../world/endless/decor'
import { assetUrl } from './asset'
import { gltfLoader } from './gltf'

/**
 * The 3D models (CC0, from Poly Haven; public/props): loaded once, each with its base at its origin. A place's
 * props of one kind are then one thing to draw per part of the model, drawn as many times over as the place has
 * of them (they were a copy of the model each: twelve cement bags were twelve draws in every pass, now one).
 * Placements asked for before a model has loaded are made as soon as it arrives.
 */
const NAMES = ['exterior_aircon_unit', 'potted_plant_02', 'painted_wooden_bench', 'Barrel_01', 'plastic_crate_01', 'portable_generator', 'cardboard_box_01', 'metal_trash_can',
  'concrete_road_barrier', 'utility_box_01', 'power_box_01', 'propane_tank', 'cement_bag', 'security_camera_01', 'street_lamp_01', 'trashbag', 'old_tyre', 'wooden_crate_02']

export class Props {
  private models = new Map<string, THREE.Object3D>()
  private waiting: { name: string; props: Prop[]; into: THREE.Group }[] = []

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
