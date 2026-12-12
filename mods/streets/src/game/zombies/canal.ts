import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Draft, wallText } from '../../render/ink'
import { DEAD_END } from './city'
import { Interiors, MAT, Room, furnish, roomKind } from './interiors'

/**
 * Canal Side (ThaStreetsOfLondon, our own): the district east of Dead End. Out through a gap in Dead End's east
 * tenement onto the High Road, 236 metres of shops in a straight line under a railway viaduct, with the canal
 * behind the south side: a towpath reached by two alleys and by the viaduct's arch, a road bridge at the far end,
 * and on the south bank the wharf, with the warehouse where the Cinders count what comes in.
 *
 * Every name on every sign is made up. Lengths are in metres from the district's own corner: x east along the
 * High Road from the tenement's east face, z south from the middle of the road. It is closed in all round (the
 * terraces, the canal's walls, the wharf's wall), so nobody walks off the edge of the world, and it is in the
 * walking graph (scripts/nav-scene.ts), so the other side and the estate's people can go anywhere a player can.
 */
export const CANAL = { x: DEAD_END.x + DEAD_END.halfWidth + 2, z: DEAD_END.z, length: 236, north: -10, south: 62, road: 5, pavement: 8 } as const
/** The way through Dead End's east tenement onto the High Road, as wide as the one on its west side. */
export const CANAL_GAP = DEAD_END.gap
/** Places worth knowing, in metres from Dead End's middle (as the story and the trade count them). */
const fromDeadEnd = (x: number, z: number): [number, number] => [x + CANAL.x - DEAD_END.x, z]
export const CANAL_PLACES = {
  gate: fromDeadEnd(6, 0), parade: fromDeadEnd(62, 0), arches: fromDeadEnd(121, 0), towpath: fromDeadEnd(170, 14), bridge: fromDeadEnd(231, 22), wharf: fromDeadEnd(176, 38), warehouse: fromDeadEnd(160, 48),
} as const

const LIT = new THREE.MeshBasicMaterial({ color: 0xffc46a, toneMapped: false, side: THREE.DoubleSide })
const LIT_COOL = new THREE.MeshBasicMaterial({ color: 0xbfd8ff, toneMapped: false, side: THREE.DoubleSide })
const POOL = new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.15, depthWrite: false, toneMapped: false })
const BULB = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false })
const WATER = new THREE.MeshBasicMaterial({ color: 0x0e2029, toneMapped: false })
const GLINT = new THREE.MeshBasicMaterial({ color: 0x24465a, toneMapped: false })
const SIGNS = [0xffd27a, 0xff8a7a, 0x9fe0b0, 0xa8d4ff, 0xfff0c8, 0xf0a8ff].map(color => new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide }))
const unsolid = <T extends THREE.Object3D>(object: T, name: string) => { object.name = name; object.userData.noCollision = true; return object }
/**
 * What is only drawn (lit panes, signs' boards, pools of light, glints on the water) is gathered by its material
 * and made into one mesh each when the district is finished: hundreds of little things, a handful of draws.
 */
const drawn = new Map<THREE.Material, THREE.BufferGeometry[]>()
const placed = new THREE.Object3D()
function draw(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, turnX = 0, turnY = 0) {
  placed.position.set(x, y, z); placed.rotation.set(turnX, turnY, 0, 'YXZ'); placed.updateMatrix()
  const list = drawn.get(material) ?? []
  drawn.set(material, list)
  list.push(geometry.clone().applyMatrix4(placed.matrix))
}
function finishDrawn(root: THREE.Group) {
  for (const [material, list] of drawn) {
    const merged = mergeGeometries(list, false)
    for (const geometry of list) geometry.dispose()
    if (merged) root.add(unsolid(new THREE.Mesh(merged, material), 'lights and signs'))
  }
  drawn.clear()
}
const part = (name: string, x: number, z: number, angle = 0) => new Draft(`Paper Street · ${name}`, CANAL.x + x, CANAL.z + z, angle)

