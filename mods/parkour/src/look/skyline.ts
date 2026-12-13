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
  const facades = ['facadeRibbon', 'facadeWaffle', 'facadeSlits', 'facadeRibbon', 'facadeDarkBrut']
  const pick = () => facades[Math.floor(r() * facades.length)]
  const block = (x: number, z: number, w: number, d: number, y0: number, y1: number, mat: string) => {
    b.span(x - w / 2, x + w / 2, y0, y1, z - d / 2, z + d / 2, { mat })
    b.span(x - w / 2 - 0.6, x + w / 2 + 0.6, y1, y1 + 1.4, z - d / 2 - 0.6, z + d / 2 + 0.6, { mat: 'parapetSand' })
  }
  // The kinds of building in this city, all raw concrete.
  const tower = (x: number, z: number, w: number, d: number, top: number) => {
    const mat = pick(), kind = r()
    if (kind < 0.3 && top > 20) {
      // A shaft with a wider head cantilevered over it.
      block(x, z, w * 0.6, d * 0.6, -75, top - 14, mat)
      block(x, z, w * 1.15, d * 1.15, top - 14, top, pick())
    } else if (kind < 0.55) {
      // Stepped back in tiers.
      const tiers = 3 + Math.floor(r() * 2)
      for (let t = 0; t < tiers; t++) {
        const k = 1 - t * 0.22, y0 = t === 0 ? -75 : -75 + (top + 75) * t / tiers
        block(x, z, w * k, d * k, y0, -75 + (top + 75) * (t + 1) / tiers, mat)
      }
    } else if (kind < 0.7) {
      // A long slab with fins the whole height.
      const long = w * 1.8, thin = Math.max(10, d * 0.5)
      block(x, z, thin, long, -75, top, mat)
      for (let k = -long / 2 + 1.5; k < long / 2; k += 3) for (const s of [-1, 1]) decor.span('wallSand', x + s * thin / 2, x + s * (thin / 2 + 0.9), -75, top, z + k, z + k + 0.5)
    } else if (kind < 0.8) {
      // A drum: a great concrete cylinder banded every few floors.
      const rad = Math.min(w, d) * 0.5
      decor.post('wallSand', x, -75, top, z, rad)
      for (let y = -60; y < top; y += 12) decor.post('parapetSand', x, y, y + 1.2, z, rad + 0.6)
    } else block(x, z, w, d, -75, top, mat)
    if (r() < 0.35) { const h = 6 + r() * 14; decor.post('steel', x + (r() - 0.5) * w * 0.4, top, top + h, z + (r() - 0.5) * d * 0.4, 0.22); decor.blob('lightRed', x, top + h, z, 0.7, 0.7, 0.7) }
  }
  for (const side of [-1, 1]) {
    // Near blocks: the roofs you run past, below and beside the way, now and then joined over it by a bridge.
    let last: [number, number, number] | null = null
    for (let z = 0; z > -TILE; z -= 26 + r() * 36) {
      const x = side * (28 + r() * 38), w = 14 + r() * 20, d = 14 + r() * 22, top = -34 + r() * 46
      tower(x, z, w, d, top)
      if (last && r() < 0.25) { const y = Math.min(top, last[2]) - 6; decor.span('wallSand', Math.min(x, last[0]), Math.max(x, last[0]), y - 3, y, z + 3, z - 3) }
      last = [x, z, top]
    }
    // Far towers, out to the horizon.
    for (let i = 0; i < 60; i++) {
      const x = side * (100 + r() * r() * 850), z = -r() * TILE, w = 24 + r() * 44
      tower(x, z, w, w * (0.6 + r() * 0.8), -5 + r() * r() * 230)
    }
    // Monoliths: vast plain slabs standing in the haze, far off.
    for (let i = 0; i < 4; i++) {
      const x = side * (450 + r() * 500), z = -r() * TILE, h = 220 + r() * 260
      b.span(x - 30 - r() * 40, x + 30 + r() * 40, -75, h, z - 12 - r() * 20, z + 12 + r() * 20, { mat: 'facadeSlits' })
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
