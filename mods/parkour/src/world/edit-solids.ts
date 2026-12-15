import * as THREE from 'three'
import { WorldBuilder } from './builder'
import type { Surface } from './collision'
import { SIZES, isFlat, isPiece, type Added, type MatName, type PieceKind, type Vec } from '../game/edit'

/**
 * The pieces an edit adds (game/edit.ts): built by the same builder the maps are, in the game's own materials,
 * so that they are drawn and stood on exactly as a map is.
 */
/** What a map's ground and its walls are made of (look/materials.ts keys): what a piece with no material of its own is made of. */
const SKINS: Record<string, [top: string, side: string]> = {
  monolith: ['courseFloor', 'coursePanel'], neon: ['wetRoof', 'formNight'], whiteout: ['snowDeck', 'formCold'], eye: ['stormDeck', 'formStorm'], harbour: ['harbourDeck', 'boxBlue'],
  deep: ['deepFloor', 'formDeep'], ember: ['emberFloor', 'formEmber'], golden: ['ruinStone', 'formWarm'], bluehour: ['blueDeck', 'glassTower'], yard: ['courseFloor', 'coursePanel'],
}
/** Each of the kit's materials: which of the game's it is (look/materials.ts), and what it sounds like underfoot. */
export const KIT: Record<MatName, [key: string, surface: Surface]> = {
  concrete: ['formGrey', 'concrete'], pale: ['formPale', 'concrete'], tiles: ['courseFloor', 'concrete'], panel: ['coursePanel', 'concrete'], asphalt: ['wetRoof', 'concrete'],
  steel: ['steel', 'metal'], plate: ['metal', 'metal'], grate: ['grate', 'metal'], rust: ['rustPanel', 'metal'], wood: ['deck', 'wood'], stone: ['ruinStone', 'rock'], rock: ['rock', 'rock'],
  snow: ['snowDeck', 'concrete'], plaster: ['plaster', 'concrete'], 'ribbed-blue': ['boxBlue', 'metal'], 'ribbed-red': ['boxRed', 'metal'], 'ribbed-white': ['boxWhite', 'metal'], red: ['runwall', 'concrete'],
  dark: ['dark', 'concrete'], glass: ['glassSolid', 'glass'],
  'glow-warm': ['lightWarm', 'glass'], 'glow-cool': ['lightCool', 'glass'], 'glow-red': ['lightRed', 'glass'], 'glow-cyan': ['neonCyan', 'glass'], 'glow-pink': ['neonPink', 'glass'], 'glow-gold': ['gold', 'glass'],
}
export type PieceLike = { kind: PieceKind; size?: Vec; mat?: MatName }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** How many sides a pillar has. */
const ROUND = 14
/**
 * One piece into a builder: its base's middle at the origin of the builder's frame. A ramp rises towards -z; a
 * plane stands up facing +z and -z; a pillar is round.
 */
