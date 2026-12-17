import * as THREE from 'three'

// Moves made on Mixamo's rig (rest: T pose) played on our bodies (rest: A pose, bones turned their own way).
// Each bone's change from rest is taken in world space and laid over the body's own rest, after the limbs are
// first lined up with the source's rest so the arms start out the same.
const clean = (n: string) => n.replace(/^mixamorig:?/, '')

// The moves file has no body, so its joints load as plain nodes: find them by name.
function byName(root: THREE.Object3D) {
  const m: Record<string, THREE.Object3D> = {}
  root.traverse(o => { if (/mixamorig/.test(o.name)) m[clean(o.name)] = o })
  return m
}
function firstChildBone(b: THREE.Object3D) { return b.children.find(c => (c as THREE.Bone).isBone || /mixamorig/.test(c.name)) }

export function retargetAll(targetMesh: THREE.SkinnedMesh, sourceRoot: THREE.Object3D, clips: THREE.AnimationClip[], fps = 30): THREE.AnimationClip[] {
  const src = byName(sourceRoot)
  const tgt = targetMesh.skeleton.bones
  const tgtByName: Record<string, THREE.Bone> = {}; tgt.forEach(b => tgtByName[clean(b.name)] = b)
  const root = tgt[0].parent ?? tgt[0]
  // source rest
  sourceRoot.updateMatrixWorld(true)
  const restS: Record<string, THREE.Quaternion> = {}, restSDir: Record<string, THREE.Vector3> = {}
  const srcHipRest = src.Hips.getWorldPosition(new THREE.Vector3())
  for (const [n, b] of Object.entries(src)) {
    restS[n] = b.getWorldQuaternion(new THREE.Quaternion())
    const c = firstChildBone(b); if (c) restSDir[n] = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize()
  }
  // target reference: bind pose, limbs turned to point where the source's rest points
  targetMesh.skeleton.pose(); root.updateMatrixWorld(true)
  const saved = tgt.map(b => b.quaternion.clone())
  const order = [...tgt].sort((a, b) => depth(a) - depth(b))
  for (const b of order) {
    const n = clean(b.name), c = firstChildBone(b)
    if (!c || !restSDir[n] || !/Arm|ForeArm|Hand|Leg|UpLeg|Shoulder/.test(n)) continue
    const cur = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(cur, restSDir[n])
    const w = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(q)
    const pw = b.parent!.getWorldQuaternion(new THREE.Quaternion())
    b.quaternion.copy(pw.invert().multiply(w)); b.updateMatrixWorld(true)
  }
  const refT: Record<string, THREE.Quaternion> = {}
  for (const b of tgt) refT[clean(b.name)] = b.getWorldQuaternion(new THREE.Quaternion())
  const tgtHipRest = tgtByName.Hips.getWorldPosition(new THREE.Vector3())
  const scale = tgtHipRest.y / Math.max(1e-4, srcHipRest.y)
  const hipParent = tgtByName.Hips.parent!
  tgt.forEach((b, i) => b.quaternion.copy(saved[i])); root.updateMatrixWorld(true)

  const mixer = new THREE.AnimationMixer(sourceRoot)
  const out: THREE.AnimationClip[] = []
  for (const clip of clips) {
    mixer.stopAllAction(); const act = mixer.clipAction(clip); act.reset().play()
    const frames = Math.max(2, Math.round(clip.duration * fps) + 1)
    const times = new Float32Array(frames)
    const quats: Record<string, Float32Array> = {}
    for (const b of tgt) quats[clean(b.name)] = new Float32Array(frames * 4)
    const hipPos = new Float32Array(frames * 3)
    const world: Record<string, THREE.Quaternion> = {}
    for (let f = 0; f < frames; f++) {
      const t = Math.min(clip.duration, f / fps); times[f] = t
      mixer.setTime(t); sourceRoot.updateMatrixWorld(true)
      for (const b of order) {
        const n = clean(b.name), s = src[n]
        let w: THREE.Quaternion
        if (s && refT[n]) {
          const delta = s.getWorldQuaternion(new THREE.Quaternion()).multiply(restS[n].clone().invert())
          w = delta.multiply(refT[n])
        } else {
          // no source: keep the bind pose relative to the parent
          const p = b.parent && world[clean(b.parent.name)] ? world[clean(b.parent.name)] : new THREE.Quaternion()
          w = p.clone().multiply(b.quaternion)
        }
        world[n] = w
        const pw = b.parent && (b.parent as THREE.Bone).isBone ? world[clean(b.parent.name)] ?? b.parent.getWorldQuaternion(new THREE.Quaternion()) : b.parent!.getWorldQuaternion(new THREE.Quaternion())
        const local = pw.clone().invert().multiply(w)
        local.toArray(quats[n], f * 4)
      }
      // hips: the source's movement from rest, at our size, into the hips' parent space
      const sp = src.Hips.getWorldPosition(new THREE.Vector3()).sub(srcHipRest).multiplyScalar(scale).add(tgtHipRest)
      hipParent.worldToLocal(sp).toArray(hipPos, f * 3)
    }
    const tracks: THREE.KeyframeTrack[] = []
    for (const b of tgt) tracks.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, quats[clean(b.name)]))
    tracks.push(new THREE.VectorKeyframeTrack(tgtByName.Hips.name + '.position', times, hipPos))
    out.push(new THREE.AnimationClip(clip.name, clip.duration, tracks))
  }
  mixer.stopAllAction()
  return out
}
function depth(b: THREE.Object3D) { let d = 0; while (b.parent) { d++; b = b.parent } return d }
