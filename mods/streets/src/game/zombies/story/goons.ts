import * as THREE from 'three'
import type { EnemyActor } from '../../actors'
import { penPalette } from '../../../render/ballpoint'
import { BODIES, FACES, HATS, LEGS, LEG_STYLES, NECKS, PLAIN_LOOK, SHOES, TOPS, TOP_STYLES, dressActor, type Choice, type Look } from '../cosmetics/character'
import type { GoonKind } from './rules'

/**
 * What the other side looks like (Solo Hub, our own). The bodies are the zombies' own pool: woken as a goon,
 * one stands up straight, is dressed in the Cinders' greys with a bit of ember orange, and has something in its
 * hand. Handed back to the pool, it takes all of that off again.
 */
const at = (list: readonly Choice[], id: string) => Math.max(0, list.findIndex(choice => choice.id === id))
const look = (parts: Partial<Record<keyof Look, [readonly Choice[], string]>>): Look => {
  const made: Look = { ...PLAIN_LOOK }
  for (const [part, [list, id]] of Object.entries(parts) as [keyof Look, [readonly Choice[], string]][]) made[part] = at(list, id)
  return made
}
/** A few of each, so a crowd is not one person six times. */
const LOOKS: Record<GoonKind, Look[]> = {
  younger: [
    look({ body: [BODIES, 'tone4'], top: [TOPS, 'charcoal'], topStyle: [TOP_STYLES, 'hoodie'], hat: [HATS, 'hood'], legs: [LEGS, 'black'], legStyle: [LEG_STYLES, 'tracksuit'], face: [FACES, 'balaclava'], shoes: [SHOES, 'white'] }),
    look({ body: [BODIES, 'tone2'], top: [TOPS, 'grey'], topStyle: [TOP_STYLES, 'tracksuit'], legs: [LEGS, 'grey'], legStyle: [LEG_STYLES, 'tracksuit'], face: [FACES, 'bandana'], hat: [HATS, 'beanie'], shoes: [SHOES, 'black'] }),
    look({ body: [BODIES, 'tone5'], top: [TOPS, 'black'], topStyle: [TOP_STYLES, 'puffer'], legs: [LEGS, 'black'], hat: [HATS, 'cap'], face: [FACES, 'balaclava'], shoes: [SHOES, 'white'] }),
    look({ body: [BODIES, 'tone3'], top: [TOPS, 'charcoal'], topStyle: [TOP_STYLES, 'hoodie'], legs: [LEGS, 'grey'], legStyle: [LEG_STYLES, 'tracksuit'], face: [FACES, 'bandana'], shoes: [SHOES, 'red'] }),
  ],
  bat: [
    look({ body: [BODIES, 'tone5'], top: [TOPS, 'orange'], topStyle: [TOP_STYLES, 'puffer'], legs: [LEGS, 'black'], face: [FACES, 'balaclava'], hat: [HATS, 'beanie'], shoes: [SHOES, 'black'] }),
    look({ body: [BODIES, 'tone2'], top: [TOPS, 'orange'], topStyle: [TOP_STYLES, 'vest'], legs: [LEGS, 'grey'], legStyle: [LEG_STYLES, 'tracksuit'], face: [FACES, 'bandana'], shoes: [SHOES, 'white'] }),
  ],
  boss: [
    look({ body: [BODIES, 'tone4'], top: [TOPS, 'orange'], topStyle: [TOP_STYLES, 'puffer'], legs: [LEGS, 'black'], face: [FACES, 'shades'], neck: [NECKS, 'chain'], shoes: [SHOES, 'white'] }),
  ],
}

const HELD = 'Goon blade'
const steel = () => new THREE.MeshBasicMaterial({ color: 0xd8d4c8, toneMapped: false })
const dark = () => new THREE.MeshBasicMaterial({ color: 0x1c1c1c, toneMapped: false })
const wood = () => new THREE.MeshBasicMaterial({ color: 0x8a5a36, toneMapped: false })

