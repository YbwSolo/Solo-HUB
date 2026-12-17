import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
// The hub's game windows run no WebAssembly: meshopt is decoded in plain JavaScript (the library's reference decoder, MIT)
import { MeshoptDecoder } from './meshopt-decoder.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as never)
const cache = new Map<string, Promise<GLTF>>()
export const progress = { done: 0, total: 0 }

export function gltf(url: string): Promise<GLTF> {
  let p = cache.get(url)
  if (!p) {
    progress.total++
    p = loader.loadAsync(url).then(g => { progress.done++; return g })
    cache.set(url, p)
  }
  return p
}

// Blender is z-up, the game y-up: a point in the shop file's coordinates.
export const B = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y)

export function shadowAll(o: THREE.Object3D, cast = true, receive = true) {
  o.traverse(c => { if ((c as THREE.Mesh).isMesh) { c.castShadow = cast; c.receiveShadow = receive } })
}
