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
function firstChildBone(b: THREE.Object3D) {
  const kids = b.children.filter(c => (c as THREE.Bone).isBone || /mixamorig/.test(c.name))
  // a hand points along its middle finger, whichever child comes first in the file
  if (/Hand$/.test(b.name)) return kids.find(c => /HandMiddle1$/.test(c.name)) ?? kids[0]
  return kids[0]
}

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
  // (pose() rebuilds the bones from the bind matrices as if the body stood at the origin: keep what was there to put back)
  const saved = tgt.map(b => b.quaternion.clone()), savedP = tgt.map(b => b.position.clone())
  targetMesh.skeleton.pose(); root.updateMatrixWorld(true)
  const order = [...tgt].sort((a, b) => depth(a) - depth(b))
  for (const b of order) {
    const n = clean(b.name), c = firstChildBone(b)
    if (!c || !restSDir[n] || !/^(Left|Right)(Shoulder|Arm|ForeArm|Hand|UpLeg|Leg)$/.test(n)) continue
    const cur = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(cur, restSDir[n])
    const w = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(q)
    const pw = b.parent!.getWorldQuaternion(new THREE.Quaternion())
    b.quaternion.copy(pw.invert().multiply(w)); b.updateMatrixWorld(true)
  }
  const refT: Record<string, THREE.Quaternion> = {}
  for (const b of tgt) refT[clean(b.name)] = b.getWorldQuaternion(new THREE.Quaternion())
  const refLocal = tgt.map(b => b.quaternion.clone())
  tgt.forEach((b, i) => { b.quaternion.copy(saved[i]); b.position.copy(savedP[i]) }); root.updateMatrixWorld(true)
  const tgtHipRest = tgtByName.Hips.getWorldPosition(new THREE.Vector3())
  const floor = new THREE.Box3().setFromObject(targetMesh).min.y
  const scale = (tgtHipRest.y - floor) / Math.max(1e-4, srcHipRest.y)
  const hipParent = tgtByName.Hips.parent!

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
        // fingers keep their own rest on the hand (the game curls them itself): the source's fingers do not carry over
        const n = clean(b.name), s = /Hand(Thumb|Index|Middle|Ring|Pinky)/.test(n) ? undefined : src[n]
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
      if ((globalThis as { __rtcheck?: boolean }).__rtcheck && f === Math.floor(frames / 2) && /Walking$|Sitting$/.test(clip.name)) {
        const bad: string[] = []
        for (const b of tgt) {
          const n = clean(b.name), c = firstChildBone(b), s = src[n], sc = s && firstChildBone(s)
          if (!c || !s || !sc || !/Arm|Leg|Spine|Shoulder/.test(n)) continue
          const td = c.position.clone().normalize().applyQuaternion(world[n])
          const sd = sc.getWorldPosition(new THREE.Vector3()).sub(s.getWorldPosition(new THREE.Vector3())).normalize()
          bad.push(n + ':' + Math.round(THREE.MathUtils.radToDeg(td.angleTo(sd))))
        }
        console.log('LOG rt ' + clip.name + ' ' + bad.join(' '))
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
  // for checks: the reference pose itself, as a still
  out.push(new THREE.AnimationClip('_ref', 1, tgt.map((b, i) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', [0], refLocal[i].toArray()))))
  return out
}
function depth(b: THREE.Object3D) { let d = 0; while (b.parent) { d++; b = b.parent } return d }
