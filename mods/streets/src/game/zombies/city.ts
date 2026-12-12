import * as THREE from 'three'
import { Interiors, MAT, Room, cornerShop, flat, lobby } from './interiors'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Draft, wallText, type Fill } from '../../render/ink'

/**
 * Paper Street: an abandoned city block, Dead Ink's second map. A crossroads with a dry fountain, a corner
 * shop with an alley behind it, a car park, an open garage, a market, a bus left across the road and a raised
 * walkway along the south side. Built for the player-against-player modes: about 80 by 56 metres, cover at
 * standing and crouching height everywhere, and sight lines broken every twenty metres or so.
 *
 * It stands in the same world as the compound, a long way east of it, so both are always there and a mode
 * just puts its players in one or the other.
 */
export const CITY = { x: 600, z: 0, halfWidth: 41, halfDepth: 29 } as const
export const CITY_BOUNDS = { minX: CITY.x - CITY.halfWidth, maxX: CITY.x + CITY.halfWidth, minZ: CITY.z - CITY.halfDepth, maxZ: CITY.z + CITY.halfDepth }
/** Where players come into the block: round its edges and in its alleys, never in the open middle. */
const SPAWNS: readonly [number, number][] = [[-36.5, -24.5], [-36.5, 25], [36.5, -25], [36.5, 25], [-37, 0], [37, 0], [0, -25.5], [0, 25.5],
  [-20, -9], [20, 9], [-11, 24.5], [35, -9.5], [-36, -10], [12, -25.5]]
export const citySpawns = () => SPAWNS.map(([x, z]) => new THREE.Vector3(CITY.x + x, 0, CITY.z + z))

/**
 * Solo Hub: the same block stands a second time east of the compound, as the city the zombies map leads into
 * ("Dead End"): through the compound's exit gate, along a fenced stretch of road, and in by a gap in the west
 * tenement. It is in the zombies' walking graph (the bake takes it in).
 */
export const DEAD_END = { x: 213, z: 11, halfWidth: CITY.halfWidth, halfDepth: CITY.halfDepth, gap: 9.6 } as const
/** The fences that make the road from the exit gate (x 164) to the gap a corridor, and the gate across it. */
export const DEAD_END_ROAD: readonly [number, number][][] = [
  [[164.2, DEAD_END.z - DEAD_END.gap / 2], [DEAD_END.x - DEAD_END.halfWidth - 1.6, DEAD_END.z - DEAD_END.gap / 2]],
  [[164.2, DEAD_END.z + DEAD_END.gap / 2], [DEAD_END.x - DEAD_END.halfWidth - 1.6, DEAD_END.z + DEAD_END.gap / 2]],
]
/** The block being drawn: Paper Street's own place, or Dead End's. */
let origin: { x: number; z: number } = CITY
const part = (name: string, x: number, z: number, angle = 0) => new Draft(`Paper Street · ${name}`, origin.x + x, origin.z + z, angle)

/** A parked car: a body and a cabin, low enough to shoot over standing and to hide behind crouched. */
function car(x: number, z: number, angle: number, van = false) {
  const g = part(van ? 'van' : 'car', x, z, angle)
  const length = van ? 5.2 : 4.3, height = van ? 1.5 : 0.72
  g.box(length, height, 1.85, 0, 0.32 + height / 2, 0, 'concrete')
  if (!van) g.box(2.2, 0.62, 1.66, -0.25, 1.35, 0, 'glass')
  else g.line([[1.4, 0.5, 0.94], [1.4, 1.75, 0.94]], 'detail')
  for (const wx of [-length / 2 + 0.85, length / 2 - 0.85]) for (const side of [-1, 1]) {
    g.ring(0.33, 0.33, wx, side * 0.94, 'detail', 20)
    g.box(0.6, 0.5, 0.2, wx, 0.3, side * 0.84, 'roof', false)
  }
  return g.finish()
}