/** The windows of a front that runs along x at `z`, facing `side`: two floors of them above the shops. */
function windows(g: Draft, from: number, to: number, z: number, side: number, floors: number, first = 3.9) {
  for (let floor = 0; floor < floors; floor++) for (let x = from + 1.6; x < to - 1.6; x += 3.4) {
    const y = first + floor * 2.9, face = z + side * 0.02
    g.line([[x - 0.7, y - 0.9, face], [x + 0.7, y - 0.9, face], [x + 0.7, y + 0.9, face], [x - 0.7, y + 0.9, face]], 'detail', true)
    g.line([[x, y - 0.9, face], [x, y + 0.9, face]], 'mesh')
  }
}
/** Which of those have a light on. People live here: more of them than in Dead End. */
function litWindows(root: THREE.Group, cx: number, cz: number, from: number, to: number, z: number, side: number, floors: number, first = 3.9) {
  void root
  for (let floor = 0; floor < floors; floor++) for (let x = from + 1.6; x < to - 1.6; x += 3.4) {
    const roll = (Math.round(x * 13) * 7 + floor * 11 + Math.round(cx * 3 + cz)) % 9
    if (roll > 4) continue
    draw(PANE, roll === 4 ? LIT_COOL : LIT, CANAL.x + cx + x, first + floor * 2.9, CANAL.z + cz + z + side * 0.035, 0, side < 0 ? Math.PI : 0)
  }
}
const PANE = new THREE.PlaneGeometry(1.3, 1.7), BOARD = new THREE.PlaneGeometry(7, 0.8), GLOW = new THREE.PlaneGeometry(4.4, 2.4), HEAD = new THREE.BoxGeometry(0.5, 0.06, 0.24)

/**
 * A terrace: one long front from x0 to x1 with its face on the line `z`, looking `side` (1 south, -1 north),
 * a shop to every eight metres of it with a lit sign over the window, and flats above.
 */
/** How far the shops go back behind their fronts, and how high their ceilings are. */
/** Every shop with an inside, as the last `createCanalSide` laid them out: its name, and the middle of its floor (district metres). */
export const SHOP_ROOMS: { title: string; x: number; z: number }[] = []
export const SHOP_ROOM = { depth: 7.3, height: 2.78, door: [5.1, 6.7] as const, window: [0.3, 4.7] as const, ground: 2.8 } as const

