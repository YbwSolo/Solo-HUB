import * as THREE from 'three'
import { gltf, B } from '../engine/assets'

export type Shop = {
  root: THREE.Group
  // Where things are, in the game's coordinates.
  booth: { bed: THREE.Vector3; table: THREE.Vector3; artist: THREE.Vector3 }
  door: THREE.Vector3
  hall: THREE.Vector3
  lights: THREE.Light[]
  night(on: boolean): void
}

const ASSET = 'assets/shop.glb'

export async function loadShop(scene: THREE.Scene): Promise<Shop> {
  const g = await gltf(ASSET)
  const root = new THREE.Group(); root.name = 'shop'
  const src = g.scene.clone(true)
  // The file's own lights are too many for a game: keep none, light it here.
  const drop: THREE.Object3D[] = []
  src.traverse(o => {
    if ((o as THREE.Light).isLight) drop.push(o)
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.receiveShadow = true; m.castShadow = false
      for (const mat of [].concat(m.material as never) as THREE.MeshStandardMaterial[]) {
        if (!mat) continue
        const n = (mat.name || '').toLowerCase()
        if (mat.map) mat.map.anisotropy = 4
        // Leaves and decals: cut out rather than blended, so they sort right.
        if (mat.transparent && mat.map && !/glass|win/.test(n)) { mat.transparent = false; mat.alphaTest = 0.45 }
        if (/glass|win1/.test(n)) { mat.transparent = true; mat.opacity = 0.18; mat.roughness = 0.04; mat.metalness = 0.2; mat.depthWrite = false }
        if (/led|sign/.test(n) && mat.emissive) mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 2)
      }
    }
  })
  drop.forEach(o => o.parent?.remove(o))
  root.add(src)
  scene.add(root)

  // Warm lamps where the shop has them; a cool fill through the windows.
  const lights: THREE.Light[] = []
  const warm = 0xffc58a
  const lamp = (p: THREE.Vector3, i: number, d: number, col = warm, shadow = false) => {
    const l = new THREE.PointLight(col, i, d, 1.6); l.position.copy(p); l.castShadow = shadow
    if (shadow) { l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.radius = 4 }
    root.add(l); lights.push(l); return l
  }
  // main hall and booths (Blender coordinates from the shop file)
  lamp(B(6.6, -0.6, -2.0), 26, 9, warm, true)
  lamp(B(-2.5, -5.5, 0.5), 30, 14)
  lamp(B(-6.0, 2.0, 1.0), 22, 12)
  lamp(B(2.0, 5.5, -2.2), 14, 8)
  lamp(B(-2.0, 13.0, 0.5), 30, 14)
  lamp(B(5.0, 22.0, -2.0), 18, 10)
  lamp(B(-2.0, -6.5, -6.4), 10, 9)
  const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x2a1d14, 0.55); root.add(hemi); lights.push(hemi)
  const sun = new THREE.DirectionalLight(0x9fb8ff, 0.5); sun.position.set(30, 30, 10); root.add(sun); lights.push(sun)

  const shop: Shop = {
    root,
    booth: { bed: B(6.66, 0.41, -4.72), table: B(6.89, -3.3, -4.72), artist: B(5.6, -1.2, -4.8) },
    door: B(2.9, -7.2, -4.8),
    hall: B(-1.5, -3.0, -4.8),
    lights,
    night(on) { hemi.intensity = on ? 0.35 : 0.6; sun.intensity = on ? 0.12 : 0.6; sun.color.set(on ? 0x6f86c9 : 0xfff2dd) },
  }
  return shop
}
