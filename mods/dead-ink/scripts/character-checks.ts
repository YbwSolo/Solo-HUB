import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { PartnerAvatar, type PlayerState } from '../src/game/zombies/coop'
import { BACKS, BODIES, FACES, GLOVES_WORN, HATS, LEGS, PLAIN_LOOK, SHOES, TOPS, lookCode, parseLook } from '../src/game/zombies/cosmetics/character'

// The player's character (Solo Hub): its code survives the trip to the lobby and back, nonsense is the plain
// look, and on the real stickman the top, the trousers and the body are each painted where they belong, the
// hat rides the head, a team game keeps the team's colour, and taking it all off leaves nothing behind.
const bytes = readFileSync('public/models/stickman.glb')
GLTFLoader.prototype.loadAsync = async function () {
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
}

for (const look of [PLAIN_LOOK, { body: 5, top: 6, legs: 1, hat: 3, face: 1, back: 2, shoes: 3, gloves: 1 }, { body: BODIES.length - 1, top: TOPS.length - 1, legs: LEGS.length - 1, hat: HATS.length - 1, face: FACES.length - 1, back: BACKS.length - 1, shoes: SHOES.length - 1, gloves: GLOVES_WORN.length - 1 }])
  assert.deepEqual(parseLook(lookCode(look)), look, `a look survives its code (${lookCode(look)})`)
for (const junk of [undefined, null, 7, '', 'x', '99.99.99.99.99', '-1.0.0.0.0', '1e9.x.y', '<b>'])
  assert.deepEqual(parseLook(junk), PLAIN_LOOK, `nonsense is the plain look (${String(junk)})`)
assert.deepEqual(parseLook('1.2'), { ...PLAIN_LOOK, body: 1, top: 2 }, 'a short code fills what it has')
assert.deepEqual(parseLook('1.99.2.0.0'), { ...PLAIN_LOOK, body: 1, legs: 2 }, 'and one bad part does not spoil the rest')
// The lists only grow at the end: what a code meant in the build before this one, it still means.
assert.deepEqual([BODIES[5].id, TOPS[6].id, LEGS[1].id, HATS[3].id, HATS[9].id, FACES[1].id, FACES[3].id], ['red', 'yellow', 'denim', 'headphones', 'mohawk', 'bandana', 'visor'], 'the old choices are where they were')
assert.deepEqual(parseLook('5.6.1.3.1'), { ...PLAIN_LOOK, body: 5, top: 6, legs: 1, hat: 3, face: 1 }, 'a code from the build before, with five parts, is read as it was')

const scene = new THREE.Scene()
const BLUE = 0x2563c9, TEAM = 0xe0741e
const avatar = new PartnerAvatar(scene, BLUE)
await avatar.load()
const actor = avatar.actor!
const mesh = actor.rig.mesh as THREE.SkinnedMesh
const shared = mesh.geometry
const base: PlayerState = { id: 1, p: [0, 0, 0], yaw: 0, pitch: 0, w: 'ak', mv: 0, dn: 0, pts: 0, kills: 0, name: 'P2' }
const wear = () => actor.rig.bones.head.getObjectByName('Character wear')
const onBack = () => actor.rig.bones.chest.getObjectByName('Character back')
/** The colour painted on the vertices that move with a bone. */
const paint = (boneName: string) => {
  const index = mesh.skeleton.bones.indexOf((actor.rig.bones as Record<string, THREE.Bone>)[boneName])
  const skinIndex = mesh.geometry.getAttribute('skinIndex'), skinWeight = mesh.geometry.getAttribute('skinWeight'), colour = mesh.geometry.getAttribute('color')
  for (let i = 0; i < skinIndex.count; i++) {
    let best = 0, weight = -1
    for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > weight) { weight = skinWeight.getComponent(i, k); best = skinIndex.getComponent(i, k) }
    if (best === index) return new THREE.Color(colour.getX(i), colour.getY(i), colour.getZ(i)).getHex()
  }
  throw new Error(`no vertex rides ${boneName}`)
}

// The rescue campaign's partner sends no character: nothing about it changes.
avatar.update(1 / 60, base)
assert(!mesh.geometry.getAttribute('color') && mesh.geometry === shared && (mesh.material as THREE.MeshBasicMaterial).color.getHex() === BLUE, 'a player with no character is left exactly as before')

// Red body, yellow top, denim, headphones, a bandana.
avatar.update(1 / 60, { ...base, ch: '5.6.1.3.1' })
assert(mesh.geometry !== shared, 'the painted body is its own copy; the zombies that share the model are untouched')
assert.equal(paint('chest'), new THREE.Color(TOPS[6].colour!).getHex(), 'the top is painted on the chest')
assert.equal(paint('upper_arm.L'), new THREE.Color(TOPS[6].colour!).getHex(), 'and the upper arms')
assert.equal(paint('thigh.R'), new THREE.Color(LEGS[1].colour!).getHex(), 'the trousers on the legs')
assert.equal(paint('head'), new THREE.Color(BODIES[5].colour!).getHex(), 'the body colour on the head')
assert.equal(paint('forearm.R'), new THREE.Color(BODIES[5].colour!).getHex(), 'and the bare forearms')
assert(wear() && wear()!.children.length >= 5, `headphones and a bandana ride the head (${wear()?.children.length} parts)`)

