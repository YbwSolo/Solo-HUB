/**
 * The ped: a real body for the runner (runner/ped.glb: made for Shay by a friend, his to use; rigged here to
 * 54 SKEL_ bones). It moves by Shay's Mixamo clips (look/clips.ts); until that file is here, or if it cannot be
 * had, by a stride worked out in code. Its clothes are plain models in the player's colours (look/clothes.ts).
 */
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { BARE, SLOTS, covers, piece, type Slot } from './clothes'
import { clipsReady, loadClips, sample, type Clip } from './clips'
import { design, hasDesign } from './designs'
import { assetUrl } from './asset'
import { artKey, artTexture, type Art } from './art'
import { gltfLoader } from './gltf'
import { MeshBVH } from 'three-mesh-bvh'


/**
 * Who the body is: '' for the runner the player dresses, or a whole figure that comes as it is, clothes and
 * all, on the same bones (Jooka: runner/jooka/, Shay's own model; the rarest thing to earn, game/earn.ts).
 */
export type Who = '' | 'jooka' | 'shory'
/** The whole figures, by name (from 0.89.0, S Hory: a friend of Shay's, made by Shay with Meshy, won from a case). */
export const FIGURES: Record<Exclude<Who, ''>, string> = { jooka: 'Jooka', shory: 'S Hory' }
const FILES: Record<Who, string> = { '': 'runner/ped.glb', jooka: 'runner/jooka/jooka.glb', shory: 'runner/shory/shory.glb' }
const templates = new Map<Who, THREE.Object3D>(), loadings = new Map<Who, Promise<THREE.Object3D | null>>()
/** A body's file, fetched once; null if it cannot be had (the figure of light stays). */
export function loadPed(who: Who = ''): Promise<THREE.Object3D | null> {
  let l = loadings.get(who)
  if (!l) loadings.set(who, l = Promise.all([assetUrl(`${import.meta.env.BASE_URL}${FILES[who]}`).then(url => gltfLoader().loadAsync(url)), who === 'jooka' ? loadPed('') : null]).then(([g, runner]) => {
    if (who === 'jooka' && runner) handsFor(g.scene, runner)
    templates.set(who, g.scene); return g.scene
  }, () => null))
  return l
}

/**
 * Jooka's hands. As he was made (by a picture-to-model tool) his fingers are a rough lump, and hung on the
 * runner's finger bones they pulled into spikes. So his own hands are taken off at the cuff and the runner's
 * hands are put on in their place, on his bones (the two have the same skeleton): real fingers, which the
 * moves can close and open. They are his own skin's colour, read from his face in his picture.
 */
const JOOKA_HANDS = 'jooka_hands'
/** Where his skin is read from in his picture (his face). */
let jookaHandAt: Float32Array | null = null, jookaSkin: THREE.Color | null = null
function handsFor(jooka: THREE.Object3D, runner: THREE.Object3D) {
  let his: THREE.SkinnedMesh | null = null, hands: THREE.SkinnedMesh | null = null
  jooka.traverse(o => { if (!his && (o as THREE.SkinnedMesh).isSkinnedMesh) his = o as THREE.SkinnedMesh })
  runner.traverse(o => { const m = o as THREE.SkinnedMesh; if (!hands && m.isSkinnedMesh && (m.material as THREE.Material).name === 'RW_hands') hands = m })
  const j = his as THREE.SkinnedMesh | null, h = hands as THREE.SkinnedMesh | null
  if (!j || !h) return
  const g = j.geometry, index = g.index, joints = g.attributes.skinIndex, weights = g.attributes.skinWeight, uv = g.attributes.uv
  const byName = new Map(j.skeleton.bones.map(b => [b.name, b])), bones = h.skeleton.bones.map(b => byName.get(b.name))
  if (!index || !joints || !weights || bones.some(b => !b)) return
  // Which of his points are hand: past the wrist (the hand bone's own place, along the line from the elbow), on
  // a hand's or a finger's bone. His cuffs hang on the hand's bone too, a little, and they stay.
  const names = j.skeleton.bones.map(b => b.name), kind = names.map(n => /_Finger/.test(n) ? 2 : /_Hand$/.test(n) ? 1 : 0), of = new Uint8Array(joints.count)
  const toMesh = new THREE.Matrix4().copy(j.bindMatrix).invert(), place = (name: string) => { const i = names.indexOf(name); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(j.skeleton.boneInverses[i]).invert()).applyMatrix4(toMesh) }
  const wrists = (['L', 'R'] as const).map(side => { const wrist = place(`SKEL_${side}_Hand`), elbow = place(`SKEL_${side}_Forearm`); return wrist && elbow ? { side, wrist, along: wrist.clone().sub(elbow).normalize() } : null })
  if (wrists.some(w => !w)) return
  const pos = g.attributes.position, p = new THREE.Vector3(), at: number[] = [], face: number[] = [], head = names.indexOf('SKEL_Head')
  for (let i = 0; i < joints.count; i++) {
    let best = 0, most = -1
    for (let c = 0; c < 4; c++) { const w = weights.getComponent(i, c); if (w > most) { most = w; best = joints.getComponent(i, c) } }
    if (best === head && uv) face.push(uv.getX(i), uv.getY(i))
    if (!kind[best]) continue
    const w = wrists[names[best].includes('_L_') ? 0 : 1]!
    if (p.fromBufferAttribute(pos, i).sub(w.wrist).dot(w.along) < 0.012) continue
    of[i] = kind[best]
    if (uv) at.push(uv.getX(i), uv.getY(i))
  }
  // His own hands off: every triangle with any of it past the wrist.
  const kept: number[] = []
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2)
    if (of[a] || of[b] || of[c]) continue
    kept.push(a, b, c)
  }
  if (kept.length === index.count) return
  g.setIndex(kept)
  jookaHandAt = new Float32Array(face.length ? face : at)
  // The runner's on, on his bones.
  // (Only the hands and a little of the wrist: the runner's hands come with half the forearm, which would stand
  // out through his sleeves.)
  const hg = h.geometry.clone(), hi = h.geometry.index, hp = h.geometry.attributes.position, hNames = h.skeleton.bones.map(b => b.name), hToMesh = new THREE.Matrix4().copy(h.bindMatrix).invert()
  const hPlace = (name: string) => { const i = hNames.indexOf(name); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(h.skeleton.boneInverses[i]).invert()).applyMatrix4(hToMesh) }
  const hWrists = (['L', 'R'] as const).map(side => { const wrist = hPlace(`SKEL_${side}_Hand`), elbow = hPlace(`SKEL_${side}_Forearm`); return wrist && elbow ? { wrist, along: wrist.clone().sub(elbow).normalize() } : null })
  if (hi && hWrists.every(w => w)) {
    const far = (i: number) => { p.fromBufferAttribute(hp, i); const w = hWrists[p.distanceToSquared(hWrists[0]!.wrist) < p.distanceToSquared(hWrists[1]!.wrist) ? 0 : 1]!; return p.sub(w.wrist).dot(w.along) > -0.035 }
    const on: number[] = []
    for (let t = 0; t < hi.count; t += 3) { const a = hi.getX(t), b = hi.getX(t + 1), c = hi.getX(t + 2); if (far(a) && far(b) && far(c)) on.push(a, b, c) }
    hg.setIndex(on)
  }
  const mesh = new THREE.SkinnedMesh(hg, new THREE.MeshStandardMaterial({ name: JOOKA_HANDS, color: 0x8a6248, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 }))
  mesh.name = JOOKA_HANDS
  j.parent!.add(mesh)
  mesh.bind(new THREE.Skeleton(bones as THREE.Bone[], h.skeleton.boneInverses), h.bindMatrix)
}
/** The skin of Jooka's hands: one for each of him (so one can fade), its colour his own once his picture is in. */
export function jookaHandsMaterial() {
  const m = new THREE.MeshStandardMaterial({ name: JOOKA_HANDS, color: jookaSkin ?? 0x8a6248, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 })
  if (!jookaSkin) void picture('colour.jpg', true).then(t => {
    if (t && !jookaSkin && jookaHandAt?.length) {
      const img = t.image as CanvasImageSource & { width: number; height: number }, c = document.createElement('canvas'); c.width = 256; c.height = 256
      const g = c.getContext('2d', { willReadFrequently: true })!
      g.drawImage(img, 0, 0, 256, 256)
      const d = g.getImageData(0, 0, 256, 256).data, lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }
      // (His face's skin: the middle of what is skin among the places his head is in the picture, colour by
      // colour. His hat, hair and beard are there too, and are not skin; the hands he came with were painted
      // far paler than his face.)
      const r: number[] = [], gr: number[] = [], b: number[] = []
      for (let i = 0; i < jookaHandAt.length; i += 2) { const x = Math.min(255, Math.max(0, Math.floor(((jookaHandAt[i] % 1) + 1) % 1 * 256))), y = Math.min(255, Math.max(0, Math.floor(((jookaHandAt[i + 1] % 1) + 1) % 1 * 256))), k = (y * 256 + x) * 4; if (d[k] > 70 && d[k] > d[k + 1] * 1.1 && d[k + 1] > d[k + 2]) { r.push(d[k]); gr.push(d[k + 1]); b.push(d[k + 2]) } }
      const mid = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1] ?? 128
      if (r.length > 8) jookaSkin = new THREE.Color(lin(mid(r)), lin(mid(gr)), lin(mid(b)))
    }
    if (jookaSkin) m.color.copy(jookaSkin)
  })
  return m
}
export const pedReady = (who: Who = '') => templates.has(who)
/** The dress-up runner's own file (the studios work on it). */
export const pedTemplate = () => templates.get('') ?? null