/** A facade's windows, drawn on the face of a wall that runs along x at `z`, facing `side`. */
function windows(g: Draft, from: number, to: number, z: number, side: number, floors: number) {
  for (let floor = 0; floor < floors; floor++) for (let x = from + 1.6; x < to - 1.6; x += 3.4) {
    const y = 3.9 + floor * 2.9, face = z + side * 0.02
    g.line([[x - 0.7, y - 0.9, face], [x + 0.7, y - 0.9, face], [x + 0.7, y + 0.9, face], [x - 0.7, y + 0.9, face]], 'detail', true)
    g.line([[x, y - 0.9, face], [x, y + 0.9, face]], 'mesh')
    // Some are boarded, some broken: nobody has lived here for a while.
    if ((Math.round(x * 7) + floor * 3) % 4 === 0) g.line([[x - 0.7, y - 0.6, face], [x + 0.7, y + 0.5, face]], 'detail')
  }
}

/**
 * ThaStreetsOfLondon: it is night, so some of those windows have a light on, and every lamp that still stands
 * throws a pool of orange on the road. Drawn only: nothing here is solid, and the walking graph does not see it.
 */
const LIT = new THREE.MeshBasicMaterial({ color: 0xffc46a, toneMapped: false, side: THREE.DoubleSide })
const LIT_COOL = new THREE.MeshBasicMaterial({ color: 0xbfd8ff, toneMapped: false, side: THREE.DoubleSide })
const POOL = new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.15, depthWrite: false, toneMapped: false })
const BULB = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false })
function unsolid<T extends THREE.Object3D>(object: T, name: string) { object.name = name; object.userData.noCollision = true; return object }
/** The lit panes of a facade along x at `z` (as `windows` draws it), turned by `angle` about the block's own middle. */
/** Gathered by material and made one mesh each when the block is finished (createCityBlock): one draw, not one a pane. */
const litPanes = new Map<THREE.Material, THREE.BufferGeometry[]>()
function litWindows(_root: THREE.Group, cx: number, cz: number, angle: number, from: number, to: number, z: number, side: number, floors: number, gap = 0) {
  const group = new THREE.Object3D(), pane = new THREE.Object3D(), shape = new THREE.PlaneGeometry(1.3, 1.7)
  group.position.set(origin.x + cx, 0, origin.z + cz); group.rotation.y = angle
  group.add(pane)
  for (let floor = 0; floor < floors; floor++) for (let x = from + 1.6; x < to - 1.6; x += 3.4) {
    const roll = (Math.round(x * 13) * 7 + floor * 11 + Math.round(cx + cz * 3)) % 9
    if (roll > 3 || (gap > 0 && Math.abs(x) < gap / 2 + 0.8)) continue
    pane.position.set(x, 3.9 + floor * 2.9, z + side * 0.035)
    pane.rotation.y = side < 0 ? Math.PI : 0
    group.updateMatrixWorld(true)
    const material = roll === 3 ? LIT_COOL : LIT, list = litPanes.get(material) ?? []
    litPanes.set(material, list)
    list.push(shape.clone().applyMatrix4(pane.matrixWorld))
  }
  shape.dispose()
}

