import * as THREE from 'three'
import { washWorld } from '../../render/ink'

/**
 * Dead Ink in colour (Solo Hub, our own). The world is a pen drawing on white paper; this goes over it with
 * watercolour. Two passes: the wash every surface type gets from what it is (render/ink.ts: roofs, concrete,
 * glass, green), and then this file, which paints the things the drawing left as plain paper by what they
 * are called: each building its own wall and roof and door colour, wood for the furniture, steel for the
 * lockers and ladders, paint on the containers and the truck, a colour for each perk machine. All of it
 * pale enough that the pen lines stay the drawing. Painted once, when the map is built: the same meshes,
 * the same number of draws, only their material.
 *
 * `localStorage['dead-ink-colour'] = '0'` gives the bare page back.
 */
const PAPER = null
// ThaStreetsOfLondon: London after dark. Stock brick and red brick, slate roofs, painted doors, a red bus.
const WALLS = [0xa8744e, 0x8a5c46, 0xb08a5e, 0x7c6456, 0x9a5a44, 0x8c7860, 0xa67c52, 0x736a62]
const ROOFS = [0x39404c, 0x4a4038, 0x3a454a, 0x44393a, 0x353a48, 0x4c4636]
const DOORS = [0x2f6a5e, 0x8a2f2a, 0x2f4f8a, 0x6a662a, 0x8a602a]
const PAINT = [0xc0141e, 0x2c6a40, 0x24528a, 0xc09a1e, 0x643e8a, 0xc0661e]
const WOOD = 0x7a5a38, STEEL = 0x76828c, DIRT = 0x2b2d32, OLIVE = 0x4a5a3a

/** First match wins. A list is one colour per building (or per numbered thing), picked from its name. */
const RULES: [RegExp, number | number[] | null][] = [
  [/camera|Wall buy sheet|EXIT sign|operations-map|guidance stripe|keypad|wire leaf|razor wire|zone fence|Zipline|monitor|computer|briefing board/i, PAPER],
  // ThaStreetsOfLondon, Canal Side: a red bus, dark railway brick, the canal's stone, painted containers and cars.
  [/double decker/, 0xc0141e], [/viaduct/, 0x5c4034], [/canal wall|wharf wall|bollard/, 0x5e5a56], [/container|· (?:car|van) [a-z]$/, PAINT], [/warehouse (?:desk|counting)/, WOOD], [/warehouse/, 0x566068],
  [/narrowboat/, 0x2c6a40], [/bench/, WOOD], [/bus shelter/, STEEL],
  [/Compound ground|· roads$/, DIRT],
  [/trees and low vegetation/, 0x2f4a30],
  [/Second Draft cabinet/, 0x8fbbe0], [/Quick Dip cabinet/, 0xe6857a], [/Thick Ink cabinet/, 0x8fce8a], [/Double Line cabinet/, 0xf0cf6a],
  [/Spare Nib cabinet/, 0xc4a4e6], [/Long Stroke cabinet/, 0xf0a868], [/Pack-a-Punch/, 0xbfa6e8], [/Power switch/, 0xf0cf6a],
  [/Mystery box/, 0xe6c15a], [/Ink trap|vending/, 0xe6938a], [/Inkwell/, STEEL], [/barriers|Workbench/, 0xd9bd8e],
  [/flat walkable roof|parapet|platform|railway|siding|track|landing|walkway|fountain|barrier$/, 0x6a6c72],
  [/(?:· |^)(?:flat )?roof$|stair enclosure · cap|hardtop/, ROOFS],
  [/exterior wall|· walls$|stair enclosure|masonry|partition|terrace|corner shop|garage|kiosk|car park wall/, WALLS],
  [/leaf$|armored door/, DOORS],
  [/frame$/, 0x8a8880],
  [/Equipment container|· bus$|· bin$|market stall/, PAINT],
  [/truck|Transport|Armored|wagon|bumper|Split windshield|steering/, OLIVE],
  [/wheel/, 0x1e1f22],
  [/chair|table|desk|bunk|workbench|counter|pallet|cot|furnishings|staircase|supplies|freight|crate|observation tower|deck/i, WOOD],
  [/locker|shelf|cabinet|ladder|rails|rungs|mounts|Yard light|street lamp|posts|lever|bars|fuel storage|water tower|catwalk/i, STEEL],
]

/** How much of each colour goes on: the rest is the paper showing through. Thin, so the page stays a drawing. */
const STRENGTH = 0.9
const SHEET = new THREE.Color(0x2c2e34)
const washes = new Map<number, THREE.MeshBasicMaterial>()
function wash(colour: number, like: THREE.MeshBasicMaterial) {
  let material = washes.get(colour)
  if (!material) {
    material = like.clone()
    material.color.copy(SHEET).lerp(new THREE.Color(colour), STRENGTH)
    washes.set(colour, material)
  }
  return material
}

function pick(list: number[], name: string) {
  // The building (the name up to its first part), so its walls are one colour all the way round; a number in
  // the name moves along the list, so five containers are five colours.
  // In the city every building is a part of the one block, so there each part is its own owner: the terraces,
  // the shop and the garage are different brick.
  const owner = (name.startsWith('Paper Street · ') ? name.slice('Paper Street · '.length) : name.split(' · ')[0]).replace(/\s*#?-?\d+(\.\d+)?$/, ''), number = Number(/(\d+)/.exec(name.split(' · ')[0])?.[1] ?? 0)
  let hash = number * 7
  for (let i = 0; i < owner.length; i++) hash = (hash * 31 + owner.charCodeAt(i)) >>> 0
  return list[hash % list.length]
}

/** Paint what is under `root` (the whole scene, or a map just built). Safe to call again: painted meshes are skipped. */
export function colourWorld(scene: THREE.Scene, root: THREE.Object3D = scene) {
  if (localStorage.getItem('dead-ink-colour') === '0') return 0
  washWorld(scene)
  let painted = 0
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.name.endsWith(': paper surfaces') || mesh.userData.washed) return
    const name = mesh.name.slice(0, -': paper surfaces'.length)
    const rule = RULES.find(([match]) => match.test(name))
    mesh.userData.washed = true
    if (!rule || rule[1] === null) return
    mesh.material = wash(Array.isArray(rule[1]) ? pick(rule[1], name) : rule[1], mesh.material as THREE.MeshBasicMaterial)
    painted++
  })
  return painted
}