const pictures = new Map<string, Promise<THREE.Texture | null>>()
const picture = (file: string, colour: boolean, who: Who = 'jooka') => {
  let p = pictures.get(`${who}/${file}`)
  if (!p) pictures.set(`${who}/${file}`, p = assetUrl(`${import.meta.env.BASE_URL}runner/${who}/${file}`).then(url => new THREE.TextureLoader().loadAsync(url)).then(t => { t.flipY = false; t.anisotropy = 4; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t }, () => null))
  return p
}
/** A whole figure as he comes: his own picture and its relief (fetched once; a material for each of him, so one can fade). */
export function figureMaterial(who: Who = 'jooka') {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 })
  void picture('colour.jpg', true, who).then(t => { if (t) { m.map = t; m.needsUpdate = true } })
  void picture('normal.jpg', false, who).then(t => { if (t) { m.normalMap = t; m.needsUpdate = true } })
  return m
}

// A piece of clothing: its mesh (geometry, the names of the bones it hangs on, their inverse binds), fetched once.
type Cut = { geometry: THREE.BufferGeometry; bones: string[]; inverses: THREE.Matrix4[] }
const cuts = new Map<string, Promise<Cut | null>>()
function loadCut(slot: Slot, key: string) {
  const id = `${slot}-${key}`
  let c = cuts.get(id)
  if (!c) cuts.set(id, c = Promise.all([assetUrl(`${import.meta.env.BASE_URL}runner/clothes/${id}.glb`).then(url => gltfLoader().loadAsync(url)), piece(slot, key)?.pit ? loadPed('') : null]).then(([g, body]) => {
    let found: THREE.SkinnedMesh | null = null
    g.scene.traverse(o => { if (!found && (o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh })
    const m = found as THREE.SkinnedMesh | null
    if (!m) return null
    const bones = m.skeleton.bones.map(b => b.name)
    if (body) soften(m.geometry, bones, body)
    return { geometry: m.geometry, bones, inverses: m.skeleton.boneInverses }
  }, () => null))
  return c
}

/**
 * A top's sleeves and its body meet at the armpit, and on some pieces the change there from "moves with the
 * arm" to "moves with the chest" is sudden: arms overhead (hanging from an edge), the cloth between tore into
 * shards, while the skin under it (the body's own weights) drew out evenly. So round each shoulder such a piece
 * takes the body's weights: each of its points moves as the skin nearest it does, more so the nearer the
 * shoulder, and far from it the piece keeps its own. Done once, when the piece is fetched, and only for a piece
 * marked `pit` in clothes.json: it was looked at piece by piece, and the ones that hung well as they came
 * (the zip top, the loose tee) were worse for it.
 */
const FLESH = ['RW_torso', 'RW_upperarms', 'RW_skin'], NEAR = 0.2, FAR = 0.34, OVER = 0.07, SPREAD = 0.055, CLEAR = 0.01
type Flesh = { at: Float32Array; bones: string[]; weights: Float32Array; joints: Uint16Array; shoulders: THREE.Vector3[] }
let flesh: Flesh | null | undefined
function fleshOf(body: THREE.Object3D): Flesh | null {
  if (flesh !== undefined) return flesh
  const at: number[] = [], weights: number[] = [], joints: number[] = [], names: string[] = [], shoulders: THREE.Vector3[] = [], p = new THREE.Vector3()
  body.traverse(o => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh || !FLESH.includes((m.material as THREE.Material).name) && !FLESH.includes(m.userData.was as string)) return
    const g = m.geometry, pos = g.attributes.position, ji = g.attributes.skinIndex, jw = g.attributes.skinWeight
    if (!ji || !jw) return
    const map = m.skeleton.bones.map(b => { let i = names.indexOf(b.name); if (i < 0) i = names.push(b.name) - 1; return i })
    if (!shoulders.length) {
      const back = new THREE.Matrix4().copy(m.bindMatrix).invert()
      for (const n of ['SKEL_L_UpperArm', 'SKEL_R_UpperArm']) {
        const i = m.skeleton.bones.findIndex(b => b.name === n)
        if (i >= 0) shoulders.push(new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(m.skeleton.boneInverses[i]).invert()).applyMatrix4(back))
      }
    }
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i)
      if (!shoulders.some(s => s.distanceTo(p) < FAR + 0.12)) continue
      at.push(p.x, p.y, p.z)
      for (let c = 0; c < 4; c++) { joints.push(map[ji.getComponent(i, c)]); weights.push(jw.getComponent(i, c)) }
    }
  })
  return flesh = shoulders.length && at.length ? { at: new Float32Array(at), bones: names, weights: new Float32Array(weights), joints: new Uint16Array(joints), shoulders } : null
}
/** Points kept in boxes of a size, to find those near a place without going through them all. */
class Boxes {
  private boxes = new Map<number, number[]>()
  constructor(at: Float32Array, private size: number) {
    for (let i = 0; i < at.length / 3; i++) { const k = this.key(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]); let l = this.boxes.get(k); if (!l) this.boxes.set(k, l = []); l.push(i) }
  }
  private key(x: number, y: number, z: number) { return (Math.floor(x / this.size) + 512) + (Math.floor(y / this.size) + 512) * 1024 + (Math.floor(z / this.size) + 512) * 1048576 }
  /** Every point in the boxes within `reach` boxes of a place (some of them further off than that). */
  round(x: number, y: number, z: number, reach: number, each: (i: number) => void) {
    for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) {
      const l = this.boxes.get(this.key(x + dx * this.size, y + dy * this.size, z + dz * this.size))
      if (l) for (const i of l) each(i)
    }
  }
}
let fleshBoxes: Boxes | null = null
function soften(geometry: THREE.BufferGeometry, bones: string[], body: THREE.Object3D | null) {
  const f = body && fleshOf(body)
  const at = geometry.attributes.position, joints = geometry.attributes.skinIndex as THREE.BufferAttribute | undefined, weights = geometry.attributes.skinWeight as THREE.BufferAttribute | undefined
  if (!f || !joints || !weights) return
  const skin = fleshBoxes ??= new Boxes(f.at, 0.05)
  const p = new THREE.Vector3()
  // The points in it, and how much each is in it.
  const ids: number[] = [], shares: number[] = []
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i)
    let share = 0
    for (const s of f.shoulders) {
      const d = s.distanceTo(p), over = p.y - s.y
      // (Not what stands over the shoulder: a hood, a high collar.)
      const k = (d <= NEAR ? 1 : d >= FAR ? 0 : 1 - (d - NEAR) / (FAR - NEAR)) * (over <= OVER ? 1 : over >= OVER * 2 ? 0 : 2 - over / OVER)
      if (k > share) share = k
    }
    if (share > 0) { ids.push(i); shares.push(share) }
  }
  const N = ids.length
  if (!N) return
  // The bones that come into it, numbered for here: the piece's own on these points, and the skin's.
  const slot = new Map<number, number>(), back: number[] = []
  const numbered = (bone: number) => { let c = slot.get(bone); if (c === undefined) { slot.set(bone, c = back.length); back.push(bone) } return c }
  for (const i of ids) for (let c = 0; c < 4; c++) if (weights.getComponent(i, c) > 0) numbered(joints.getComponent(i, c))
  // (A bone of the body's that the piece does not hang on is left out.)
  const mine = f.bones.map(n => { const b = bones.indexOf(n); return b < 0 ? -1 : numbered(b) }), B = back.length
  const place = new Float32Array(N * 3), off = new Float32Array(N), dense = new Float32Array(N * B), w = new Float32Array(B)
  const K = 8, near = new Int32Array(K), dist = new Float32Array(K)
  const nearer = (j: number) => {
    const dx = f.at[j * 3] - p.x, dy = f.at[j * 3 + 1] - p.y, dz = f.at[j * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz
    if (d >= dist[K - 1]) return
    let q = K - 1
    while (q > 0 && dist[q - 1] > d) { dist[q] = dist[q - 1]; near[q] = near[q - 1]; q-- }
    dist[q] = d; near[q] = j
  }
  for (let k = 0; k < N; k++) {
    const i = ids[k], share = shares[k]
    p.fromBufferAttribute(at, i)
    place[k * 3] = p.x; place[k * 3 + 1] = p.y; place[k * 3 + 2] = p.z
    // The skin's points nearest it, the nearest counting most (looked for close by, then further out).
    dist.fill(Infinity)
    skin.round(p.x, p.y, p.z, 1, nearer)
    if (dist[K - 1] > 0.05 * 0.05) { dist.fill(Infinity); skin.round(p.x, p.y, p.z, 3, nearer) }
    off[k] = Math.sqrt(dist[0])
    w.fill(0)
    let all = 0
    for (let q = 0; q < K && dist[q] < Infinity; q++) {
      const g = Math.exp(-(dist[q] - dist[0]) / (2 * 0.03 * 0.03))
      for (let c = 0; c < 4; c++) { const b = mine[f.joints[near[q] * 4 + c]], v = f.weights[near[q] * 4 + c] * g; if (b >= 0 && v > 0) { w[b] += v; all += v } }
    }
    const take = all > 0 ? share : 0
    if (all > 0) for (let b = 0; b < B; b++) dense[k * B + b] = w[b] * take / all
    for (let c = 0; c < 4; c++) { const v = weights.getComponent(i, c); if (v > 0) dense[k * B + slot.get(joints.getComponent(i, c))!] += v * (1 - take) }
  }
  // Then, where the cloth stands off the skin, each point's weights are spread among the cloth round it (in
  // space, not along the cloth: a piece can be in several skins and scraps, and they must go on moving as one).
  // The skin's change across the armpit is a quick one, and cloth hanging clear of it still broke there. Cloth
  // lying on the skin is left moving exactly as the skin does (a short sleeve's hem must stay on the arm: the
  // skin under a piece is not drawn). The cloth is gathered into small lumps first, so this is quick.
  const LUMP = 0.02, lumps = new Map<number, number>(), sums: number[] = [], counts: number[] = []
  for (let k = 0; k < N; k++) {
    const key = (Math.floor(place[k * 3] / LUMP) + 512) + (Math.floor(place[k * 3 + 1] / LUMP) + 512) * 1024 + (Math.floor(place[k * 3 + 2] / LUMP) + 512) * 1048576
    let l = lumps.get(key)
    if (l === undefined) { lumps.set(key, l = counts.length); counts.push(0); for (let c = 0; c < 3 + B; c++) sums.push(0) }
    counts[l]++
    const o = l * (3 + B)
    sums[o] += place[k * 3]; sums[o + 1] += place[k * 3 + 1]; sums[o + 2] += place[k * 3 + 2]
    for (let b = 0; b < B; b++) sums[o + 3 + b] += dense[k * B + b]
  }
  const L = counts.length, lumpAt = new Float32Array(L * 3)
  for (let l = 0; l < L; l++) for (let c = 0; c < 3; c++) lumpAt[l * 3 + c] = sums[l * (3 + B) + c] / counts[l]
  const cloth = new Boxes(lumpAt, SPREAD * 2.5), best: [number, number][] = []
  for (let k = 0; k < N; k++) {
    const i = ids[k], x = place[k * 3], y = place[k * 3 + 1], z = place[k * 3 + 2], o = k * B
    const share = shares[k] * Math.min(1, Math.max(0, (off[k] - CLEAR) / (CLEAR * 1.5)))
    if (share > 0) {
      w.fill(0)
      let all = 0
      cloth.round(x, y, z, 1, l => {
        const ex = lumpAt[l * 3] - x, ey = lumpAt[l * 3 + 1] - y, ez = lumpAt[l * 3 + 2] - z, d = ex * ex + ey * ey + ez * ez
        if (d > SPREAD * SPREAD * 6.25) return
        // (A lump's sum counts each of its points once.)
        const g = Math.exp(-d / (2 * SPREAD * SPREAD)), from = l * (3 + B) + 3
        for (let b = 0; b < B; b++) w[b] += sums[from + b] * g
        all += g * counts[l]
      })
      if (all > 0) for (let b = 0; b < B; b++) dense[o + b] = dense[o + b] * (1 - share) + w[b] / all * share
    }
    // Back onto the piece (each point's four heaviest bones).
    best.length = 0
    for (let b = 0; b < B; b++) if (dense[o + b] > 1e-4) best.push([back[b], dense[o + b]])
    best.sort((u, v) => v[1] - u[1]); best.length = Math.min(4, best.length)
    const total = best.reduce((t, u) => t + u[1], 0) || 1
    for (let c = 0; c < 4; c++) { joints.setComponent(i, c, best[c]?.[0] ?? 0); weights.setComponent(i, c, (best[c]?.[1] ?? 0) / total) }
  }
  joints.needsUpdate = true; weights.needsUpdate = true
}