function terrace(root: THREE.Group, name: string, x0: number, x1: number, z: number, side: number, shops: readonly string[], rooms?: Interiors) {
  const length = x1 - x0, cx = (x0 + x1) / 2, cz = z - side
  const g = part(name, cx, cz)
  const face = side * 1.02
  // Shops with a room behind them (the north side's, `rooms`): the ground floor is a thin shop front with a real
  // door and glass, and the floors above sit on it. Everywhere else the front is a solid block, as it always was.
  const G = SHOP_ROOM.ground, front = 0.35, frontZ = side * (1 - front / 2)
  const slots: number[] = []
  for (let x = -length / 2 + 0.6; x + 7.4 <= length / 2; x += 8) slots.push(x)
  if (!rooms) g.box(length, 9.5, 2, 0, 4.75, 0)
  else {
    g.box(length, 9.5 - G, 2, 0, G + (9.5 - G) / 2, 0)
    const fill = (a: number, b: number) => { if (b - a > 0.01) g.box(b - a, G, 2, (a + b) / 2, G / 2, 0) }
    const thin = (a: number, b: number, y0: number, y1: number) => { if (b - a > 0.01 && y1 - y0 > 0.01) g.box(b - a, y1 - y0, front, (a + b) / 2, (y0 + y1) / 2, frontZ) }
    fill(-length / 2, slots[0] ?? length / 2)
    slots.forEach((x, i) => {
      const end = Math.min(x + 8, length / 2), title = shops[i % shops.length]
      if (!title) { fill(x, end); return }
      const [w0, w1] = SHOP_ROOM.window, [d0, d1] = SHOP_ROOM.door
      thin(x, x + w0, 0, G); thin(x + w1, x + d0, 0, G); thin(x + d1, end, 0, G)
      thin(x + w0, x + w1, 0, 0.45); thin(x + w0, x + w1, 2.55, G); thin(x + d0, x + d1, 2.4, G)
      // The glass: it stops you, not your eyes.
      rooms.box(cx + x + (w0 + w1) / 2, 1.5, cz + side * 0.98, w1 - w0, 2.1, 0.04, MAT.glass, true, false)
      const room = new Room(rooms, cx + x, cz + side * (1 - front), end - x, SHOP_ROOM.depth, SHOP_ROOM.height, SHOP_ROOM.door, Math.round(x0 * 7 + x))
      furnish(room.name(title, 'High Road'), roomKind(title), title)
      SHOP_ROOMS.push({ title, x: cx + x + SHOP_ROOM.door[0] - 0.4, z: cz + side * (1 - front) - side * 2.2 })
    })
    const last = slots.length ? Math.min(slots[slots.length - 1] + 8, length / 2) : -length / 2
    fill(last, length / 2)
  }
  windows(g, -length / 2, length / 2, side, side, 2, 4.9)
  let shop = 0
  for (const x of slots) {
    // The shop window, its door, and the board over them.
    const title = shops[shop % shops.length]
    const roomy = !!rooms && !!title
    g.line([[x + 0.3, 0.45, face], [x + 0.3, 2.55, face], [x + 4.7, 2.55, face], [x + 4.7, 0.45, face]], 'detail', true)
    if (roomy) g.line([[x + SHOP_ROOM.door[0], 0.02, face], [x + SHOP_ROOM.door[0], 2.4, face], [x + SHOP_ROOM.door[1], 2.4, face], [x + SHOP_ROOM.door[1], 0.02, face]], 'detail')
    else g.line([[x + 5.3, 0.02, face], [x + 5.3, 2.4, face], [x + 6.6, 2.4, face], [x + 6.6, 0.02, face]], 'detail')
    shop++
    if (!title) { g.hatch([x + 0.4, 0.5, face], [4.2, 0, 0], [0, 2, 0], { spacing: 0.32, inset: 0.05, seed: Math.round(x0 + x) }); continue }
    void roomy
    draw(BOARD, SIGNS[(shop + Math.round(x0)) % SIGNS.length], CANAL.x + cx + x + 3.5, 3.15, CANAL.z + cz + side * 1.03, 0, side < 0 ? Math.PI : 0)
    const words = wallText(title, [CANAL.x + cx + x + 3.5, 3.15, CANAL.z + cz + side * 1.05], 0.5, side < 0 ? Math.PI : 0)
    words.userData.noCollision = true
    root.add(words)
    // And its light on the pavement.
    draw(GLOW, POOL, CANAL.x + cx + x + 2.5, 0.035, CANAL.z + cz + side * 2.3, -Math.PI / 2)
  }
  root.add(g.finish())
  litWindows(root, cx, cz, -length / 2, length / 2, side, side, 2, 4.9)
}

/** A street lamp, added to the one drawing all the district's lamps share; `angle` is which way its arm reaches (0: east). */
function lamp(g: Draft, x: number, z: number, angle = 0) {
  const ax = Math.round(Math.cos(angle)), az = Math.round(-Math.sin(angle))
  g.cylinder(0.09, 5.2, x, 2.6, z, 'roof'); g.beam([x, 5.1, z], [x + ax * 1.2, 5.25, z + az * 1.2], 0.07, 'roof')
  g.box(az ? 0.3 : 0.6, 0.14, az ? 0.6 : 0.3, x + ax * 1.3, 5.2, z + az * 1.3, 'paper')
  draw(HEAD, BULB, CANAL.x + x + ax * 1.3, 5.1, CANAL.z + z + az * 1.3, 0, angle)
  for (const [radius, lift] of [[6.5, 0.03], [3.4, 0.04]] as const) draw(new THREE.CircleGeometry(radius, 40), POOL, CANAL.x + x + ax * 1.3, lift, CANAL.z + z + az * 1.3, -Math.PI / 2)
}

