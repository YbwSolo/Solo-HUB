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
const WALLS = [0xf3e3b8, 0xf0cdbd, 0xd4e3c5, 0xcfe0ee, 0xe9dcc6, 0xdcd3e6, 0xf2d9a6, 0xcfe6df]
const ROOFS = [0xd88f78, 0x9fb4c8, 0xa9c08e, 0xc99a6a, 0xb7a6c9, 0xd6a05a]
const DOORS = [0x7fb7a6, 0xc77f66, 0x7f9fc7, 0xa9b46a, 0xc79a4f]
const PAINT = [0x8fbbe0, 0xe09a86, 0x9fce94, 0xe8cf7a, 0xc4acdf, 0xf0b27a]
const WOOD = 0xe2c79b, STEEL = 0xc8d4dc, DIRT = 0xf1ead6, OLIVE = 0xb5c49a

/** First match wins. A list is one colour per building (or per numbered thing), picked from its name. */
const RULES: [RegExp, number | number[] | null][] = [
  [/camera|Wall buy sheet|EXIT sign|operations-map|guidance stripe|keypad|wire leaf|razor wire|zone fence|Zipline|monitor|computer|briefing board/i, PAPER],
  [/Compound ground|· roads$/, DIRT],
  [/trees and low vegetation/, 0xb9d99a],
  [/Second Draft cabinet/, 0x8fbbe0], [/Quick Dip cabinet/, 0xe6857a], [/Thick Ink cabinet/, 0x8fce8a], [/Double Line cabinet/, 0xf0cf6a],
  [/Spare Nib cabinet/, 0xc4a4e6], [/Long Stroke cabinet/, 0xf0a868], [/Pack-a-Punch/, 0xbfa6e8], [/Power switch/, 0xf0cf6a],
  [/Mystery box/, 0xe6c15a], [/Ink trap|vending/, 0xe6938a], [/Inkwell/, STEEL], [/barriers|Workbench/, 0xd9bd8e],
  [/flat walkable roof|parapet|platform|railway|siding|track|landing|walkway|fountain|barrier$/, 0xe1ddd2],
  [/(?:· |^)(?:flat )?roof$|stair enclosure · cap|hardtop/, ROOFS],
  [/exterior wall|· walls$|stair enclosure|masonry|partition|terrace|corner shop|garage|kiosk|car park wall/, WALLS],
  [/leaf$|armored door/, DOORS],
  [/frame$/, 0xf4f0e6],
  [/Equipment container|· bus$|· bin$|market stall/, PAINT],
  [/truck|Transport|Armored|wagon|bumper|Split windshield|steering/, OLIVE],
  [/wheel/, 0x9c9c9c],
  [/chair|table|desk|bunk|workbench|counter|pallet|cot|furnishings|staircase|supplies|freight|crate|observation tower|deck/i, WOOD],
  [/locker|shelf|cabinet|ladder|rails|rungs|mounts|Yard light|street lamp|posts|lever|bars|fuel storage|water tower|catwalk/i, STEEL],
]

/** How much of each colour goes on: the rest is the paper showing through. Thin, so the page stays a drawing. */
const STRENGTH = 0.58
const SHEET = new THREE.Color(0xfaf7ef)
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
  const owner = name.split(' · ')[0].replace(/\s*#?-?\d+(\.\d+)?$/, ''), number = Number(/(\d+)/.exec(name.split(' · ')[0])?.[1] ?? 0)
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