const TUCKS: Slot[] = ['top', 'legs', 'feet', 'socks'], TUCKED = new Set(['RW_torso', 'RW_upperarms', 'RW_forearms', 'RW_hands', 'RW_legs', 'RW_shins', 'RW_feet', 'RW_skin'])
// The head's part comes down over the shoulders and the top of the chest: that much of it can be under a collar.
// Nothing of it above the base of the neck is ever hidden (a hood up must not take the face).
const NECK = 0.58
/** Skin under cloth is drawn this far in (metres). */
const SHRINK = 0.014
/** How far a hand put somewhere bends at the wrist (radians). */
const WRIST = 0.7
const SIDES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]
const trees = new WeakMap<THREE.BufferGeometry, MeshBVH>(), tucks = new Map<string, THREE.BufferGeometry>()
function tucked(part: string, base: THREE.BufferGeometry, cloths: { id: string; geometry: THREE.BufferGeometry }[]) {
  const index = base.index
  if (!cloths.length || !index) return base
  const key = `${part}|${cloths.map(c => c.id).sort().join(',')}`
  const had = tucks.get(key)
  if (had) return had
  const top = part === 'RW_skin' ? NECK + 0.1 : Infinity
  const at = base.attributes.position, out = base.attributes.normal as THREE.BufferAttribute | undefined, ray = new THREE.Ray()
  const forest = cloths.map(c => {
    let tree = trees.get(c.geometry)
    // (`indirect`: the piece's own triangles stay in their order; the studio counts on it.)
    if (!tree) trees.set(c.geometry, tree = new MeshBVH(c.geometry, { indirect: true }))
    return tree
  })
  /** Is this place on the skin (and which way it faces) inside a worn piece? */
  const inside = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    if (y > top) return false
    // (The back and sides of the neck go only by cloth lying close on them; the front of it and the jaw never go.)
    const neck = part === 'RW_skin' && y > NECK
    for (const tree of forest) {
      ray.origin.set(x, y, z)
      if (!neck) {
        let met = 0
        for (let d = 0; d < 4 && met + (4 - d) >= 3; d++) { ray.direction.copy(SIDES[d]); if (tree.raycastFirst(ray, THREE.DoubleSide, 0, 0.7)) met++ }
        if (met >= 3) return true
      }
      // Or cloth close over it, straight out from the skin (an open shirt's back by its armhole: two sides are open).
      if (out && nx * nx + ny * ny + nz * nz > 1e-8) {
        ray.direction.set(nx, ny, nz).normalize()
        if (!(neck && ray.direction.z > 0.2) && tree.raycastFirst(ray, THREE.DoubleSide, 0, 0.08)) return true
        // Or just under it: the skin stands a little proud of the cloth as they rest (a wrist through its cuff),
        // and the cloth is what should show.
        if (!neck) { ray.direction.negate(); if (tree.raycastFirst(ray, THREE.DoubleSide, 0, 0.025)) return true }
      }
    }
    return false
  }
  const under: number[] = new Array(at.count)
  for (let i = 0; i < at.count; i++) under[i] = inside(at.getX(i), at.getY(i), at.getZ(i), out ? out.getX(i) : 0, out ? out.getY(i) : 0, out ? out.getZ(i) : 0) ? 1 : 0
  // A triangle wholly under is not drawn. One partly under (from the bare wrist up under the cuff) is cut into
  // smaller ones, twice over, and those wholly under go: else a long one shows over the cloth as a spike
  // wherever the two do not lie alike. `made`: the corners that cutting adds, each halfway between two others.
  const made: [number, number][] = [], halves = new Map<number, number>(), keep: number[] = []
  const where = (i: number, c: number): number => i < at.count ? at.getComponent(i, c) : (where(made[i - at.count][0], c) + where(made[i - at.count][1], c)) / 2
  const facing = (i: number, c: number): number => !out ? 0 : i < at.count ? out.getComponent(i, c) : (facing(made[i - at.count][0], c) + facing(made[i - at.count][1], c)) / 2
  const half = (a: number, b: number) => {
    const k = a < b ? a * 4194304 + b : b * 4194304 + a
    let m = halves.get(k)
    if (m === undefined) {
      m = at.count + made.length; made.push([a, b]); halves.set(k, m)
      under[m] = inside(where(m, 0), where(m, 1), where(m, 2), facing(m, 0), facing(m, 1), facing(m, 2)) ? 1 : 0
    }
    return m
  }
  const cut = (a: number, b: number, c: number, depth: number) => {
    const n = under[a] + under[b] + under[c]
    if (n === 3) return
    if (n === 0 || depth === 0) { keep.push(a, b, c); return }
    const ab = half(a, b), bc = half(b, c), ca = half(c, a)
    cut(a, ab, ca, depth - 1); cut(ab, b, bc, depth - 1); cut(ca, bc, c, depth - 1); cut(ab, bc, ca, depth - 1)
  }
  for (let k = 0; k < index.count; k += 3) cut(index.getX(k), index.getX(k + 1), index.getX(k + 2), 2)
  const g = new THREE.BufferGeometry(), count = at.count + made.length
  for (const [name, attribute] of Object.entries(base.attributes)) {
    if (!made.length && name !== 'position') { g.setAttribute(name, attribute); continue }
    const size = attribute.itemSize, Kind = attribute.array.constructor as new (n: number) => THREE.TypedArray
    const a = new THREE.BufferAttribute(new Kind(count * size), size, attribute.normalized)
    for (let i = 0; i < at.count; i++) for (let c = 0; c < size; c++) a.setComponent(i, c, attribute.getComponent(i, c))
    if (name !== 'skinIndex' && name !== 'skinWeight') for (let m = 0; m < made.length; m++) for (let c = 0; c < size; c++) a.setComponent(at.count + m, c, (a.getComponent(made[m][0], c) + a.getComponent(made[m][1], c)) / 2)
    g.setAttribute(name, a)
  }
  // A new corner's bones: both its neighbours', half each, the four heaviest kept.
  const bones = g.attributes.skinIndex as THREE.BufferAttribute | undefined, weights = g.attributes.skinWeight as THREE.BufferAttribute | undefined
  if (bones && weights) for (let m = 0; m < made.length; m++) {
    const sum = new Map<number, number>()
    for (const from of made[m]) for (let c = 0; c < 4; c++) { const w = weights.getComponent(from, c); if (w > 0) sum.set(bones.getComponent(from, c), (sum.get(bones.getComponent(from, c)) ?? 0) + w / 2) }
    const best = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4), total = best.reduce((t, b) => t + b[1], 0) || 1
    for (let c = 0; c < 4; c++) { bones.setComponent(at.count + m, c, best[c]?.[0] ?? 0); weights.setComponent(at.count + m, c, (best[c]?.[1] ?? 0) / total) }
  }
  // What is left at the edges has its covered corners drawn in a little, so that when a limb turns they lie
  // inside the cloth.
  const drawn = g.attributes.position as THREE.BufferAttribute, face = g.attributes.normal as THREE.BufferAttribute | undefined
  if (face) for (let i = 0; i < count; i++) if (under[i]) {
    const nx = face.getX(i), ny = face.getY(i), nz = face.getZ(i), l = Math.hypot(nx, ny, nz) || 1
    drawn.setXYZ(i, drawn.getX(i) - nx / l * SHRINK, drawn.getY(i) - ny / l * SHRINK, drawn.getZ(i) - nz / l * SHRINK)
  }
  g.setIndex(keep); g.boundingBox = base.boundingBox; g.boundingSphere = base.boundingSphere
  if (tucks.size > 40) tucks.clear()
  tucks.set(key, g)
  return g
}
/** A colour held under the bloom: the paler it is the more it is held, or white cloth and pale skin blow out. */
export function held(hex: number) {
  const c = new THREE.Color(hex), lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  return c.multiplyScalar(0.72 * Math.min(1, (0.32 / Math.max(lum, 0.01)) ** 0.9))
}