/** Something left at the kerb. Each has its own name, so each gets its own paint. */
function car(root: THREE.Group, name: string, x: number, z: number, angle: number, van = false) {
  const g = part(name, x, z, angle)
  const length = van ? 5.2 : 4.3, height = van ? 1.5 : 0.72
  g.box(length, height, 1.85, 0, 0.32 + height / 2, 0, 'paper')
  if (!van) g.box(2.2, 0.62, 1.66, -0.25, 1.35, 0, 'glass')
  else g.line([[1.4, 0.5, 0.94], [1.4, 1.75, 0.94]], 'detail')
  for (const wx of [-length / 2 + 0.85, length / 2 - 0.85]) for (const side of [-1, 1]) {
    g.ring(0.33, 0.33, wx, side * 0.94, 'detail', 20)
    g.box(0.6, 0.5, 0.2, wx, 0.3, side * 0.84, 'roof', false)
  }
  root.add(g.finish())
}

export function createCanalSide() {
  const root = new THREE.Group()
  root.name = 'Canal Side'
  const L = CANAL.length
  const add = (draft: Draft) => root.add(draft.finish())

  // The High Road's two sides. North: one unbroken run each side of the railway. South: broken by two alleys
  // down to the towpath, by the viaduct's arch, and at the far end by the road to the bridge.
  const rooms = new Interiors('Canal Side · shops inside', CANAL.x, CANAL.z)
  SHOP_ROOMS.length = 0
  terrace(root, 'terrace north a', 0, 56, -8, 1, ['LUCKY FRY', 'PHONE FIX', '', 'FRESH TRIM BARBERS', 'CORNER OFF LICENCE', 'LAUNDERETTE', ''], rooms)
  terrace(root, 'terrace north b', 56, 114, -8, 1, ['MINICABS', '', 'THE CAFF', 'POUND PLENTY', 'NAILS', '', 'HIGH ROAD PHARMACY'], rooms)
  terrace(root, 'terrace north c', 128, 182, -8, 1, ['', 'PIZZA & GRILL', 'KEYS CUT', 'BOOKIES', '', 'FRUIT & VEG'], rooms)
  terrace(root, 'terrace north d', 182, 238, -8, 1, ['TYRES', '', 'CARPETS', 'SNOOKER HALL', 'SECOND HAND', 'THE LOCK KEEPER', ''], rooms)
  terrace(root, 'terrace south a', 0, 50, 8, -1, ['', 'CHICKEN & CHIPS', 'VAPES', 'CASH FOR GOLD', '', 'TATTOO'])
  terrace(root, 'terrace south b', 56, 114, 8, -1, ['RECORDS', 'CAFE NIGHTS', '', 'MOBILE UNLOCK', 'BARBERS', '', 'FLOWERS'])
  terrace(root, 'terrace south c', 128, 190, 8, -1, ['', 'GYM', 'TAKEAWAY', 'PRINT SHOP', '', 'HARDWARE', 'OFF LICENCE'])
  terrace(root, 'terrace south d', 196, 226, 8, -1, ['MOPED REPAIRS', '', 'THE ANCHOR'])
  root.add(rooms.finish())
  // The far end: a blank end wall all the way down to the wharf, so the world stops there.
  const end = part('terrace east end', L + 1, (CANAL.north + CANAL.south) / 2)
  end.box(2, 9.5, CANAL.south - CANAL.north + 2, 0, 4.75, 0)
  add(end)

  // The road: kerbs, a broken centre line, two crossings, and the stop line under the bridge.
  const roads = part('roads', 0, 0)
  for (const side of [-1, 1]) roads.line([[0, 0.02, side * CANAL.road], [side < 0 ? L : 226, 0.02, side * CANAL.road]], 'detail')
  for (let x = 3; x < L - 3; x += 6) roads.line([[x, 0.02, 0], [x + 2.6, 0.02, 0]], 'mesh')
  for (const at of [34, 150]) for (let i = -3; i <= 3; i++) roads.line([[at - 1.2, 0.02, i * 1.2], [at + 1.2, 0.02, i * 1.2]], 'mesh')
  // Bridge Road, south from the far end over the canal, and Wharf Road back along the south bank.
  roads.line([[226, 0.02, CANAL.road], [226, 0.02, 30]], 'detail')
  for (let z = 10; z < 34; z += 6) roads.line([[231, 0.02, z], [231, 0.02, z + 2.6]], 'mesh')
  roads.line([[140, 0.02, 30], [226, 0.02, 30]], 'detail'); roads.line([[140, 0.02, 37], [236, 0.02, 37]], 'detail')
  add(roads)

  // The railway: a viaduct across everything, the road under one flat span and the towpath under an arch.
  const rail = part('viaduct', 121, 0)
  rail.box(14, 0.9, CANAL.south - CANAL.north, 0, 7.45, (CANAL.north + CANAL.south) / 2, 'concrete')
  for (const side of [-1, 1]) rail.box(0.3, 1, CANAL.south - CANAL.north, side * 6.85, 8.4, (CANAL.north + CANAL.south) / 2, 'concrete')
  rail.box(14, 7, 0.9, 0, 3.5, CANAL.north + 0.45)
  for (const side of [-1, 1]) {
    rail.box(0.9, 7, 2, side * 6.55, 3.5, -9); rail.box(0.9, 7, 2, side * 6.55, 3.5, 9); rail.box(0.9, 7, 1.2, side * 6.55, 3.5, 17.4)
    rail.box(0.9, 7, CANAL.south - 26, side * 6.55, 3.5, (26 + CANAL.south) / 2)
    // The girder's face over the road, and the arch over the towpath.
    rail.line([[side * 7.02, 6.2, -8], [side * 7.02, 6.2, 8]], 'detail'); rail.line([[side * 7.02, 7, -8], [side * 7.02, 7, 8]], 'detail')
    for (let z = -7; z <= 7; z += 2) rail.line([[side * 7.02, 6.2, z], [side * 7.02, 7, z + 1]], 'mesh')
    rail.line([[side * 7.02, 0, 10], [side * 7.02, 4.6, 10.6], [side * 7.02, 5.6, 13.4], [side * 7.02, 4.6, 16.2], [side * 7.02, 0, 16.8]], 'detail')
  }
  add(rail)
  const railSign = wallText('LOW BRIDGE', [CANAL.x + 113.9, 6.6, CANAL.z], 0.5, -Math.PI / 2); railSign.userData.noCollision = true; root.add(railSign)

  // The canal: dark water between two brick walls a jump will not clear, and the buildings of the far bank.
  const water = unsolid(new THREE.Mesh(new THREE.PlaneGeometry(226, 7.2), WATER), 'canal water')
  water.rotation.x = -Math.PI / 2; water.position.set(CANAL.x + 113, 0.03, CANAL.z + 22)
  root.add(water)
  for (let i = 0; i < 26; i++) draw(new THREE.PlaneGeometry(2.2 + (i * 7) % 4, 0.12), GLINT, CANAL.x + 6 + i * 8.5 + (i * 13) % 5, 0.04, CANAL.z + 19.4 + (i * 5) % 6, -Math.PI / 2)
  // A stone edge with railings on it: you can see the water through them, and nothing gets over them (a thin
  // unseen panel stands where they do, taller than a jump).
  const quay = part('canal wall', 113, 22)
  quay.box(226, 0.3, 0.5, 0, 0.15, -3.8); quay.box(226, 0.3, 0.5, 0, 0.15, 3.8); quay.box(0.5, 0.3, 8, 113.2, 0.15, 0)
  add(quay)
  const rails = part('canal railings', 113, 22)
  for (const z of [-3.8, 3.8]) {
    for (const y of [0.8, 1.3]) rails.line([[-113, y, z], [113, y, z]], 'detail')
    for (let x = -113; x <= 113; x += 2.26) rails.line([[x, 0.3, z], [x, 1.3, z]], 'mesh')
  }
  for (const y of [0.8, 1.3]) rails.line([[113.2, y, -3.8], [113.2, y, 3.8]], 'detail')
  for (let z = -3.8; z <= 3.8; z += 1.9) rails.line([[113.2, 0.3, z], [113.2, 1.3, z]], 'mesh')
  const fence = rails.finish()
  // In the railings' own metres, like the lines above.
  fence.userData.collisionPanels = [
    { a: [-113, -3.8], b: [113.2, -3.8], height: 1.45, blocksSight: false, blocksShots: false },
    { a: [-113, 3.8], b: [113.2, 3.8], height: 1.45, blocksSight: false, blocksShots: false },
    { a: [113.2, -3.8], b: [113.2, 3.8], height: 1.45, blocksSight: false, blocksShots: false },
  ]
  root.add(fence)
  const far = part('terrace far bank', 57.2, 27.2)
  far.box(114.4, 9.5, 2, 0, 4.75, 0); windows(far, -57.2, 57.2, -1, -1, 3, 2.4)
  add(far)
  litWindows(root, 57.2, 27.2, -57.2, 57.2, -1, -1, 3, 2.4)

  // The wharf, on the south bank east of the railway: a wall round it, the warehouse, and what is stacked in the yard.
  const wall = part('wharf wall', 182.5, CANAL.south)
  wall.box(109, 3.6, 0.5, 0, 1.8, 0)
  add(wall)
  const shed = part('warehouse', 160, 50)
  shed.box(34, 6.5, 0.4, 0, 3.25, 8); shed.box(0.4, 6.5, 16, -17, 3.25, 0); shed.box(0.4, 6.5, 16, 17, 3.25, 0)
  shed.box(35, 0.3, 17, 0, 6.65, 0, 'roof')
  shed.box(34, 1, 0.4, 0, 6, -8)
  for (const x of [-8.5, 0, 8.5]) shed.beam([x, 0, -8], [x, 5.5, -8], 0.3)
  // The counting office in its back corner: two thin walls, a doorway, and a window to watch the floor through.
  shed.box(7, 3, 0.25, -13.4, 1.5, 1.6); shed.box(0.25, 3, 2.2, -10, 1.5, 6.8); shed.box(0.25, 3, 1.6, -10, 1.5, 2.5); shed.box(0.25, 0.8, 2.6, -10, 2.6, 4.6)
  shed.box(7.2, 0.15, 6.4, -13.4, 3.08, 4.8, 'roof')
  shed.line([[-15.6, 1.1, 1.46], [-15.6, 2.2, 1.46], [-11.8, 2.2, 1.46], [-11.8, 1.1, 1.46]], 'detail', true)
  add(shed)
  const office = part('warehouse desk', 146.4, 55.6)
  office.box(2.6, 0.85, 1.1, 0, 0.425, 0, 'paper'); office.box(0.6, 0.6, 0.6, 2.2, 0.3, 0.4, 'paper')
  add(office)
  const tables = part('warehouse counting table', 162, 54)
  tables.box(9, 0.9, 1.4, 0, 0.45, 0, 'paper'); tables.box(1.6, 1.3, 1.6, 9, 0.65, 0.4, 'paper'); tables.box(1.4, 1, 1.4, 10.4, 0.5, -0.8, 'paper'); tables.box(1.8, 1.6, 1.2, -9.5, 0.8, 1.2, 'paper')
  add(tables)
  const shedSign = wallText('NINE WHARF STORAGE', [CANAL.x + 160, 6, CANAL.z + 41.75], 0.6, Math.PI); shedSign.userData.noCollision = true; root.add(shedSign)
  for (const [name, x, z, angle] of [['container a', 190, 44, 0.04], ['container b', 204, 53, 1.5], ['container c', 216, 45, -0.1], ['container d', 136, 34, 1.57], ['container e', 198, 58.4, 0]] as const) {
    const box = part(name, x, z, angle)
    box.box(6.1, 2.6, 2.44, 0, 1.3, 0, 'paper')
    for (let i = -2.8; i <= 2.8; i += 0.4) box.line([[i, 0.15, 1.23], [i, 2.45, 1.23]], 'mesh')
    add(box)
  }
  // Small things of a kind share one drawing each (crates, bins, bollards, benches, lamps): far fewer pieces to draw.
  const crates = part('crate', 0, 0)
  for (const [x, z, w, h] of [[150, 44, 1.4, 1.2], [151.6, 44.6, 1.1, 0.8], [172, 45, 1.3, 1.1], [181, 52, 1.5, 1.3], [182.4, 53.2, 1.1, 0.9], [210, 38, 1.3, 1], [222, 57, 1.4, 1.2]] as const) {
    crates.box(w, h, w, x, h / 2, z, 'roof'); crates.line([[x - w / 2, h + 0.01, z - w / 2], [x + w / 2, h + 0.01, z + w / 2]], 'mesh')
  }
  add(crates)

  // What stands in the street: a bus at its stop, cars at the kerb, a shelter, bins, bollards at the alleys.
  const bus = part('double decker', 84, -3.4)
  bus.box(10.6, 4.1, 2.5, 0, 2.45, 0, 'paper'); bus.box(10.7, 0.1, 2.56, 0, 4.55, 0, 'roof')
  for (const y of [1.9, 3.7]) for (let x = -4.4; x <= 4.4; x += 1.48) for (const side of [-1, 1]) bus.line([[x - 0.6, y - 0.4, side * 1.27], [x + 0.6, y - 0.4, side * 1.27], [x + 0.6, y + 0.4, side * 1.27], [x - 0.6, y + 0.4, side * 1.27]], 'mesh', true)
  for (const wx of [-3.6, 3.6]) for (const side of [-1, 1]) bus.box(1, 0.9, 0.3, wx, 0.45, side * 1.1, 'roof', false)
  add(bus)
  const shelter = part('bus shelter', 72, -6.4)
  for (const x of [-2, 2]) shelter.beam([x, 0, 0], [x, 2.4, 0], 0.08)
  shelter.box(4.4, 0.08, 1.5, 0, 2.45, 0.4, 'roof'); shelter.box(4, 1.5, 0.06, 0, 1.3, -0.3, 'glass'); shelter.box(2.6, 0.08, 0.4, 0, 0.5, 0, 'paper')
  add(shelter)
  for (const [name, x, z, angle, van] of [['car a', 18, 3.9, 0, false], ['car b', 44, -3.9, 3.14, false], ['van a', 104, 3.8, 0.02, true], ['car c', 138, -3.9, 3.1, false], ['car d', 166, 3.9, 0, false],
    ['car e', 200, -3.9, 3.18, false], ['van b', 215, 3.8, 0, true], ['car f', 176, 33.4, 0.05, false], ['van c', 205, 33.6, 3.1, true]] as const) car(root, name, x, z, angle, van)
  const bins = part('bin', 0, 0)
  for (const [x, z] of [[10, -6.6], [60, 6.6], [96, -6.6], [134, 6.6], [158, -6.6], [220, -6.6], [40, 14], [200, 14]] as const) { bins.box(0.7, 1.1, 0.7, x, 0.55, z, 'roof'); bins.line([[x - 0.35, 1.12, z], [x + 0.35, 1.12, z]], 'detail') }
  add(bins)
  const posts = part('bollard', 0, 0)
  for (const x of [50.6, 55.4, 190.6, 195.4]) posts.cylinder(0.11, 1, x, 0.5, 8.6, 'concrete')
  add(posts)
  // Benches along the towpath, and a moored boat nobody can reach.
  const benches = part('bench', 0, 0)
  for (const x of [22, 78, 150, 212]) { benches.box(2, 0.1, 0.5, x, 0.48, 11.2, 'paper'); benches.box(2, 0.5, 0.08, x, 0.75, 10.95, 'paper'); for (const side of [-0.9, 0.9]) benches.box(0.08, 0.48, 0.5, x + side, 0.24, 11.2, 'roof') }
  add(benches)
  const boat = part('narrowboat', 64, 23.4)
  boat.box(15, 0.7, 2.1, 0, 0.4, 0, 'paper'); boat.box(11, 0.9, 1.7, -0.5, 1.2, 0, 'roof')
  for (let x = -5; x <= 4; x += 1.8) boat.ring(0.22, 1.25, x, 0.86, 'detail', 14)
  add(boat)

  // Lamps down both sides of the High Road, along the towpath and round the yard.
  const lamps = part('street lamp', 0, 0)
  const clear = (x: number) => x < L - 4 && (x < 111 || x > 131)
  for (let x = 10; x < L; x += 36) { if (clear(x)) lamp(lamps, x, -6.3, -Math.PI / 2); if (clear(x + 18)) lamp(lamps, x + 18, 6.3, Math.PI / 2) }
  for (const x of [30, 92, 142, 206]) lamp(lamps, x, 16.6, Math.PI / 2)
  for (const [x, z, angle] of [[146, 38, 0], [188, 38, Math.PI], [220, 50, Math.PI], [232, 30, Math.PI / 2]] as const) lamp(lamps, x, z, angle)
  add(lamps)
  finishDrawn(root)
  return root
}
