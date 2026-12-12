import * as THREE from 'three'
import type { EnemyActor } from '../../actors'
import type { MenuExtraPage } from '../../menu'
import { frameOf } from '../horror'
import './character.css'

/**
 * Your character (Solo Hub, our own): what the others see you as, and what you see of yourself in third
 * person. A body colour, a top and trousers painted onto the stickman, something on the head and something
 * on the face, something on the back, shoes and gloves. All of it free and chosen on the Character page; kept
 * in this browser and sent to the lobby as a short code (`ch` in a player's state: a number for each part, the
 * place of the choice in its list; a build that knows fewer parts reads the ones it knows).
 *
 * Lists only ever grow at the end, so a code from an older build still means what it meant.
 */
export type Choice = { id: string; label: string; colour?: number }
export const BODIES: Choice[] = [
  { id: 'auto', label: 'Lobby colour' }, { id: 'blue', label: 'Blue', colour: 0x2f6fd6 }, { id: 'green', label: 'Green', colour: 0x2e9b45 },
  { id: 'orange', label: 'Orange', colour: 0xe08a1e }, { id: 'purple', label: 'Purple', colour: 0x9b4fd6 }, { id: 'red', label: 'Red', colour: 0xd63a4a },
  { id: 'teal', label: 'Teal', colour: 0x1fa8a0 }, { id: 'pink', label: 'Pink', colour: 0xd64fa0 }, { id: 'slate', label: 'Slate', colour: 0x566070 },
  { id: 'gold', label: 'Gold', colour: 0xc9a227 },
  { id: 'white', label: 'White', colour: 0xe8e4da }, { id: 'black', label: 'Black', colour: 0x222222 }, { id: 'lime', label: 'Lime', colour: 0x8fd62a },
  { id: 'crimson', label: 'Crimson', colour: 0x8e1020 }, { id: 'ice', label: 'Ice', colour: 0x9fd8ef }, { id: 'brown', label: 'Brown', colour: 0x8a5a36 },
  { id: 'navy', label: 'Navy', colour: 0x1e2a56 }, { id: 'violet', label: 'Violet', colour: 0x5b2a8a },
  // ThaStreetsOfLondon: people's own colours. Added at the end, so a saved look still means what it meant.
  { id: 'tone1', label: 'Tone 1', colour: 0xf0c8a4 }, { id: 'tone2', label: 'Tone 2', colour: 0xd9a57c }, { id: 'tone3', label: 'Tone 3', colour: 0xb9825a },
  { id: 'tone4', label: 'Tone 4', colour: 0x94623f }, { id: 'tone5', label: 'Tone 5', colour: 0x6e452b }, { id: 'tone6', label: 'Tone 6', colour: 0x4a2e1e },
]
/** Where the people's own colours start in BODIES. */
export const FIRST_TONE = BODIES.findIndex(body => body.id === 'tone1')
export const TOPS: Choice[] = [
  { id: 'none', label: 'None' }, { id: 'white', label: 'White', colour: 0xd9d5ca }, { id: 'black', label: 'Black', colour: 0x1c1c1c },
  { id: 'red', label: 'Red', colour: 0xc8323f }, { id: 'blue', label: 'Blue', colour: 0x2a5fbf }, { id: 'green', label: 'Green', colour: 0x2f8a45 },
  { id: 'yellow', label: 'Yellow', colour: 0xe8c12a }, { id: 'purple', label: 'Purple', colour: 0x7d3fc4 }, { id: 'orange', label: 'Orange', colour: 0xe0741e },
  { id: 'pink', label: 'Pink', colour: 0xe06aa8 }, { id: 'olive', label: 'Olive', colour: 0x6f7f4a }, { id: 'sky', label: 'Sky', colour: 0x6fb8e6 },
  { id: 'crimson', label: 'Crimson', colour: 0x8e1020 }, { id: 'navy', label: 'Navy', colour: 0x1e2a56 }, { id: 'teal', label: 'Teal', colour: 0x1f9a92 },
  { id: 'brown', label: 'Brown', colour: 0x7a4f2e }, { id: 'grey', label: 'Grey', colour: 0x7a7f86 }, { id: 'gold', label: 'Gold', colour: 0xc9a227 },
  { id: 'lime', label: 'Lime', colour: 0x8fd62a }, { id: 'cream', label: 'Cream', colour: 0xe6d9b8 },
  { id: 'hot-pink', label: 'Hot pink', colour: 0xff3d9a }, { id: 'burgundy', label: 'Burgundy', colour: 0x5e0f24 }, { id: 'mint', label: 'Mint', colour: 0x8fe6c0 },
  { id: 'charcoal', label: 'Charcoal', colour: 0x33363b },
]
export const LEGS: Choice[] = [
  { id: 'none', label: 'None' }, { id: 'denim', label: 'Denim', colour: 0x3f5f9a }, { id: 'black', label: 'Black', colour: 0x1c1c1c },
  { id: 'khaki', label: 'Khaki', colour: 0xb9a06a }, { id: 'grey', label: 'Grey', colour: 0x7a7f86 }, { id: 'red', label: 'Red', colour: 0xb02a36 },
  { id: 'olive', label: 'Olive', colour: 0x5f6f3e }, { id: 'white', label: 'White', colour: 0xd9d5ca }, { id: 'purple', label: 'Purple', colour: 0x5e3a9a },
  { id: 'navy', label: 'Navy', colour: 0x1e2a56 }, { id: 'teal', label: 'Teal', colour: 0x1f9a92 }, { id: 'orange', label: 'Orange', colour: 0xd9701c },
  { id: 'forest', label: 'Forest', colour: 0x3c4f28 }, { id: 'pink', label: 'Pink', colour: 0xd96aa0 }, { id: 'yellow', label: 'Yellow', colour: 0xe0bb2a },
]
export const HATS: Choice[] = [
  { id: 'none', label: 'Nothing' }, { id: 'cap', label: 'Cap' }, { id: 'beanie', label: 'Beanie' }, { id: 'headphones', label: 'Headphones' },
  { id: 'helmet', label: 'Helmet' }, { id: 'crown', label: 'Crown' }, { id: 'top-hat', label: 'Top hat' }, { id: 'horns', label: 'Horns' },
  { id: 'halo', label: 'Halo' }, { id: 'mohawk', label: 'Mohawk' },
  { id: 'bucket', label: 'Bucket hat' }, { id: 'cowboy', label: 'Cowboy hat' }, { id: 'wizard', label: 'Wizard hat' }, { id: 'party', label: 'Party hat' },
  { id: 'cat-ears', label: 'Cat ears' }, { id: 'bunny-ears', label: 'Bunny ears' }, { id: 'antenna', label: 'Antennae' }, { id: 'afro', label: 'Afro' },
  { id: 'flame', label: 'Flame' }, { id: 'hard-hat', label: 'Hard hat' }, { id: 'hood', label: 'Hood up' },
  { id: 'cap-back', label: 'Cap, backwards' }, { id: 'trapper', label: 'Trapper hat' },
]
export const FACES: Choice[] = [{ id: 'none', label: 'Nothing' }, { id: 'bandana', label: 'Bandana' }, { id: 'mask', label: 'Mask' }, { id: 'visor', label: 'Visor' },
  { id: 'shades', label: 'Shades' }, { id: 'skull', label: 'Skull paint' }, { id: 'gas-mask', label: 'Gas mask' }, { id: 'clown-nose', label: 'Red nose' },
  { id: 'eye-patch', label: 'Eye patch' }, { id: 'beard', label: 'Beard' }, { id: 'goggles', label: 'Goggles' }, { id: 'balaclava', label: 'Balaclava' }, { id: 'snood', label: 'Snood up' }]
export const BACKS: Choice[] = [{ id: 'none', label: 'Nothing' }, { id: 'backpack', label: 'Backpack' }, { id: 'cape', label: 'Cape' }, { id: 'wings', label: 'Wings' },
  { id: 'bat-wings', label: 'Bat wings' }, { id: 'katana', label: 'Sword' }, { id: 'guitar', label: 'Guitar' }, { id: 'jetpack', label: 'Jetpack' },
  { id: 'shield', label: 'Shield' }, { id: 'balloon', label: 'Balloon' }, { id: 'crossbody', label: 'Crossbody bag' }]
export const SHOES: Choice[] = [{ id: 'none', label: 'None' }, { id: 'white', label: 'White', colour: 0xe8e4da }, { id: 'black', label: 'Black', colour: 0x1c1c1c },
  { id: 'red', label: 'Red', colour: 0xc8323f }, { id: 'blue', label: 'Blue', colour: 0x2a5fbf }, { id: 'yellow', label: 'Yellow', colour: 0xe8c12a },
  { id: 'brown', label: 'Brown', colour: 0x7a4f2e }, { id: 'green', label: 'Green', colour: 0x2f8a45 }, { id: 'pink', label: 'Pink', colour: 0xe06aa8 }]
