import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { penPalette } from '../../render/ballpoint'
import type { EnemyActor } from '../actors'

/**
 * What makes a zombie frightening to look at, our own design in the game's pen: a mouth full of paper-white
 * teeth, the red eyes wider and slanted in a glare, long claws on the hands, the scalp torn up in spikes and
 * a ragged line of spines down the back, so the outline is torn where it was smooth. Each body in the pool
 * gets its own face and build from its number (the same on every player's screen), so a crowd is not one
 * figure copied. Made once per pooled actor, in a handful of merged meshes riding the bones; hidden on the
 * Brute, which has its own mask.
 */

export type Frame = { centre: THREE.Vector3; forward: THREE.Vector3; up: THREE.Vector3; right: THREE.Vector3; front: number; back: number; top: number; side: number }

/** The part of the body that hangs on one bone, measured in that bone's own space (the figure faces +Z, stands along +Y). */
export function frameOf(actor: EnemyActor, bone: THREE.Bone, least = 0.55): Frame | null {
  const mesh = actor.rig.mesh as THREE.SkinnedMesh
  const index = mesh.skeleton.bones.indexOf(bone)
  if (index < 0) return null
  const inverse = mesh.skeleton.boneInverses[index]
  const position = mesh.geometry.getAttribute('position'), skinIndex = mesh.geometry.getAttribute('skinIndex'), skinWeight = mesh.geometry.getAttribute('skinWeight')
  const local: THREE.Vector3[] = [], v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    let weight = 0
    for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === index) weight += skinWeight.getComponent(i, k)
    if (weight >= least) local.push(v.fromBufferAttribute(position, i).applyMatrix4(inverse).clone())
  }
  if (local.length < 6) return null
  const rotation = new THREE.Matrix4().extractRotation(inverse)
  const forward = new THREE.Vector3(0, 0, 1).applyMatrix4(rotation).normalize()
  const up = new THREE.Vector3(0, 1, 0).applyMatrix4(rotation).normalize()
  const right = new THREE.Vector3().crossVectors(up, forward).normalize()
  const centre = local.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(local.length)
  const reach = (axis: THREE.Vector3, sign: number) => Math.max(...local.map(p => sign * p.clone().sub(centre).dot(axis)))
  return { centre, forward, up, right, front: reach(forward, 1), back: reach(forward, -1), top: reach(up, 1), side: reach(right, 1) }
}

/** A small repeatable dice, so a body's look depends only on its number. */
function dice(seed: number) {
  let state = (seed * 2654435761) >>> 0 || 1
  return () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296 }
}

let paper: THREE.MeshBasicMaterial | null = null, ink: THREE.MeshBasicMaterial | null = null
const paperMaterial = () => paper ??= new THREE.MeshBasicMaterial({ color: 0xf6f3ea, toneMapped: false })
const inkMaterial = () => ink ??= new THREE.MeshBasicMaterial({ color: penPalette.character, toneMapped: false })

/** A spike: a thin pyramid from `base`, `length` along `direction`. */
function spike(base: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, sides = 4) {
  const cone = new THREE.ConeGeometry(radius, length, sides).translate(0, length / 2, 0)
  cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()))
  return cone.translate(base.x, base.y, base.z)
}

function hang(bone: THREE.Bone, parts: THREE.BufferGeometry[], material: THREE.Material, name: string, group: THREE.Object3D[]) {
  if (!parts.length) return
  const mesh = new THREE.Mesh(mergeGeometries(parts.map(part => part.toNonIndexed()))!, material)
  for (const part of parts) part.dispose()
  mesh.name = name
  mesh.userData.noCollision = true
  mesh.frustumCulled = false
  bone.add(mesh)
  group.push(mesh)
}

