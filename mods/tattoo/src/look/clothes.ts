import * as THREE from 'three'
import type { Ped } from './ped'

// Clothes grown from the body: each piece is the body's own skin pushed out a little, so it fits every pose.
export const TOPS = [['none', 'Nothing'], ['tank', 'Vest'], ['tee', 'T-shirt'], ['long', 'Long sleeve'], ['hoodie', 'Hoodie'], ['apron', 'Shop apron']] as const
export const BOTTOMS = [['shorts', 'Shorts'], ['joggers', 'Joggers'], ['jeans', 'Jeans'], ['cargo', 'Cargos']] as const
export const SHOES = [['none', 'Bare feet'], ['trainers', 'Trainers'], ['boots', 'Boots'], ['slides', 'Sliders']] as const

const cache = new Map<string, THREE.CanvasTexture>()
function fabric(kind: 'cotton' | 'denim' | 'fleece' | 'canvas' | 'leather'): THREE.CanvasTexture {
  if (cache.has(kind)) return cache.get(kind)!
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!, img = g.createImageData(S, S)
  let r = 7; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0.85 + rnd() * 0.1
    if (kind === 'denim') v *= 0.82 + 0.18 * (((x + y) % 6) < 3 ? 1 : 0.6)
    if (kind === 'cotton') v *= 0.93 + 0.07 * ((x % 2) ^ (y % 2))
    if (kind === 'fleece') v *= 0.9 + 0.1 * Math.sin(x * 0.7) * Math.sin(y * 0.9)
    if (kind === 'canvas') v *= 0.88 + 0.12 * ((x % 4 < 2) !== (y % 4 < 2) ? 1 : 0.7)
    if (kind === 'leather') v *= 0.92 + 0.08 * Math.sin(x * 0.31 + Math.sin(y * 0.2) * 3)
    const i = (y * S + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v * 255); img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace
  cache.set(kind, t); return t
}
function mat(colour: string, kind: Parameters<typeof fabric>[0], repeat = 8, rough = 0.85) {
  const t = fabric(kind).clone(); t.repeat.set(repeat, repeat); t.needsUpdate = true
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(colour), map: t, roughness: rough, metalness: 0 })
}

export function applyClothes(ped: Ped) {
  ped.dropExtras('top'); ped.dropExtras('bottom'); ped.dropExtras('shoes')
  const L = ped.look
  const hip = ped.bindPos('Hips'), knee = ped.bindPos('LeftLeg'), ankle = ped.bindPos('LeftFoot')
  const neck = ped.bindPos('Neck')
  const sh = { L: ped.bindPos('LeftArm'), R: ped.bindPos('RightArm') }, el = { L: ped.bindPos('LeftForeArm'), R: ped.bindPos('RightForeArm') }, wr = { L: ped.bindPos('LeftHand'), R: ped.bindPos('RightHand') }
  const along = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a); return p.clone().sub(a).dot(d) / d.lengthSq() }
  const side = (bone: string) => bone.startsWith('Left') ? 'L' : 'R'
  const cyl = (_b: string, p: THREE.Vector3): [number, number] => [Math.atan2(p.x, p.z) / (Math.PI * 2) + 0.5, p.y]
  const torso = (bone: string, p: THREE.Vector3) => /^(Spine|Spine1|Spine2|LeftShoulder|RightShoulder)$/.test(bone) || (bone === 'Hips' && p.y > hip.y - 0.1) || (bone === 'Neck' && p.y < neck.y + 0.01)
  const sleeve = (bone: string, p: THREE.Vector3, upto: number) => {
    if (/^(Left|Right)Arm$/.test(bone)) { const s = side(bone) as 'L' | 'R'; return along(p, sh[s], el[s]) < upto }
    if (/^(Left|Right)ForeArm$/.test(bone)) { const s = side(bone) as 'L' | 'R'; return upto > 1 && along(p, el[s], wr[s]) < upto - 1 }
    return false
  }
  // tops
  if (L.top !== 'none') {
    const t = L.top
    const kind = t === 'hoodie' ? 'fleece' : t === 'apron' ? 'canvas' : 'cotton'
    const reach = t === 'tank' ? -1 : t === 'tee' ? 0.5 : t === 'apron' ? 0.4 : 1.93
    ped.bodyShell('top-' + t, (bone, p) => {
      if (t === 'tank' && /Shoulder$/.test(bone) && Math.abs(p.x) > Math.abs(sh.L.x) * 0.55) return 0
      return torso(bone, p) || sleeve(bone, p, reach) ? 1 : 0
    }, (bone, p) => {
      const base = t === 'hoodie' ? 0.014 : t === 'apron' ? 0.01 : 0.006
      const hem = p.y < hip.y ? 0.006 * (hip.y - p.y) / 0.1 : 0
      return base + hem + (/Arm/.test(bone) ? 0.002 : 0)
    }, mat(L.topColour, kind, 10), cyl)
    if (t === 'apron') ped.bodyShell('top-apron', (bone, p) => {
      const front = p.z > 0.02
      return front && ((bone === 'Hips') || /^(Spine|Spine1)$/.test(bone) || (/UpLeg$/.test(bone) && p.y > knee.y + 0.12)) ? 1 : 0
    }, () => 0.02, mat('#2b1d14', 'leather', 6, 0.6), cyl)
  }
  // bottoms
  const b = L.bottom
  const down = b === 'shorts' ? knee.y + 0.05 : ankle.y + 0.03
  ped.bodyShell('bottom-' + b, (bone, p) => {
    if (bone === 'Hips') return p.y < hip.y + 0.08 ? 1 : 0
    if (/UpLeg$|Leg$/.test(bone)) return p.y > down ? 1 : 0
    return 0
  }, (bone, p) => {
    let off = b === 'jeans' ? 0.005 : 0.008
    if (b === 'joggers' && p.y < knee.y) off += 0.01 * Math.max(0, Math.min(1, (knee.y - p.y) / (knee.y - ankle.y))) * (p.y < ankle.y + 0.07 ? 0 : 1)
    if (b === 'cargo') off += /Leg$/.test(bone) || /UpLeg$/.test(bone) ? 0.012 : 0.006
    return off
  }, mat(L.bottomColour, b === 'jeans' ? 'denim' : b === 'cargo' ? 'canvas' : 'cotton', 10), cyl)
  // shoes
  if (L.shoes !== 'none') {
    const s = L.shoes
    ped.bodyShell('shoes-' + s, (bone, p) => {
      if (/Foot$|ToeBase$/.test(bone)) return s === 'slides' ? (p.y < ankle.y * 0.45 ? 1 : 0) : 1
      if (/Leg$/.test(bone)) return p.y < ankle.y + (s === 'boots' ? 0.12 : 0.03) ? 1 : 0
      return 0
    }, (_bone, p) => 0.008 + (p.y < 0.035 ? 0.012 : 0), mat(L.shoesColour, s === 'boots' ? 'leather' : 'canvas', 6, s === 'boots' ? 0.5 : 0.75), (_b, p) => [p.x * 4, p.y * 6])
    // a white sole on trainers
    if (s === 'trainers') ped.bodyShell('shoes-sole', (bone, p) => (/Foot$|ToeBase$/.test(bone) && p.y < 0.03 ? 1 : 0), () => 0.022, mat('#f2f0ea', 'leather', 4, 0.6), (_b, p) => [p.x, p.z])
  }
}