export const GLOVES_WORN: Choice[] = [{ id: 'none', label: 'None' }, { id: 'black', label: 'Black', colour: 0x1c1c1c }, { id: 'white', label: 'White', colour: 0xe8e4da },
  { id: 'red', label: 'Red', colour: 0xc8323f }, { id: 'yellow', label: 'Yellow', colour: 0xe8c12a }, { id: 'brown', label: 'Brown', colour: 0x7a4f2e },
  { id: 'pink', label: 'Pink', colour: 0xe06aa8 }, { id: 'green', label: 'Green', colour: 0x2f8a45 }]

/** How the top is cut, how the trousers are, and what hangs round the neck (the last three numbers of the code). */
export const TOP_STYLES: Choice[] = [{ id: 'tee', label: 'T-shirt' }, { id: 'long', label: 'Long sleeve' }, { id: 'vest', label: 'Vest' }, { id: 'hoodie', label: 'Hoodie' },
  { id: 'two-tone', label: 'Two-tone' }, { id: 'striped', label: 'Striped' }, { id: 'jacket', label: 'Open jacket' },
  // ThaStreetsOfLondon's own, added at the end.
  { id: 'puffer', label: 'Puffer' }, { id: 'tracksuit', label: 'Tracksuit top' }, { id: 'gilet', label: 'Gilet' }, { id: 'bomber', label: 'Bomber' },
  { id: 'windbreaker', label: 'Windbreaker' }, { id: 'football', label: 'Football top' }]
export const LEG_STYLES: Choice[] = [{ id: 'trousers', label: 'Trousers' }, { id: 'shorts', label: 'Shorts' }, { id: 'boots', label: 'High boots' }, { id: 'cropped', label: 'Cropped' }, { id: 'tracksuit', label: 'Tracksuit bottoms' },
  { id: 'cargos', label: 'Cargos' }, { id: 'joggers', label: 'Cuffed joggers' }]
export const NECKS: Choice[] = [{ id: 'none', label: 'Nothing' }, { id: 'chain', label: 'Gold chain' }, { id: 'scarf', label: 'Scarf' }, { id: 'tie', label: 'Tie' },
  { id: 'medal', label: 'Medal' }, { id: 'bandolier', label: 'Bandolier' }, { id: 'bow-tie', label: 'Bow tie' },
  { id: 'chunky', label: 'Chunky chain' }, { id: 'silver', label: 'Silver chain' }, { id: 'pendant', label: 'Pendant' }]
/**
 * ThaStreetsOfLondon's page leaves out what does not belong on its streets (still in the lists, so a saved look
 * keeps its meaning).
 */
const NOT_HERE = new Set(['helmet', 'crown', 'top-hat', 'horns', 'halo', 'cowboy', 'wizard', 'party', 'cat-ears', 'bunny-ears', 'antenna', 'flame', 'hard-hat',
  'visor', 'skull', 'gas-mask', 'clown-nose', 'eye-patch', 'cape', 'wings', 'bat-wings', 'katana', 'guitar', 'jetpack', 'shield', 'balloon', 'tie', 'medal', 'bandolier', 'bow-tie', 'boots'])

export type Look = { body: number; top: number; legs: number; hat: number; face: number; back: number; shoes: number; gloves: number; topStyle: number; legStyle: number; neck: number }
const PARTS: [keyof Look, Choice[]][] = [['body', BODIES], ['top', TOPS], ['legs', LEGS], ['hat', HATS], ['face', FACES], ['back', BACKS], ['shoes', SHOES], ['gloves', GLOVES_WORN],
  ['topStyle', TOP_STYLES], ['legStyle', LEG_STYLES], ['neck', NECKS]]
const at = (list: Choice[], id: string) => Math.max(0, list.findIndex(choice => choice.id === id))
export const PLAIN_LOOK: Look = { body: 0, top: 0, legs: 0, hat: 0, face: 0, back: 0, shoes: 0, gloves: 0, topStyle: 0, legStyle: 0, neck: 0 }
export const STREET_LOOK: Look = { ...PLAIN_LOOK, body: at(BODIES, 'tone3'), top: at(TOPS, 'black'), topStyle: at(TOP_STYLES, 'hoodie'), legs: at(LEGS, 'grey'), legStyle: at(LEG_STYLES, 'tracksuit'), shoes: at(SHOES, 'white') }
const KEY = 'dead-ink-character'
const listeners = new Set<() => void>()

/** A look from its code. Anything missing, odd or out of range is the plain choice. */
export function parseLook(code: unknown): Look {
  const numbers = typeof code === 'string' ? code.split('.') : []
  const look = { ...PLAIN_LOOK }
  PARTS.forEach(([part, list], i) => {
    const value = Number(numbers[i])
    if (Number.isInteger(value) && value >= 0 && value < list.length) look[part] = value
  })
  return look
}
export const lookCode = (look: Look) => PARTS.map(([part]) => look[part]).join('.')

let mine: Look | null = null
export function myLook(): Look {
  if (!mine) {
    let stored: unknown = null
    try { stored = localStorage.getItem(KEY) } catch { /* private mode: the plain look */ }
    // Nobody starts as a blue stickman here: until a player dresses themselves they are a person in a black
    // hoodie, grey bottoms and white trainers.
    mine = typeof stored === 'string' && stored ? parseLook(stored) : { ...STREET_LOOK }
  }
  return mine
}
export function setMyLook(look: Look) {
  mine = parseLook(lookCode(look))
  try { localStorage.setItem(KEY, lookCode(mine)) } catch { /* it still holds for this game */ }
  for (const listener of listeners) listener()
}
export function onLookChange(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

const flat = (colour: number) => new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, side: THREE.DoubleSide })
const GOLD = 0xe6b422, CLOTH = 0xc8323f, DARK = 0x1c1c1c, PALE = 0xf2efe6
/** How far up the leg a shoe comes, in the figure's own metres. */
const SHOE_TOP = 0.13

/**
 * Dress a stickman. `base` is the colour the lobby gives the player (their own, or their team's); in a team
 * game the body and top stay the team's colour, so sides can be told apart, and the rest is the player's own.
 * Call it again with another look and the old one comes off.
 */
