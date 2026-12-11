import * as THREE from 'three'
import type { EnemyActor } from '../../actors'
import type { MenuExtraPage } from '../../menu'
import { frameOf } from '../horror'
import './character.css'

/**
 * Your character (Solo Hub, our own): what the others see you as, and what you see of yourself in third
 * person. A body colour, a top and trousers painted onto the stickman, something on the head and something
 * on the face. All of it free and chosen on the Character page; kept in this browser and sent to the lobby
 * as a short code (`ch` in a player's state: five numbers, the place of each choice in its list).
 *
 * Lists only ever grow at the end, so a code from an older build still means what it meant.
 */
export type Choice = { id: string; label: string; colour?: number }
export const BODIES: Choice[] = [
  { id: 'auto', label: 'Lobby colour' }, { id: 'blue', label: 'Blue', colour: 0x2f6fd6 }, { id: 'green', label: 'Green', colour: 0x2e9b45 },
  { id: 'orange', label: 'Orange', colour: 0xe08a1e }, { id: 'purple', label: 'Purple', colour: 0x9b4fd6 }, { id: 'red', label: 'Red', colour: 0xd63a4a },
  { id: 'teal', label: 'Teal', colour: 0x1fa8a0 }, { id: 'pink', label: 'Pink', colour: 0xd64fa0 }, { id: 'slate', label: 'Slate', colour: 0x566070 },
  { id: 'gold', label: 'Gold', colour: 0xc9a227 },
]
export const TOPS: Choice[] = [
  { id: 'none', label: 'None' }, { id: 'white', label: 'White', colour: 0xd9d5ca }, { id: 'black', label: 'Black', colour: 0x1c1c1c },
  { id: 'red', label: 'Red', colour: 0xc8323f }, { id: 'blue', label: 'Blue', colour: 0x2a5fbf }, { id: 'green', label: 'Green', colour: 0x2f8a45 },
  { id: 'yellow', label: 'Yellow', colour: 0xe8c12a }, { id: 'purple', label: 'Purple', colour: 0x7d3fc4 }, { id: 'orange', label: 'Orange', colour: 0xe0741e },
  { id: 'pink', label: 'Pink', colour: 0xe06aa8 }, { id: 'olive', label: 'Olive', colour: 0x6f7f4a }, { id: 'sky', label: 'Sky', colour: 0x6fb8e6 },
]
export const LEGS: Choice[] = [
  { id: 'none', label: 'None' }, { id: 'denim', label: 'Denim', colour: 0x3f5f9a }, { id: 'black', label: 'Black', colour: 0x1c1c1c },
  { id: 'khaki', label: 'Khaki', colour: 0xb9a06a }, { id: 'grey', label: 'Grey', colour: 0x7a7f86 }, { id: 'red', label: 'Red', colour: 0xb02a36 },
  { id: 'olive', label: 'Olive', colour: 0x5f6f3e }, { id: 'white', label: 'White', colour: 0xd9d5ca }, { id: 'purple', label: 'Purple', colour: 0x5e3a9a },
]
export const HATS: Choice[] = [
  { id: 'none', label: 'Nothing' }, { id: 'cap', label: 'Cap' }, { id: 'beanie', label: 'Beanie' }, { id: 'headphones', label: 'Headphones' },
  { id: 'helmet', label: 'Helmet' }, { id: 'crown', label: 'Crown' }, { id: 'top-hat', label: 'Top hat' }, { id: 'horns', label: 'Horns' },
  { id: 'halo', label: 'Halo' }, { id: 'mohawk', label: 'Mohawk' },
]
export const FACES: Choice[] = [{ id: 'none', label: 'Nothing' }, { id: 'bandana', label: 'Bandana' }, { id: 'mask', label: 'Mask' }, { id: 'visor', label: 'Visor' }]

