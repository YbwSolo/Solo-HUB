import * as THREE from 'three'
import { WorldBuilder } from './builder'
import type { Added, Vec } from '../game/edit'

/**
 * The blocks and ramps an edit adds (game/edit.ts): built by the same builder the maps are, in the map's own
 * materials, so that they are drawn and stood on exactly as the map is.
 */
/** What a map's ground and its walls are made of (look/materials.ts keys). */
const SKINS: Record<string, [top: string, side: string]> = {
  monolith: ['courseFloor', 'coursePanel'], neon: ['wetRoof', 'formNight'], whiteout: ['snowDeck', 'formCold'], eye: ['stormDeck', 'formStorm'], harbour: ['harbourDeck', 'boxBlue'],
  deep: ['deepFloor', 'formDeep'], ember: ['emberFloor', 'formEmber'], golden: ['ruinStone', 'formWarm'], bluehour: ['blueDeck', 'glassTower'], yard: ['courseFloor', 'coursePanel'],
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** One block or ramp into a builder: its base's middle at the origin of the builder's frame, a ramp rising towards -z. */
function lay(b: WorldBuilder, kind: 'box' | 'ramp', [w, h, d]: Vec, map: string) {
  const [top, side] = SKINS[map] ?? SKINS.monolith, solid = { surface: 'concrete' as const }
  if (kind === 'box') {
    const lid = Math.min(0.02, h / 2)
    b.box(0, (h - lid) / 2, 0, w, h - lid, d, { mat: side, ...solid })
    b.box(0, h - lid / 2, 0, w, lid, d, { mat: top, ...solid })
    return
  }
  const a = v(-w / 2, 0, d / 2), c = v(w / 2, 0, d / 2), e = v(w / 2, h, -d / 2), f = v(-w / 2, h, -d / 2), g = v(-w / 2, 0, -d / 2), k = v(w / 2, 0, -d / 2)
  b.face([a, c, e, f], v(0, d, h), { mat: top, ...solid })
  b.face([g, k, e, f], v(0, 0, -1), { mat: side, ...solid })
  b.face([a, c, k, g], v(0, -1, 0), { mat: side, ...solid })
  b.face([a, g, f, f.clone()], v(-1, 0, 0), { mat: side, ...solid })
  b.face([c, k, e, e.clone()], v(1, 0, 0), { mat: side, ...solid })
}
/** A block or a ramp by itself, to be drawn where it is put (its base's middle at its own origin). */
export function solidGeometry(kind: 'box' | 'ramp', size: Vec, map: string) {
  const b = new WorldBuilder()
  lay(b, kind, size, map)
  return b.finish()
}
/** All of an edit's blocks and ramps where they stand, as one thing to collide with: null if there are none. */
export function solidsGeometry(solids: Added[], map: string) {
  if (!solids.length) return null
  const b = new WorldBuilder()
  for (const s of solids) {
    if (s.kind !== 'box' && s.kind !== 'ramp') continue
    b.setFrame(new THREE.Matrix4().makeRotationY(s.turn).setPosition(s.at[0], s.at[1], s.at[2]))
    lay(b, s.kind, s.size ?? [3, 1, 3], map)
  }
  b.setFrame(null)
  return b.empty ? null : b.finish()
}
