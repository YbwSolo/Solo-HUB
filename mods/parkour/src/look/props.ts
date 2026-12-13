import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Prop } from '../world/endless/decor'
import { assetUrl } from './asset'

/**
 * The 3D models (CC0, from Poly Haven; public/props): loaded once, then each placement is a copy of the model
 * sharing its geometry and materials, its base set down where the section put it. Placements asked for before
 * a model has loaded are made as soon as it arrives.
 */
const NAMES = ['exterior_aircon_unit', 'potted_plant_02', 'painted_wooden_bench', 'Barrel_01', 'plastic_crate_01', 'portable_generator', 'cardboard_box_01', 'metal_trash_can',
  'concrete_road_barrier', 'utility_box_01', 'power_box_01', 'propane_tank', 'cement_bag', 'security_camera_01', 'street_lamp_01', 'trashbag', 'old_tyre', 'wooden_crate_02']

export class Props {
  private models = new Map<string, THREE.Object3D>()
  private waiting: { prop: Prop; into: THREE.Group }[] = []

  constructor() {
    const loader = new GLTFLoader()
    for (const name of NAMES) {
      assetUrl(`${import.meta.env.BASE_URL}props/${name}.glb`).then(url => loader.load(url, gltf => {
        const model = gltf.scene
        // Its base at its origin, so a placement's y is where it stands.
        const box = new THREE.Box3().setFromObject(model)
        model.position.y -= box.min.y
        model.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
        const holder = new THREE.Group(); holder.add(model)
        this.models.set(name, holder)
        this.waiting = this.waiting.filter(w => w.prop.name !== name || (this.put(w.prop, w.into), false))
      }, undefined, () => { /* a prop that will not load is left out */ }))
    }
  }

  private put(prop: Prop, into: THREE.Group) {
    const model = this.models.get(prop.name)
    if (!model) { this.waiting.push({ prop, into }); return }
    const copy = model.clone()
    copy.position.set(prop.x, prop.y, prop.z); copy.rotation.y = prop.turn; copy.scale.setScalar(prop.scale)
    into.add(copy)
  }

  /** Put a section's models into its group. */
  place(props: Prop[], into: THREE.Group) { for (const p of props) this.put(p, into) }
  /** Forget placements still waiting for a group that has gone. */
  drop(into: THREE.Group) { this.waiting = this.waiting.filter(w => w.into !== into) }
}
