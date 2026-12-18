import * as THREE from 'three'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'
import { gltf } from '../engine/assets'
import { retargetAll } from './retarget'
import { turn, twoBone } from './ik'

export type Body = 'male' | 'female'
export const FACE_SHAPES = [
  ['headWidth', 'Head width', 'Head'], ['headLength', 'Head length', 'Head'], ['headShape', 'Round / square', 'Head'], ['headFat', 'Face fullness', 'Head'], ['age', 'Age', 'Head'],
  ['forehead', 'Forehead height', 'Brow'], ['foreheadSlope', 'Forehead slope', 'Brow'], ['browHeight', 'Brow height', 'Brow'], ['browAngle', 'Brow angle', 'Brow'],
  ['eyeSize', 'Eye size', 'Eyes'], ['eyeSpacing', 'Eye spacing', 'Eyes'], ['eyeHeight', 'Eye height', 'Eyes'], ['eyeTilt', 'Eye tilt', 'Eyes'], ['eyeFold', 'Eyelid fold', 'Eyes'], ['eyeBags', 'Under the eyes', 'Eyes'],
  ['noseWidth', 'Nose width', 'Nose'], ['noseLength', 'Nose length', 'Nose'], ['noseHump', 'Bridge hump', 'Nose'], ['noseTip', 'Tip up / down', 'Nose'], ['nostrils', 'Nostrils', 'Nose'], ['noseDepth', 'Nose depth', 'Nose'],
  ['mouthWidth', 'Mouth width', 'Mouth'], ['upperLip', 'Upper lip', 'Mouth'], ['lowerLip', 'Lower lip', 'Mouth'], ['mouthHeight', 'Mouth height', 'Mouth'], ['mouthCorners', 'Mouth corners', 'Mouth'],
  ['cheekbones', 'Cheekbones', 'Jaw'], ['cheeks', 'Cheeks', 'Jaw'], ['jaw', 'Jaw', 'Jaw'], ['chinWidth', 'Chin width', 'Jaw'], ['chinHeight', 'Chin height', 'Jaw'], ['chinOut', 'Chin forward', 'Jaw'],
  ['ears', 'Ear size', 'Ears'], ['earsOut', 'Ears out', 'Ears'], ['neck', 'Neck', 'Ears'],
] as const
export const EXPRESSIONS = ['blink', 'smile', 'wince', 'talk'] as const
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
  outfit?: string                       // a fitted MakeHuman outfit, or 'none' for the separate pieces
  outfitTint?: string
}
export const DEFAULT_LOOK: Look = { body: 'male', face: {}, skin: 0.35, top: 'tee', topColour: '#1c1c22', bottom: 'joggers', bottomColour: '#2a2f3a', shoes: 'shoes05', shoesColour: '#ffffff', hair: 'short02', hairColour: '#1a1410', brows: 'eyebrow001', beard: 'stubble', beardColour: '#1a1410', height: 1, outfit: 'tee', outfitTint: '#ffffff' }

let moves: { clips: THREE.AnimationClip[]; root: THREE.Object3D } | null = null
const perBody = new Map<string, THREE.AnimationClip[]>()
export async function clips(): Promise<{ clips: THREE.AnimationClip[]; root: THREE.Object3D }> {
  if (!moves) { const g = await gltf('assets/moves.glb'); moves = { clips: g.animations, root: g.scene }; g.scene.traverse(o => { o.userData.rest = [o.position.clone(), o.quaternion.clone()] }) }
  // put the source back at rest: a retarget before this one left it mid-move
  moves.root.traverse(o => { const r = o.userData.rest; if (r) { o.position.copy(r[0]); o.quaternion.copy(r[1]) } })
  moves.root.updateMatrixWorld(true)
  return moves
}

// Head geometry is read in the body's bind space: a box round the head's own vertices.
type HeadFrame = { centre: THREE.Vector3; size: THREE.Vector3; front: number; verts: number[]; nose: number }

