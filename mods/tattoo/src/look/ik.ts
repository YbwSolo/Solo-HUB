import * as THREE from 'three'

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _e = new THREE.Vector3()
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion()

// Turn `bone` (in world space) by `q`, keeping its parent as it is.
function turnWorld(bone: THREE.Bone, q: THREE.Quaternion) {
  bone.getWorldQuaternion(_wq)
  bone.parent!.getWorldQuaternion(_pq)
  _wq.premultiply(q)
  bone.quaternion.copy(_pq.invert().multiply(_wq))
  bone.updateMatrixWorld(true)
}
// Point the bone's child at `target`.
export function aim(bone: THREE.Bone, child: THREE.Object3D, target: THREE.Vector3) {
  bone.getWorldPosition(_a); child.getWorldPosition(_b)
  const from = _b.sub(_a).normalize(), to = _c.copy(target).sub(_a).normalize()
  turnWorld(bone, _q.setFromUnitVectors(from, to))
}

// Two bones (upper, lower) and the end (hand): put the end on `target`, the elbow towards `pole`.
export function twoBone(upper: THREE.Bone, lower: THREE.Bone, end: THREE.Bone, target: THREE.Vector3, pole: THREE.Vector3) {
  upper.updateMatrixWorld(true)
  const a = upper.getWorldPosition(new THREE.Vector3()), b = lower.getWorldPosition(new THREE.Vector3()), c = end.getWorldPosition(new THREE.Vector3())
  const lab = a.distanceTo(b), lbc = b.distanceTo(c)
  const t = target.clone()
  let lat = a.distanceTo(t)
  const max = (lab + lbc) * 0.999
  if (lat > max) { t.sub(a).setLength(max).add(a); lat = max }
  const d = t.clone().sub(a).normalize()
  const cosA = THREE.MathUtils.clamp((lab * lab + lat * lat - lbc * lbc) / (2 * lab * lat), -1, 1)
  const sinA = Math.sqrt(1 - cosA * cosA)
  const toPole = pole.clone().sub(a); const side = toPole.sub(d.clone().multiplyScalar(toPole.dot(d))).normalize()
  _e.copy(a).addScaledVector(d, cosA * lab).addScaledVector(side, sinA * lab)
  aim(upper, lower, _e)
  aim(lower, end, t)
}

// Turn a bone so its own `axis` (bone space) points along `dir` in the world, then roll so `up` (bone space) leans towards `upWorld`.
export function orient(bone: THREE.Bone, axis: THREE.Vector3, dir: THREE.Vector3, up?: THREE.Vector3, upWorld?: THREE.Vector3) {
  bone.getWorldQuaternion(_wq)
  const cur = axis.clone().applyQuaternion(_wq).normalize()
  turnWorld(bone, _q.setFromUnitVectors(cur, dir.clone().normalize()))
  if (up && upWorld) {
    bone.getWorldQuaternion(_wq)
    const u = up.clone().applyQuaternion(_wq), D = dir.clone().normalize()
    const a1 = u.sub(D.clone().multiplyScalar(u.dot(D))).normalize(), a2 = upWorld.clone().sub(D.clone().multiplyScalar(upWorld.dot(D))).normalize()
    if (a1.lengthSq() > 1e-6 && a2.lengthSq() > 1e-6) turnWorld(bone, _q.setFromUnitVectors(a1, a2))
  }
}

// Turn a bone about an axis given in world space.
export function turn(bone: THREE.Bone, axisWorld: THREE.Vector3, angle: number) {
  turnWorld(bone, new THREE.Quaternion().setFromAxisAngle(axisWorld.clone().normalize(), angle))
}

// Share a hand's roll with its forearm. The rig has no twist bones, so a hand turned far round its forearm wrings
// the wrist's skin like a sweet wrapper; giving the forearm part of the turn spreads it along the arm, as a real
// forearm does. Leaves the hand where it is in the world.
export function spreadTwist(fore: THREE.Bone, hand: THREE.Bone, share = 0.55) {
  const axis = hand.position.clone().normalize()             // the forearm's own length, in its space
  const q = hand.quaternion
  const p = new THREE.Vector3(q.x, q.y, q.z), d = p.dot(axis)
  const twist = new THREE.Quaternion(axis.x * d, axis.y * d, axis.z * d, q.w)
  if (twist.lengthSq() < 1e-9) return
  twist.normalize()
  const part = new THREE.Quaternion().slerp(twist, share)
  fore.quaternion.multiply(part)
  hand.quaternion.premultiply(part.invert())
  fore.updateMatrixWorld(true)
}