function lay(b: WorldBuilder, piece: PieceLike, map: string) {
  const [w, h, d] = piece.size ?? SIZES[piece.kind], skin = SKINS[map] ?? SKINS.monolith, own = piece.mat ? KIT[piece.mat] : null
  const surface: Surface = own ? own[1] : 'concrete'
  const top = { mat: own ? own[0] : skin[0], surface }, side = { mat: own ? own[0] : skin[1], surface }
  if (piece.kind === 'box' || piece.kind === 'floor' || piece.kind === 'wall') {
    // (A floor is all floor, a wall all wall; a block has the floor for its top.)
    const lid = Math.min(0.02, h / 2), body = piece.kind === 'floor' ? top : side, cap = piece.kind === 'wall' ? side : top
    b.box(0, (h - lid) / 2, 0, w, h - lid, d, body)
    b.box(0, h - lid / 2, 0, w, lid, d, cap)
    return
  }
  if (piece.kind === 'plane') {
    const a = v(-w / 2, 0, 0), c = v(w / 2, 0, 0), e = v(w / 2, h, 0), f = v(-w / 2, h, 0)
    b.face([a, c, e, f], v(0, 0, 1), side)
    b.face([a, c, e, f].map(p => p.clone()), v(0, 0, -1), side)
    return
  }
  if (piece.kind === 'pillar') {
    const at = (i: number, y: number) => { const t = i / ROUND * Math.PI * 2; return v(Math.cos(t) * w / 2, y, Math.sin(t) * d / 2) }
    for (let i = 0; i < ROUND; i++) {
      const m = (i + 0.5) / ROUND * Math.PI * 2
      b.face([at(i, 0), at(i + 1, 0), at(i + 1, h), at(i, h)], v(Math.cos(m) * d, 0, Math.sin(m) * w), side)
      // (Its ends: a slice each from the middle.)
      b.face([v(0, h, 0), at(i, h), at(i + 1, h), at(i + 1, h)], v(0, 1, 0), top)
      b.face([v(0, 0, 0), at(i, 0), at(i + 1, 0), at(i + 1, 0)], v(0, -1, 0), side)
    }
    return
  }
  const a = v(-w / 2, 0, d / 2), c = v(w / 2, 0, d / 2), e = v(w / 2, h, -d / 2), f = v(-w / 2, h, -d / 2), g = v(-w / 2, 0, -d / 2), k = v(w / 2, 0, -d / 2)
  b.face([a, c, e, f], v(0, d, h), top)
  b.face([g, k, e, f], v(0, 0, -1), side)
  b.face([a, c, k, g], v(0, -1, 0), side)
  b.face([a, g, f, f.clone()], v(-1, 0, 0), side)
  b.face([c, k, e, e.clone()], v(1, 0, 0), side)
}
/** Where a thing stands and how it is turned: about the vertical, then tipped and leant about its own axes. */
export function frameOf(a: { at: Vec; turn: number; tilt?: [number, number] }) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a.tilt?.[0] ?? 0, a.turn, a.tilt?.[1] ?? 0, 'YXZ')).setPosition(a.at[0], a.at[1], a.at[2])
}
/** A piece by itself, to be drawn where it is put (its base's middle at its own origin). `userData.materials` names what each group is drawn in. */
export function pieceGeometry(piece: PieceLike, map: string) {
  const b = new WorldBuilder()
  lay(b, piece, map)
  return b.finish()
}
/**
 * Everything solid an edit adds, where it stands, as one thing to collide with: null if there is nothing.
 * `boxOf` gives a model's own box (its base at its origin), for a model that was made solid; one whose model has
 * not come yet is left out (and `missing` hears its name).
 */
export function solidsGeometry(solids: Added[], map: string, boxOf: (name: string) => THREE.Box3 | null = () => null, missing: (name: string) => void = () => {}) {
  if (!solids.length) return null
  const b = new WorldBuilder()
  for (const s of solids) {
    b.setFrame(frameOf(s))
    if (isPiece(s.kind)) lay(b, { kind: s.kind, size: s.size, mat: s.mat }, map)
    // (Words and a picture made solid: a thin slab behind what is drawn, standing on its base like a plane.)
    else if (isFlat(s.kind) && s.size) b.box(0, s.size[1] / 2, 0, s.size[0], s.size[1], 0.08, { surface: 'concrete' })
    else if (s.kind === 'prop' && s.name) {
      const box = boxOf(s.name)
      if (!box) { missing(s.name); continue }
      const size = box.getSize(new THREE.Vector3()).multiplyScalar(s.scale), mid = box.getCenter(new THREE.Vector3()).multiplyScalar(s.scale)
      if (size.x > 0.02 && size.y > 0.02 && size.z > 0.02) b.box(mid.x, mid.y, mid.z, size.x, size.y, size.z, { surface: 'metal' })
    }
  }
  b.setFrame(null)
  return b.empty ? null : b.finish()
}
