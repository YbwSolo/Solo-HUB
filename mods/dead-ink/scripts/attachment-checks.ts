import assert from 'node:assert/strict'
import * as THREE from 'three'
import { WEAPON_RULES } from '../src/game/balance'
import { weaponRules } from '../src/game/loot'
import { createMissionGun } from '../src/game/weapon-models'

// Attachments keep their state in localStorage; give Node one before the module loads.
const saved = new Map<string, string>()
Object.assign(globalThis, { localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { saved.set(key, value) } } })
const { ATTACHMENTS, ATTACHMENT_INFO, attachmentEffects, fittedOn, mountAttachments, setFitted, unmountAttachments } = await import('../src/game/zombies/cosmetics/attachments')

// A bare gun is the gun the balance sheet describes.
assert.equal(weaponRules({ name: 'pistol' }).capacity, WEAPON_RULES.pistol.capacity)
assert.deepEqual(attachmentEffects('ak'), { capacity: 1, reload: 1, kick: 1, yaw: 1, aim: 1, quiet: false, zoom: 1, flash: 1 })

// An extended magazine holds half as many again and takes longer to change, on that gun only.
setFitted('pistol', 'extended-mag', 0)
assert.equal(weaponRules({ name: 'pistol' }).capacity, 18)
assert.ok(Math.abs(weaponRules({ name: 'pistol' }).reload - WEAPON_RULES.pistol.reload * 1.12) < 1e-9)
assert.equal(weaponRules({ name: 'ak' }).capacity, WEAPON_RULES.ak.capacity)
assert.equal(weaponRules({ name: 'pistol', special: 'rayGun' }).capacity, 20, 'wonder weapons take no attachments')

// A grip and a suppressor both cut the kick; a laser only the sideways part; a sight only the aim.
setFitted('ak', 'foregrip', 0.5)
setFitted('ak', 'suppressor', 0)
setFitted('ak', 'laser', -1)
setFitted('ak', 'red-dot', 2)
const ak = attachmentEffects('ak')
assert.ok(Math.abs(weaponRules({ name: 'ak' }).kick - WEAPON_RULES.ak.kick * 0.72 * 0.93) < 1e-9)
assert.deepEqual([ak.yaw, ak.aim, ak.quiet, ak.capacity], [0.45, 1.6, true, 1])
assert.equal(fittedOn('ak')['red-dot'], 1, 'a place is kept between -1 and 1')

// One part to a slot: a second sight, grip, muzzle or magazine takes the first one's place.
setFitted('ak', 'holo', 0)
assert.deepEqual([Object.keys(fittedOn('ak')).includes('red-dot'), attachmentEffects('ak').zoom, attachmentEffects('ak').aim], [false, 1.25, 1.3])
setFitted('ak', 'acog', 0)
assert.deepEqual([Object.keys(fittedOn('ak')).filter(id => ATTACHMENT_INFO[id as keyof typeof ATTACHMENT_INFO].slot === 'sight'), attachmentEffects('ak').zoom, attachmentEffects('ak').aim], [['acog'], 2, 0.75])
setFitted('ak', 'brake', 0)
assert.deepEqual([attachmentEffects('ak').quiet, attachmentEffects('ak').flash], [false, 1.5])
assert.ok(Math.abs(weaponRules({ name: 'ak' }).kick - WEAPON_RULES.ak.kick * 0.72 * 0.82) < 1e-9)
setFitted('ak', 'drum-mag', 0)
assert.equal(weaponRules({ name: 'ak' }).capacity, WEAPON_RULES.ak.capacity * 2)
setFitted('ak', 'extended-mag', 0)
assert.equal(weaponRules({ name: 'ak' }).capacity, WEAPON_RULES.ak.capacity * 1.5)

// Only parts that suit a gun can go on it, and what is fitted survives a reload of the page.
setFitted('sniper', 'red-dot', 0)
setFitted('shotgun', 'extended-mag', 0)
assert.deepEqual([fittedOn('sniper'), fittedOn('shotgun')], [{}, {}])
assert.deepEqual(JSON.parse(saved.get('dead-ink-attachments')!).pistol, { 'extended-mag': 0 })

// Taking a part off gives the plain gun back.
setFitted('pistol', 'extended-mag', null)
assert.equal(weaponRules({ name: 'pistol' }).capacity, WEAPON_RULES.pistol.capacity)

// Every part finds a seat on every gun it suits: on the gun, not floating off it, and gone again when removed.
for (const name of ['pistol', 'smg', 'ak', 'shotgun', 'sniper', 'magnum', 'lmg', 'burst', 'pdw', 'lever'] as const) {
  const model = createMissionGun(name)
  const bare = new THREE.Box3().setFromObject(model)
  const fitted = Object.fromEntries(ATTACHMENTS.filter(id => ATTACHMENT_INFO[id].guns.includes(name)).map(id => [id, 0]))
  mountAttachments(model, name, fitted)
  const parts: THREE.Object3D[] = []
  model.traverse(object => { if (object.name.startsWith('Attachment: ')) parts.push(object) })
  const expected = Object.keys(fitted).filter(id => (id !== 'extended-mag' && id !== 'drum-mag') || model.userData.parts.magazine).length
  assert.equal(parts.length, expected, `${name}: every fitted part is on the model`)
  model.updateWorldMatrix(true, true)
  for (const part of parts) {
    const at = part.getWorldPosition(new THREE.Vector3())
    assert.ok(bare.clone().expandByScalar(0.08).containsPoint(at), `${name}: ${part.name} sits on the gun, at ${at.toArray().map(n => n.toFixed(3))}`)
  }
  unmountAttachments(model)
  let left = 0
  model.traverse(object => { if (object.name === 'Attachments') left++ })
  assert.equal(left, 0, `${name}: nothing is left behind`)
}
console.log('attachment checks passed')