export function dressActor(actor: EnemyActor, look: Look, base: number, team = false) {
  const mesh = actor.rig.mesh as THREE.SkinnedMesh
  const body = new THREE.Color(team ? base : BODIES[look.body]?.colour ?? base)
  const top = new THREE.Color(team ? base : TOPS[look.top]?.colour ?? body.getHex())
  const legs = new THREE.Color(LEGS[look.legs]?.colour ?? body.getHex())
  // The clothes are painted on: each vertex takes the colour of the part of the body it moves with.
  if (!mesh.userData.dressed) { mesh.geometry = mesh.geometry.clone(); mesh.userData.dressed = true }
  const geometry = mesh.geometry, count = geometry.getAttribute('position').count
  const skinIndex = geometry.getAttribute('skinIndex'), skinWeight = geometry.getAttribute('skinWeight')
  const colours = (geometry.getAttribute('color') as THREE.BufferAttribute | undefined) ?? new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const gloves = GLOVES_WORN[look.gloves]?.colour === undefined ? null : new THREE.Color(GLOVES_WORN[look.gloves].colour)
  const shoes = SHOES[look.shoes]?.colour === undefined ? null : new THREE.Color(SHOES[look.shoes].colour)
  // How the top and the trousers are cut decides which parts of the arms and legs they cover.
  const cut = team ? 'tee' : TOP_STYLES[look.topStyle]?.id ?? 'tee', legCut = LEG_STYLES[look.legStyle]?.id ?? 'trousers'
  const dressed = team || TOPS[look.top]?.colour !== undefined
  const sleeve = !dressed || cut === 'vest' || cut === 'gilet' ? 'none' : cut === 'tee' || cut === 'striped' || cut === 'football' ? 'short' : 'long'
  const sleeveColour = cut === 'two-tone' ? top.clone().multiplyScalar(0.45) : top
  const pale = new THREE.Color(PALE), dark = new THREE.Color(DARK)
  const legged = LEGS[look.legs]?.colour !== undefined
  const names = mesh.skeleton.bones.map(bone => bone.name)
  // The figure has no foot bones: its feet are the bottom of the shins, as it stands at rest.
  const position = geometry.getAttribute('position')
  const boneOf = (i: number) => {
    let best = 0, weight = -1
    for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > weight) { weight = skinWeight.getComponent(i, k); best = skinIndex.getComponent(i, k) }
    return names[best] ?? ''
  }
  // How far out each part of the leg reaches, for the stripe down a tracksuit's side.
  // (And how far down the body runs, where the knee and the collar are, and how far out the chest reaches.)
  let thighOut = 0, shinOut = 0, waist = Infinity, collar = -Infinity, chestOut = 0, kneeY = Infinity
  const forearmLow = new Map<string, number>()
  for (let i = 0; i < count; i++) {
    const name = boneOf(i), out = Math.abs(position.getX(i)), y = position.getY(i)
    if (/^thigh/.test(name)) { thighOut = Math.max(thighOut, out); kneeY = Math.min(kneeY, y) }
    else if (/^shin/.test(name)) shinOut = Math.max(shinOut, out)
    else if (/^(spine|chest|shoulder)/.test(name)) { waist = Math.min(waist, y); collar = Math.max(collar, y); if (/^(spine|chest)/.test(name)) chestOut = Math.max(chestOut, out) }
    else if (/^forearm/.test(name)) forearmLow.set(name, Math.min(forearmLow.get(name) ?? Infinity, y))
  }
  // A bomber's cuffs: the last bit of each forearm.
  const cuffs = (name: string, i: number) => position.getY(i) < (forearmLow.get(name) ?? -Infinity) + 0.05
  const quilt = top.clone().multiplyScalar(0.78)
  for (let i = 0; i < count; i++) {
    const name = boneOf(i), x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    let colour = body
    if (/^(spine|chest|shoulder)/.test(name)) {
      colour = top
      // A puffer's quilting; a tracksuit top's zip.
      if (dressed && cut === 'puffer' && Math.floor(y / 0.085) % 2 === 0) colour = quilt
      if (dressed && cut === 'tracksuit' && z > 0.02 && Math.abs(x) < 0.016) colour = pale
      if (dressed && cut === 'striped' && Math.floor(y / 0.075) % 2 === 0) colour = pale
      if (dressed && cut === 'jacket' && z > 0.02 && Math.abs(x) < 0.06) colour = pale
      // A gilet: quilted, no sleeves. A bomber: a dark ribbed band at the waist. A windbreaker: two colours split
      // across the chest. A football top: a pale collar and a stripe down each side.
      if (dressed && cut === 'gilet' && Math.floor(y / 0.085) % 2 === 0) colour = quilt
      if (dressed && cut === 'bomber' && y < waist + 0.07) colour = dark
      if (dressed && cut === 'windbreaker' && y > waist + 0.24) colour = pale
      if (dressed && cut === 'football' && (y > collar - 0.03 || Math.abs(x) > chestOut - 0.025)) colour = pale    } else if (/^upper_arm/.test(name)) colour = sleeve === 'none' ? body : dressed && cut === 'puffer' && Math.floor(y / 0.085) % 2 === 0 ? quilt : sleeveColour
    else if (/^forearm/.test(name)) colour = sleeve === 'long' ? (dressed && cut === 'puffer' && Math.floor(y / 0.085) % 2 === 0 ? quilt : dressed && cut === 'bomber' && cuffs(name, i) ? dark : sleeveColour) : body
    else if (/^hand/.test(name)) colour = gloves ?? body
    else if (/^(hips|thigh)/.test(name)) colour = legged && legCut === 'tracksuit' && /^thigh/.test(name) && Math.abs(x) > thighOut - 0.03 ? pale
      // Cargos: a pocket on the outside of each thigh.
      : legged && legCut === 'cargos' && /^thigh/.test(name) && Math.abs(x) > thighOut - 0.04 && y > kneeY + 0.1 && y < kneeY + 0.26 ? legs.clone().multiplyScalar(0.7) : legs
    else if (/^shin/.test(name)) {
      if (shoes && y < SHOE_TOP) colour = shoes
      else if (!legged) colour = body
      else if (legCut === 'tracksuit') colour = Math.abs(x) > shinOut - 0.028 ? pale : legs
      else if (legCut === 'joggers') colour = y < SHOE_TOP + 0.07 ? legs.clone().multiplyScalar(0.62) : legs
      else colour = legCut === 'shorts' ? body : legCut === 'boots' && y < 0.42 ? dark : legCut === 'cropped' && y < 0.3 ? body : legs
    }
    colours.setXYZ(i, colour.r, colour.g, colour.b)
  }
  colours.needsUpdate = true
  geometry.setAttribute('color', colours)
  const material = mesh.material as THREE.MeshBasicMaterial
  if (!material.vertexColors) { material.vertexColors = true; material.needsUpdate = true }
  material.color.setHex(0xffffff)

  // What is worn on the head and the face rides the head bone; what is on the back rides the chest.
  const head = actor.rig.bones.head, chest = actor.rig.bones.chest
  for (const [bone, name] of [[head, 'Character wear'], [chest, 'Character back'], [chest, 'Character neck']] as const) {
    const old = bone.getObjectByName(name)
    if (old) { old.removeFromParent(); old.traverse(part => { const m = part as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } }) }
  }
  const accent = team ? base : TOPS[look.top]?.colour ?? CLOTH
  if (look.back) wearBack(actor, chest, BACKS[look.back]?.id, accent)
  if (look.neck) wearNeck(actor, chest, NECKS[look.neck]?.id, accent)
  const hood = !team && TOP_STYLES[look.topStyle]?.id === 'hoodie' && TOPS[look.top]?.colour !== undefined
  // Everybody here has a face (a zombie, dressed plain, does not).
  const person = look !== PLAIN_LOOK
  if (!look.hat && !look.face && !hood && !person) return
  const frame = frameOf(actor, head, 0.6)
  if (!frame) return
  const wear = new THREE.Group()
  wear.name = 'Character wear'
  wear.userData.noCollision = true
  // The head's own space: x to its right, y up, z out of the face, one unit its radius.
  const R = frame.front
  wear.applyMatrix4(new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.forward).setPosition(frame.centre))
  const add = (geometry: THREE.BufferGeometry, colour: number, at: [number, number, number] = [0, 0, 0], turn: [number, number, number] = [0, 0, 0]) => {
    const part = new THREE.Mesh(geometry, flat(colour))
    part.position.set(at[0] * R, at[1] * R, at[2] * R)
    part.rotation.set(...turn)
    part.userData.noCollision = true
    part.frustumCulled = false
    wear.add(part)
    return part
  }
  const crownY = 0.15
  // The face: eyes and brows, unless what is worn covers them or draws its own.
  const faceId = FACES[look.face]?.id ?? 'none', hatId = HATS[look.hat]?.id ?? 'none'
  if (person && !['mask', 'visor', 'shades', 'skull', 'gas-mask', 'gasmask', 'goggles'].includes(faceId) && hatId !== 'helmet') {
    for (const side of [-1, 1]) {
      add(new THREE.SphereGeometry(0.19 * R, 10, 8), PALE, [side * 0.36, 0.24, 0.9]).scale.set(1, 0.72, 0.4)
      add(new THREE.SphereGeometry(0.095 * R, 8, 6), DARK, [side * 0.36, 0.23, 0.97]).scale.set(1, 1, 0.5)
      if (faceId !== 'balaclava') add(new THREE.BoxGeometry(0.3 * R, 0.055 * R, 0.05 * R), DARK, [side * 0.37, 0.46, 0.92], [0, side * 0.35, side * -0.16])
    }
  }
  // A hoodie's hood, down round the back of the head; up, when it is worn up.
  if (hatId === 'hood') {
    const cloth = TOPS[look.top]?.colour !== undefined ? top.getHex() : DARK
    add(new THREE.SphereGeometry(1.16 * R, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), cloth, [0, 0.04, -0.12], [-0.42, 0, 0])
    add(new THREE.SphereGeometry(1.1 * R, 16, 6, Math.PI / 2 + 0.9, Math.PI * 2 - 1.8, Math.PI * 0.55, Math.PI * 0.3), cloth, [0, -0.05, -0.1])
  } else if (hood) add(new THREE.SphereGeometry(1.2 * R, 16, 8, Math.PI / 2 + 1.25, Math.PI * 2 - 2.5, Math.PI * 0.42, Math.PI * 0.5), top.getHex(), [0, -0.5, -0.28])
  switch (HATS[look.hat]?.id) {
    case 'cap':
      add(new THREE.SphereGeometry(1.08 * R, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), accent, [0, crownY, 0])
      add(new THREE.CylinderGeometry(0.72 * R, 0.72 * R, 0.07 * R, 16, 1, false, -Math.PI / 2, Math.PI), accent, [0, crownY + 0.04, 0.72])
      add(new THREE.SphereGeometry(0.1 * R, 8, 6), 0xf2efe6, [0, crownY + 1.08, 0])
      break
    case 'cap-back':
      add(new THREE.SphereGeometry(1.08 * R, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), accent, [0, crownY, 0])
      add(new THREE.CylinderGeometry(0.72 * R, 0.72 * R, 0.07 * R, 16, 1, false, Math.PI / 2, Math.PI), accent, [0, crownY + 0.04, -0.72])
      add(new THREE.SphereGeometry(0.1 * R, 8, 6), 0xf2efe6, [0, crownY + 1.08, 0])
      break
    case 'trapper':
      add(new THREE.SphereGeometry(1.12 * R, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), accent, [0, 0.05, 0])
      add(new THREE.TorusGeometry(1.08 * R, 0.16 * R, 6, 20), 0xd8cfbd, [0, 0.0, 0], [Math.PI / 2, 0, 0])
      for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.22 * R, 0.75 * R, 0.6 * R), 0xd8cfbd, [side * 1.02, -0.38, 0], [0, 0, side * -0.12])
      break
    case 'beanie':
      add(new THREE.SphereGeometry(1.1 * R, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), accent, [0, 0.02, 0])
      add(new THREE.TorusGeometry(1.06 * R, 0.13 * R, 6, 20), 0xf2efe6, [0, -0.12, 0], [Math.PI / 2, 0, 0])
      add(new THREE.SphereGeometry(0.26 * R, 10, 8), 0xf2efe6, [0, 1.2, 0])
      break
    case 'headphones':
      add(new THREE.TorusGeometry(1.12 * R, 0.09 * R, 6, 20, Math.PI), 0x1c1c1c)
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.42 * R, 0.42 * R, 0.34 * R, 14), 0x1c1c1c, [side * 1.08, -0.05, 0], [0, 0, Math.PI / 2])
        add(new THREE.CylinderGeometry(0.26 * R, 0.26 * R, 0.37 * R, 14), accent, [side * 1.1, -0.05, 0], [0, 0, Math.PI / 2])
      }
      break
    case 'helmet':
      add(new THREE.SphereGeometry(1.16 * R, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), 0x6f7f4a, [0, 0.06, 0])
      add(new THREE.TorusGeometry(1.14 * R, 0.07 * R, 6, 22), 0x4f5c33, [0, -0.28, 0], [Math.PI / 2, 0, 0])
      break
    case 'crown':
      add(new THREE.CylinderGeometry(0.84 * R, 0.78 * R, 0.42 * R, 12, 1, true), GOLD, [0, 0.98, 0])
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2
        add(new THREE.ConeGeometry(0.17 * R, 0.42 * R, 4), GOLD, [Math.sin(a) * 0.8, 1.38, Math.cos(a) * 0.8])
        add(new THREE.SphereGeometry(0.08 * R, 6, 5), CLOTH, [Math.sin(a) * 0.8, 1.62, Math.cos(a) * 0.8])
      }
      break
    case 'top-hat':
      add(new THREE.CylinderGeometry(1.2 * R, 1.2 * R, 0.07 * R, 20), 0x1c1c1c, [0, 0.82, 0])
      add(new THREE.CylinderGeometry(0.74 * R, 0.7 * R, 1.25 * R, 18), 0x1c1c1c, [0, 1.46, 0])
      add(new THREE.CylinderGeometry(0.73 * R, 0.73 * R, 0.2 * R, 18), accent, [0, 0.98, 0])
      break
    case 'horns':
      for (const side of [-1, 1]) add(new THREE.ConeGeometry(0.2 * R, 0.85 * R, 8), 0xc8323f, [side * 0.62, 1.12, 0.1], [0, 0, -side * 0.5])
      break
    case 'halo':
      add(new THREE.TorusGeometry(0.72 * R, 0.07 * R, 8, 24), GOLD, [0, 1.62, 0], [Math.PI / 2, 0, 0])
      break
    case 'mohawk':
      for (let i = 0; i < 7; i++) {
        const a = -0.5 + i * 0.3
        add(new THREE.ConeGeometry(0.15 * R, 0.62 * R, 4), accent, [0, Math.cos(a) * 1.18, -Math.sin(a) * 1.18], [-a, 0, 0])
      }
      break
    case 'bucket':
      add(new THREE.CylinderGeometry(0.86 * R, 1.02 * R, 0.62 * R, 18), accent, [0, 0.86, 0])
      add(new THREE.CylinderGeometry(1.02 * R, 1.55 * R, 0.3 * R, 20, 1, true), accent, [0, 0.42, 0])
      add(new THREE.CylinderGeometry(1.03 * R, 1.03 * R, 0.1 * R, 18), PALE, [0, 0.6, 0])
      break
    case 'cowboy':
      add(new THREE.CylinderGeometry(1.75 * R, 1.75 * R, 0.07 * R, 22), 0x7a4f2e, [0, 0.62, 0]).scale.set(1, 1, 0.82)
      add(new THREE.CylinderGeometry(0.7 * R, 0.9 * R, 0.8 * R, 18), 0x7a4f2e, [0, 1.02, 0])
      add(new THREE.CylinderGeometry(0.91 * R, 0.91 * R, 0.14 * R, 18), DARK, [0, 0.72, 0])
      for (const side of [-1, 1]) add(new THREE.CylinderGeometry(0.5 * R, 0.5 * R, 0.08 * R, 10, 1, false, 0, Math.PI), 0x7a4f2e, [side * 1.45, 0.72, 0], [0, 0, side * 0.9])
      break
    case 'wizard':
      add(new THREE.CylinderGeometry(1.6 * R, 1.6 * R, 0.07 * R, 22), 0x3a2a7a, [0, 0.62, 0])
      add(new THREE.ConeGeometry(0.95 * R, 2.0 * R, 16), 0x3a2a7a, [0, 1.62, -0.06], [-0.12, 0, 0])
      add(new THREE.CylinderGeometry(0.93 * R, 0.96 * R, 0.16 * R, 16), GOLD, [0, 0.74, 0])
      for (const [x, y, z] of [[0.4, 1.3, 0.5], [-0.3, 1.7, 0.36], [0.1, 2.1, 0.16]] as const) add(new THREE.OctahedronGeometry(0.11 * R), GOLD, [x, y, z])
      break
    case 'party':
      add(new THREE.ConeGeometry(0.58 * R, 1.3 * R, 14), accent, [0, 1.5, 0])
      for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry((0.48 - i * 0.15) * R, 0.045 * R, 5, 16), PALE, [0, 1.0 + i * 0.34, 0], [Math.PI / 2, 0, 0])
      add(new THREE.SphereGeometry(0.17 * R, 8, 6), PALE, [0, 2.2, 0])
      break
    case 'cat-ears':
      for (const side of [-1, 1]) {
        add(new THREE.ConeGeometry(0.34 * R, 0.6 * R, 4), DARK, [side * 0.6, 1.02, 0.05], [0, Math.PI / 4, -side * 0.35])
        add(new THREE.ConeGeometry(0.19 * R, 0.36 * R, 4), 0xe06aa8, [side * 0.6, 0.98, 0.16], [0, Math.PI / 4, -side * 0.35])
      }
      break
    case 'bunny-ears':
      for (const side of [-1, 1]) {
        add(new THREE.CapsuleGeometry(0.19 * R, 1.0 * R, 4, 10), PALE, [side * 0.42, 1.62, 0], [0, 0, -side * 0.16]).scale.set(1, 1, 0.5)
        add(new THREE.CapsuleGeometry(0.1 * R, 0.8 * R, 4, 8), 0xe06aa8, [side * 0.42, 1.62, 0.08], [0, 0, -side * 0.16]).scale.set(1, 1, 0.4)
      }
      break
    case 'antenna':
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.035 * R, 0.035 * R, 0.8 * R, 6), DARK, [side * 0.42, 1.3, 0], [0, 0, -side * 0.3])
        add(new THREE.SphereGeometry(0.15 * R, 10, 8), 0x3dff8a, [side * 0.54, 1.72, 0])
      }
      break
    case 'afro':
      add(new THREE.SphereGeometry(1.42 * R, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), DARK, [0, 0.34, -0.12])
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2
        add(new THREE.SphereGeometry(0.42 * R, 8, 6), DARK, [Math.sin(a) * 1.22, 0.2 + (i % 2) * 0.16, Math.cos(a) * 1.22 - 0.12])
      }
      break
    case 'flame':
      for (const [x, z, h, colour] of [[0, 0, 1.5, 0xff7a0a], [0.42, 0.1, 1.05, 0xe0321e], [-0.42, 0.1, 1.1, 0xe0321e], [0.14, -0.4, 1.15, 0xe0321e], [0, 0.12, 0.9, 0xffd23a]] as const)
        add(new THREE.ConeGeometry(0.4 * R, h * R, 7), colour, [x, 0.72 + h / 2, z], [z * 0.5, 0, -x * 0.5])
      break
    case 'hard-hat':
      add(new THREE.SphereGeometry(1.14 * R, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), 0xe8c12a, [0, 0.3, 0])
      add(new THREE.CylinderGeometry(1.3 * R, 1.3 * R, 0.07 * R, 20), 0xe8c12a, [0, 0.32, 0.12])
      add(new THREE.BoxGeometry(0.2 * R, 0.14 * R, 2.0 * R), 0xc9a21e, [0, 1.36, 0])
      break
  }
  switch (FACES[look.face]?.id) {
    case 'snood':
      // Pulled up over the nose and mouth.
      add(new THREE.SphereGeometry(1.07 * R, 18, 8, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47), DARK)
      break
    case 'balaclava':
      // All of the head but a slit for the eyes.
      add(new THREE.SphereGeometry(1.06 * R, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.385), DARK)
      add(new THREE.SphereGeometry(1.06 * R, 18, 8, 0, Math.PI * 2, Math.PI * 0.49, Math.PI * 0.51), DARK)
      break
    case 'bandana':
      add(new THREE.SphereGeometry(1.07 * R, 18, 8, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.3), accent)
      break
    case 'mask': {
      add(new THREE.SphereGeometry(1.07 * R, 14, 10, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.2, Math.PI * 0.62), 0xf2efe6)
      for (const side of [-1, 1]) add(new THREE.SphereGeometry(0.17 * R, 8, 6), 0x1c1c1c, [side * 0.36, 0.28, 0.96])
      break
    }
    case 'visor':
      add(new THREE.SphereGeometry(1.08 * R, 16, 4, Math.PI / 2 - 1.15, 2.3, Math.PI * 0.34, Math.PI * 0.15), 0x3fd6ff)
      break
    case 'shades':
      for (const side of [-1, 1]) add(new THREE.SphereGeometry(0.32 * R, 10, 8), DARK, [side * 0.4, 0.26, 0.9]).scale.set(1, 0.8, 0.35)
      add(new THREE.BoxGeometry(0.34 * R, 0.07 * R, 0.07 * R), DARK, [0, 0.3, 1.0])
      for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.06 * R, 0.06 * R, 1.0 * R), DARK, [side * 0.9, 0.3, 0.42], [0, side * 0.3, 0])
      break
    case 'skull':
      add(new THREE.SphereGeometry(1.06 * R, 16, 12, Math.PI / 2 - 1.2, 2.4, Math.PI * 0.12, Math.PI * 0.72), PALE)
      for (const side of [-1, 1]) add(new THREE.SphereGeometry(0.27 * R, 10, 8), DARK, [side * 0.38, 0.26, 0.92]).scale.set(1, 1.1, 0.4)
      add(new THREE.ConeGeometry(0.12 * R, 0.24 * R, 3), DARK, [0, -0.06, 1.05])
      for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(0.035 * R, 0.3 * R, 0.04 * R), DARK, [i * 0.15, -0.5, 0.9 - Math.abs(i) * 0.035], [0.25, 0, 0])
      add(new THREE.BoxGeometry(0.76 * R, 0.035 * R, 0.04 * R), DARK, [0, -0.5, 0.9], [0.25, 0, 0])
      break
    case 'gas-mask':
      add(new THREE.SphereGeometry(1.08 * R, 16, 10, Math.PI / 2 - 1.05, 2.1, Math.PI * 0.26, Math.PI * 0.56), 0x2e3328)
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.26 * R, 0.26 * R, 0.1 * R, 14), 0x9fd8ef, [side * 0.4, 0.26, 0.98], [Math.PI / 2 - 0.25, 0, side * 0.35])
        add(new THREE.CylinderGeometry(0.3 * R, 0.3 * R, 0.34 * R, 14), 0x4f5c33, [side * 0.52, -0.52, 0.92], [Math.PI / 2 - 0.3, 0, -side * 0.5])
      }
      add(new THREE.CylinderGeometry(0.16 * R, 0.2 * R, 0.26 * R, 12), DARK, [0, -0.3, 1.12], [Math.PI / 2, 0, 0])
      break
    case 'clown-nose':
      add(new THREE.SphereGeometry(0.22 * R, 12, 10), 0xe0222e, [0, 0, 1.06])
      break
    case 'eye-patch':
      add(new THREE.SphereGeometry(0.3 * R, 10, 8), DARK, [0.4, 0.26, 0.92]).scale.set(1, 1, 0.3)
      add(new THREE.TorusGeometry(1.03 * R, 0.035 * R, 5, 24), DARK, [0, 0.3, 0], [Math.PI / 2 - 0.12, 0.38, 0])
      break
    case 'beard':
      add(new THREE.SphereGeometry(1.08 * R, 16, 8, Math.PI / 2 - 1.25, 2.5, Math.PI * 0.6, Math.PI * 0.4), 0x5a3a22)
      add(new THREE.ConeGeometry(0.42 * R, 0.7 * R, 8), 0x5a3a22, [0, -1.0, 0.6], [Math.PI - 0.35, 0, 0])
      break
    case 'goggles':
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.33 * R, 0.33 * R, 0.24 * R, 14), 0x7a4f2e, [side * 0.4, 0.28, 0.92], [Math.PI / 2, 0, 0])
        add(new THREE.CylinderGeometry(0.25 * R, 0.25 * R, 0.26 * R, 14), 0x9fd8ef, [side * 0.4, 0.28, 0.93], [Math.PI / 2, 0, 0])
      }
      add(new THREE.TorusGeometry(1.04 * R, 0.07 * R, 5, 24), DARK, [0, 0.28, 0], [Math.PI / 2, 0, 0])
      break
  }
  head.add(wear)
}