/** What is held, built along +Z from the grip: a long kitchen blade, a bat, or the boss's cleaver. */
function held(kind: GoonKind) {
  const group = new THREE.Group()
  group.name = HELD
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, z: number, y = 0) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(0, y, z); mesh.userData.noCollision = true; mesh.frustumCulled = false
    group.add(mesh)
  }
  if (kind === 'bat') {
    const bat = new THREE.CylinderGeometry(0.045, 0.026, 0.86, 10); bat.rotateX(Math.PI / 2)
    add(bat, wood(), 0.33)
    const tape = new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8); tape.rotateX(Math.PI / 2)
    add(tape, dark(), -0.02)
  } else if (kind === 'boss') {
    add(new THREE.BoxGeometry(0.03, 0.045, 0.16), dark(), 0)
    add(new THREE.BoxGeometry(0.014, 0.15, 0.36), steel(), 0.27, 0.035)
  } else {
    add(new THREE.BoxGeometry(0.03, 0.04, 0.14), dark(), 0)
    add(new THREE.BoxGeometry(0.01, 0.052, 0.3), steel(), 0.22, 0.004)
  }
  return group
}

/** Put what a kind holds in an actor's right hand, where the gun would be, pointing where its barrel would. */
export function giveBlade(actor: EnemyActor, kind: GoonKind) {
  const blade = held(kind)
  const muzzle = (actor.gun.userData.muzzle as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, 0, 1)
  blade.position.copy(actor.gun.position)
  blade.quaternion.copy(actor.gun.quaternion).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), muzzle.normalize()))
  actor.rig.bones['hand.R'].add(blade)
  return blade
}

/**
 * How a blade is held and used, by the other side and by the players' own stickmen as their friends see them.
 * Each pose is where the upper arm and the forearm point, [forward, up, to its own right], for the left arm and
 * the right (which has the blade).
 *
 * At rest it is a guard: the empty hand up in front of the face to check and to grab, the blade held back by the
 * hip where it cannot be taken. A cut is drawn back and high first (that is what you watch for), comes down and
 * across the body, and follows through past the far hip. A bat goes up over the head in both hands and comes
 * straight down. A thrust has the blade back at the ribs, then the whole arm in a line behind the point. The
 * block is the blade across the body with the empty hand behind it.
 */
type V3n = readonly [number, number, number]
export type ArmPose = { L: [V3n, V3n]; R: [V3n, V3n] }
export const ARMS: Record<'GUARD' | 'CUT_BACK' | 'CUT_THROUGH' | 'CUT_END' | 'BAT_READY' | 'BAT_UP' | 'BAT_DOWN' | 'THRUST_BACK' | 'THRUST_OUT' | 'REEL' | 'BLOCK', ArmPose> = {
  GUARD: { L: [[0.62, -0.5, -0.22], [0.55, 0.72, 0.18]], R: [[0.05, -0.92, 0.3], [0.8, -0.25, 0.05]] },
  CUT_BACK: { L: [[0.7, -0.3, -0.3], [0.75, 0.45, 0.25]], R: [[-0.3, 0.25, 0.85], [0.1, 0.9, 0.35]] },
  CUT_THROUGH: { L: [[0.2, -0.7, -0.5], [0.4, -0.1, -0.2]], R: [[0.85, -0.15, -0.35], [0.8, -0.4, -0.6]] },
  CUT_END: { L: [[0.2, -0.8, -0.4], [0.5, 0.1, -0.1]], R: [[0.5, -0.6, -0.55], [0.3, -0.75, -0.6]] },
  BAT_READY: { L: [[0.5, -0.45, 0.25], [0.3, 0.6, 0.55]], R: [[0.35, -0.55, 0.3], [0.2, 0.75, 0.3]] },
  BAT_UP: { L: [[0.15, 0.95, 0.15], [-0.45, 0.85, 0.1]], R: [[0.15, 0.95, 0.05], [-0.45, 0.85, 0.05]] },
  BAT_DOWN: { L: [[0.8, -0.35, 0.2], [0.85, -0.5, 0.1]], R: [[0.8, -0.35, 0.05], [0.85, -0.5, 0]] },
  THRUST_BACK: { L: [[0.75, -0.2, -0.25], [0.8, 0.35, 0.2]], R: [[-0.55, -0.45, 0.4], [0.75, -0.1, 0.15]] },
  THRUST_OUT: { L: [[0.1, -0.8, -0.5], [0.3, -0.3, -0.3]], R: [[0.95, 0.02, -0.12], [0.98, 0.0, -0.1]] },
  REEL: { L: [[-0.1, -0.55, -0.85], [0.25, -0.35, -0.9]], R: [[-0.2, -0.45, 0.9], [0.1, -0.2, 0.95]] },
  BLOCK: { L: [[0.6, -0.4, -0.1], [0.45, 0.7, 0.3]], R: [[0.55, -0.3, 0.1], [0.25, 0.55, -0.8]] },
}
export const mixArm = (a: ArmPose, b: ArmPose, k: number): ArmPose => {
  const mix = (p: V3n, q: V3n): V3n => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]
  return { L: [mix(a.L[0], b.L[0]), mix(a.L[1], b.L[1])], R: [mix(a.R[0], b.R[0]), mix(a.R[1], b.R[1])] }
}
export const easeArm = (k: number) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t) }