type Driven = { bone: THREE.Bone; rest: THREE.Quaternion; at: THREE.Vector3; world: THREE.Quaternion; inv: THREE.Quaternion; up: THREE.Quaternion }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), e = new THREE.Euler()
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), t = new THREE.Quaternion(), v = new THREE.Vector3()
const r1 = new THREE.Vector3(), r2 = new THREE.Vector3(), r3 = new THREE.Vector3(), r4 = new THREE.Vector3(), r5 = new THREE.Vector3(), r6 = new THREE.Vector3(), r7 = new THREE.Vector3(), r8 = new THREE.Vector3()
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), qh = new THREE.Quaternion()
/** The model's half turn in the root (it faces +z in its file), put back on a rest kept without it. */
const HALF = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
const NONE = {}
export type PedParts = { skin: THREE.Material; eye: THREE.Material; /** A whole figure's own hands (Jooka's), if it has them apart from its picture. */ hands?: THREE.Material }

/** Folded away on your own body: the neck and all above it, and both arms. */
const FOLDED = ['SKEL_Neck_1', 'SKEL_L_UpperArm', 'SKEL_R_UpperArm']
/** Held as they rest on your own body, so the chest stays under you however far a clip leans it. */
const UPRIGHT = ['SKEL_Spine0', 'SKEL_Spine1', 'SKEL_Spine2', 'SKEL_Spine3']