// From fair to deep: a ramp of real-looking skin tones (linear colour).
const TONES = ['#f2d8ca', '#e4c0a8', '#cfa184', '#ad7f63', '#865c45', '#5f4030', '#3d2a20'].map(h => new THREE.Color(h).convertSRGBToLinear())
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
  private sculptIdx = -1
  private uniforms = {
    skinTone: { value: new THREE.Color(1, 1, 1) },
    skinRef: { value: 0.2 }, toneOn: { value: 1 },
    // hair painted onto the skin: stubble, a buzz, a fade, the shadow under styled hair
    beardType: { value: 0 }, beardCol: { value: new THREE.Color(0.05, 0.04, 0.03) },
    gloveOn: { value: 0 }, gloveCol: { value: new THREE.Color(0.012, 0.012, 0.014) },
    scalpType: { value: 0 }, scalpCol: { value: new THREE.Color(0.05, 0.04, 0.03) },
  }
  // on: true / false, or how far on (0 to 1) while they are being pulled on
  gloves(on: boolean | number, colour = '#141417') { this.uniforms.gloveOn.value = typeof on === 'number' ? on : on ? 1 : 0; this.uniforms.gloveCol.value.set(colour).convertSRGBToLinear() }
  paint(beard: number, beardCol: string, scalp: number, scalpCol: string) {
    const U = this.uniforms
    U.beardType.value = beard; U.beardCol.value.set(beardCol).convertSRGBToLinear()
    U.scalpType.value = scalp; U.scalpCol.value.set(scalpCol).convertSRGBToLinear()
  }
  extras: THREE.Object3D[] = []
  parts: THREE.SkinnedMesh[] = []
  bindK = 1
  // a second shader change on the body (the tattoo patch), run after the body's own
  extraShader: ((sh: THREE.WebGLProgramParametersWithUniforms) => void) | null = null

  constructor(look: Look) { this.look = { ...look, face: { ...look.face } } }

  async load() {
    const g = await gltf(`assets/h-${this.look.body}.glb`)
    const obj = SkeletonUtils.clone(g.scene)
    this.root.add(obj)
    const skinned: THREE.SkinnedMesh[] = []
    obj.traverse(o => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh)
      if ((o as THREE.Bone).isBone) this.bones[o.name.replace(/^mixamorig:?/, '')] = o as THREE.Bone
    })
    this.mesh = skinned.find(m => /body/i.test((m.material as THREE.Material).name)) ?? skinned[0]
    for (const m of skinned) if (m !== this.mesh) {
      m.frustumCulled = false; m.castShadow = true
      const mat = (m.material as THREE.MeshStandardMaterial).clone(); m.material = mat; mat.alphaHash = false
      if (/lash/i.test(mat.name)) { mat.alphaTest = 0.4; mat.alphaHash = false; mat.transparent = false; m.castShadow = false }
      if (/high-poly|eye/i.test(mat.name) && !/lash/i.test(mat.name)) { mat.roughness = 0.12; mat.envMapIntensity = 1.4; mat.alphaTest = 0.5; mat.transparent = false; m.castShadow = false }
      if (/teeth|tongue/i.test(mat.name)) { mat.roughness = 0.35 }
      this.parts.push(m)
    }
    // stand on the floor: the file's origin is wherever the rig put it
    obj.updateMatrixWorld(true)
    const posed = new THREE.Box3().setFromObject(this.mesh)
    const feet = posed.min.y

    obj.position.y -= feet
    this.mesh.castShadow = true; this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    // Each body gets its own geometry: its face is its own.
    this.mesh.geometry = this.mesh.geometry.clone()
    this.mesh.material = (this.mesh.material as THREE.MeshStandardMaterial).clone()
    this.findHead()
    this.buildShapes()
    this.patchMaterial()
    this.measureSkin()
    this.measureHands()
    for (const [n, b] of Object.entries(this.bones)) this.bindQ[n] = b.quaternion.clone()
    this.measureHinges()
    this.mixer = new THREE.AnimationMixer(obj)
    let mine = perBody.get(this.look.body)
    if (!mine) { const m = await clips(); mine = retargetAll(this.mesh, m.root, m.clips); perBody.set(this.look.body, mine) }
    for (const c of mine) this.actions[c.name] = this.mixer.clipAction(c)
    this.apply()
    return this
  }

  bone(n: string) { return this.bones[n] }
  // The palm's own direction, in the hand bone's frame, measured at rest: palms face the thighs there.
  palm: Record<string, THREE.Vector3> = {}
  bindQ: Record<string, THREE.Quaternion> = {}
  // Bend the fingers of one hand: each finger's three joints, in radians, towards the palm.
  curl(side: 'Left' | 'Right', bend: Partial<Record<'Thumb' | 'Index' | 'Middle' | 'Ring' | 'Pinky', [number, number, number]>>, spread = 0) {
    const hand = this.bones[side + 'Hand']; if (!hand || !this.palm[side]) return
    const names = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const
    this.rest(...names.flatMap(f => [1, 2, 3].map(j => `${side}Hand${f}${j}`)))
    const n = this.palm[side].clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion())).normalize()
    const a = new THREE.Vector3(), b = new THREE.Vector3()
    names.forEach((f, fi) => {
      const k = bend[f]; if (!k) return
      for (let j = 1; j <= 3; j++) {
        const bone = this.bones[`${side}Hand${f}${j}`], next = bone?.children.find(c => (c as THREE.Bone).isBone)
        if (!bone) continue
        bone.getWorldPosition(a); (next ?? bone).getWorldPosition(b)
        const d = next ? b.sub(a).normalize() : new THREE.Vector3(0, 1, 0).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()))
        // the thumb folds across the palm rather than into it
        const towards = f === 'Thumb' ? n.clone().lerp(this.handAxisWorld(side), 0.5).normalize() : n
        const axis = d.clone().cross(towards).normalize()
        if (axis.lengthSq() > 1e-6) turn(bone, axis, k[j - 1])
        if (j === 1 && spread && f !== 'Thumb') turn(bone, n, (fi - 2.2) * spread * (side === 'Left' ? 1 : -1))
      }
    })
  }
  // Each finger joint's hinge, measured at rest, in its parent's frame: so a pose is the same numbers whatever
  // the hand is doing. bend folds the finger towards the palm, spread opens it sideways, roll turns it about itself.
  private hinges: Record<string, { bend: THREE.Vector3; spread: THREE.Vector3; roll: THREE.Vector3 }> = {}
  // every bone's turn in the body's own space at rest, for poses made in Blender (look/posefile)
  bindWQ: Record<string, THREE.Quaternion> = {}
  private measureHinges() {
    this.root.updateMatrixWorld(true)
    const rq = this.root.getWorldQuaternion(new THREE.Quaternion()).invert()
    for (const [n, b] of Object.entries(this.bones)) this.bindWQ[n] = rq.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion()))
    for (const S of ['Left', 'Right'] as const) {
      const hand = this.bones[S + 'Hand']; if (!hand || !this.palm[S]) continue
      const hq = hand.getWorldQuaternion(new THREE.Quaternion())
      const n = this.palm[S].clone().applyQuaternion(hq), ax = this.handAxis[S].clone().applyQuaternion(hq)
      for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (let j = 1; j <= 3; j++) {
        const b = this.bones[`${S}Hand${f}${j}`]; if (!b || !b.parent) continue
        const next = b.children.find(c => (c as THREE.Bone).isBone)
        const a = b.getWorldPosition(new THREE.Vector3())
        const d = next ? next.getWorldPosition(new THREE.Vector3()).sub(a).normalize() : new THREE.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()))
        const towards = f === 'Thumb' ? n.clone().lerp(ax, 0.35).normalize() : n
        const bend = d.clone().cross(towards).normalize()
        const pinv = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
        // spread: about the palm's normal, signed so + opens away from the middle finger's line towards the thumb
        this.hinges[`${S}Hand${f}${j}`] = { bend: bend.applyQuaternion(pinv), spread: n.clone().applyQuaternion(pinv), roll: d.clone().applyQuaternion(pinv) }
      }
    }
  }
  // A whole hand's pose: per finger [bend1, bend2, bend3, spread, roll], radians, from rest.
  handPose(side: 'Left' | 'Right', pose: Partial<Record<'Thumb' | 'Index' | 'Middle' | 'Ring' | 'Pinky', number[]>>) {
    const q = new THREE.Quaternion(), t = new THREE.Quaternion()
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const) {
      const v = pose[f] ?? [0, 0, 0, 0, 0]
      for (let j = 1; j <= 3; j++) {
        const name = `${side}Hand${f}${j}`, b = this.bones[name], h = this.hinges[name]; if (!b || !h) continue
        q.setFromAxisAngle(h.bend, v[j - 1] ?? 0)
        if (j === 1) { q.multiply(t.setFromAxisAngle(h.spread, (v[3] ?? 0) * (side === 'Left' ? 1 : -1))); q.multiply(t.setFromAxisAngle(h.roll, (v[4] ?? 0) * (side === 'Left' ? 1 : -1))) }
        b.quaternion.copy(q).multiply(this.bindQ[name])
      }
    }
    this.bones[side + 'Hand']?.updateMatrixWorld(true)
  }
  // The hand's own frame in the world: x towards the fingers, y out of the palm, z across (x cross y), at the wrist.
  handFrame(side: 'Left' | 'Right') {
    const h = this.bones[side + 'Hand'], q = h.getWorldQuaternion(new THREE.Quaternion())
    const x = this.handAxis[side].clone().applyQuaternion(q).normalize()
    const y = this.palm[side].clone().applyQuaternion(q); y.sub(x.clone().multiplyScalar(y.dot(x))).normalize()
    const z = new THREE.Vector3().crossVectors(x, y)
    return { o: h.getWorldPosition(new THREE.Vector3()), m: new THREE.Matrix4().makeBasis(x, y, z) }
  }
  // Standing easy: breathing, a little sway, arms hanging at the sides (the rest pose holds them out).
  stand(t: number, phase = 0) {
    this.rest('Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand')
    const tt = t + phase
    this.bones.Spine1?.rotateX(Math.sin(tt * 1.6) * 0.012); this.bones.Spine2?.rotateZ(Math.sin(tt * 0.45) * 0.01); this.bones.Head?.rotateY(Math.sin(tt * 0.3) * 0.08)
    this.root.updateMatrixWorld(true)
    const q = this.root.getWorldQuaternion(new THREE.Quaternion())
    for (const S of ['Left', 'Right']) {
      const sh = this.bones[S + 'Arm'].getWorldPosition(new THREE.Vector3())
      const side = new THREE.Vector3(S === 'Left' ? 1 : -1, 0, 0).applyQuaternion(q), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const hand = sh.clone().addScaledVector(side, 0.1).add(new THREE.Vector3(0, -0.56 * this.look.height, 0)).addScaledVector(fwd, 0.04)
      twoBone(this.bones[S + 'Arm'], this.bones[S + 'ForeArm'], this.bones[S + 'Hand'], hand, sh.clone().addScaledVector(fwd, -0.4).addScaledVector(side, 0.2))
    }
  }
  handAxisWorld(side: string) { return this.handAxis[side].clone().applyQuaternion(this.bones[side + 'Hand'].getWorldQuaternion(new THREE.Quaternion())).normalize() }
  palmWorld(side: string) { return this.palm[side].clone().applyQuaternion(this.bones[side + 'Hand'].getWorldQuaternion(new THREE.Quaternion())).normalize() }
  // Put bones back to their rest turn (before IK, so a limb never has to swing half a circle and twist)
  rest(...names: string[]) { for (const n of names) { const b = this.bones[n]; if (b && this.bindQ[n]) b.quaternion.copy(this.bindQ[n]) } this.root.updateMatrixWorld(true) }
  handAxis: Record<string, THREE.Vector3> = {}
  private measureHands() {
    this.root.updateMatrixWorld(true)
    const hips = this.bones.Hips.getWorldPosition(new THREE.Vector3())
    for (const S of ['Left', 'Right']) {
      const h = this.bones[S + 'Hand'], m = this.bones[S + 'HandMiddle1']
      if (!h || !m) continue
      const hp = h.getWorldPosition(new THREE.Vector3()), mp = m.getWorldPosition(new THREE.Vector3())
      const along = mp.clone().sub(hp).normalize()
      // the palm's side, from the knuckles: pinky to index runs towards the thumb; the palm faces the way the
      // fingers curl (mirror-wise for the two hands)
      const ix = this.bones[S + 'HandIndex1']?.getWorldPosition(new THREE.Vector3()), px = this.bones[S + 'HandPinky1']?.getWorldPosition(new THREE.Vector3())
      let n: THREE.Vector3
      if (ix && px) { const across = ix.sub(px); n = across.clone().cross(along).multiplyScalar(S === 'Left' ? -1 : 1); n.sub(along.clone().multiplyScalar(n.dot(along))).normalize() }
      else { const toBody = new THREE.Vector3(hips.x - hp.x, 0, 0); n = toBody.sub(along.clone().multiplyScalar(toBody.dot(along))).normalize() }
      const inv = h.getWorldQuaternion(new THREE.Quaternion()).invert()
      this.palm[S] = n.applyQuaternion(inv).normalize()
      this.handAxis[S] = along.applyQuaternion(inv).normalize()
    }
  }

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
    const F = new Float32Array(pos.count * 3).fill(-9)
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const l = this.hl(v); F[i * 3] = l.u; F[i * 3 + 1] = Math.max(-4, l.v); F[i * 3 + 2] = l.w }
    geo.setAttribute('faceUVW', new THREE.BufferAttribute(F, 3))
    geo.setAttribute('hidden', new THREE.BufferAttribute(new Float32Array(pos.count), 1))
    // how much of each vertex is hand: where a glove goes (to just past the wrist)
    const G = new Float32Array(pos.count), handBones = new Set(bones.map((b, i) => /Hand/.test(b.name) ? i : -1).filter(i => i >= 0))
    const wristL = this.bindPos('LeftHand'), wristR = this.bindPos('RightHand'), elL = this.bindPos('LeftForeArm'), elR = this.bindPos('RightForeArm')
    for (let i = 0; i < pos.count; i++) {
      let w = 0
      for (let k = 0; k < 4; k++) if (handBones.has(si.getComponent(i, k))) w += sw.getComponent(i, k)
      // the cuff: a few centimetres up the forearm
      v.fromBufferAttribute(pos, i)
      for (const [wr, el] of [[wristL, elL], [wristR, elR]] as const) { const d = wr.clone().sub(el), t = v.clone().sub(el).dot(d) / d.lengthSq(); if (t > 0.87 && v.distanceTo(wr) < 0.12) w = Math.max(w, 1) }
      G[i] = w
    }
    geo.setAttribute('gloveW', new THREE.BufferAttribute(G, 1))
  }

  // Head-local coordinates of a vertex: u across (-1..1), v up (0..1), w towards the face (-1..1).
  private hl(p: THREE.Vector3) {
    const h = this.head
    const raw = (p.y - (h.centre.y - h.size.y / 2)) / h.size.y
    return { u: (p.x - h.centre.x) / (h.size.x / 2), v: raw - (h.nose ?? 0.46) + 0.46, w: h.front * (p.z - h.centre.z) / (h.size.z / 2) }
  }

  private buildShapes() {
    const geo = this.mesh.geometry, n = geo.attributes.position.count
    if (!geo.morphAttributes.position) geo.morphAttributes.position = []
    geo.morphTargetsRelative = true
    this.sculptIdx = geo.morphAttributes.position.length
    geo.morphAttributes.position.push(new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    const dict = { ...(this.mesh.morphTargetDictionary ?? {}) }
    this.mesh.updateMorphTargets()
    dict.sculpt = this.sculptIdx
    this.mesh.morphTargetDictionary = dict
    this.mesh.morphTargetInfluences!.fill(0)
    this.mesh.morphTargetInfluences![this.sculptIdx] = 1
    if (this.look.sculpt) this.setSculpt(this.look.sculpt)
  }
  // a pose of the face, 0..1, on top of its shape (a blink, a smile, a wince)
  expr: Record<string, number> = {}
  // every mesh that wears the face: the body, its eyes and teeth, hair, brows, beard
  private faces(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [this.mesh, ...this.parts]
    for (const e of this.extras) e.traverse(o => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh) })
    return out
  }
  private setKeys(m: THREE.Mesh) {
    const d = m.morphTargetDictionary, inf = m.morphTargetInfluences
    if (!d || !inf) return
    const F = this.look.face as Record<string, number>
    for (const [name] of FACE_SHAPES) {
      const v = F[name] ?? 0
      if (d[name + '-'] !== undefined) inf[d[name + '-']] = Math.max(0, -v)
      if (d[name + '+'] !== undefined) inf[d[name + '+']] = Math.max(0, v)
    }
    for (const x of EXPRESSIONS) if (d['x-' + x] !== undefined) inf[d['x-' + x]] = this.expr[x] ?? 0
    if (m !== this.mesh && d.sculpt !== undefined) inf[d.sculpt] = 1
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
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBodyH; attribute vec3 faceUVW; varying vec3 vFace; attribute float hidden; varying float vHide; attribute float gloveW; varying float vGlove;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyH = position.y; vFace = faceUVW; vHide = hidden; vGlove = gloveW;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 skinTone; uniform float skinRef, toneOn; varying float vBodyH;
        uniform float hipY, kneeY, ankleY, wristY;
        varying vec3 vFace; varying float vHide; varying float vGlove; uniform float gloveOn; uniform vec3 gloveCol;
        uniform float beardType, scalpType; uniform vec3 beardCol, scalpCol;
        float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float band(float x, float a, float b, float e) { return smoothstep(a - e, a + e, x) * (1.0 - smoothstep(b - e, b + e, x)); }
        // short hairs: a dot in most cells of a fine grid, each a little different
        float hairs(vec2 uv, float density) {
          vec2 g = uv * 1100.0, c = floor(g), f = fract(g) - 0.5;
          float blur = smoothstep(0.35, 0.9, max(fwidth(g.x), fwidth(g.y)));
          float r = hh(c), o = hh(c + 7.1);
          vec2 d = f - (vec2(r, o) - 0.5) * 0.5;
          float dot1 = 1.0 - smoothstep(0.12, 0.32, length(d * vec2(1.0, 0.55)));
          return mix(dot1 * step(1.0 - density, r), density * 0.6, blur);
        }
        float beardMask(vec3 f) {
          float u = abs(f.x), v = f.y, w = f.z;
          if (v < -5.0) return 0.0;
          float face = smoothstep(-0.35, -0.1, w);
          float mouth = 1.0 - band(v, 0.285, 0.335, 0.012) * (1.0 - smoothstep(0.24, 0.3, u)) * smoothstep(0.55, 0.7, w);
          float lip = 1.0;
          float t = beardType;
          if (t < 0.5) return 0.0;
          if (t < 4.5) { // stubble, short, full, (4) heavy stubble: cheeks down to the neck
            float top = 0.44 - 0.12 * max(0.0, u - 0.6);
            float cheek = 1.0 - band(v, 0.34, 0.6, 0.03) * (1.0 - smoothstep(0.5, 0.66, u));
            return face * mouth * (1.0 - smoothstep(top - 0.03, top + 0.02, v)) * smoothstep(t > 2.5 && t < 3.5 ? -0.22 : 0.03, t > 2.5 && t < 3.5 ? -0.1 : 0.1, v) * cheek;
          }
          if (t < 5.5) return face * mouth * (1.0 - smoothstep(0.26, 0.32, u)) * (1.0 - smoothstep(0.34, 0.38, v)) * smoothstep(-0.02, 0.05, v) * smoothstep(0.2, 0.4, w); // goatee
          if (t < 6.5) return mouth * (1.0 - smoothstep(0.3, 0.36, u)) * band(v, 0.335, 0.385, 0.012) * smoothstep(0.45, 0.6, w); // moustache
          return face * band(v, 0.0, 0.42, 0.03) * (smoothstep(0.55, 0.66, u) + (1.0 - smoothstep(0.12, 0.17, v))) * smoothstep(-0.2, -0.05, w); // chin strap
        }
        float scalpMask(vec3 f) {
          float u = abs(f.x), v = f.y, w = f.z;
          if (v < -5.0 || scalpType < 0.5) return 0.0;
          float frontLine = 0.79 - 0.08 * u;
          float line = mix(mix(0.42, 0.57, smoothstep(-0.35, -0.1, w)), frontLine, smoothstep(0.15, 0.4, w));
          float ears = 1.0 - (smoothstep(0.78, 0.86, u) * (1.0 - smoothstep(0.6, 0.66, v)) * smoothstep(-0.5, -0.3, w));
          if (scalpType > 2.5) line += 0.05 * smoothstep(0.0, 0.4, w);
          float m = smoothstep(line - 0.015, line + 0.025, v) * ears;
          if (scalpType > 1.5 && scalpType < 2.5) m *= mix(0.25, 1.0, smoothstep(0.62, 0.8, v)); // fade
          return m;
        }`)
        .replace('void main() {', 'void main() {\n  if (vHide > 0.5) discard;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.62, smoothstep(0.5, 0.72, vGlove) * gloveOn);')
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          float skin = smoothstep(0.0, 0.08, c.r - c.b) * smoothstep(0.95, 0.6, sat) * smoothstep(0.02, 0.08, mx);
          float lum = dot(c, vec3(0.299, 0.587, 0.114));
          vec3 toned = skinTone * clamp(lum / skinRef, 0.25, 2.2);
          diffuseColor.rgb = mix(c, toned, skin * toneOn);
          float bm = beardMask(vFace), sm = scalpMask(vFace);
          if (bm > 0.0) {
            float dens = beardType < 1.5 ? 0.55 : beardType < 2.5 ? 0.85 : beardType < 3.5 ? 0.97 : 0.75;
            float hs = hairs(vMapUv, dens * bm);
            float shadow = bm * (beardType < 1.5 ? 0.22 : 0.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, beardCol * 1.4, shadow);
            diffuseColor.rgb = mix(diffuseColor.rgb, beardCol, hs * 0.85);
          }
          { float g = smoothstep(0.5, 0.72, vGlove) * gloveOn; diffuseColor.rgb = mix(diffuseColor.rgb, gloveCol, g); }
          if (sm > 0.0) {
            float hs = hairs(vMapUv * 1.3, sm * (scalpType > 2.5 ? 1.0 : 0.92));
            diffuseColor.rgb = mix(diffuseColor.rgb, scalpCol * 1.3, sm * (scalpType > 2.5 ? 0.92 : 0.7));
            diffuseColor.rgb = mix(diffuseColor.rgb, scalpCol, hs * 0.8);
          }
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
    return new THREE.Vector3().setFromMatrixPosition(this.mesh.skeleton.boneInverses[i].clone().invert()).multiplyScalar(this.bindK)
  }
  private bindY(name: string) {
    const i = this.mesh.skeleton.bones.findIndex(b => b.name.replace(/^mixamorig:?/, '') === name)
    if (i < 0) return 0
    const inv = this.mesh.skeleton.boneInverses[i]
    return new THREE.Vector3().setFromMatrixPosition(inv.clone().invert()).y * this.bindK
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
    const L = this.look
    this.uniforms.skinTone.value.copy(skinColour(L.skin))
    this.root.scale.setScalar(L.height)
    this.syncExtras()
  }
  setExpr(name: string, v: number) { this.expr[name] = v; for (const m of this.faces()) this.setKeys(m) }

  // Everything on the face copies its shape keys, by name.
  syncExtras() { for (const m of this.faces()) this.setKeys(m) }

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
    // keepFn gives each vertex a margin: above 0 inside the piece, below 0 outside. A triangle across the edge is kept
    // and cut along the line where the margin is 0, so edges are smooth curves, not the mesh's own stair-steps.
    const keep = new Float32Array(pos.count).fill(-1)
    for (const i of cand) keep[i] = keepFn(i)
    const map = new Map<number, number>(), tri: number[] = []
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2)
      const hi = Math.max(keep[a], keep[b], keep[c]), lo = Math.min(keep[a], keep[b], keep[c])
      if (hi <= 0 || lo < -0.5) continue
      for (const vtx of [a, b, c]) { if (!map.has(vtx)) map.set(vtx, map.size); tri.push(map.get(vtx)!) }
    }
    const m = map.size, p = new THREE.Vector3()
    const P = new Float32Array(m * 3), N = new Float32Array(m * 3), UV = new Float32Array(m * 2), SI = new Uint16Array(m * 4), SW = new Float32Array(m * 4), A = new Float32Array(m)
    const all = geo.morphAttributes.position || [], dict = this.mesh.morphTargetDictionary ?? {}
    const names = Object.keys(dict).sort((x, y) => dict[x] - dict[y])
    const used = all.map((at, mi) => { if (mi === this.sculptIdx) return true; for (const src of map.keys()) if (at.getX(src) || at.getY(src) || at.getZ(src)) return true; return false })
    const morphs = all.map(() => new Float32Array(used.length ? m * 3 : 0))
    for (const [src, dst] of map) {
      p.fromBufferAttribute(pos, src)
      const off = offFn(src)
      const nx = nor.getX(src), ny = nor.getY(src), nz = nor.getZ(src)
      P[dst * 3] = p.x + nx * off; P[dst * 3 + 1] = p.y + ny * off; P[dst * 3 + 2] = p.z + nz * off
      N[dst * 3] = nx; N[dst * 3 + 1] = ny; N[dst * 3 + 2] = nz
      const t = uvFn(src); UV[dst * 2] = t[0]; UV[dst * 2 + 1] = t[1]
      A[dst] = keep[src]
      for (let k = 0; k < 4; k++) { SI[dst * 4 + k] = geo.attributes.skinIndex.getComponent(src, k); SW[dst * 4 + k] = geo.attributes.skinWeight.getComponent(src, k) }
      morphs.forEach((arr, mi) => { if (!used[mi]) return; const at = all[mi]; arr[dst * 3] = at.getX(src); arr[dst * 3 + 1] = at.getY(src); arr[dst * 3 + 2] = at.getZ(src) })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.setAttribute('amount', new THREE.BufferAttribute(A, 1))
    g.setIndex(tri)
    const kept = morphs.map((a, i) => [a, i] as const).filter(([, i]) => used[i])
    if (kept.length) { g.morphAttributes.position = kept.map(([a]) => new THREE.BufferAttribute(a, 3)); g.morphTargetsRelative = true }
    const cut = material.clone() as THREE.MeshStandardMaterial
    const before = (material as THREE.MeshStandardMaterial).onBeforeCompile
    cut.onBeforeCompile = (sh, r) => {
      before?.call(cut, sh, r)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float amount; varying float vAmt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAmt = amount;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAmt;').replace('void main() {', 'void main() {\n  if (vAmt < 0.0) discard;')
    }
    cut.customProgramCacheKey = () => 'shellcut' + ((material as THREE.MeshStandardMaterial).customProgramCacheKey?.() ?? '')
    const sm = new THREE.SkinnedMesh(g, cut); sm.name = name
    sm.bind(this.mesh.skeleton, this.mesh.bindMatrix)
    sm.frustumCulled = false; sm.castShadow = true; sm.receiveShadow = true
    sm.updateMorphTargets()
    if (kept.length) { const d: Record<string, number> = {}; kept.forEach(([, i], k) => { d[names[i] ?? 'sculpt'] = k }); sm.morphTargetDictionary = d }
    this.mesh.parent!.add(sm)
    this.extras.push(sm)
    this.syncExtras()
    return sm
  }
  // Sleeves pushed up past the elbow on one arm (for work on the forearm): the cloth there is cut away, the skin shown.
  rollSleeve(side: 'Left' | 'Right') {
    const el = this.bindPos(side + 'ForeArm'), wr = this.bindPos(side + 'Hand'), sh = this.bindPos(side + 'Arm')
    const d = wr.clone().sub(el), len2 = d.lengthSq(), p = new THREE.Vector3()
    const nearArm = (q: THREE.Vector3) => {   // within reach of the upper arm or forearm line
      const t1 = THREE.MathUtils.clamp(q.clone().sub(sh).dot(el.clone().sub(sh)) / el.distanceToSquared(sh), 0, 1)
      const t2 = THREE.MathUtils.clamp(q.clone().sub(el).dot(d) / len2, 0, 1.3)
      return Math.min(sh.clone().lerp(el, t1).distanceTo(q), el.clone().addScaledVector(d, t2).distanceTo(q)) < 0.11
    }
    for (const e of this.extras) {
      if (!e.name.startsWith('cloth-outfit')) continue
      const m = e as THREE.SkinnedMesh, g = m.geometry, pos = g.attributes.position
      const A = new Float32Array(pos.count)
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i)
        const t = p.clone().sub(el).dot(d) / len2      // 0 at the elbow, 1 at the wrist
        A[i] = nearArm(p) ? (-0.06 - t) * Math.sqrt(len2) : 1   // cut a few centimetres above the elbow
      }
      g.setAttribute('amount', new THREE.BufferAttribute(A, 1))
      const mat = m.material as THREE.MeshStandardMaterial
      mat.onBeforeCompile = sh2 => {
        sh2.vertexShader = sh2.vertexShader.replace('#include <common>', '#include <common>\nattribute float amount; varying float vAmt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAmt = amount;')
        sh2.fragmentShader = sh2.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAmt;').replace('void main() {', 'void main() {\n  if (vAmt < 0.0) discard;')
      }
      mat.customProgramCacheKey = () => 'rolled'
      mat.needsUpdate = true
      e.userData.rolled = A
    }
    this.hideUnder()
  }
  // Skin that a fitted piece covers is not drawn, so it can never poke through when the body bends.
  hideUnder() {
    const geo = this.mesh.geometry, pos = geo.attributes.position, nor = geo.attributes.normal
    const H = geo.attributes.hidden as THREE.BufferAttribute, h = H.array as Float32Array
    h.fill(0)
    const cell = 0.03, grid = new Map<string, number[]>()
    const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
    const cloth: number[] = []
    for (const e of this.extras) {
      if (!e.name.startsWith('cloth')) continue
      const p = ((e as THREE.Mesh).geometry as THREE.BufferGeometry).attributes.position
      const cut = e.userData.rolled as Float32Array | undefined
      for (let i = 0; i < p.count; i++) {
        if (cut && cut[i] < 0.003) continue   // cut away, or right at the cut: the skin there stays
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = cloth.length / 3; cloth.push(x, y, z); const kk = key(x, y, z); let a = grid.get(kk); if (!a) grid.set(kk, a = []); a.push(k) }
    }
    if (!cloth.length) { H.needsUpdate = true; return }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i)
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell)
      let best = 1e9, bk = -1
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const list = grid.get(`${cx + a},${cy + b},${cz + c}`); if (!list) continue
        for (const k of list) { const dx = cloth[k * 3] - x, dy = cloth[k * 3 + 1] - y, dz = cloth[k * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bk = k } }
      }
      if (bk < 0) continue
      const dx = cloth[bk * 3] - x, dy = cloth[bk * 3 + 1] - y, dz = cloth[bk * 3 + 2] - z
      // covered: a cloth point right over this one, just outside the skin (not off to one side of it, as the
      // edge of a sleeve or a hem is: the skin beyond an edge stays)
      const out = dx * nx + dy * ny + dz * nz, side = Math.sqrt(Math.max(0, best - out * out))
      if (best < 0.025 * 0.025 && out > -0.004 && side < 0.012) h[i] = 1
    }
    H.needsUpdate = true
  }
  dropExtras(prefix: string) {
    this.extras = this.extras.filter(e => { if (e.name.startsWith(prefix)) { e.parent?.remove(e); (e as THREE.Mesh).geometry.dispose(); return false } return true })
  }
}
