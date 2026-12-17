import * as THREE from 'three'
import type { Ped } from './ped'
import { gltf } from '../engine/assets'

// Hair, brows and beards: shells grown from the head's own skin, textured with strands drawn here.

// Styled hair and brows are MakeHuman's own (CC0), fitted to each body in Blender; short hair and beards are painted on the skin.
export const HAIRS = [
  ['none', 'Bald'], ['buzz', 'Buzz cut'], ['fade', 'Skin fade'], ['short02', 'Short'], ['short04', 'Textured crop'], ['short01', 'Swept'], ['short03', 'Side part'],
  ['afro01', 'Afro'], ['braid01', 'Braid'], ['ponytail01', 'Ponytail'], ['bob01', 'Bob'], ['bob02', 'Long bob'], ['long01', 'Long'],
] as const
export const BROWS = [['none', 'None'], ...Array.from({ length: 12 }, (_, i) => [`eyebrow${String(i + 1).padStart(3, '0')}`, `Brows ${i + 1}`] as const)] as const
export const BEARDS = [['none', 'Clean'], ['stubble', 'Stubble'], ['heavy', 'Heavy stubble'], ['short', 'Short beard'], ['full', 'Full beard'], ['goatee', 'Goatee'], ['moustache', 'Moustache'], ['chin', 'Chin strap']] as const
const BEARD_ID: Record<string, number> = { none: 0, stubble: 1, short: 2, full: 3, heavy: 4, goatee: 5, moustache: 6, chin: 7 }
const OLD_HAIR: Record<string, string> = { short: 'short02', quiff: 'short01', curly: 'short04', afro: 'afro01', bun: 'ponytail01', long: 'long01', braids: 'braid01', mohawk: 'fade', twists: 'short04' }
export const hairId = (h: string) => OLD_HAIR[h] ?? h
export const browId = (b: string) => /^eyebrow\d+$/.test(b) || b === 'none' ? b : b === 'thick' ? 'eyebrow006' : b === 'thin' ? 'eyebrow009' : b === 'arched' ? 'eyebrow003' : 'eyebrow001'

// A fitted piece (hair, brows): its own skin weights, put on this body's bones by name.
const pieces = new Map<string, Promise<THREE.SkinnedMesh | null>>()
function piece(file: string) {
  if (!pieces.has(file)) pieces.set(file, gltf(file).then(g => { let m: THREE.SkinnedMesh | null = null; g.scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) m = o as THREE.SkinnedMesh }); return m }).catch(() => null))
  return pieces.get(file)!
}
// Strand colour from the player's pick: the texture's light and dark, in their colour.
function dyed(src: THREE.MeshStandardMaterial, colour: string, kind: 'hair' | 'brow' | 'cloth') {
  const m = new THREE.MeshStandardMaterial({ map: src.map, color: new THREE.Color(colour), roughness: 0.75, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide, alphaTest: kind === 'brow' ? 0.25 : 0.42 })
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      vec4 tx = texture2D(map, vMapUv);
      float l = dot(tx.rgb, vec3(0.3, 0.59, 0.11));
      diffuseColor = vec4(diffuse * (0.45 + 1.6 * l), opacity * tx.a);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 V = normalize(vViewPosition); float s = pow(1.0 - abs(dot(normalize(normal), V)), 3.0); reflectedLight.directSpecular = reflectedLight.directSpecular * 0.35 + diffuseColor.rgb * s * 0.25; }`)
  }
  m.customProgramCacheKey = () => 'dyed' + kind
  return m
}
export async function wear(ped: Ped, tag: string, file: string, colour: string, kind: 'hair' | 'brow' | 'cloth') {
  const src = await piece(file)
  if (!src) return
  ped.dropExtras(tag)
  const g = src.geometry
  const bones = src.skeleton.bones.map(b => ped.bones[b.name.replace(/^mixamorig:?/, '')] ?? ped.mesh.skeleton.bones[0])
  let mat: THREE.Material
  if (kind === 'cloth') { const c = (src.material as THREE.MeshStandardMaterial).clone(); c.color.set(colour).multiplyScalar(0.88); c.roughness = 0.85; c.metalness = 0; c.alphaTest = c.alphaTest || 0; mat = c }
  else mat = dyed(src.material as THREE.MeshStandardMaterial, colour, kind)
  const m = new THREE.SkinnedMesh(g, mat)
  m.name = tag
  m.morphTargetDictionary = src.morphTargetDictionary; m.morphTargetInfluences = src.morphTargetInfluences ? [...src.morphTargetInfluences] : undefined
  m.bind(new THREE.Skeleton(bones, src.skeleton.boneInverses), src.bindMatrix)
  m.frustumCulled = false; m.castShadow = kind !== 'brow'; m.receiveShadow = kind === 'cloth'
  ped.mesh.parent!.add(m); ped.extras.push(m); ped.syncExtras()
  return m
}

export async function applyHair(ped: Ped) {
  const L = ped.look, body = L.body
  const hair = hairId(L.hair), brow = browId(L.brows)
  ped.dropExtras('hair'); ped.dropExtras('brow'); ped.dropExtras('beard')
  const styled = !['none', 'buzz', 'fade'].includes(hair)
  ped.paint(BEARD_ID[L.beard] ?? 0, L.beardColour, hair === 'buzz' ? 1 : hair === 'fade' ? 2 : styled ? 3 : 0, L.hairColour)
  const jobs: Promise<unknown>[] = []
  if (styled) jobs.push(wear(ped, 'hair', `assets/people/${body}-hair-${hair}.glb`, L.hairColour, 'hair'))
  if (brow !== 'none') jobs.push(wear(ped, 'brow', `assets/people/${body}-eyebrows-${brow}.glb`, L.hairColour, 'brow'))
  await Promise.all(jobs)
}
