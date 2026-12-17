import * as THREE from 'three'
import type { Ped } from './ped'
import { wear } from './hair'

// Clothes grown from the body: each piece is the body's own skin pushed out a little, so it fits every pose.
// Fitted outfits: MakeHuman's own clothes (CC0), fitted to each body in Blender. 'none' wears the separate pieces below.
export const OUTFITS = [
  ['tee', 'White tee & jeans', 'male_casualsuit06'], ['bluetee', 'Blue tee & jeans', 'male_casualsuit04'], ['longtee', 'Long sleeve & jeans', 'male_casualsuit02'],
  ['denim', 'Denim shirt & dark jeans', 'male_casualsuit01'], ['stripes', 'Striped shirt & jeans', 'male_casualsuit03'], ['jacket', 'Field jacket', 'male_casualsuit05'],
  ['dungarees', 'Dungarees', 'male_worksuit01'], ['suit', 'Suit', 'male_elegantsuit01'],
  ['casualf1', 'Casual (cut 1)', 'female_casualsuit01'], ['casualf2', 'Casual (cut 2)', 'female_casualsuit02'], ['dress', 'Smart', 'female_elegantsuit01'], ['sport', 'Sports kit', 'female_sportsuit01'],
  ['none', 'Mix and match', ''],
] as const
export const FITTED_SHOES = [['shoes01', 'Brown boots'], ['shoes02', 'Worn trainers'], ['shoes03', 'Sandals'], ['shoes04', 'Old trainers'], ['shoes05', 'White trainers'], ['shoes06', 'Blue trainers']] as const
export const outfitFile = (id: string | undefined) => OUTFITS.find(o => o[0] === id)?.[2] ?? ''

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

export async function applyClothes(ped: Ped) {
  ped.dropExtras('top'); ped.dropExtras('bottom'); ped.dropExtras('shoes'); ped.dropExtras('cloth')
  const L = ped.look
  const file = outfitFile(L.outfit), fittedShoes = /^shoes\d+$/.test(L.shoes)
  if (file || fittedShoes) {
    const jobs: Promise<unknown>[] = []
    if (file) jobs.push(wear(ped, 'cloth-outfit', `assets/people/${L.body}-clothes-${file}.glb`, L.outfitTint ?? '#ffffff', 'cloth'))
    if (fittedShoes) jobs.push(wear(ped, 'cloth-shoes', `assets/people/${L.body}-clothes-${L.shoes}.glb`, '#ffffff', 'cloth'))
    await Promise.all(jobs)
    ped.hideUnder()
    if (file) return
  }
  piecesOn(ped, fittedShoes)
}

