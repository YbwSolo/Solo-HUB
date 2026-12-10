import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { PartnerAvatar, type PlayerState } from '../src/game/zombies/coop'

// What the others see you do (Solo Hub's additions to PartnerAvatar), on the real stickman at 60 fps: at a
// sprint the gun comes down out of the aim and the body leans in; off the ground a knee comes up; a reload
// takes the off hand away from the gun and brings it back; the knife shows for one swing and no longer, however
// long the flag is held; a throw takes the hand up over the head. Nothing is NaN and everything comes home.
const bytes = readFileSync('public/models/stickman.glb')
GLTFLoader.prototype.loadAsync = async function () {
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
}

const scene = new THREE.Scene()
const avatar = new PartnerAvatar(scene)
await avatar.load()
const actor = avatar.actor!
const bones = actor.rig.bones as Record<string, THREE.Bone>
const base: PlayerState = { id: 1, p: [2, 0, -3], yaw: 0.3, pitch: 0, w: 'ak', mv: 0, dn: 0, pts: 0, kills: 0, name: 'P2' }
const at = (name: string) => { actor.root.updateMatrixWorld(true); return bones[name].getWorldPosition(new THREE.Vector3()) }
const muzzle = () => { actor.root.updateMatrixWorld(true); return actor.muzzle() }
const sound = () => Object.values(bones).every(bone => [bone.quaternion.x, bone.quaternion.y, bone.quaternion.z, bone.quaternion.w, bone.position.x, bone.position.y, bone.position.z].every(Number.isFinite))
/** Run for `seconds` in `state`, calling `each` after every frame. */
const run = (seconds: number, state: Partial<PlayerState>, each: (t: number) => void = () => {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) { avatar.update(1 / 60, { ...base, ...state }); assert(sound(), `no NaN (${JSON.stringify(state)}, frame ${i})`); each((i + 1) / 60) }
}
const blade = () => scene.children.find(child => child.name === 'Partner knife')

run(1.2, {})
const aimed = muzzle().y, standKnee = at('shin.L').y, restHand = at('hand.L')

// A run with the gun up, then a sprint: the gun comes down and the chest goes forward.
run(1, { mv: 1 })
const running = muzzle().y, runningChest = at('chest').clone().sub(at('hips'))
run(1, { mv: 1, sp: 1 })
const sprinting = muzzle().y, sprintingChest = at('chest').clone().sub(at('hips'))
assert(running > sprinting + 0.3, `running, the gun is still up (${running.toFixed(2)} m; ${aimed.toFixed(2)} m standing)`)
assert(sprinting < running - 0.15, `at a sprint it comes down into a carry (${sprinting.toFixed(2)} m against ${running.toFixed(2)} m)`)
const forward = new THREE.Vector3(Math.sin(0.3 + Math.PI), 0, Math.cos(0.3 + Math.PI))
assert(sprintingChest.dot(forward) > runningChest.dot(forward) + 0.03, `and the body leans into it (${(sprintingChest.dot(forward) - runningChest.dot(forward)).toFixed(3)} m further over the hips)`)
run(0.8, {})
assert(Math.abs(muzzle().y - aimed) < 0.05, 'stopping brings the gun back up')

// Off the ground: the leading knee comes up.
run(0.4, { air: 1 })
assert(at('shin.L').y > standKnee + 0.07, `in the air the knee comes up (${(at('shin.L').y - standKnee).toFixed(2)} m)`)
run(0.6, {})
assert(Math.abs(at('shin.L').y - standKnee) < 0.03, 'and down again on landing')

// A reload: the off hand leaves the gun, goes down to the belt, and is back on the gun when it is over.
let furthest = 0, lowest = Infinity
run(1.5, { ac: 1 }, () => { furthest = Math.max(furthest, at('hand.L').distanceTo(restHand)); lowest = Math.min(lowest, at('hand.L').y) })
assert(furthest > 0.18 && lowest < restHand.y - 0.15, `reloading, the off hand goes down to the belt (${furthest.toFixed(2)} m from the gun, ${(restHand.y - lowest).toFixed(2)} m lower)`)
run(0.5, {})
assert(at('hand.L').distanceTo(restHand) < 0.04, `and is back on the gun after (${at('hand.L').distanceTo(restHand).toFixed(3)} m off)`)

// The knife: there for the swing, gone after it, once, however long the others are told it is out.
let shown = 0, reach = 0
run(1.2, { ac: 2 }, t => { if (blade()?.visible) { shown = t; reach = Math.max(reach, at('hand.L').distanceTo(restHand)) } })
assert(shown > 0.2 && shown < 0.5, `the knife shows for one swing (until ${shown.toFixed(2)} s of a flag held 1.2 s)`)
assert(reach > 0.25, `and the arm goes right across (${reach.toFixed(2)} m)`)
run(0.4, {})
assert(!blade()?.visible && at('hand.L').distanceTo(restHand) < 0.04, 'then the hand is back on the gun')

// A throw: wound back over the head, then out in front.
let highest = -Infinity
run(0.62, { ac: 3 }, () => { highest = Math.max(highest, at('hand.L').y - at('head').y) })
assert(highest > 0.02, `throwing, the hand comes up over the head (${highest.toFixed(2)} m above the neck)`)
run(0.5, {})
assert(at('hand.L').distanceTo(restHand) < 0.04, 'and comes back to the gun')

// Down on the ground none of it applies, and nothing is left behind.
run(0.6, { dn: 1, ac: 2, sp: 1, mv: 1 })
assert(!blade()?.visible, 'no knife on a player who is down')
avatar.dispose()
assert(!blade(), 'the knife goes with the body')
console.log(`partner actions: ok (sprint lowers the gun ${(running - sprinting).toFixed(2)} m, knife out ${shown.toFixed(2)} s, reload hand ${furthest.toFixed(2)} m)`)
