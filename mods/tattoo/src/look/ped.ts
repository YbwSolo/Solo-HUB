import * as THREE from 'three'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'
import { gltf } from '../engine/assets'
import { retargetAll } from './retarget'

export type Body = 'male' | 'female'
export const FACE_SHAPES = [
  ['head', 'Head size'], ['width', 'Head width'], ['forehead', 'Forehead'], ['brow', 'Brow ridge'],
  ['cheekbones', 'Cheekbones'], ['cheeks', 'Cheek fullness'], ['nose', 'Nose length'], ['noseWidth', 'Nose width'],
  ['bridge', 'Nose bridge'], ['lips', 'Lips'], ['jaw', 'Jaw width'], ['chin', 'Chin length'], ['chinWidth', 'Chin width'], ['ears', 'Ears'],
] as const
export type Shape = typeof FACE_SHAPES[number][0]

export type Look = {
  body: Body
  face: Partial<Record<Shape, number>>   // -1..1
  sculpt?: number[]                     // the brush's own pushes, packed [index, dx, dy, dz, ...]
  skin: number                          // 0 (lightest) .. 1 (deepest)
  top: string; topColour: string; bottom: string; bottomColour: string; shoes: string; shoesColour: string
  hair: string; hairColour: string
  brows: string; beard: string; beardColour: string
  height: number                        // 0.9 .. 1.1
}
export const DEFAULT_LOOK: Look = { body: 'male', face: {}, skin: 0.35, top: 'tee', topColour: '#1c1c22', bottom: 'joggers', bottomColour: '#2a2f3a', shoes: 'trainers', shoesColour: '#e8e4dc', hair: 'short', hairColour: '#1a1410', brows: 'natural', beard: 'stubble', beardColour: '#1a1410', height: 1 }

let moves: { clips: THREE.AnimationClip[]; root: THREE.Object3D } | null = null
const perBody = new Map<string, THREE.AnimationClip[]>()
export async function clips(): Promise<{ clips: THREE.AnimationClip[]; root: THREE.Object3D }> {
  if (!moves) { const g = await gltf('assets/moves.glb'); moves = { clips: g.animations, root: g.scene } }
  return moves
}

// Head geometry is read in the body's bind space: a box round the head's own vertices.
type HeadFrame = { centre: THREE.Vector3; size: THREE.Vector3; front: number; verts: number[]; nose: number }

// From fair to deep: a ramp of real-looking skin tones (linear colour).
const TONES = ['#f3d6c4', '#e8bb9a', '#d29f7a', '#b07a55', '#8a5a3c', '#5e3b27', '#3b2418'].map(h => new THREE.Color(h).convertSRGBToLinear())
export function skinColour(s: number) {
  const x = Math.min(0.999, Math.max(0, s)) * (TONES.length - 1), i = Math.floor(x)
  return TONES[i].clone().lerp(TONES[i + 1], x - i)
}

export class Ped {
  root = new THREE.Group()
  mesh!: THREE.SkinnedMesh
  bones: Record<string, THREE.Bone> = {}
  mixer!: THREE.AnimationMixer
  actions: Record<string, THREE.AnimationAction> = {}
  current: THREE.AnimationAction | null = null
  head!: HeadFrame
  look: Look
  private shapeIndex: Record<string, number> = {}
  private sculptIdx = -1
  private uniforms = {
    skinTone: { value: new THREE.Color(1, 1, 1) },
    skinRef: { value: 0.2 }, toneOn: { value: 1 },
  }
  extras: THREE.Object3D[] = []
  // a second shader change on the body (the tattoo patch), run after the body's own
  extraShader: ((sh: THREE.WebGLProgramParametersWithUniforms) => void) | null = null

  constructor(look: Look) { this.look = { ...look, face: { ...look.face } } }