const aim = { parent: new THREE.Quaternion(), world: new THREE.Quaternion(), delta: new THREE.Quaternion(), now: new THREE.Vector3(), to: new THREE.Vector3(), p: new THREE.Vector3(), s: new THREE.Vector3() }
const UP = new THREE.Vector3(0, 1, 0)
/** Turn a bone so that its length lies along `direction` (the rig's bones run along their own +Y). Its parent's matrix must be fresh. */
function point(bone: THREE.Object3D, direction: THREE.Vector3) {
  aim.parent.identity()
  if (bone.parent) bone.parent.matrixWorld.decompose(aim.p, aim.parent, aim.s)
  aim.world.copy(aim.parent).multiply(bone.quaternion)
  aim.now.copy(UP).applyQuaternion(aim.world).normalize()
  aim.delta.setFromUnitVectors(aim.now, aim.to.copy(direction).normalize()).multiply(aim.world)
  bone.quaternion.copy(aim.parent.invert().multiply(aim.delta))
  bone.updateMatrixWorld(true)
}
const forward = new THREE.Vector3(), right = new THREE.Vector3(), way = new THREE.Vector3()
/** Put both arms in a pose, for a body facing `yaw`. `bob`: a little life in the hands. `lost`: an arm that is gone is left alone. */
export function poseArms(bones: Record<string, THREE.Object3D>, yaw: number, pose: ArmPose, bob = 0, lost?: { L: boolean; R: boolean }) {
  bones.chest.updateWorldMatrix(true, false)
  forward.set(Math.sin(yaw), 0, Math.cos(yaw)); right.set(-Math.cos(yaw), 0, Math.sin(yaw))
  for (const side of ['L', 'R'] as const) {
    if (lost?.[side]) continue
    const [upper, fore] = pose[side], lift = side === 'L' ? bob : -bob
    bones[`shoulder.${side}`].updateMatrixWorld(true)
    point(bones[`upper_arm.${side}`], way.set(0, upper[1] + lift, 0).addScaledVector(forward, upper[0]).addScaledVector(right, upper[2]))
    point(bones[`forearm.${side}`], way.set(0, fore[1] + lift, 0).addScaledVector(forward, fore[0]).addScaledVector(right, fore[2]))
  }
}