/** `at`: where the block stands (Paper Street's own place when left out). `westGap`: a way in through the west tenement, this wide. */
export function createCityBlock(at: { x: number; z: number } = CITY, westGap = 0, name = 'Paper Street', eastGap = 0) {
  origin = at
  const root = new THREE.Group()
  root.name = name
  const W = CITY.halfWidth, D = CITY.halfDepth
  const add = (draft: Draft) => root.add(draft.finish())

  // The buildings that close the block in: four tall fronts, windows on the faces you can see.
  // The north terrace has a way in: the block's lobby, and a flat either side of it you can walk into.
  const north = part('north terrace', 0, -D - 1)
  const rooms = new Interiors(`${name} · flats inside`, origin.x, origin.z)
  {
    const G = 2.8, front = 0.35, fz = 1 - front / 2, half = W + 2
    const doors: [number, 'flat' | 'lobby'][] = [[-17, 'flat'], [-4, 'lobby'], [12, 'flat']]
    north.box(half * 2, 9.5 - G, 2, 0, G + (9.5 - G) / 2, 0)
    const fill = (a: number, b: number) => { if (b - a > 0.01) north.box(b - a, G, 2, (a + b) / 2, G / 2, 0) }
    const thin = (a: number, b: number, y0: number, y1: number) => { if (b - a > 0.01 && y1 - y0 > 0.01) north.box(b - a, y1 - y0, front, (a + b) / 2, (y0 + y1) / 2, fz) }
    let edge = -half
    doors.forEach(([x, kind], i) => {
      fill(edge, x); edge = x + 8
      const door: [number, number] = kind === 'lobby' ? [2.8, 5.2] : [0.5, 2.0], win: [number, number] = kind === 'lobby' ? [0.6, 2.2] : [3.2, 6.8]
      // Full-height wall between the openings, whichever comes first.
      const open = [door, win].sort((a, b) => a[0] - b[0])
      thin(x, x + open[0][0], 0, G); thin(x + open[0][1], x + open[1][0], 0, G); thin(x + open[1][1], x + 8, 0, G)
      thin(x + win[0], x + win[1], 0, 0.9); thin(x + win[0], x + win[1], 2.3, G); thin(x + door[0], x + door[1], 2.25, G)
      rooms.box(x + (win[0] + win[1]) / 2, 1.6, -D - 1 + 0.98, win[1] - win[0], 1.4, 0.04, MAT.glass, true, false)
      north.line([[x + win[0], 0.9, 1.02], [x + win[0], 2.3, 1.02], [x + win[1], 2.3, 1.02], [x + win[1], 0.9, 1.02]], 'detail', true)
      north.line([[x + door[0], 0.02, 1.02], [x + door[0], 2.25, 1.02], [x + door[1], 2.25, 1.02], [x + door[1], 0.02, 1.02]], 'detail')
      const room = new Room(rooms, x, -D - 1 + (1 - front), 8, 7, 2.78, door, 50 + i)
      if (kind === 'lobby') lobby(room.name('WEXLEY HOUSE', 'Dead End')); else flat(room.name(i ? 'NUMBER 14' : 'NUMBER 2', 'Wexley House'))
    })
    fill(edge, half)
  }
  windows(north, -W, W, 1, 1, 2); add(north)
  root.add(rooms.finish())
  const south = part('south terrace', 0, D + 1); south.box(W * 2 + 4, 9.5, 2, 0, 4.75, 0); windows(south, -W, W, -1, -1, 2); add(south)
  litWindows(root, 0, -D - 1, 0, -W, W, 1, 1, 2); litWindows(root, 0, D + 1, 0, -W, W, -1, -1, 2)
  for (const side of [-1, 1]) litWindows(root, side * (W + 1), 0, Math.PI / 2, -D, D, side, side, 2, side < 0 ? westGap : eastGap)
  for (const side of [-1, 1]) {
    const end = part(side < 0 ? 'west tenement' : 'east tenement', side * (W + 1), 0, Math.PI / 2)
    const gap = side < 0 ? westGap : eastGap
    if (gap > 0) {
      // Two halves with the road between them, and a lintel over it so the street still reads as closed in.
      const half = D - gap / 2
      for (const way of [-1, 1]) { end.box(half, 9.5, 2, way * (gap / 2 + half / 2), 4.75, 0); windows(end, way < 0 ? -D : gap / 2, way < 0 ? -gap / 2 : D, side, side, 2) }
      end.box(gap, 3.2, 2, 0, 7.9, 0)
    } else { end.box(D * 2, 9.5, 2, 0, 4.75, 0); windows(end, -D, D, side, side, 2) }
    add(end)
  }

  // The roads: kerbs along both streets, a broken centre line, and the crossing's stripes.
  const roads = part('roads', 0, 0)
  for (const side of [-1, 1]) {
    roads.line([[-W, 0.02, side * 5], [-5, 0.02, side * 5]], 'detail'); roads.line([[5, 0.02, side * 5], [W, 0.02, side * 5]], 'detail')
    roads.line([[side * 5, 0.02, -D], [side * 5, 0.02, -5]], 'detail'); roads.line([[side * 5, 0.02, 5], [side * 5, 0.02, D]], 'detail')
  }
  for (let x = -W + 3; x < W - 3; x += 6) if (Math.abs(x) > 7) roads.line([[x, 0.02, 0], [x + 2.6, 0.02, 0]], 'mesh')
  for (let z = -D + 3; z < D - 3; z += 6) if (Math.abs(z) > 7) roads.line([[0, 0.02, z], [0, 0.02, z + 2.6]], 'mesh')
  for (let i = -3; i <= 3; i++) { roads.line([[i * 1.2, 0.02, 6], [i * 1.2, 0.02, 8.4]], 'mesh'); roads.line([[6, 0.02, i * 1.2], [8.4, 0.02, i * 1.2]], 'mesh') }
  add(roads)

  // The crossroads: a dry fountain to fight around, and road barriers somebody put out too late.
  const fountain = part('fountain', 0, 0)
  fountain.cylinder(3.1, 0.85, 0, 0.425, 0, 'concrete'); fountain.cylinder(0.5, 2.3, 0, 1.15, 0, 'concrete'); fountain.cylinder(1.2, 0.25, 0, 2.3, 0, 'concrete')
  add(fountain)
  for (const [x, z, angle] of [[-9, 2.5, 0.3], [9.5, -2.2, -0.2], [2.2, -9.5, 1.4], [-2.4, 10, 1.75], [-15, -2, 0], [16, 3, 0.1]] as const) {
    const barrier = part('barrier', x, z, angle); barrier.box(2.6, 0.95, 0.5, 0, 0.475, 0, 'concrete'); barrier.line([[-1.2, 0.6, 0.26], [1.2, 0.6, 0.26]], 'mesh'); add(barrier)
  }

  // North-west: the corner shop, its awning and sign, and the alley behind with its bins.
  // It has an inside: a thin shell with its window and door open, and the shop fitted out behind them.
  const shop = part('corner shop', -25, -18)
  const t = 0.3
  shop.box(16, 5.2, t, 0, 2.6, -5 + t / 2); shop.box(t, 5.2, 10, -8 + t / 2, 2.6, 0); shop.box(t, 5.2, 10, 8 - t / 2, 2.6, 0)
  shop.box(2, 5.2, t, -7, 2.6, 5 - t / 2); shop.box(1.8, 5.2, t, 2.9, 2.6, 5 - t / 2); shop.box(2.4, 5.2, t, 6.8, 2.6, 5 - t / 2)
  shop.box(8, 0.45, t, -2, 0.225, 5 - t / 2); shop.box(8, 5.2 - 2.55, t, -2, (2.55 + 5.2) / 2, 5 - t / 2); shop.box(1.8, 5.2 - 2.4, t, 4.7, (2.4 + 5.2) / 2, 5 - t / 2)
  shop.box(16.6, 0.3, 10.6, 0, 5.35, 0, 'roof')
  shop.box(9, 0.16, 1.6, -2, 2.9, 5.8, 'roof')
  shop.line([[-6, 0.45, 5.02], [-6, 2.55, 5.02], [2, 2.55, 5.02], [2, 0.45, 5.02]], 'detail'); shop.line([[3.8, 0.02, 5.02], [3.8, 2.4, 5.02], [5.6, 2.4, 5.02], [5.6, 0.02, 5.02]], 'detail')
  add(shop)
  const inside = new Interiors('Dead End · corner shop inside', origin.x, origin.z)
  inside.box(-27, 1.5, -13.02, 8, 2.1, 0.04, MAT.glass, true, false)
  cornerShop(new Room(inside, -33, -13 - t, 16, 10 - 2 * t, 3.2, [11.8, 13.6], 4).name('NEWS & TOBACCO', 'Dead End'))
  root.add(inside.finish())
  const sign = wallText('NEWS & TOBACCO', [origin.x - 27, 3.9, origin.z - 12.96], 0.7); sign.userData.noCollision = true; root.add(sign)
  for (const [x, z] of [[-30, -25.2], [-22, -25.4], [-37.4, -17]] as const) { const bin = part('bin', x, z); bin.box(1.9, 1.25, 1.1, 0, 0.625, 0, 'roof'); bin.line([[-0.95, 1.27, 0], [0.95, 1.27, 0]], 'detail'); add(bin) }

  // North-east: the car park behind a low wall, with whatever was left in it.
  const lot = part('car park wall', 22, -8)
  lot.box(13, 0.95, 0.35, -8.5, 0.475, 0, 'concrete'); lot.box(11, 0.95, 0.35, 10.5, 0.475, 0, 'concrete')
  add(lot)
  for (const [x, angle, van] of [[11, 1.57, false], [15.5, 1.62, false], [20, 1.5, true], [28.5, 1.57, false]] as const) root.add(car(x, -19, angle, van))
  root.add(car(31, -12.5, 0.2)); root.add(car(-14, 6.6, 0.05)); root.add(car(8, -6.4, 3.1, true))

  // The bus, left across the main street: the block's biggest piece of cover, and you can see under it.
  const bus = part('bus', 22, 1.2, 0.22)
  bus.box(11, 2.5, 2.55, 0, 1.75, 0, 'concrete'); bus.box(11.1, 0.12, 2.6, 0, 3.05, 0, 'roof')
  for (let x = -4.6; x <= 4.6; x += 1.55) for (const side of [-1, 1]) bus.line([[x - 0.6, 1.7, side * 1.29], [x + 0.6, 1.7, side * 1.29], [x + 0.6, 2.6, side * 1.29], [x - 0.6, 2.6, side * 1.29]], 'mesh', true)
  for (const wx of [-3.6, 3.6]) for (const side of [-1, 1]) bus.box(1, 0.9, 0.3, wx, 0.45, side * 1.1, 'roof', false)
  add(bus)

  // South-west: a garage with its shutter up. Three walls and a roof, a back door, and crates to fight between.
  const garage = part('garage', -24, 17)
  const wall: Fill = 'paper'
  garage.box(14, 3.8, 0.3, 0, 1.9, 5, wall); garage.box(0.3, 3.8, 10, -7, 1.9, 0, wall)
  garage.box(0.3, 3.8, 3.6, 7, 1.9, -3.2, wall); garage.box(0.3, 3.8, 3.6, 7, 1.9, 3.2, wall); garage.box(0.3, 1.5, 2.8, 7, 3.05, 0, wall)
  garage.box(14.6, 0.25, 10.6, 0, 3.92, 0, 'roof')
  garage.box(3, 0.9, 0.3, -5.5, 3.3, -5, wall); garage.box(3, 0.9, 0.3, 5.5, 3.3, -5, wall); garage.box(8, 0.5, 0.3, 0, 3.55, -5, wall)
  garage.box(1.4, 1.1, 1.4, -4.6, 0.55, 2.6, 'roof'); garage.box(1.2, 0.9, 1.2, -3.2, 0.45, 3.4, 'roof'); garage.box(2.4, 1.0, 1.1, 3.4, 0.5, 3.6, 'concrete')
  garage.hatch([-6.8, 0.3, 4.83], [5, 0, 0], [0, 1.6, 0], { spacing: 0.28, inset: 0.04, seed: 9 })
  add(garage)
  const repairs = wallText('REPAIRS', [origin.x - 24, 4.4, origin.z + 11.84], 0.6); repairs.userData.noCollision = true; root.add(repairs)

  // South-east: the market. Stalls you can crouch behind and shoot over, a kiosk, and crates.
  for (const [x, z] of [[13, 13], [19.5, 13.4], [26, 12.8], [16, 20], [23.5, 20.4]] as const) {
    const stall = part('market stall', x, z)
    stall.box(3.6, 0.12, 1.7, 0, 1.0, 0, 'roof'); stall.box(3.4, 0.9, 0.12, 0, 0.5, -0.75, 'paper')
    for (const sx of [-1.7, 1.7]) for (const sz of [-0.75, 0.75]) stall.beam([sx, 0, sz], [sx, 2.5, sz], 0.08)
    stall.box(4, 0.08, 2.1, 0, 2.55, 0, 'paper')
    stall.hatch([-1.9, 2.6, -1], [3.8, 0, 0], [0, 0, 2], { spacing: 0.4, inset: 0.05, seed: Math.round(x) })
    add(stall)
  }
  const kiosk = part('kiosk', 31.5, 18); kiosk.box(3, 2.9, 3, 0, 1.45, 0); kiosk.box(3.5, 0.2, 3.5, 0, 3, 0, 'roof'); kiosk.line([[-1.52, 1.1, -0.9], [-1.52, 2.1, -0.9], [-1.52, 2.1, 0.9], [-1.52, 1.1, 0.9]], 'detail', true); add(kiosk)
  for (const [x, z, w, h] of [[9, 22.5, 1.3, 1.1], [10.4, 23, 1.1, 0.8], [-9.5, -22, 1.4, 1.2], [-8.2, -23.2, 1.1, 0.8], [30, 6.5, 1.3, 1.0]] as const) {
    const crate = part('crate', x, z, (x + z) % 1.3); crate.box(w, h, w, 0, h / 2, 0, 'roof'); crate.line([[-w / 2, h + 0.01, -w / 2], [w / 2, h + 0.01, w / 2]], 'mesh'); add(crate)
  }

  // The raised walkway along the south side, up a flight of steps at its west end: the high ground.
  const walk = part('walkway', -2, D - 2.2)
  walk.box(26, 0.3, 3, 4, 2.75, 0, 'concrete')
  for (let x = -8; x <= 16; x += 6) walk.beam([x, 0, -1.3], [x, 2.6, -1.3], 0.22, 'concrete')
  walk.box(26, 0.9, 0.12, 4, 3.35, -1.44, 'paper'); walk.line([[-9, 3.82, -1.44], [17, 3.82, -1.44]], 'detail')
  for (let i = 0; i < 11; i++) walk.box(0.6, 0.264 * (i + 1), 3, -15.6 + i * 0.6, 0.132 * (i + 1), 0, 'concrete')
  add(walk)

  // Street lamps, most of them still standing.
  for (const [x, z] of [[-12, -6.2], [12, 6.2], [-30, 6.2], [30, -6.2], [6.2, -18], [-6.2, 18]] as const) {
    const lamp = part('street lamp', x, z)
    lamp.cylinder(0.09, 5.2, 0, 2.6, 0, 'roof'); lamp.beam([0, 5.1, 0], [1.2, 5.25, 0], 0.07, 'roof'); lamp.box(0.6, 0.14, 0.3, 1.3, 5.2, 0, 'paper')
    add(lamp)
    // Its light: the bulb, and the pool it throws on the ground.
    const bulb = unsolid(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.24), BULB), 'lamp bulb'); bulb.position.set(origin.x + x + 1.3, 5.1, origin.z + z); root.add(bulb)
    for (const [radius, lift] of [[6.5, 0.03], [3.4, 0.04]] as const) { const pool = unsolid(new THREE.Mesh(new THREE.CircleGeometry(radius, 40), POOL), 'lamp light'); pool.rotation.x = -Math.PI / 2; pool.position.set(origin.x + x + 1.2, lift, origin.z + z); pool.renderOrder = 2; root.add(pool) }
  }
  for (const [material, list] of litPanes) {
    const merged = mergeGeometries(list, false)
    for (const geometry of list) geometry.dispose()
    if (merged) root.add(unsolid(new THREE.Mesh(merged, material), 'lit windows'))
  }
  litPanes.clear()
  origin = CITY
  return root
}