/** What hangs round the neck and down the chest: built in the chest's own space, like what is on the back. */
function wearNeck(actor: EnemyActor, chest: THREE.Bone, id: string | undefined, accent: number) {
  const frame = frameOf(actor, chest, 0.5)
  if (!frame || !id) return
  const neck = new THREE.Group()
  neck.name = 'Character neck'
  neck.userData.noCollision = true
  neck.applyMatrix4(new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.forward).setPosition(frame.centre))
  const F = frame.front, T = frame.top
  const add = (geometry: THREE.BufferGeometry, colour: number, at: [number, number, number], turn: [number, number, number] = [0, 0, 0]) => {
    const part = new THREE.Mesh(geometry, flat(colour))
    part.position.set(...at); part.rotation.set(...turn); part.userData.noCollision = true; part.frustumCulled = false
    neck.add(part)
    return part
  }
  switch (id) {
    case 'chain':
      add(new THREE.TorusGeometry(0.105, 0.012, 6, 22), GOLD, [0, T - 0.035, F * 0.42], [Math.PI / 2 - 0.62, 0, 0])
      add(new THREE.OctahedronGeometry(0.03), GOLD, [0, T - 0.115, F + 0.012])
      break
    case 'chunky':
      add(new THREE.TorusGeometry(0.11, 0.024, 6, 22), GOLD, [0, T - 0.04, F * 0.42], [Math.PI / 2 - 0.62, 0, 0])
      add(new THREE.TorusGeometry(0.085, 0.016, 6, 20), GOLD, [0, T - 0.06, F * 0.5], [Math.PI / 2 - 0.7, 0, 0])
      break
    case 'silver':
      add(new THREE.TorusGeometry(0.105, 0.013, 6, 22), 0xd6dae0, [0, T - 0.035, F * 0.42], [Math.PI / 2 - 0.62, 0, 0])
      break
    case 'pendant':
      add(new THREE.TorusGeometry(0.105, 0.01, 6, 22), GOLD, [0, T - 0.035, F * 0.42], [Math.PI / 2 - 0.62, 0, 0])
      add(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16), GOLD, [0, T - 0.14, F + 0.014], [Math.PI / 2, 0, 0])
      add(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 12), 0xd8182a, [0, T - 0.14, F + 0.02], [Math.PI / 2, 0, 0])
      break
    case 'scarf':
      add(new THREE.TorusGeometry(0.1, 0.04, 6, 18), accent, [0, T + 0.01, 0], [Math.PI / 2, 0, 0])
      add(new THREE.BoxGeometry(0.07, 0.24, 0.025), accent, [0.05, T - 0.13, F + 0.015], [0, 0, 0.08])
      break
    case 'tie':
      add(new THREE.BoxGeometry(0.045, 0.04, 0.02), accent, [0, T - 0.03, F + 0.012])
      add(new THREE.BoxGeometry(0.05, 0.22, 0.014), accent, [0, T - 0.15, F + 0.01])
      add(new THREE.ConeGeometry(0.035, 0.05, 4), accent, [0, T - 0.28, F + 0.01], [Math.PI, Math.PI / 4, 0])
      break
    case 'medal':
      add(new THREE.BoxGeometry(0.03, 0.1, 0.01), CLOTH, [-0.07, T - 0.09, F + 0.008])
      add(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 14), GOLD, [-0.07, T - 0.155, F + 0.012], [Math.PI / 2, 0, 0])
      break
    case 'bandolier':
      add(new THREE.BoxGeometry(0.06, 0.46, 0.02), 0x5a3a22, [0, -0.01, F + 0.012], [0, 0, 0.72])
      for (let i = -2; i <= 2; i++) add(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6), GOLD, [i * 0.055, -0.01 + i * 0.063, F + 0.03])
      add(new THREE.BoxGeometry(0.06, 0.46, 0.02), 0x5a3a22, [0, -0.01, -frame.back - 0.012], [0, 0, -0.72])
      break
    case 'bow-tie':
      for (const side of [-1, 1]) add(new THREE.ConeGeometry(0.035, 0.07, 4), accent, [side * 0.04, T - 0.03, F + 0.012], [0, 0, side * Math.PI / 2])
      add(new THREE.SphereGeometry(0.016, 8, 6), DARK, [0, T - 0.03, F + 0.016])
      break
  }
  chest.add(neck)
}