  async load() {
    const g = await gltf(`assets/${this.look.body}.glb`)
    const obj = SkeletonUtils.clone(g.scene)
    this.root.add(obj)
    obj.traverse(o => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.mesh = o as THREE.SkinnedMesh
      if ((o as THREE.Bone).isBone) this.bones[o.name.replace(/^mixamorig:?/, '')] = o as THREE.Bone
    })
    this.mesh.castShadow = true; this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    // Each body gets its own geometry: its face is its own.
    this.mesh.geometry = this.mesh.geometry.clone()
    this.mesh.material = (this.mesh.material as THREE.MeshStandardMaterial).clone()
    this.findHead()
    this.buildShapes()
    this.patchMaterial()
    this.measureSkin()
    this.mixer = new THREE.AnimationMixer(obj)
    let mine = perBody.get(this.look.body)
    if (!mine) { const m = await clips(); mine = retargetAll(this.mesh, m.root, m.clips); perBody.set(this.look.body, mine) }
    for (const c of mine) this.actions[c.name] = this.mixer.clipAction(c)
    this.apply()
    return this
  }

  bone(n: string) { return this.bones[n] }

  play(name: string, fade = 0.35, loop = true) {
    const a = this.actions[name]; if (!a) return
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop
    if (this.current && this.current !== a) a.crossFadeFrom(this.current, fade, false)
    a.play(); this.current = a
  }
  update(dt: number) { this.mixer?.update(dt) }

  // --- the head: which vertices are the head's, and a frame round them ---
  private findHead() {
    const geo = this.mesh.geometry
    const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight
    const bones = this.mesh.skeleton.bones
    const hi = bones.findIndex(b => /Head$/.test(b.name)), ni = bones.findIndex(b => /Neck$/.test(b.name)), fi = bones.findIndex(b => /headfront/i.test(b.name))
    const verts: number[] = []
    const box = new THREE.Box3()
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      let w = 0
      for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k); if (b === hi || b === fi) w += sw.getComponent(i, k); if (b === ni) w += 0.4 * sw.getComponent(i, k) }
      if (w > 0.5) { verts.push(i); box.expandByPoint(v.fromBufferAttribute(pos, i)) }
    }
    const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3())
    // Which way is the face? The side with the nose sticks out furthest at mid height.
    let zp = -Infinity, zn = Infinity
    for (const i of verts) { v.fromBufferAttribute(pos, i); const h = (v.y - box.min.y) / size.y; if (h > 0.35 && h < 0.6 && Math.abs(v.x - centre.x) < size.x * 0.1) { zp = Math.max(zp, v.z); zn = Math.min(zn, v.z) } }
    void zp; void zn
    const toe = this.bindPos('LeftToeBase'), foot = this.bindPos('LeftFoot')
    const front = toe.z - foot.z >= 0 ? 1 : -1
    this.head = { centre, size, front, verts, nose: 0.5 }
    // the nose tip: the most forward point near the middle; every face landmark is measured from it
    let best = -Infinity, nv = 0.5
    for (const i of verts) { v.fromBufferAttribute(pos, i); const l = this.hl(v); if (Math.abs(l.u) < 0.15 && l.v > 0.2 && l.v < 0.8 && l.w > best) { best = l.w; nv = l.v } }
    this.head.nose = nv
  }

  // Head-local coordinates of a vertex: u across (-1..1), v up (0..1), w towards the face (-1..1).
  private hl(p: THREE.Vector3) {
    const h = this.head
    const raw = (p.y - (h.centre.y - h.size.y / 2)) / h.size.y
    return { u: (p.x - h.centre.x) / (h.size.x / 2), v: raw - (h.nose ?? 0.46) + 0.46, w: h.front * (p.z - h.centre.z) / (h.size.z / 2) }
  }

  private buildShapes() {
    const geo = this.mesh.geometry, pos = geo.attributes.position
    const n = pos.count, H = this.head
    const bump = (x: number, c: number, r: number) => { const d = (x - c) / r; return d * d < 1 ? (1 - d * d) * (1 - d * d) : 0 }
    const sx = H.size.x / 2, sy = H.size.y, sz = H.size.z / 2, f = H.front
    const p = new THREE.Vector3()
    const make = (fn: (u: number, v: number, w: number, out: THREE.Vector3) => void) => {
      const arr = new Float32Array(n * 3), o = new THREE.Vector3()
      for (const i of H.verts) {
        p.fromBufferAttribute(pos, i); const { u, v, w } = this.hl(p)
        o.set(0, 0, 0); fn(u, v, w, o)
        arr[i * 3] = o.x * sx; arr[i * 3 + 1] = o.y * sy; arr[i * 3 + 2] = o.z * sz * f
      }
      return new THREE.BufferAttribute(arr, 3)
    }
    const front = (w: number, from = 0.2) => Math.max(0, Math.min(1, (w - from) / (1 - from)))
    const shapes: Record<Shape, THREE.BufferAttribute> = {
      head: make((u, v, w, o) => { const k = 0.08 * Math.min(1, v * 3); o.set(u * k, (v - 0.15) * k, w * k) }),
      width: make((u, v, _w, o) => o.set(u * 0.12 * Math.min(1, v * 2.5), 0, 0)),
      forehead: make((_u, v, w, o) => { const k = Math.max(0, (v - 0.68) / 0.32); o.set(0, 0.07 * k, 0.03 * k * front(w)) }),
      brow: make((u, v, w, o) => o.set(0, 0.01 * bump(v, 0.66, 0.08), 0.09 * bump(v, 0.66, 0.08) * bump(u, 0, 0.75) * front(w, 0.4))),
      cheekbones: make((u, v, w, o) => { const b = bump(v, 0.5, 0.12) * bump(Math.abs(u), 0.62, 0.35) * front(w, -0.2); o.set(Math.sign(u) * 0.1 * b, 0.01 * b, 0.04 * b) }),
      cheeks: make((u, v, w, o) => { const b = bump(v, 0.36, 0.13) * bump(Math.abs(u), 0.55, 0.4) * front(w, -0.1); o.set(Math.sign(u) * 0.09 * b, 0, 0.05 * b) }),
      nose: make((u, v, w, o) => { const b = bump(u, 0, 0.28) * bump(v, 0.46, 0.14) * front(w, 0.7); o.set(0, -0.03 * b, 0.12 * b) }),
      noseWidth: make((u, v, w, o) => { const b = bump(v, 0.42, 0.08) * bump(u, 0, 0.35) * front(w, 0.6); o.set(u * 0.35 * b, 0, 0) }),
      bridge: make((u, v, w, o) => { const b = bump(u, 0, 0.18) * bump(v, 0.54, 0.08) * front(w, 0.7); o.set(0, 0, 0.1 * b) }),
      lips: make((u, v, w, o) => { const b = bump(u, 0, 0.42) * bump(v, 0.3, 0.06) * front(w, 0.6); o.set(0, 0, 0.08 * b) }),
      jaw: make((u, v, w, o) => { const b = Math.max(0, 1 - Math.abs(v - 0.2) / 0.22) * bump(Math.abs(u), 0.75, 0.45) * (0.5 + 0.5 * front(w, -0.6)); o.set(Math.sign(u) * 0.13 * b, 0, 0) }),
      chin: make((u, v, w, o) => { const b = bump(u, 0, 0.45) * Math.max(0, 1 - v / 0.22) * front(w, 0.2); o.set(0, -0.08 * b, 0.05 * b) }),
      chinWidth: make((u, v, w, o) => { const b = Math.max(0, 1 - v / 0.22) * bump(u, 0, 0.6) * front(w, 0.2); o.set(u * 0.25 * b, 0, 0) }),
      ears: make((u, v, w, o) => { const b = Math.max(0, (Math.abs(u) - 0.82) / 0.18) * bump(v, 0.5, 0.18) * bump(w, -0.1, 0.5); o.set(Math.sign(u) * 0.2 * b, 0.04 * b, 0) }),
    }
    geo.morphAttributes.position = []
    for (const [k, attr] of Object.entries(shapes)) { this.shapeIndex[k] = geo.morphAttributes.position.length; geo.morphAttributes.position.push(attr) }
    this.sculptIdx = geo.morphAttributes.position.length
    geo.morphAttributes.position.push(new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geo.morphTargetsRelative = true
    this.mesh.updateMorphTargets()
    this.mesh.morphTargetInfluences!.fill(0)
    this.mesh.morphTargetInfluences![this.sculptIdx] = 1
    if (this.look.sculpt) this.setSculpt(this.look.sculpt)
  }

  // --- the brush: push or pull the face where you press ---
  sculptAt(vertex: number, strength: number, radius: number, dir?: THREE.Vector3) {
    const geo = this.mesh.geometry, pos = geo.attributes.position, nor = geo.attributes.normal
    const attr = geo.morphAttributes.position![this.sculptIdx] as THREE.BufferAttribute
    const c = new THREE.Vector3().fromBufferAttribute(pos, vertex)
    const p = new THREE.Vector3(), nn = new THREE.Vector3()
    const r = radius * this.head.size.y
    for (const i of this.head.verts) {
      p.fromBufferAttribute(pos, i); const d = p.distanceTo(c); if (d > r) continue
      const k = (1 - d / r); const fall = k * k * (3 - 2 * k) * strength * this.head.size.y * 0.02
      if (dir) nn.copy(dir); else nn.fromBufferAttribute(nor, i)
      attr.setXYZ(i, attr.getX(i) + nn.x * fall, attr.getY(i) + nn.y * fall, attr.getZ(i) + nn.z * fall)
    }
    // keep pushes within reason: a face, not a balloon
    const lim = this.head.size.y * 0.06
    for (const i of this.head.verts) { const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i), l = Math.hypot(x, y, z); if (l > lim) attr.setXYZ(i, x / l * lim, y / l * lim, z / l * lim) }
    attr.needsUpdate = true
    this.syncExtras()
  }
  smoothSculpt(vertex: number, radius: number) {
    // Relax the pushes near the brush towards their average: undo a lump without starting over.
    const geo = this.mesh.geometry, pos = geo.attributes.position
    const attr = geo.morphAttributes.position![this.sculptIdx] as THREE.BufferAttribute
    const c = new THREE.Vector3().fromBufferAttribute(pos, vertex), p = new THREE.Vector3(), r = radius * this.head.size.y
    for (const i of this.head.verts) { p.fromBufferAttribute(pos, i); const d = p.distanceTo(c); if (d > r) continue; const k = 0.25 * (1 - d / r); attr.setXYZ(i, attr.getX(i) * (1 - k), attr.getY(i) * (1 - k), attr.getZ(i) * (1 - k)) }
    attr.needsUpdate = true
    this.syncExtras()
  }
  getSculpt(): number[] {
    const attr = this.mesh.geometry.morphAttributes.position![this.sculptIdx] as THREE.BufferAttribute, out: number[] = []
    for (const i of this.head.verts) { const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i); if (x || y || z) out.push(i, +x.toFixed(4), +y.toFixed(4), +z.toFixed(4)) }
    return out
  }
  setSculpt(data: number[]) {
    const attr = this.mesh.geometry.morphAttributes.position![this.sculptIdx] as THREE.BufferAttribute
    ;(attr.array as Float32Array).fill(0)
    for (let k = 0; k + 3 < data.length; k += 4) attr.setXYZ(data[k], data[k + 1], data[k + 2], data[k + 3])
    attr.needsUpdate = true
  }
  clearSculpt() { this.setSculpt([]); this.syncExtras() }

  // --- colours: skin tone and clothes, read from the body's own painted texture ---
  private patchMaterial() {
    const m = this.mesh.material as THREE.MeshStandardMaterial
    const U = this.uniforms
    m.customProgramCacheKey = () => 'ped' + (this.extraShader ? 'x' : '')
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBodyH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyH = position.y;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 skinTone; uniform float skinRef, toneOn; varying float vBodyH;
        uniform float hipY, kneeY, ankleY, wristY;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          float skin = smoothstep(0.0, 0.08, c.r - c.b) * smoothstep(0.95, 0.6, sat) * smoothstep(0.02, 0.08, mx);
          float lum = dot(c, vec3(0.299, 0.587, 0.114));
          vec3 toned = skinTone * clamp(lum / skinRef, 0.25, 2.2);
          diffuseColor.rgb = mix(c, toned, skin * toneOn);
        }`)
      sh.uniforms.hipY = { value: this.hipY }; sh.uniforms.kneeY = { value: 0 }; sh.uniforms.ankleY = { value: this.ankleY }; sh.uniforms.wristY = { value: 0 }
      this.extraShader?.(sh)
    }
    m.needsUpdate = true
  }
  private get hipY() { return this.bindY('Hips') + 0.03 * this.scaleUnit }
  private get ankleY() { return this.bindY('LeftFoot') + 0.06 * this.scaleUnit }
  private get scaleUnit() { return this.head ? this.head.size.y / 0.25 : 1 }
  bindPos(name: string) {
    const i = this.mesh.skeleton.bones.findIndex(b => b.name.replace(/^mixamorig:?/, '') === name)
    if (i < 0) return new THREE.Vector3()
    return new THREE.Vector3().setFromMatrixPosition(this.mesh.skeleton.boneInverses[i].clone().invert())
  }
  private bindY(name: string) {
    const i = this.mesh.skeleton.bones.findIndex(b => b.name.replace(/^mixamorig:?/, '') === name)
    if (i < 0) return 0
    const inv = this.mesh.skeleton.boneInverses[i]
    return new THREE.Vector3().setFromMatrixPosition(inv.clone().invert()).y
  }

  private measureSkin() {
    const img = (this.mesh.material as THREE.MeshStandardMaterial).map?.image as CanvasImageSource & { width: number; height: number } | undefined
    if (!img || !img.width) return
    const c = document.createElement('canvas'); c.width = c.height = 64
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 64, 64)
    const d = g.getImageData(0, 0, 64, 64).data
    let sum = 0, n = 0
    for (let i = 0; i < d.length; i += 4) {
      const r = (d[i] / 255) ** 2.2, gg = (d[i + 1] / 255) ** 2.2, b = (d[i + 2] / 255) ** 2.2
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = (mx - mn) / Math.max(mx, 1e-3)
      if (r - b > 0.02 && sat < 0.9 && mx > 0.03) { sum += 0.299 * r + 0.587 * gg + 0.114 * b; n++ }
    }
    if (n > 20) this.uniforms.skinRef.value = sum / n * 1.15
  }

  apply() {
    const L = this.look, inf = this.mesh.morphTargetInfluences!
    for (const [k, i] of Object.entries(this.shapeIndex)) inf[i] = (L.face as Record<string, number>)[k] ?? 0
    // skin: a gentle ramp from fair to deep, relative to how the body was painted
    this.uniforms.skinTone.value.copy(skinColour(L.skin))
    this.root.scale.setScalar(L.height)
    this.syncExtras()
  }

  // Hair, brows and beard follow the face: they copy its shape keys.
  syncExtras() {
    const inf = this.mesh.morphTargetInfluences
    for (const e of this.extras) e.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.morphTargetInfluences && inf) for (let i = 0; i < inf.length; i++) m.morphTargetInfluences[i] = inf[i] })
  }

  // Shell meshes made from the body's own triangles: they skin, and change shape, with it.
  shell(name: string, pick: (u: number, v: number, w: number) => number, offset: number | ((u: number, v: number, w: number) => number), material: THREE.Material, uv?: (u: number, v: number, w: number) => [number, number]) {
    const pos = this.mesh.geometry.attributes.position, p = new THREE.Vector3(), hs = this.head.size.y
    const at = (i: number) => this.hl(p.fromBufferAttribute(pos, i))
    return this.grow(name, this.head.verts,
      i => { const { u, v, w } = at(i); return pick(u, v, w) },
      i => { const { u, v, w } = at(i); return (typeof offset === 'number' ? offset : offset(u, v, w)) * hs },
      i => { const { u, v, w } = at(i); return uv ? uv(u, v, w) : [u * 0.5 + 0.5, v] }, material)
  }
  // Which bone moves a vertex most.
  boneOf(i: number): string {
    const si = this.mesh.geometry.attributes.skinIndex, sw = this.mesh.geometry.attributes.skinWeight
    let best = 0, bi = 0
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k) } }
    return this.mesh.skeleton.bones[bi].name.replace(/^mixamorig:?/, '')
  }
  // Clothes: grown over the whole body by bone and height; offsets in metres.
  bodyShell(name: string, pick: (bone: string, p: THREE.Vector3) => number, offset: (bone: string, p: THREE.Vector3) => number, material: THREE.Material, uv: (bone: string, p: THREE.Vector3) => [number, number]) {
    const pos = this.mesh.geometry.attributes.position, p = new THREE.Vector3()
    const all = Array.from({ length: pos.count }, (_, i) => i)
    return this.grow(name, all, i => pick(this.boneOf(i), p.fromBufferAttribute(pos, i)), i => offset(this.boneOf(i), p.fromBufferAttribute(pos, i)), i => uv(this.boneOf(i), p.fromBufferAttribute(pos, i)), material)
  }
  private grow(name: string, cand: number[], keepFn: (i: number) => number, offFn: (i: number) => number, uvFn: (i: number) => [number, number], material: THREE.Material) {
    const geo = this.mesh.geometry
    const pos = geo.attributes.position, nor = geo.attributes.normal, idx = geo.index!
    const keep = new Float32Array(pos.count).fill(-1)
    for (const i of cand) { const k = keepFn(i); if (k > 0) keep[i] = k }
    const map = new Map<number, number>(), tri: number[] = []
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2)
      if (keep[a] < 0 || keep[b] < 0 || keep[c] < 0) continue
      for (const vtx of [a, b, c]) { if (!map.has(vtx)) map.set(vtx, map.size); tri.push(map.get(vtx)!) }
    }
    const m = map.size, p = new THREE.Vector3()
    const P = new Float32Array(m * 3), N = new Float32Array(m * 3), UV = new Float32Array(m * 2), SI = new Uint16Array(m * 4), SW = new Float32Array(m * 4), A = new Float32Array(m)
    const morphs = (geo.morphAttributes.position || []).map(() => new Float32Array(m * 3))
    for (const [src, dst] of map) {
      p.fromBufferAttribute(pos, src)
      const off = offFn(src)
      const nx = nor.getX(src), ny = nor.getY(src), nz = nor.getZ(src)
      P[dst * 3] = p.x + nx * off; P[dst * 3 + 1] = p.y + ny * off; P[dst * 3 + 2] = p.z + nz * off
      N[dst * 3] = nx; N[dst * 3 + 1] = ny; N[dst * 3 + 2] = nz
      const t = uvFn(src); UV[dst * 2] = t[0]; UV[dst * 2 + 1] = t[1]
      A[dst] = keep[src]
      for (let k = 0; k < 4; k++) { SI[dst * 4 + k] = geo.attributes.skinIndex.getComponent(src, k); SW[dst * 4 + k] = geo.attributes.skinWeight.getComponent(src, k) }
      morphs.forEach((arr, mi) => { const at = geo.morphAttributes.position![mi]; arr[dst * 3] = at.getX(src); arr[dst * 3 + 1] = at.getY(src); arr[dst * 3 + 2] = at.getZ(src) })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.setAttribute('amount', new THREE.BufferAttribute(A, 1))
    g.setIndex(tri)
    if (morphs.length) { g.morphAttributes.position = morphs.map(a => new THREE.BufferAttribute(a, 3)); g.morphTargetsRelative = true }
    const sm = new THREE.SkinnedMesh(g, material); sm.name = name
    sm.bind(this.mesh.skeleton, this.mesh.bindMatrix)
    sm.frustumCulled = false; sm.castShadow = true; sm.receiveShadow = true
    sm.updateMorphTargets()
    this.mesh.parent!.add(sm)
    this.extras.push(sm)
    this.syncExtras()
    return sm
  }
  dropExtras(prefix: string) {
    this.extras = this.extras.filter(e => { if (e.name.startsWith(prefix)) { e.parent?.remove(e); (e as THREE.Mesh).geometry.dispose(); return false } return true })
  }
}