// Shoes, gloves and something on the back. The figure has no foot bones: a shoe is the bottom of the shin.
const paintAt = (boneName: string, low: boolean) => {
  const index = mesh.skeleton.bones.indexOf((actor.rig.bones as Record<string, THREE.Bone>)[boneName])
  const skinIndex = mesh.geometry.getAttribute('skinIndex'), skinWeight = mesh.geometry.getAttribute('skinWeight'), colour = mesh.geometry.getAttribute('color'), position = mesh.geometry.getAttribute('position')
  for (let i = 0; i < skinIndex.count; i++) {
    let best = 0, weight = -1
    for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > weight) { weight = skinWeight.getComponent(i, k); best = skinIndex.getComponent(i, k) }
    if (best === index && (position.getY(i) < 0.08) === low && (low || position.getY(i) > 0.25)) return new THREE.Color(colour.getX(i), colour.getY(i), colour.getZ(i)).getHex()
  }
  throw new Error(`no vertex rides ${boneName}`)
}
avatar.update(1 / 60, { ...base, ch: '5.6.1.3.1.1.3.4' })
assert.equal(paintAt('shin.L', true), new THREE.Color(SHOES[3].colour!).getHex(), 'shoes are painted on the feet')
assert.equal(paintAt('shin.L', false), new THREE.Color(LEGS[1].colour!).getHex(), 'and not up the leg')
assert.equal(paint('hand.R'), new THREE.Color(GLOVES_WORN[4].colour!).getHex(), 'gloves on the hands')
assert.equal(paint('forearm.R'), new THREE.Color(BODIES[5].colour!).getHex(), 'and not up the arm')
assert(onBack() && onBack()!.children.length >= 4, `a backpack rides the chest (${onBack()?.children.length} parts)`)
const packBox = new THREE.Box3().setFromObject(onBack()!), chestAt = actor.rig.bones.chest.getWorldPosition(new THREE.Vector3())
actor.root.updateMatrixWorld(true)
// Every hat, face and back builds, on the head or the chest, and none of it is in the way of walking into things.
for (let hat = 0; hat < HATS.length; hat++) for (const [face, back] of [[hat % FACES.length, hat % BACKS.length]]) {
  avatar.update(1 / 60, { ...base, ch: `1.2.1.${hat}.${face}.${back}.0.0` })
  assert((hat === 0 && face === 0) === !wear(), `${HATS[hat].id} with ${FACES[face].id}: on the head`)
  assert((back === 0) === !onBack(), `${BACKS[back].id}: on the back`)
  for (const group of [wear(), onBack()]) group?.traverse(part => { assert(part.userData.noCollision || !(part as THREE.Mesh).isMesh, `${HATS[hat].id}/${BACKS[back].id}: nothing worn is solid`) })
}
for (let face = 0; face < FACES.length; face++) { avatar.update(1 / 60, { ...base, ch: `1.2.1.0.${face}` }); assert((face === 0) === !wear(), `${FACES[face].id} builds`) }
for (let back = 0; back < BACKS.length; back++) {
  avatar.update(1 / 60, { ...base, ch: `1.2.1.0.0.${back}` })
  assert((back === 0) === !onBack(), `${BACKS[back].id} builds`)
  if (!back) continue
  // It is behind the player, not in front of the chest: nothing of it is further forward than the chest's front.
  actor.root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(onBack()!), chest = actor.rig.bones.chest.getWorldPosition(new THREE.Vector3())
  const forward = new THREE.Vector3(0, 0, 1).transformDirection(actor.root.matrixWorld)
  const behind = Math.min(box.min.clone().sub(chest).dot(forward), box.max.clone().sub(chest).dot(forward))
  assert(behind < -0.1, `${BACKS[back].id} is behind the player (${behind.toFixed(2)} m)`)
}
void packBox; void chestAt

// The plain look in the lobby's colour: one colour all over, nothing worn.
avatar.update(1 / 60, { ...base, ch: '0.0.0.0.0' })
assert(!wear() && !onBack(), 'taking it off leaves nothing on the head or the back')
for (const bone of ['chest', 'thigh.R', 'head']) assert.equal(paint(bone), new THREE.Color(BLUE).getHex(), `the plain look is the lobby colour all over (${bone})`)

// A team game: the body and the top are the team's, whatever was chosen; trousers and hat stay the player's.
avatar.setColor(TEAM, true)
avatar.update(1 / 60, { ...base, ch: '5.6.1.5.0' })
assert.equal(paint('chest'), new THREE.Color(TEAM).getHex(), 'in a team game the top is the team colour')
assert.equal(paint('head'), new THREE.Color(TEAM).getHex(), 'and the body')
assert.equal(paint('thigh.R'), new THREE.Color(LEGS[1].colour!).getHex(), 'the trousers stay the player\'s own')
assert(wear() && wear()!.children.length >= 7, 'and so does the crown')
// Nonsense from the lobby is the plain look, not an error.
avatar.update(1 / 60, { ...base, ch: '<script>' })
assert(!wear() && paint('thigh.R') === new THREE.Color(TEAM).getHex(), 'a nonsense code dresses nobody')
avatar.dispose()
console.log(`character: ok (${BODIES.length} bodies, ${TOPS.length} tops, ${LEGS.length} trousers, ${HATS.length} hats, ${FACES.length} faces, ${BACKS.length} backs, ${SHOES.length} shoes, ${GLOVES_WORN.length} gloves)`)