/** What is carried on the back: built in the chest's own space (x to its right, y up, z out of the front), in metres. */
function wearBack(actor: EnemyActor, chest: THREE.Bone, id: string | undefined, accent: number) {
  const frame = frameOf(actor, chest, 0.5)
  if (!frame || !id) return
  const back = new THREE.Group()
  back.name = 'Character back'
  back.userData.noCollision = true
  back.applyMatrix4(new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.forward).setPosition(frame.centre))
  const D = frame.back
  const add = (geometry: THREE.BufferGeometry, colour: number, at: [number, number, number] = [0, 0, 0], turn: [number, number, number] = [0, 0, 0], parent: THREE.Object3D = back) => {
    const part = new THREE.Mesh(geometry, flat(colour))
    part.position.set(...at)
    part.rotation.set(...turn)
    part.userData.noCollision = true
    part.frustumCulled = false
    parent.add(part)
    return part
  }
  /** A flat outline, standing in the plane of the back. */
  const sheet = (points: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))))
  switch (id) {
    case 'crossbody':
      // A strap across the chest, from the left shoulder to the right hip, and the bag on the hip in front.
      add(new THREE.BoxGeometry(0.035, 0.56, 0.012), DARK, [0, -0.05, D + 0.008], [0, 0, 0.66])
      add(new THREE.BoxGeometry(0.035, 0.56, 0.012), DARK, [0, -0.05, -D - 0.008], [0, 0, -0.66])
      add(new THREE.BoxGeometry(0.2, 0.13, 0.07), accent, [0.15, -0.3, D + 0.05])
      add(new THREE.BoxGeometry(0.2, 0.02, 0.075), DARK, [0.15, -0.25, D + 0.05])
      break
    case 'backpack':
      add(new THREE.BoxGeometry(0.27, 0.32, 0.13), accent, [0, 0, -D - 0.06])
      add(new THREE.BoxGeometry(0.2, 0.13, 0.05), DARK, [0, -0.06, -D - 0.145])
      add(new THREE.BoxGeometry(0.28, 0.06, 0.14), DARK, [0, 0.15, -D - 0.06])
      for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.3, 0.02), DARK, [side * 0.1, 0.02, D + 0.004])
      break
    case 'cape': {
      const cape = add(sheet([[-0.17, 0], [0.17, 0], [0.3, -0.86], [0.16, -0.8], [0, -0.88], [-0.16, -0.8], [-0.3, -0.86]]), accent, [0, 0.12, -D - 0.02], [0.16, 0, 0])
      cape.name = 'Cape'
      add(new THREE.BoxGeometry(0.36, 0.05, 0.05), accent, [0, 0.12, -D + 0.01])
      add(new THREE.SphereGeometry(0.03, 8, 6), GOLD, [0, 0.11, D + 0.01])
      break
    }
    case 'wings': case 'bat-wings': {
      const bat = id === 'bat-wings'
      const outline: [number, number][] = bat
        ? [[0, 0.02], [0.2, 0.36], [0.62, 0.42], [0.54, 0.2], [0.44, 0.06], [0.4, -0.1], [0.28, -0.02], [0.22, -0.2], [0.12, -0.06], [0.04, -0.2]]
        : [[0, 0.02], [0.16, 0.34], [0.5, 0.44], [0.62, 0.3], [0.56, 0.02], [0.44, -0.2], [0.3, -0.34], [0.16, -0.4], [0.06, -0.22]]
      for (const side of [-1, 1]) {
        const wing = add(sheet(outline), bat ? 0x5a0d16 : PALE, [side * 0.03, 0.04, -D - 0.02], [0, side * (Math.PI / 2 - 1.1) + (side < 0 ? Math.PI : 0), 0])
        wing.name = side < 0 ? 'Wing L' : 'Wing R'
      }
      break
    }
    case 'katana': {
      const holder = new THREE.Group()
      holder.position.set(0, 0.02, -D - 0.035); holder.rotation.z = 0.7
      back.add(holder)
      add(new THREE.BoxGeometry(0.035, 0.74, 0.02), DARK, [0, -0.06, 0], [0, 0, 0], holder)
      add(new THREE.BoxGeometry(0.09, 0.02, 0.05), GOLD, [0, 0.32, 0], [0, 0, 0], holder)
      add(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8), accent, [0, 0.44, 0], [0, 0, 0], holder)
      break
    }
    case 'guitar': {
      const holder = new THREE.Group()
      holder.position.set(0, -0.02, -D - 0.045); holder.rotation.z = -0.6
      back.add(holder)
      add(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 18), accent, [0, -0.2, 0], [Math.PI / 2, 0, 0], holder)
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), accent, [0, -0.02, 0], [Math.PI / 2, 0, 0], holder)
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.062, 12), DARK, [0, -0.1, 0], [Math.PI / 2, 0, 0], holder)
      add(new THREE.BoxGeometry(0.045, 0.5, 0.03), 0x7a4f2e, [0, 0.3, 0], [0, 0, 0], holder)
      add(new THREE.BoxGeometry(0.07, 0.12, 0.03), DARK, [0, 0.6, 0], [0, 0, 0], holder)
      break
    }
    case 'jetpack':
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.065, 0.065, 0.32, 12), 0x8a8f98, [side * 0.085, 0, -D - 0.07])
        add(new THREE.SphereGeometry(0.065, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xc8323f, [side * 0.085, 0.16, -D - 0.07])
        add(new THREE.ConeGeometry(0.075, 0.1, 12, 1, true), DARK, [side * 0.085, -0.2, -D - 0.07])
        add(new THREE.ConeGeometry(0.045, 0.2, 8), 0xff9a1e, [side * 0.085, -0.33, -D - 0.07], [Math.PI, 0, 0]).name = 'Jet flame'
      }
      add(new THREE.BoxGeometry(0.2, 0.2, 0.05), DARK, [0, 0, -D - 0.025])
      break
    case 'shield':
      add(new THREE.CylinderGeometry(0.24, 0.24, 0.035, 24), 0x8a8f98, [0, 0, -D - 0.04], [Math.PI / 2, 0, 0])
      add(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 24), accent, [0, 0, -D - 0.045], [Math.PI / 2, 0, 0])
      add(new THREE.SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), GOLD, [0, 0, -D - 0.06], [-Math.PI / 2, 0, 0])
      break
    case 'balloon':
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.7, 4), DARK, [0.16, 0.42, -D - 0.02], [0, 0, -0.12])
      add(new THREE.SphereGeometry(0.17, 16, 12), accent, [0.2, 0.92, -D - 0.02]).scale.set(1, 1.18, 1)
      add(new THREE.ConeGeometry(0.03, 0.04, 6), accent, [0.2, 0.71, -D - 0.02])
      break
  }
  chest.add(back)
}

