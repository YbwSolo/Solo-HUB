import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { PartnerAvatar, type PlayerState } from '../src/game/zombies/coop'
import { BODIES, FACES, HATS, LEGS, PLAIN_LOOK, TOPS, lookCode, parseLook } from '../src/game/zombies/cosmetics/character'

// The player's character (Solo Hub): its code survives the trip to the lobby and back, nonsense is the plain
// look, and on the real stickman the top, the trousers and the body are each painted where they belong, the
// hat rides the head, a team game keeps the team's colour, and taking it all off leaves nothing behind.
const bytes = readFileSync('public/models/stickman.glb')
GLTFLoader.prototype.loadAsync = async function () {
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
}

for (const look of [PLAIN_LOOK, { body: 5, top: 6, legs: 1, hat: 3, face: 1 }, { body: BODIES.length - 1, top: TOPS.length - 1, legs: LEGS.length - 1, hat: HATS.length - 1, face: FACES.length - 1 }])
  assert.deepEqual(parseLook(lookCode(look)), look, `a look survives its code (${lookCode(look)})`)
for (const junk of [undefined, null, 7, '', 'x', '99.99.99.99.99', '-1.0.0.0.0', '1e9.x.y', '<b>'])
  assert.deepEqual(parseLook(junk), PLAIN_LOOK, `nonsense is the plain look (${String(junk)})`)
assert.deepEqual(parseLook('1.2'), { ...PLAIN_LOOK, body: 1, top: 2 }, 'a short code fills what it has')
assert.deepEqual(parseLook('1.99.2.0.0'), { ...PLAIN_LOOK, body: 1, legs: 2 }, 'and one bad part does not spoil the rest')

const scene = new THREE.Scene()
const BLUE = 0x2563c9, TEAM = 0xe0741e
const avatar = new PartnerAvatar(scene, BLUE)
await avatar.load()
const actor = avatar.actor!
const mesh = actor.rig.mesh as THREE.SkinnedMesh
const shared = mesh.geometry
const base: PlayerState = { id: 1, p: [0, 0, 0], yaw: 0, pitch: 0, w: 'ak', mv: 0, dn: 0, pts: 0, kills: 0, name: 'P2' }
const wear = () => actor.rig.bones.head.getObjectByName('Character wear')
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

// The plain look in the lobby's colour: one colour all over, nothing worn.
avatar.update(1 / 60, { ...base, ch: '0.0.0.0.0' })
assert(!wear(), 'taking it off leaves nothing on the head')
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
console.log(`character: ok (${BODIES.length} bodies, ${TOPS.length} tops, ${LEGS.length} trousers, ${HATS.length} hats, ${FACES.length} faces)`)
