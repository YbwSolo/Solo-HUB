import * as THREE from 'three'
import type { Ped } from './ped'

// A pose made in Blender with TattooPoseKit.blend (scripts/posekit): for each hand and finger bone, how far it
// is turned from rest in the body's own space, and where it is; and where the machine is. Read once, it gives
// each finger's own turn (so the fingers look as they did in Blender wherever the hand is) and where the
// machine sits in the right hand.
export interface PoseFile { bones: Record<string, { d: number[]; p: number[] }>; machine: { p: number[]; q: number[] } }

export interface HandPoses {
  fingers: Record<string, THREE.Quaternion>
  handInMachine: THREE.Matrix4
  machineQ: THREE.Quaternion                       // the machine's turn, in the body's space
  left: { fromTip: THREE.Vector3; q: THREE.Quaternion } | null   // the stretching hand, from the needle, in the body's space
}

export function readPose(ped: Ped, pf: PoseFile): HandPoses {
  const posed = (n: string) => { const b = pf.bones[n], r = ped.bindWQ[n]; return b && r ? new THREE.Quaternion(...(b.d as [number, number, number, number])).multiply(r) : null }
  const fingers: Record<string, THREE.Quaternion> = {}
  for (const n of Object.keys(pf.bones)) {
    if (!/Hand(Thumb|Index|Middle|Ring|Pinky)\d$/.test(n)) continue
    const bone = ped.bone(n), parent = bone?.parent?.name.replace(/^mixamorig:?/, '')
    const me = posed(n), up = parent ? posed(parent) : null
    if (me && up) fingers[n] = up.invert().multiply(me)
  }
  const h = pf.bones.RightHand, hq = posed('RightHand')!
  const hand = new THREE.Matrix4().compose(new THREE.Vector3(...(h.p as [number, number, number])), hq, new THREE.Vector3(1, 1, 1))
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...(pf.machine.p as [number, number, number])), new THREE.Quaternion(...(pf.machine.q as [number, number, number, number])), new THREE.Vector3(1, 1, 1))
  // the hand, in the machine's frame
  const handInMachine = m.clone().invert().multiply(hand)
  const machineQ = new THREE.Quaternion(...(pf.machine.q as [number, number, number, number]))
  const l = pf.bones.LeftHand, lq = posed('LeftHand')
  const left = l && lq ? { fromTip: new THREE.Vector3(...(l.p as [number, number, number])).sub(new THREE.Vector3(...(pf.machine.p as [number, number, number]))), q: lq } : null
  return { fingers, handInMachine, machineQ, left }
}

export function setFingers(ped: Ped, hp: HandPoses, side: 'Left' | 'Right') {
  for (const [n, q] of Object.entries(hp.fingers)) if (n.startsWith(side)) ped.bone(n)?.quaternion.copy(q)
  ped.bone(side + 'Hand')?.updateMatrixWorld(true)
}
