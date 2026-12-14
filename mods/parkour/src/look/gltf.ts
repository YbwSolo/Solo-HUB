/** A GLTFLoader that also reads files packed with meshopt (scripts/pack-glb.mjs), in plain JavaScript. */
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from '../vendor/meshopt-decoder.js'

export const gltfLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as never)