const FISTS_UP: ArmPose = { L: [[0.5, -0.55, -0.12], [0.5, 0.8, 0.2]], R: [[0.42, -0.6, 0.18], [0.45, 0.82, -0.15]] }
const PUNCH_BACK: ArmPose = { L: [[0.55, -0.5, -0.15], [0.55, 0.75, 0.2]], R: [[-0.3, -0.5, 0.5], [0.6, 0.3, 0.2]] }
const PUNCH_OUT: ArmPose = { L: [[0.3, -0.7, -0.3], [0.4, 0.6, 0.1]], R: [[0.95, 0.1, -0.15], [0.97, 0.12, -0.12]] }
const FISTS_COVER: ArmPose = { L: [[0.55, -0.35, 0.1], [0.2, 0.9, 0.25]], R: [[0.55, -0.35, -0.1], [0.2, 0.9, -0.25]] }
/**
 * What a player's stickman does with what is in its hands, as their friends see it. With a blade: 4 at guard,
 * 5 a cut, 6 the block, 7 a thrust. With bare fists, the same four from 8. `time`: seconds into it.
 */
export function crewArms(kind: number, time: number): ArmPose {
  if (kind >= 8) {
    if (kind === 10) return mixArm(FISTS_UP, FISTS_COVER, easeArm(time / 0.1))
    if (kind === 8) return FISTS_UP
    const u = time / (kind === 11 ? 0.56 : 0.28)
    return u < 0.3 ? mixArm(FISTS_UP, PUNCH_BACK, easeArm(u / 0.3)) : u < 0.55 ? mixArm(PUNCH_BACK, PUNCH_OUT, easeArm((u - 0.3) / 0.25)) : u < 0.7 ? PUNCH_OUT : mixArm(PUNCH_OUT, FISTS_UP, easeArm((u - 0.7) / 0.3))
  }
  const { GUARD, CUT_BACK, CUT_THROUGH, CUT_END, THRUST_BACK, THRUST_OUT, BLOCK } = ARMS
  if (kind === 6) return mixArm(GUARD, BLOCK, easeArm(time / 0.1))
  if (kind === 5) {
    const u = time / 0.36
    return u < 0.3 ? mixArm(GUARD, CUT_BACK, easeArm(u / 0.3)) : u < 0.55 ? mixArm(CUT_BACK, CUT_THROUGH, easeArm((u - 0.3) / 0.25)) : u < 0.75 ? mixArm(CUT_THROUGH, CUT_END, easeArm((u - 0.55) / 0.2)) : mixArm(CUT_END, GUARD, easeArm((u - 0.75) / 0.25))
  }
  if (kind === 7) {
    const u = time / 0.52
    return u < 0.3 ? mixArm(GUARD, THRUST_BACK, easeArm(u / 0.3)) : u < 0.5 ? mixArm(THRUST_BACK, THRUST_OUT, easeArm((u - 0.3) / 0.2)) : u < 0.7 ? THRUST_OUT : mixArm(THRUST_OUT, GUARD, easeArm((u - 0.7) / 0.3))
  }
  return GUARD
}

/**
 * Make a pooled body a goon of this kind, or (null) a zombie again. `number` picks which of the kind's looks.
 * Safe to call every time a body is woken: it only works when what the body is changes.
 */
export function setGoonLook(actor: EnemyActor, kind: GoonKind | null, number = 0) {
  const data = actor.root.userData
  const wanted = kind ? `${kind}:${number % LOOKS[kind].length}` : ''
  if ((data.goonLook ?? '') === wanted) return
  data.goonLook = wanted
  const hand = actor.rig.bones['hand.R']
  const old = hand.getObjectByName(HELD)
  if (old) {
    old.removeFromParent()
    old.traverse(part => { const mesh = part as THREE.Mesh; if (mesh.isMesh) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() } })
  }
  // The zombie's red eyes are not a person's.
  actor.rig.bones.head.traverse(part => { if (part.name === 'Zombie eye') part.visible = !kind })
  if (!kind) { dressActor(actor, PLAIN_LOOK, penPalette.character); return }
  dressActor(actor, LOOKS[kind][number % LOOKS[kind].length], penPalette.character)
  giveBlade(actor, kind)
}