export type Look = { body: number; top: number; legs: number; hat: number; face: number }
const PARTS: [keyof Look, Choice[]][] = [['body', BODIES], ['top', TOPS], ['legs', LEGS], ['hat', HATS], ['face', FACES]]
export const PLAIN_LOOK: Look = { body: 0, top: 0, legs: 0, hat: 0, face: 0 }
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
    mine = parseLook(stored)
  }
  return mine
}
export function setMyLook(look: Look) {
  mine = parseLook(lookCode(look))
  try { localStorage.setItem(KEY, lookCode(mine)) } catch { /* it still holds for this game */ }
  for (const listener of listeners) listener()
}
export function onLookChange(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

const TOP_BONES = /^(spine|chest|shoulder|upper_arm)/, LEG_BONES = /^(hips|thigh|shin)/
const flat = (colour: number) => new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, side: THREE.DoubleSide })
const GOLD = 0xe6b422, CLOTH = 0xc8323f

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
  const kinds = mesh.skeleton.bones.map(bone => TOP_BONES.test(bone.name) ? top : LEG_BONES.test(bone.name) ? legs : body)
  for (let i = 0; i < count; i++) {
    let best = 0, weight = -1
    for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > weight) { weight = skinWeight.getComponent(i, k); best = skinIndex.getComponent(i, k) }
    const colour = kinds[best] ?? body
    colours.setXYZ(i, colour.r, colour.g, colour.b)
  }
  colours.needsUpdate = true
  geometry.setAttribute('color', colours)
  const material = mesh.material as THREE.MeshBasicMaterial
  if (!material.vertexColors) { material.vertexColors = true; material.needsUpdate = true }
  material.color.setHex(0xffffff)

  // What is worn on the head and the face rides the head bone.
  const head = actor.rig.bones.head
  const old = head.getObjectByName('Character wear')
  if (old) { old.removeFromParent(); old.traverse(part => { const m = part as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } }) }
  if (!look.hat && !look.face) return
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
  const accent = team ? base : TOPS[look.top]?.colour ?? CLOTH
  const crownY = 0.15
  switch (HATS[look.hat]?.id) {
    case 'cap':
      add(new THREE.SphereGeometry(1.08 * R, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), accent, [0, crownY, 0])
      add(new THREE.CylinderGeometry(0.72 * R, 0.72 * R, 0.07 * R, 16, 1, false, -Math.PI / 2, Math.PI), accent, [0, crownY + 0.04, 0.72])
      add(new THREE.SphereGeometry(0.1 * R, 8, 6), 0xf2efe6, [0, crownY + 1.08, 0])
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
  }
  switch (FACES[look.face]?.id) {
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
  }
  head.add(wear)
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
  } as Record<string, string>)[HATS[look.hat]?.id ?? ''] ?? ''
  const face = ({
    bandana: `<path d="M65 80h70a36 36 0 0 1-70 0z" fill="${accent}"/>`,
    mask: `<ellipse cx="100" cy="76" rx="26" ry="30" fill="#f2efe6"/><circle cx="89" cy="68" r="5" fill="#1c1c1c"/><circle cx="111" cy="68" r="5" fill="#1c1c1c"/>`,
    visor: `<rect x="66" y="60" width="68" height="14" rx="7" fill="#3fd6ff"/>`,
  } as Record<string, string>)[FACES[look.face]?.id ?? ''] ?? ''
  const eyes = look.face === 2 || look.face === 3 ? '' : '<circle cx="89" cy="68" r="4" fill="#fff"/><circle cx="111" cy="68" r="4" fill="#fff"/>'
  return `<svg viewBox="0 -10 200 330" role="img" aria-label="Your character">
    <rect x="76" y="196" width="20" height="104" rx="10" fill="${legs}"/><rect x="104" y="196" width="20" height="104" rx="10" fill="${legs}"/>
    <rect x="70" y="292" width="30" height="14" rx="7" fill="${body}"/><rect x="100" y="292" width="30" height="14" rx="7" fill="${body}"/>
    <rect x="42" y="120" width="18" height="52" rx="9" fill="${top}"/><rect x="140" y="120" width="18" height="52" rx="9" fill="${top}"/>
    <rect x="42" y="162" width="18" height="48" rx="9" fill="${body}"/><rect x="140" y="162" width="18" height="48" rx="9" fill="${body}"/>
    <rect x="62" y="112" width="76" height="100" rx="20" fill="${top}"/>
    <rect x="72" y="196" width="56" height="26" rx="10" fill="${legs}"/>
    <rect x="92" y="100" width="16" height="18" fill="${body}"/><circle cx="100" cy="72" r="36" fill="${body}"/>${eyes}${face}${hat}
  </svg>`
}

function build(body: HTMLElement) {
  const draw = () => {
    const look = myLook()
    const group = (title: string, part: keyof Look, list: Choice[], swatches: boolean) => `<section class="char-group"><h3>${title}</h3><div class="char-options${swatches ? ' swatches' : ''}">${
      list.map((choice, i) => `<button type="button" data-part="${part}" data-choice="${i}" aria-pressed="${look[part] === i}" title="${choice.label}"${
        swatches ? ` style="--swatch:${choice.colour === undefined ? 'transparent' : hex(choice.colour)}"` : ''}>${swatches && choice.colour !== undefined ? `<span class="char-sr">${choice.label}</span>` : choice.label}</button>`).join('')}</div></section>`
    body.innerHTML = `<div class="character">
      <div class="char-doll">${doll(look)}<p>Press H in a game to see yourself. In a team game your body and top are your team's colour.</p></div>
      <div class="char-choices">
        ${group('Body', 'body', BODIES, true)}${group('Top', 'top', TOPS, true)}${group('Trousers', 'legs', LEGS, true)}
        ${group('On your head', 'hat', HATS, false)}${group('On your face', 'face', FACES, false)}
      </div></div>`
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