// ---- The Character page ------------------------------------------------------------------------------------

const hex = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`
const AUTO = 0x2563c9

/** The paper doll: a flat drawing of the choices, enough to see what goes with what. */
function doll(look: Look) {
  const body = hex(BODIES[look.body]?.colour ?? AUTO), top = hex(TOPS[look.top]?.colour ?? BODIES[look.body]?.colour ?? AUTO)
  const legs = hex(LEGS[look.legs]?.colour ?? BODIES[look.body]?.colour ?? AUTO), accent = hex(TOPS[look.top]?.colour ?? CLOTH)
  const hat = ({
    cap: `<path d="M64 62a36 36 0 0 1 72 0z" fill="${accent}"/><path d="M100 56h52a6 6 0 0 1 0 10h-52z" fill="${accent}"/>`,
    beanie: `<path d="M63 66a37 40 0 0 1 74 0z" fill="${accent}"/><rect x="60" y="58" width="80" height="12" rx="6" fill="#f2efe6"/><circle cx="100" cy="24" r="9" fill="#f2efe6"/>`,
    headphones: `<path d="M62 70a38 40 0 0 1 76 0" fill="none" stroke="#1c1c1c" stroke-width="7"/><rect x="52" y="60" width="16" height="30" rx="7" fill="#1c1c1c"/><rect x="132" y="60" width="16" height="30" rx="7" fill="#1c1c1c"/><rect x="49" y="66" width="8" height="18" rx="4" fill="${accent}"/><rect x="143" y="66" width="8" height="18" rx="4" fill="${accent}"/>`,
    helmet: `<path d="M58 74a42 44 0 0 1 84 0z" fill="#6f7f4a"/><rect x="56" y="70" width="88" height="8" rx="4" fill="#4f5c33"/>`,
    crown: `<path d="M68 48l6-26 13 16 13-22 13 22 13-16 6 26z" fill="#e6b422"/><circle cx="74" cy="21" r="4" fill="#c8323f"/><circle cx="100" cy="15" r="4" fill="#c8323f"/><circle cx="126" cy="21" r="4" fill="#c8323f"/>`,
    'top-hat': `<rect x="56" y="40" width="88" height="8" rx="4" fill="#1c1c1c"/><rect x="72" y="-6" width="56" height="48" fill="#1c1c1c"/><rect x="72" y="30" width="56" height="10" fill="${accent}"/>`,
    horns: `<path d="M72 44q-14-10-8-30q8 14 20 20z" fill="#c8323f"/><path d="M128 44q14-10 8-30q-8 14-20 20z" fill="#c8323f"/>`,
    halo: `<ellipse cx="100" cy="16" rx="30" ry="8" fill="none" stroke="#e6b422" stroke-width="6"/>`,
    mohawk: `<path d="M88 44l4-34 6 20 4-26 6 26 6-18 2 32z" fill="${accent}"/>`,
    bucket: `<path d="M70 52l6-28h48l6 28z" fill="${accent}"/><path d="M52 62q48-22 96 0l-8 6q-40-16-80 0z" fill="${accent}"/><rect x="72" y="44" width="56" height="6" fill="#f2efe6"/>`,
    cowboy: `<path d="M40 54q60 22 120 0q-8-10-26-8l-6-30q-28-12-56 0l-6 30q-18-2-26 8z" fill="#7a4f2e"/><rect x="72" y="40" width="56" height="7" fill="#1c1c1c"/>`,
    wizard: `<path d="M100-8l30 58H70z" fill="#3a2a7a"/><ellipse cx="100" cy="52" rx="56" ry="9" fill="#3a2a7a"/><rect x="72" y="42" width="56" height="7" fill="#e6b422"/><path d="M104 14l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#e6b422"/>`,
    party: `<path d="M100-2l22 46H78z" fill="${accent}"/><path d="M90 20h20M84 32h32" stroke="#f2efe6" stroke-width="4"/><circle cx="100" cy="-4" r="7" fill="#f2efe6"/>`,
    'cat-ears': `<path d="M68 52l4-30 24 16zM132 52l-4-30-24 16z" fill="#1c1c1c"/><path d="M75 44l2-14 11 8zM125 44l-2-14-11 8z" fill="#e06aa8"/>`,
    'bunny-ears': `<rect x="74" y="-8" width="18" height="56" rx="9" fill="#f2efe6" transform="rotate(-8 83 40)"/><rect x="108" y="-8" width="18" height="56" rx="9" fill="#f2efe6" transform="rotate(8 117 40)"/><rect x="79" y="0" width="8" height="40" rx="4" fill="#e06aa8" transform="rotate(-8 83 40)"/><rect x="113" y="0" width="8" height="40" rx="4" fill="#e06aa8" transform="rotate(8 117 40)"/>`,
    antenna: `<path d="M86 40l-10-30M114 40l10-30" stroke="#1c1c1c" stroke-width="3"/><circle cx="75" cy="8" r="7" fill="#3dff8a"/><circle cx="125" cy="8" r="7" fill="#3dff8a"/>`,
    afro: `<path d="M52 74a48 52 0 0 1 96 0q4-10-2-22q4-14-10-22q-4-14-20-14q-16-10-32 0q-16 0-20 14q-14 8-10 22q-6 12-2 22z" fill="#1c1c1c"/>`,
    flame: `<path d="M70 50q-6-22 10-34q0 14 8 16q-2-24 14-38q-2 20 10 30q4-10 2-18q18 16 16 44z" fill="#e0321e"/><path d="M84 50q-2-14 8-22q2 10 8 10q0-12 6-18q6 14 10 30z" fill="#ffd23a"/>`,
    'hard-hat': `<path d="M60 62a40 40 0 0 1 80 0z" fill="#e8c12a"/><rect x="54" y="58" width="100" height="8" rx="4" fill="#e8c12a"/><rect x="95" y="20" width="10" height="40" rx="4" fill="#c9a21e"/>`,
  } as Record<string, string>)[HATS[look.hat]?.id ?? ''] ?? ''
  const face = ({
    bandana: `<path d="M65 80h70a36 36 0 0 1-70 0z" fill="${accent}"/>`,
    mask: `<ellipse cx="100" cy="76" rx="26" ry="30" fill="#f2efe6"/><circle cx="89" cy="68" r="5" fill="#1c1c1c"/><circle cx="111" cy="68" r="5" fill="#1c1c1c"/>`,
    visor: `<rect x="66" y="60" width="68" height="14" rx="7" fill="#3fd6ff"/>`,
    shades: `<rect x="74" y="60" width="24" height="15" rx="6" fill="#1c1c1c"/><rect x="102" y="60" width="24" height="15" rx="6" fill="#1c1c1c"/><path d="M98 65h4M66 64h8M126 64h8" stroke="#1c1c1c" stroke-width="3"/>`,
    skull: `<path d="M68 70a32 32 0 0 1 64 0v14q-6 22-32 22t-32-22z" fill="#f2efe6"/><ellipse cx="88" cy="68" rx="8" ry="9" fill="#1c1c1c"/><ellipse cx="112" cy="68" rx="8" ry="9" fill="#1c1c1c"/><path d="M100 78l-4 8h8z" fill="#1c1c1c"/><path d="M84 94h32M88 90v9M94 90v9M100 90v9M106 90v9M112 90v9" stroke="#1c1c1c" stroke-width="2"/>`,
    'gas-mask': `<path d="M68 62q32-10 64 0v22q-10 22-32 22t-32-22z" fill="#2e3328"/><circle cx="87" cy="70" r="9" fill="#9fd8ef"/><circle cx="113" cy="70" r="9" fill="#9fd8ef"/><circle cx="78" cy="98" r="10" fill="#4f5c33"/><circle cx="122" cy="98" r="10" fill="#4f5c33"/><rect x="93" y="84" width="14" height="14" rx="4" fill="#1c1c1c"/>`,
    'clown-nose': `<circle cx="100" cy="80" r="8" fill="#e0222e"/>`,
    'eye-patch': `<path d="M64 58l72 12" stroke="#1c1c1c" stroke-width="3"/><ellipse cx="111" cy="68" rx="10" ry="9" fill="#1c1c1c"/>`,
    beard: `<path d="M68 80q32 12 64 0q0 22-20 30l-12 14-12-14q-20-8-20-30z" fill="#5a3a22"/>`,
    goggles: `<rect x="62" y="62" width="76" height="8" fill="#1c1c1c"/><circle cx="87" cy="66" r="12" fill="#7a4f2e"/><circle cx="113" cy="66" r="12" fill="#7a4f2e"/><circle cx="87" cy="66" r="8" fill="#9fd8ef"/><circle cx="113" cy="66" r="8" fill="#9fd8ef"/>`,
  } as Record<string, string>)[FACES[look.face]?.id ?? ''] ?? ''
  const covered = ['mask', 'visor', 'shades', 'skull', 'gas-mask', 'goggles']
  const eyes = covered.includes(FACES[look.face]?.id ?? '') ? '' : FACES[look.face]?.id === 'eye-patch' ? '<circle cx="89" cy="68" r="4" fill="#fff"/>' : '<circle cx="89" cy="68" r="4" fill="#fff"/><circle cx="111" cy="68" r="4" fill="#fff"/>'
  const shoes = hex(SHOES[look.shoes]?.colour ?? BODIES[look.body]?.colour ?? AUTO), gloves = hex(GLOVES_WORN[look.gloves]?.colour ?? BODIES[look.body]?.colour ?? AUTO)
  // What is on the back shows round the edges of the body, drawn first so the body is in front of it.
  const back = ({
    backpack: `<rect x="56" y="108" width="88" height="96" rx="14" fill="${accent}"/><rect x="56" y="104" width="88" height="14" rx="6" fill="#1c1c1c"/>`,
    cape: `<path d="M64 112h72l34 176-24-10-22 14-24-12-24 12-22-14-24 10z" fill="${accent}"/>`,
    wings: `<path d="M70 130q-50-52-66-20q-6 30 14 56q20 24 52 22zM130 130q50-52 66-20q6 30-14 56q-20 24-52 22z" fill="#f2efe6" stroke="#bdb8aa" stroke-width="2"/>`,
    'bat-wings': `<path d="M70 132q-40-50-68-30q14 8 12 26q12-6 16 12q10-8 16 10q10-6 24 6zM130 132q40-50 68-30q-14 8-12 26q-12-6-16 12q-10-8-16 10q-10-6-24 6z" fill="#5a0d16"/>`,
    katana: `<path d="M46 218L150 96" stroke="#1c1c1c" stroke-width="8" stroke-linecap="round"/><path d="M150 96l14-18" stroke="${accent}" stroke-width="7" stroke-linecap="round"/><path d="M142 92l14 12" stroke="#e6b422" stroke-width="5"/>`,
    guitar: `<path d="M134 196L60 92" stroke="#7a4f2e" stroke-width="9"/><circle cx="140" cy="204" r="26" fill="${accent}"/><circle cx="124" cy="182" r="18" fill="${accent}"/><rect x="48" y="76" width="18" height="24" rx="4" fill="#1c1c1c" transform="rotate(-35 57 88)"/>`,
    jetpack: `<rect x="48" y="112" width="24" height="84" rx="12" fill="#8a8f98"/><rect x="128" y="112" width="24" height="84" rx="12" fill="#8a8f98"/><path d="M48 124a12 12 0 0 1 24 0zM128 124a12 12 0 0 1 24 0z" fill="#c8323f"/><path d="M52 196l8 30 8-30zM132 196l8 30 8-30z" fill="#ff9a1e"/>`,
    shield: `<circle cx="100" cy="158" r="62" fill="#8a8f98"/><circle cx="100" cy="158" r="50" fill="${accent}"/>`,
    balloon: `<path d="M150 150q10-40 4-74" fill="none" stroke="#1c1c1c" stroke-width="2"/><ellipse cx="156" cy="44" rx="24" ry="30" fill="${accent}"/><path d="M152 74h8l-4 8z" fill="${accent}"/>`,
  } as Record<string, string>)[BACKS[look.back]?.id ?? ''] ?? ''
  return `<svg viewBox="0 -10 200 330" role="img" aria-label="Your character">${back}
    <rect x="76" y="196" width="20" height="104" rx="10" fill="${legs}"/><rect x="104" y="196" width="20" height="104" rx="10" fill="${legs}"/>
    <rect x="70" y="288" width="30" height="18" rx="7" fill="${shoes}"/><rect x="100" y="288" width="30" height="18" rx="7" fill="${shoes}"/>
    <rect x="42" y="120" width="18" height="52" rx="9" fill="${top}"/><rect x="140" y="120" width="18" height="52" rx="9" fill="${top}"/>
    <rect x="42" y="162" width="18" height="48" rx="9" fill="${body}"/><rect x="140" y="162" width="18" height="48" rx="9" fill="${body}"/>
    <rect x="40" y="194" width="22" height="20" rx="9" fill="${gloves}"/><rect x="138" y="194" width="22" height="20" rx="9" fill="${gloves}"/>
    <rect x="62" y="112" width="76" height="100" rx="20" fill="${top}"/>
    <rect x="72" y="196" width="56" height="26" rx="10" fill="${legs}"/>
    <rect x="92" y="100" width="16" height="18" fill="${body}"/><circle cx="100" cy="72" r="36" fill="${body}"/>${eyes}${face}${hat}
  </svg>`
}

/**
 * The figure itself, live: the game's own stickman in what you have chosen, a blade up in guard as in a
 * game, turning slowly; drag to turn it yourself. It draws only while it is on screen.
 */
class CharacterPreview {
  readonly element = document.createElement('div')
  failed = false
  private canvas = document.createElement('canvas')
  private renderer: THREE.WebGLRenderer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(28, 0.62, 0.1, 30)
  private avatar: { update(dt: number, state: unknown): void; actor: unknown } | null = null
  private state = { id: 1, p: [0, 0, 0] as [number, number, number], yaw: 0.45, pitch: 0, w: null as string | null, ac: 4, mv: 0, dn: 0, pts: 0, kills: 0, name: '', ch: '' }
  private held: number | null = null
  private restUntil = 0
  private frame = 0
  private last = 0
  private visible = false

  constructor() {
    this.element.className = 'char-preview'
    this.canvas.setAttribute('aria-label', 'Your character, live. Drag to turn.')
    this.element.append(this.canvas)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ color: 0xe3dfd3, toneMapped: false }))
    floor.rotation.x = -Math.PI / 2
    this.scene.add(floor)
    this.canvas.addEventListener('pointerdown', event => { this.held = event.clientX; try { this.canvas.setPointerCapture(event.pointerId) } catch { /* nothing to capture */ } })
    this.canvas.addEventListener('pointermove', event => { if (this.held === null) return; this.state.yaw += (event.clientX - this.held) * 0.012; this.held = event.clientX; this.restUntil = performance.now() + 2500 })
    const release = () => { this.held = null }
    this.canvas.addEventListener('pointerup', release); this.canvas.addEventListener('pointercancel', release)
    new IntersectionObserver(entries => {
      this.visible = entries.some(entry => entry.isIntersecting)
      if (this.visible && !this.frame) { this.last = performance.now(); const tick = (now: number) => { this.frame = requestAnimationFrame(tick); this.draw(now) }; this.frame = requestAnimationFrame(tick) }
      else if (!this.visible) { cancelAnimationFrame(this.frame); this.frame = 0 }
    }).observe(this.canvas)
    // The figure is the co-op partner's own (it is what dresses them), fetched when the page is first opened.
    void import('../coop').then(async ({ PartnerAvatar }) => {
      const avatar = new PartnerAvatar(this.scene, AUTO)
      await avatar.load()
      this.avatar = avatar as unknown as CharacterPreview['avatar']
    }).catch(() => { this.failed = true })
  }

  show(code: string) { this.state.ch = code }
  /** For the checks: the figure is loaded and has been drawn in this look. */
  get ready() { return !!this.avatar?.actor && !!this.renderer }

  private draw(now: number) {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight
    if (!width || !height || !this.avatar) return
    try { this.renderer ??= new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true }) } catch { this.failed = true; this.element.hidden = true; cancelAnimationFrame(this.frame); return }
    const ratio = Math.min(devicePixelRatio || 1, 2)
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) { this.renderer.setPixelRatio(ratio); this.renderer.setSize(width, height, false); this.camera.aspect = width / height; this.camera.updateProjectionMatrix() }
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    if (this.held === null && now > this.restUntil && document.body?.dataset.reducedMotion !== 'true') this.state.yaw += dt * 0.5
    this.avatar.update(dt, this.state)
    this.camera.position.set(0, 1.2, 4.25)
    this.camera.lookAt(0, 0.93, 0)
    this.renderer.render(this.scene, this.camera)
  }
}
let preview: CharacterPreview | null = null
/** For the checks. */
export const characterPreview = () => preview

function build(body: HTMLElement) {
  const draw = () => {
    const look = myLook()
    const group = (title: string, part: keyof Look, list: Choice[], swatches: boolean) => `<section class="char-group"><h3>${title}</h3><div class="char-options${swatches ? ' swatches' : ''}">${
      list.map((choice, i) => NOT_HERE.has(choice.id) && look[part] !== i ? '' : `<button type="button" data-part="${part}" data-choice="${i}" aria-pressed="${look[part] === i}" title="${choice.label}"${
        swatches ? ` style="--swatch:${choice.colour === undefined ? 'transparent' : hex(choice.colour)}"` : ''}>${swatches && choice.colour !== undefined ? `<span class="char-sr">${choice.label}</span>` : choice.label}</button>`).join('')}</div></section>`
    body.innerHTML = `<div class="character">
      <div class="char-doll"><div class="char-stage"></div><div class="char-flat" hidden>${doll(look)}</div><p>This is you, as the others see you. Drag to turn. In a team game your body and top are your team's colour.</p></div>
      <div class="char-choices">
        ${group('Body', 'body', BODIES, true)}${group('Top', 'top', TOPS, true)}${group('How the top is cut', 'topStyle', TOP_STYLES, false)}
        ${group('Trousers', 'legs', LEGS, true)}${group('How they are cut', 'legStyle', LEG_STYLES, false)}
        ${group('Shoes', 'shoes', SHOES, true)}${group('Gloves', 'gloves', GLOVES_WORN, true)}
        ${group('On your head', 'hat', HATS, false)}${group('On your face', 'face', FACES, false)}
        ${group('Round your neck', 'neck', NECKS, false)}${group('On your back', 'back', BACKS, false)}
      </div></div>`
    // The live figure is kept from one drawing of the page to the next; without WebGL, the flat drawing stands in.
    preview ??= new CharacterPreview()
    body.querySelector('.char-stage')!.append(preview.element)
    preview.show(lookCode(look))
    if (preview.failed) body.querySelector<HTMLElement>('.char-flat')!.hidden = false
  }
  body.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-part]')
    if (!button) return
    setMyLook({ ...myLook(), [button.dataset.part as keyof Look]: Number(button.dataset.choice) })
    draw()
    body.querySelector<HTMLElement>(`[data-part="${button.dataset.part}"][data-choice="${button.dataset.choice}"]`)?.focus()
  })
  draw()
}

export const CHARACTER_PAGE: MenuExtraPage = { id: 'character', label: 'Character', title: 'Character', build }