export function addHorror(actor: EnemyActor, number: number) {
  if (actor.root.userData.horror) return
  const roll = dice(number + 1), between = (low: number, high: number) => low + (high - low) * roll()
  const bones = actor.rig.bones, made: THREE.Object3D[] = []
  actor.root.userData.horror = made

  // The face. Teeth set round the front of the head in two rows, the mouth hanging open between them.
  const head = frameOf(actor, bones.head, 0.6)
  if (head) {
    const radius = head.front, teeth: THREE.BufferGeometry[] = []
    const on = (across: number, down: number) => head.centre.clone()
      .addScaledVector(head.forward, radius * Math.cos(across) * Math.cos(down)).addScaledVector(head.right, radius * Math.sin(across) * Math.cos(down)).addScaledVector(head.up, -radius * Math.sin(down))
    const wide = between(0.55, 0.9), gape = between(0.22, 0.4), top = between(-0.02, 0.1), skew = between(-0.12, 0.12), count = 5 + Math.floor(roll() * 4)
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < count; i++) {
        if (roll() < 0.13) continue
        const t = count === 1 ? 0.5 : i / (count - 1), across = (t * 2 - 1) * wide + (row ? wide / count * 0.5 : 0)
        // The grin turns up at the corners, and sits a little crooked.
        const down = top + (row ? gape : 0) - 0.1 * Math.abs(t * 2 - 1) ** 2 + skew * (t * 2 - 1)
        const root = on(across, down), toward = on(across, down + (row ? -0.2 : 0.2)).sub(root)
        const out = root.clone().sub(head.centre).normalize()
        teeth.push(spike(root.addScaledVector(out, -0.004), toward.normalize().addScaledVector(out, 0.35), radius * between(0.26, 0.5), radius * 0.085, 3))
      }
    }
    hang(bones.head, teeth, paperMaterial(), 'Zombie teeth', made)
    // The scalp torn up in spikes on most of them, so the head is not a clean ball.
    const crown: THREE.BufferGeometry[] = [], tufts = roll() < 0.7 ? 3 + Math.floor(roll() * 4) : 0
    const lean = between(-0.5, 0.5)
    for (let i = 0; i < tufts; i++) {
      const across = between(-0.9, 0.9), back = between(-0.2, 1.1)
      const out = head.up.clone().multiplyScalar(Math.cos(across) * Math.cos(back)).addScaledVector(head.right, Math.sin(across)).addScaledVector(head.forward, -Math.sin(back) * Math.cos(across)).normalize()
      crown.push(spike(head.centre.clone().addScaledVector(out, radius * 0.9), out.clone().addScaledVector(head.right, lean).addScaledVector(head.forward, -0.4), radius * between(0.3, 0.75), radius * between(0.1, 0.16)))
    }
    hang(bones.head, crown, inkMaterial(), 'Zombie scalp', made)
    // The eyes that were there: wider, and slanted down toward the nose in a glare, one a little larger.
    const big = roll() < 0.5 ? 1 : -1
    for (const eye of bones.head.children) {
      if (eye.name !== 'Zombie eye') continue
      const side = Math.sign(eye.position.clone().sub(head.centre).dot(head.right)) || 1
      const size = between(1.5, 1.9) * (side === big ? 1.25 : 1)
      eye.scale.set(size, 0.62 * size, 0.5)
      eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), head.forward).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * between(0.3, 0.55)))
      eye.position.addScaledVector(head.up, radius * 0.06).addScaledVector(head.right, side * radius * 0.07)
    }
  }

  // Claws: long nails off the end of each hand, spread like a rake.
  for (const key of ['L', 'R'] as const) {
    const bone = bones[`hand.${key}`], hand = frameOf(actor, bone, 0.5)
    if (!hand) continue
    const along = hand.centre.clone().normalize()
    const across = new THREE.Vector3().crossVectors(along, hand.forward).normalize()
    const tip = hand.centre.clone().addScaledVector(along, hand.centre.length() * 0.6)
    const claws: THREE.BufferGeometry[] = [], nails = 3 + (roll() < 0.4 ? 1 : 0)
    for (let i = 0; i < nails; i++) {
      const fan = (nails === 1 ? 0 : i / (nails - 1) - 0.5) * 0.9
      claws.push(spike(tip.clone().addScaledVector(across, fan * 0.05), along.clone().addScaledVector(across, fan).addScaledVector(hand.forward, 0.18), between(0.13, 0.22), 0.013))
    }
    hang(bone, claws, inkMaterial(), 'Zombie claws', made)
  }

  // A torn line of spines down the back.
  const chest = frameOf(actor, bones.chest, 0.45)
  if (chest) {
    const spines: THREE.BufferGeometry[] = []
    const quills = 3 + Math.floor(roll() * 4)
    for (let i = 0; i < quills; i++) {
      const base = chest.centre.clone().addScaledVector(chest.forward, -chest.back * 0.9).addScaledVector(chest.up, chest.top * (0.9 - 1.7 * i / quills)).addScaledVector(chest.right, between(-0.25, 0.25) * chest.side)
      spines.push(spike(base, chest.forward.clone().multiplyScalar(-1).addScaledVector(chest.up, between(0.1, 0.9)).addScaledVector(chest.right, between(-0.3, 0.3)), between(0.08, 0.2), between(0.014, 0.022)))
    }
    // And off the shoulders, so the outline is ragged from the front too.
    for (const side of [-1, 1]) {
      if (roll() < 0.35) continue
      const base = chest.centre.clone().addScaledVector(chest.right, side * chest.side * 0.8).addScaledVector(chest.up, chest.top * 0.85)
      spines.push(spike(base, chest.up.clone().addScaledVector(chest.right, side * between(0.4, 1.1)).addScaledVector(chest.forward, between(-0.5, 0.1)), between(0.08, 0.17), 0.018))
    }
    hang(bones.chest, spines, inkMaterial(), 'Zombie spines', made)
  }
}

/** Show or hide it: off for the Brute, whose build and mask are its own. */
export function setHorror(actor: EnemyActor, on: boolean) {
  const made = actor.root.userData.horror as THREE.Object3D[] | undefined
  if (made) for (const part of made) part.visible = on
}
