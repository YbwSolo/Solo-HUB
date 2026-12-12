import * as THREE from 'three'
import { WorldBuilder } from '../world/builder'
import type { Materials } from './materials'
import { Decor } from '../world/endless/decor'

/**
 * The city around the run: towers either side, near ones you look down past and far ones standing out of the
 * haze, brutalist blocks with setbacks, antennas with red lights, a few cranes. Laid out over a tile 1600 m
 * long and drawn twice, end to end, moved along as you go, so the city never runs out. Nothing here is solid:
 * it is never within reach of the run.
 */
const TILE = 1600

function random(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) }

function buildTile(materials: Materials) {
  const b = new WorldBuilder(Infinity), decor = new Decor(), r = random(77)
  const tower = (x: number, z: number, w: number, d: number, top: number) => {
    const mat = r() < 0.55 ? 'facade' : 'facadeDark'
    b.span(x - w / 2, x + w / 2, -75, top, z - d / 2, z + d / 2, { mat })
    b.span(x - w / 2 - 0.4, x + w / 2 + 0.4, top, top + 1.2, z - d / 2 - 0.4, z + d / 2 + 0.4, { mat: 'parapet' })
    // A setback: a smaller block on top.
    if (r() < 0.45 && w > 16) {
      const w2 = w * (0.45 + r() * 0.3), d2 = d * (0.45 + r() * 0.3), h2 = 8 + r() * 30
      b.span(x - w2 / 2, x + w2 / 2, top, top + h2, z - d2 / 2, z + d2 / 2, { mat })
      top += h2
    }
    if (r() < 0.5) { const h = 8 + r() * 16; decor.post('steel', x + (r() - 0.5) * w * 0.5, top, top + h, z + (r() - 0.5) * d * 0.5, 0.25); decor.blob('lightRed', x, top + h, z, 0.8, 0.8, 0.8) }
  }
  for (const side of [-1, 1]) {
    // Near blocks: the roofs you run past, below and beside the way.
    for (let z = 0; z > -TILE; z -= 30 + r() * 40) {
      const x = side * (26 + r() * 40), w = 14 + r() * 18, d = 14 + r() * 22
      tower(x, z, w, d, -30 + r() * 42)
    }
    // Far towers, out to the horizon.
    for (let i = 0; i < 70; i++) {
      const x = side * (90 + r() * r() * 900), z = -r() * TILE, w = 20 + r() * 40
      tower(x, z, w, w * (0.6 + r() * 0.8), -10 + r() * r() * 240)
    }
    // A few cranes over the far blocks.
    for (let i = 0; i < 3; i++) {
      const x = side * (120 + r() * 300), z = -r() * TILE, h = 60 + r() * 90, jib = 40 + r() * 20, turn = r() * Math.PI
      decor.box('crane', x, h / 2 - 75 + 40, z, 2.4, h + 80, 2.4)
      const dx = Math.cos(turn), dz = Math.sin(turn)
      decor.rod('crane', new THREE.Vector3(x - dx * 12, h - 35, z - dz * 12), new THREE.Vector3(x + dx * jib, h - 35, z + dz * jib), 0.9)
      decor.blob('lightRed', x, h - 29, z, 1, 1, 1)
    }
  }
  const geometry = b.finish()
  const keys = geometry.userData.materials as string[]
  const group = new THREE.Group()
  group.add(new THREE.Mesh(geometry, keys.map(k => materials.get(k)!)))
  for (const [key, g] of decor.finish()) group.add(new THREE.Mesh(g, materials.get(key)))
  return group
}

export class Skyline {
  private tiles: THREE.Group[]
  constructor(scene: THREE.Scene, materials: Materials) {
    const tile = buildTile(materials)
    this.tiles = [tile, tile.clone()]
    for (const t of this.tiles) { t.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix() }); scene.add(t) }
  }
  follow(z: number) {
    const k = Math.floor(-z / TILE)
    this.tiles[0].position.z = -k * TILE + 200
    this.tiles[1].position.z = -(k + 1) * TILE + 200
    for (const t of this.tiles) t.updateMatrix()
  }
}