export class PedRig {
  /** Stands with its feet at the origin, facing -z like everything that runs here. */
  readonly root = new THREE.Group()
  private bones = new Map<string, Driven>()
  private meshes: THREE.SkinnedMesh[] = []
  private worn = new Map<Slot, { id: string; mesh: THREE.SkinnedMesh; material: THREE.MeshStandardMaterial }>()
  private want = new Map<Slot, string>()
  private art: Art | null = null
  /** Dressed: a piece is on in every slot. Until then the ped is not shown at all. */
  get dressed() { return !!this.who || SLOTS.every(s => this.worn.has(s) || (BARE[s] && !this.want.get(s))) }
  /** A piece could not be had: the ped cannot be shown dressed, so it is not shown. */
  broken = false

  /** `who`: the runner the player dresses, or a whole figure (see `Who`): no clothes go on it, nothing of it is hidden. */
  constructor(readonly who: Who = '') {
    const model = clone(templates.get(who)!)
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
        this.bones.set(b.name, { bone: b, rest: b.quaternion.clone(), at: b.position.clone(), world, inv: world.clone().invert(), up: b.parent!.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn).invert() })
      }
    })
  }

  /** Its own body: each mesh by the name of the material it came with. What a worn piece covers is not drawn. */
  wear(parts: PedParts) {
    for (const m of this.meshes) {
      const name = ((m.userData.was ??= (m.material as THREE.Material).name) as string)
      m.material = name === JOOKA_HANDS ? parts.hands ?? parts.skin : name.includes('eye') ? parts.eye : parts.skin
    }
    this.cover()
  }
  private cover() {
    if (this.who) return
    const hidden = new Set<string>()
    for (const s of SLOTS) { const w = this.worn.get(s); if (w) for (const n of covers(s, w.id)) hidden.add(n) }
    for (const m of this.meshes) m.visible = !hidden.has(m.userData.was as string)
    const cloths = TUCKS.flatMap(slot => { const w = this.worn.get(slot); return w ? [{ id: `${slot}-${w.id}`, geometry: w.mesh.geometry }] : [] })
    for (const m of this.meshes) {
      const base = (m.userData.base ??= m.geometry) as THREE.BufferGeometry, part = m.userData.was as string | undefined
      m.geometry = m.visible && part && TUCKED.has(part) ? tucked(part, base, cloths) : base
    }
  }

  /**
   * Put on what `wear` names in each slot ('' for none, where a slot may be bare), each in its colour. Pieces
   * come in as they load; `changed` is called each time one goes on. `over`: a material to make every piece
   * of (glass, chrome...), or null for its own cloth.
   */
  dress(wear: Record<Slot, string>, dye: Record<Slot, number>, over: THREE.Material | null, changed: () => void, mine = false, art: Art | null = null) {
    if (this.who) return
    this.art = art

    for (const slot of SLOTS) {
      const key = wear[slot]
      this.want.set(slot, key)
      const have = this.worn.get(slot)
      if (!key) { if (have) { have.mesh.removeFromParent(); have.material.dispose(); this.worn.delete(slot); this.cover() } continue }
      if (have?.id === key) { this.colour(have.material, slot, key, have.mesh.geometry, dye[slot], mine); have.mesh.material = over ?? have.material; continue }
      void loadCut(slot, key).then(cut => {
        if (!cut) { this.broken = true; changed(); return }
        if (this.want.get(slot) !== key) return
        const old = this.worn.get(slot)
        if (old) { old.mesh.removeFromParent(); old.material.dispose() }
        const metal = !!piece(slot, key)?.metal
        const material = new THREE.MeshStandardMaterial({ roughness: metal ? 0.28 : slot === 'hair' ? 0.6 : 0.9, metalness: metal ? 0.95 : 0, envMapIntensity: metal ? 1.1 : 0.3, side: piece(slot, key)?.side === 'front' ? THREE.FrontSide : THREE.DoubleSide })
        this.colour(material, slot, key, cut.geometry, dye[slot], mine)
        const mesh = new THREE.SkinnedMesh(cut.geometry, over ?? material)
        const bones = cut.bones.map(n => this.bones.get(n)?.bone).filter((b): b is THREE.Bone => !!b)
        if (bones.length !== cut.bones.length) { this.broken = true; changed(); return }
        // On the ped's own bones, beside its own body, so one move moves both.
        this.meshes[0].parent!.add(mesh)
        mesh.bind(new THREE.Skeleton(bones, cut.inverses), this.meshes[0].bindMatrix)
        mesh.frustumCulled = false; mesh.renderOrder = 5
        this.worn.set(slot, { id: key, mesh, material })
        this.cover(); changed()
      })
    }
  }
  /** A piece's cloth: its plain colour, or (on the player's own runner) what they have made on it. */
  private colour(material: THREE.MeshStandardMaterial, slot: Slot, key: string, geometry: THREE.BufferGeometry, dye: number, mine: boolean) {
    const sent = this.art?.[artKey(slot, key)]
    if (mine && slot !== 'hair' && hasDesign(slot, key)) {
      const d = design(slot, key, geometry, dye)
      if (material.map !== d.texture) { material.map = d.texture; material.needsUpdate = true }
      material.color.setHex(0xffffff)
    } else if (sent) {
      // Another runner's piece, with the picture they sent of what they made on it.
      const t = artTexture(sent)
      if (material.map !== t) { material.map = t; material.needsUpdate = true }
      material.color.setHex(0xffffff)
    } else {
      if (material.map) { material.map = null; material.needsUpdate = true }
      material.color.copy(held(dye))
    }
  }
  /** The geometry of what is worn in a slot (for the clothes studio), once it is on. */
  wornGeometry(slot: Slot) { return this.worn.get(slot)?.mesh.geometry ?? null }
  /** Every material on it that is its own cloth (for fading a ghost). */
  get cloths() { return [...this.worn.values()].map(w => w.material) }

  /** Turn a bone from its rest by a rotation given in the model's space (x: its left, y: up, z: ahead). */
  private turn(name: string, by: THREE.Quaternion) {
    const b = this.bones.get(name)
    if (b) b.bone.quaternion.copy(b.rest).multiply(t.copy(b.inv).multiply(by).multiply(b.world))
  }

  // The clip being played, and the pose it is leaving (for a moment the two are mixed).
  private clip: Clip | null = null
  private time = 0
  private pose: Float32Array | null = null
  private left: Float32Array | null = null
  private mix = 1
  private driven: (Driven | undefined)[] | null = null
  /** The clip being played, and whether a clip that does not loop has run out. */
  get playing() { return this.clip?.name ?? '' }
  get over() { return !!this.clip && !this.clip.loop && this.time >= this.clip.length }
  /** How far into its clip it is, in the clip's own seconds. */
  get at() { return this.time }
  /** Start the clip it is playing again from the top. */
  restart() { this.time = 0 }

  /**
   * Play a move by name for `dt` more seconds at `rate`. A new name starts that clip (over a short mix from
   * the pose it was in); the same name carries on. False if the clips are not here (the stride in code is used).
   */
  move(name: string, dt: number, rate = 1, mixTime = 0.16, how: { from?: number; to?: number; hold?: number; soft?: boolean } = NONE) {
    const all = clipsReady()
    if (!all) { void loadClips(); return false }
    const clip = all.clips.get(name)
    if (!clip) return false
    const n = all.bones.length * 4 + 3
    this.driven ??= all.bones.map(b => this.bones.get(b))
    this.pose ??= new Float32Array(n)
    const leave = () => { if (this.clip) { this.left ??= new Float32Array(n); this.left.set(this.pose!); this.mix = 0 } }
    if (clip !== this.clip) { leave(); this.clip = clip; this.time = how.from ?? 0 }
    else this.time += dt * rate
    if (clip.loop) this.time %= clip.length
    // Held where it is told to wait; or, for a clip that is not a loop but is played like one, round again softly.
    else if (how.hold !== undefined) this.time = Math.min(this.time, how.hold)
    else if (how.soft && this.time >= (how.to ?? clip.length)) { leave(); this.time = how.from ?? 0 }
    sample(all, clip, this.time, this.pose)
    if (this.mix < 1 && this.left) {
      this.mix = Math.min(1, this.mix + dt / mixTime)
      const u = this.mix * this.mix * (3 - 2 * this.mix), p = this.pose, l = this.left
      for (let i = 0; i < n - 3; i += 4) {
        const s = l[i] * p[i] + l[i + 1] * p[i + 1] + l[i + 2] * p[i + 2] + l[i + 3] * p[i + 3] < 0 ? -u : u
        let x = l[i] * (1 - u) + p[i] * s, y = l[i + 1] * (1 - u) + p[i + 1] * s, z = l[i + 2] * (1 - u) + p[i + 2] * s, w = l[i + 3] * (1 - u) + p[i + 3] * s
        const len = Math.hypot(x, y, z, w) || 1; x /= len; y /= len; z /= len; w /= len
        p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = w
      }
      for (let i = n - 3; i < n; i++) p[i] = l[i] * (1 - u) + p[i] * u
    }
    const p = this.pose
    this.driven.forEach((d, i) => {
      if (!d) return
      d.bone.quaternion.set(p[i * 4], p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3])
      // The hips' travel goes on the two bones the whole body hangs from.
      if (i < 2) d.bone.position.copy(d.at).add(v.set(p[n - 3], p[n - 2], p[n - 1]).applyQuaternion(d.up))
    })
    return true
  }

  /**
   * For your own body under your own eyes: the head and neck and both arms are folded away to nothing (the
   * camera is where the head would be; the first-person arms are drawn apart), and the back is held straight
   * over the hips, so that when you look down you see your chest, your legs and your shoes, never down your
   * own collar.
   */
  firstPerson(arms: boolean | 'L' = false) {
    for (const name of FOLDED) this.bones.get(name)?.bone.scale.setScalar(arms && name !== 'SKEL_Neck_1' && (arms === true || name === 'SKEL_L_UpperArm') ? 1 : 1e-4)
    for (const name of UPRIGHT) { const b = this.bones.get(name); if (b) b.bone.quaternion.copy(b.rest) }
    // (With the arms out the shoulders rest too: the hands are put where they go from there, alike on both sides.)
    if (arms) {
      for (const name of ['SKEL_L_Clavicle', 'SKEL_R_Clavicle']) { const b = this.bones.get(name); if (b) b.bone.quaternion.copy(b.rest) }
      // And the chest is square over the feet whatever the hips do in the clip (a fall turns and tips them).
      const spine = this.bones.get('SKEL_Spine0')
      if (spine) {
        this.root.updateWorldMatrix(true, false); spine.bone.parent!.updateWorldMatrix(true, false)
        this.root.getWorldQuaternion(q).multiply(HALF).multiply(spine.world)
        spine.bone.quaternion.copy(spine.bone.parent!.getWorldQuaternion(t).invert().multiply(q))
      }
    }
  }

  /** For the checks: how far each hand's place was from its shoulder, in arm lengths (over 1 is out of reach). */
  readonly reached = [0, 0]
  private handAxes = new Map<string, { f: THREE.Vector3; n: THREE.Vector3 } | null>()
  /** A hand's own directions: along the fingers, and out of the palm (worked out once from how it rests). */
  private handAxis(side: 'L' | 'R') {
    let a = this.handAxes.get(side)
    if (a !== undefined) return a
    const hand = this.bones.get(`SKEL_${side}_Hand`), mid = this.bones.get(`SKEL_${side}_Finger20`), index = this.bones.get(`SKEL_${side}_Finger10`), little = this.bones.get(`SKEL_${side}_Finger40`)
    a = null
    if (hand && mid && index && little) {
      const f = mid.at.clone().normalize(), across = index.at.clone().sub(little.at)
      // Fingers ahead and palm down, a left hand's first finger is on its right: the palm is fingers x across. A
      // right hand is its mirror.
      const n = side === 'L' ? new THREE.Vector3().crossVectors(f, across) : new THREE.Vector3().crossVectors(across, f)
      a = { f, n: n.normalize() }
    }
    this.handAxes.set(side, a)
    return a
  }
  /**
   * Put a hand somewhere (your own hands on an edge or a wall): the arm bends at the elbow to bring the wrist
   * to `target`, as near as it reaches, the elbow kept towards `pole`; the hand lies with its fingers along
   * `fingers` and its palm towards `palm`. All in the world. After the clip and `firstPerson(true)`.
   */
  reach(side: 'L' | 'R', target: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, pole: THREE.Vector3) {
    const up = this.bones.get(`SKEL_${side}_UpperArm`)?.bone, fore = this.bones.get(`SKEL_${side}_Forearm`)?.bone, hand = this.bones.get(`SKEL_${side}_Hand`)?.bone
    if (!up || !fore || !hand) return
    up.scale.setScalar(1)
    up.parent!.updateWorldMatrix(true, false); up.updateWorldMatrix(false, true)
    const S = r1.setFromMatrixPosition(up.matrixWorld), E = r2.setFromMatrixPosition(fore.matrixWorld), H = r3.setFromMatrixPosition(hand.matrixWorld)
    const a = E.distanceTo(S), b = H.distanceTo(E)
    const to = r4.copy(target).sub(S); this.reached[side === 'L' ? 0 : 1] = to.length() / (a + b)
    const d = Math.max(Math.abs(a - b) + 0.01, Math.min((a + b) * 0.995, to.length()))
    to.normalize()
    const cos = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))), sin = Math.sqrt(1 - cos * cos)
    const side_ = r5.copy(pole).addScaledVector(to, -pole.dot(to))
    if (side_.lengthSq() < 1e-6) side_.set(0, -1, 0).addScaledVector(to, to.y)
    side_.normalize()
    const elbow = r6.copy(S).addScaledVector(to, a * cos).addScaledVector(side_, a * sin)
    const aim = (bone: THREE.Bone, from: THREE.Vector3, want: THREE.Vector3) => {
      q.setFromUnitVectors(from, want).multiply(bone.getWorldQuaternion(q2))
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(t).invert().multiply(q))
      bone.updateWorldMatrix(false, true)
    }
    aim(up, r7.copy(E).sub(S).normalize(), r8.copy(elbow).sub(S).normalize())
    E.setFromMatrixPosition(fore.matrixWorld); H.setFromMatrixPosition(hand.matrixWorld)
    aim(fore, r7.copy(H).sub(E).normalize(), r8.copy(S).addScaledVector(to, d).sub(E).normalize())
    const axes = this.handAxis(side)
    if (!axes) return
    // The hand: its fingers' and its palm's own directions turned onto the ones asked for.
    // (No further back at the wrist than a wrist goes with its skin whole: the fingers lie between the forearm's
    // line and where they were asked to lie.)
    const F = r7.copy(fingers).normalize(), lie = r5.copy(S).addScaledVector(to, d).sub(E).normalize(), bend = Math.acos(Math.max(-1, Math.min(1, F.dot(lie))))
    if (bend > WRIST) { q.setFromUnitVectors(lie, F); t.identity().slerp(q, WRIST / bend); F.copy(lie).applyQuaternion(t) }
    const P = r8.copy(palm).addScaledVector(F, -palm.dot(F)).normalize()
    const n = r5.copy(axes.n).addScaledVector(axes.f, -axes.n.dot(axes.f)).normalize()
    m1.makeBasis(axes.f, n, r6.crossVectors(axes.f, n)); m2.makeBasis(F, P, r4.crossVectors(F, P))
    qh.setFromRotationMatrix(m2.multiply(m1.transpose()))
    // The forearm turns with the hand (as a real one does), so the wrist is not wrung: most of the turn about
    // the forearm's own line, between how it lies and how it would lie with the wrist straight, goes to it.
    const rest = this.bones.get(`SKEL_${side}_Hand`)!.rest, line = r4.copy(S).addScaledVector(to, d).sub(E).normalize()
    fore.getWorldQuaternion(q2)
    q.copy(qh).multiply(t.copy(rest).invert()).multiply(t.copy(q2).invert())
    const along = q.x * line.x + q.y * line.y + q.z * line.z
    q.set(line.x * along, line.y * along, line.z * along, q.w)
    if (q.lengthSq() > 1e-8) {
      q.normalize(); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      t.identity().slerp(q, 0.7).multiply(q2)
      fore.quaternion.copy(fore.parent!.getWorldQuaternion(q).invert().multiply(t))
      fore.updateWorldMatrix(false, true)
    }
    hand.quaternion.copy(hand.parent!.getWorldQuaternion(t).invert().multiply(qh))
    // The fingers lie as they rest: open, a little bent (not as the clip has them, which is a fall's).
    for (let finger = 0; finger < 5; finger++) for (let joint = 0; joint < 3; joint++) { const b = this.bones.get(`SKEL_${side}_Finger${finger}${joint}`); if (b) b.bone.quaternion.copy(b.rest) }
    hand.updateWorldMatrix(false, true)
  }

  /** Turn a bone on from the pose it is in: radians about x, y and z, axes that lie along the body's at rest and go with the bone (look/emotes.ts). */
  nudge(name: string, x: number, y: number, z: number) {
    const b = this.bones.get(name)
    if (b) b.bone.quaternion.multiply(t.copy(b.inv).multiply(q.setFromEuler(e.set(x, y, z))).multiply(b.world))
  }
  private breath = 0
  /** Standing: the chest rises and falls a little, on top of the pose it is in. */
  breathe(dt: number) {
    this.breath += dt
    const s = Math.sin(this.breath * 1.7)
    for (const [name, by] of [['SKEL_Spine2', -0.02], ['SKEL_Spine3', -0.016], ['SKEL_Neck_1', 0.022], ['SKEL_L_Clavicle', -0.012], ['SKEL_R_Clavicle', -0.012]] as const) {
      const b = this.bones.get(name)
      if (b) b.bone.quaternion.multiply(t.copy(b.inv).multiply(q.setFromAxisAngle(X, s * by)).multiply(b.world))
    }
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