function piecesOn(ped: Ped, noShoes: boolean) {
  const L = ped.look
  const hip = ped.bindPos('Hips'), knee = ped.bindPos('LeftLeg'), ankle = ped.bindPos('LeftFoot')
  const neck = ped.bindPos('Neck')
  const sh = { L: ped.bindPos('LeftArm'), R: ped.bindPos('RightArm') }, el = { L: ped.bindPos('LeftForeArm'), R: ped.bindPos('RightForeArm') }, wr = { L: ped.bindPos('LeftHand'), R: ped.bindPos('RightHand') }
  const along = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a); return p.clone().sub(a).dot(d) / d.lengthSq() }
  const side = (bone: string) => bone.startsWith('Left') ? 'L' : 'R'
  const cyl = (_b: string, p: THREE.Vector3): [number, number] => [Math.atan2(p.x, p.z) / (Math.PI * 2) + 0.5, p.y]
  // Every piece is a margin in metres: above 0 inside it, below 0 outside; the shell is cut where it is 0.
  // the neck hole: a ring round the neck, dipping lower at the front
  const neckHole = (p: THREE.Vector3) => {
    const f = Math.max(0, Math.min(1, (p.z - neck.z) / 0.08))
    const out = Math.hypot(p.x, (p.z - neck.z) * 0.9) - (0.066 + 0.012 * f)
    const below = (neck.y - 0.02 - 0.018 * f) - p.y
    return Math.min(Math.max(out, below), neck.y + 0.04 - p.y)
  }
  const armT = (bone: string, p: THREE.Vector3) => {
    const s = side(bone) as 'L' | 'R'
    if (/^(Left|Right)Arm$/.test(bone)) return along(p, sh[s], el[s])
    if (/^(Left|Right)ForeArm$/.test(bone)) return 1 + along(p, el[s], wr[s])
    if (/^(Left|Right)Shoulder$/.test(bone)) return -0.2
    return NaN
  }
  const armLen = sh.L.distanceTo(el.L)
  const topMargin = (bone: string, p: THREE.Vector3, reach: number, tank: boolean) => {
    if (/Hand|Head|Foot|Toe|Leg/.test(bone)) return -1
    let m = Math.min(neckHole(p), p.y - (hip.y - 0.1))
    const t = armT(bone, p)
    if (!Number.isNaN(t)) m = Math.min(m, (reach - t) * armLen)
    if (tank) { const s = p.x > 0 ? sh.L : sh.R; m = Math.min(m, p.clone().sub(s).length() - 0.1) }
    return m
  }
  // tops
  if (L.top !== 'none') {
    const t = L.top
    const kind = t === 'hoodie' ? 'fleece' : t === 'apron' ? 'canvas' : 'cotton'
    const reach = t === 'tank' ? -1 : t === 'tee' ? 0.5 : t === 'apron' ? 0.4 : 1.93
    ped.bodyShell('top-' + t, (bone, p) => topMargin(bone, p, reach, t === 'tank'), (bone, p) => {
      const base = t === 'hoodie' ? 0.014 : t === 'apron' ? 0.01 : 0.006
      const hem = p.y < hip.y ? 0.006 * (hip.y - p.y) / 0.1 : 0
      return base + hem + (/Arm/.test(bone) ? 0.002 : 0)
    }, mat(L.topColour, kind, 10), cyl)
    if (t === 'apron') ped.bodyShell('top-apron', (bone, p) => {
      if (!/^(Hips|Spine|Spine1|LeftUpLeg|RightUpLeg)$/.test(bone)) return -1
      return Math.min(p.z - 0.03, p.y - (knee.y + 0.12), (hip.y + 0.25) - p.y)
    }, () => 0.02, mat('#2b1d14', 'leather', 6, 0.6), cyl)
  }
  // bottoms
  const b = L.bottom
  const down = b === 'shorts' ? knee.y + 0.05 : ankle.y + 0.03
  ped.bodyShell('bottom-' + b, (bone, p) => {
    if (!/^(Hips|Spine|LeftUpLeg|RightUpLeg|LeftLeg|RightLeg)$/.test(bone)) return -1
    return Math.min((hip.y + 0.08) - p.y, p.y - down)
  }, (bone, p) => {
    let off = b === 'jeans' ? 0.005 : 0.008
    if (b === 'joggers' && p.y < knee.y) off += 0.01 * Math.max(0, Math.min(1, (knee.y - p.y) / (knee.y - ankle.y))) * (p.y < ankle.y + 0.07 ? 0 : 1)
    if (b === 'cargo') off += /Leg$/.test(bone) || /UpLeg$/.test(bone) ? 0.012 : 0.006
    return off
  }, mat(L.bottomColour, b === 'jeans' ? 'denim' : b === 'cargo' ? 'canvas' : 'cotton', 10), cyl)
  // shoes
  if (L.shoes !== 'none' && !noShoes) {
    const s = L.shoes
    ped.bodyShell('shoes-' + s, (bone, p) => {
      if (!/Foot$|ToeBase$|^(Left|Right)Leg$/.test(bone)) return -1
      return (s === 'slides' ? ankle.y * 0.45 : ankle.y + (s === 'boots' ? 0.12 : 0.03)) - p.y
    }, (_bone, p) => 0.008 + (p.y < 0.035 ? 0.012 : 0), mat(L.shoesColour, s === 'boots' ? 'leather' : 'canvas', 6, s === 'boots' ? 0.5 : 0.75), (_b, p) => [p.x * 4, p.y * 6])
    // a white sole on trainers
    if (s === 'trainers') ped.bodyShell('shoes-sole', (bone, p) => (/Foot$|ToeBase$|^(Left|Right)Leg$/.test(bone) ? 0.03 - p.y : -1), () => 0.022, mat('#f2f0ea', 'leather', 4, 0.6), (_b, p) => [p.x, p.z])
  }
}
