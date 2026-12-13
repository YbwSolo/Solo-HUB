import * as THREE from 'three'
import { SURFACES, type Surface } from './collision'

/**
 * Builds world geometry from boxes and ramps into one indexed mesh: the same triangles are drawn and collided
 * with, so what you see is exactly what you run on. Each vertex carries its surface (for sound) and a colour
 * (the greybox's colour code: what a piece is for).
 */
/** `mat`: which material draws it (see look/materials.ts); the colour tints it. */
/** `coarse`: whole faces, not tiles (for what nobody touches: a tower's lower floors). */
export type Piece = { surface?: Surface; color?: THREE.ColorRepresentation; mat?: string; coarse?: boolean }

const TILE = 2

export class WorldBuilder {
  /** `tile`: the largest face piece. Small for anything collided with; the far city, drawn only, passes Infinity. */
  constructor(private readonly tileSize = TILE) {}
  /** Everything added from now on is moved by this (a course turning a corner): null is no move. */
  frame: THREE.Matrix4 | null = null
  private frameNormal = new THREE.Matrix3()
  setFrame(m: THREE.Matrix4 | null) { this.frame = m; if (m) this.frameNormal.getNormalMatrix(m) }
  private positions: number[] = []
  private normals: number[] = []
  private uvs: number[] = []
  private colors: number[] = []
  private surfaces: number[] = []
  private indices: number[] = []
  /** Each triangle pair's material, in order. */
  private quadMats: string[] = []
  private color = new THREE.Color()

  /**
   * A face, cut into tiles no bigger than `TILE` a side: long thin triangles make the collision maths imprecise
   * (a body running the length of one drifts sideways), and small ones keep the BVH tight.
   */
  private quad(corners: THREE.Vector3[], normal: THREE.Vector3, piece: Piece) {
    const [a, b, c, d] = corners
    const size = piece.coarse ? Infinity : this.tileSize
    const nu = Math.max(1, Math.ceil(a.distanceTo(b) / size)), nv = Math.max(1, Math.ceil(a.distanceTo(d) / size))
    if (nu === 1 && nv === 1) { this.tile(corners, normal, piece); return }
    const at = (u: number, v: number) => {
      const top = a.clone().lerp(b, u), bottom = d.clone().lerp(c, u)
      return top.lerp(bottom, v)
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++)
      this.tile([at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)], normal, piece)
  }

  private tile(corners: THREE.Vector3[], normal: THREE.Vector3, piece: Piece) {
    const base = this.positions.length / 3
    const surface = SURFACES.indexOf(piece.surface ?? 'concrete')
    this.color.set(piece.color ?? 0x9a9ca3)
    // World-space UVs from the face's own axes, so a 1 m grid lines up everywhere.
    const ax = Math.abs(normal.x), ay = Math.abs(normal.y)
    const n = this.frame ? normal.clone().applyMatrix3(this.frameNormal).normalize() : normal
    for (const c of corners) {
      const w = this.frame ? c.clone().applyMatrix4(this.frame) : c
      this.positions.push(w.x, w.y, w.z); this.normals.push(n.x, n.y, n.z)
      // Texture coordinates from the piece's own axes, so turned pieces keep their tiling.
      if (ay > 0.7) this.uvs.push(c.x, c.z); else if (ax > 0.7) this.uvs.push(c.z, c.y); else this.uvs.push(c.x, c.y)
      this.colors.push(this.color.r, this.color.g, this.color.b); this.surfaces.push(surface)
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    this.quadMats.push(piece.mat ?? 'grey')
  }

  /** A box by its centre and size, turned `turn` radians about the vertical. */
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, piece: Piece = {}, turn = 0) {
    const m = new THREE.Matrix4().makeRotationY(turn).setPosition(cx, cy, cz)
    const corner = (x: number, y: number, z: number) => new THREE.Vector3(x * w / 2, y * h / 2, z * d / 2).applyMatrix4(m)
    const n = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(new THREE.Matrix4().makeRotationY(turn))
    // Each face's corners counter-clockwise as seen from outside.
    this.quad([corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1)], n(0, 1, 0), piece)
    this.quad([corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)], n(0, -1, 0), piece)
    this.quad([corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)], n(0, 0, 1), piece)
    this.quad([corner(1, -1, -1), corner(-1, -1, -1), corner(-1, 1, -1), corner(1, 1, -1)], n(0, 0, -1), piece)
    this.quad([corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1)], n(1, 0, 0), piece)
    this.quad([corner(-1, -1, -1), corner(-1, -1, 1), corner(-1, 1, 1), corner(-1, 1, -1)], n(-1, 0, 0), piece)
  }

  /** A box by its corner ranges (axis-aligned): the easiest way to lay out a course. */
  span(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, piece: Piece = {}) {
    this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), piece)
  }

  /**
   * A ramp: a wedge `w` wide from (`x`, `y0`, `z0`) to (`x`, `y1`, `z1`) along z, solid underneath down to `floor`.
   * Its top is the slope; its sides and ends close it.
   */
  /** True when nothing has been added yet. */
  get empty() { return this.indices.length === 0 }

  ramp(x: number, w: number, z0: number, y0: number, z1: number, y1: number, floor: number, piece: Piece = {}) {
    const a = x - w / 2, b = x + w / 2
    const top0 = new THREE.Vector3(a, y0, z0), top1 = new THREE.Vector3(b, y0, z0), top2 = new THREE.Vector3(b, y1, z1), top3 = new THREE.Vector3(a, y1, z1)
    const slope = new THREE.Vector3().subVectors(top3, top0), across = new THREE.Vector3(1, 0, 0)
    const up = new THREE.Vector3().crossVectors(slope, across).normalize()
    if (up.y < 0) up.negate()
    const order = up.clone().cross(new THREE.Vector3(0, 0, Math.sign(z1 - z0))).x
    this.quad(order > 0 ? [top0, top1, top2, top3] : [top3, top2, top1, top0], up, piece)
    // Ends and sides, down to the floor.
    const f = (p: THREE.Vector3) => p.clone().setY(floor)
    const dz = Math.sign(z0 - z1)
    this.quad(dz > 0 ? [f(top0), f(top1), top1, top0] : [f(top1), f(top0), top0, top1], new THREE.Vector3(0, 0, dz), piece)
    this.quad(dz > 0 ? [f(top2), f(top3), top3, top2] : [f(top3), f(top2), top2, top3], new THREE.Vector3(0, 0, -dz), piece)
    this.quad(dz > 0 ? [f(top1), f(top2), top2, top1] : [f(top2), f(top1), top1, top2], new THREE.Vector3(1, 0, 0), piece)
    this.quad(dz > 0 ? [f(top3), f(top0), top0, top3] : [f(top0), f(top3), top3, top0], new THREE.Vector3(-1, 0, 0), piece)
  }

  /** Any flat four-cornered face, facing `outward` (the corners are put in the right order). */
  face(corners: THREE.Vector3[], outward: THREE.Vector3, piece: Piece = {}) {
    const [a, b, , d] = corners
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a))
    if (n.lengthSq() < 1e-9) return
    if (n.dot(outward) < 0) { corners = [...corners].reverse(); n.negate() }
    this.quad(corners, n.normalize(), piece)
  }

  /**
   * A surf ramp: a long wedge whose steep face (`angle` from flat, steep enough to ride, not stand on) faces
   * `side` (+1: towards +x). Its ridge runs at x `ridge` from z0 (height `top0`) to z1 (height `top1`); the face
   * drops `drop` metres from the ridge to its foot.
   */
  surfRamp(ridge: number, side: number, z0: number, z1: number, top0: number, top1: number, drop: number, angle = 1.05, piece: Piece = {}) {
    const w = drop / Math.tan(angle), foot = ridge + side * w
    const r0 = new THREE.Vector3(ridge, top0, z0), r1 = new THREE.Vector3(ridge, top1, z1)
    const f0 = new THREE.Vector3(foot, top0 - drop, z0), f1 = new THREE.Vector3(foot, top1 - drop, z1)
    const b0 = new THREE.Vector3(ridge, top0 - drop, z0), b1 = new THREE.Vector3(ridge, top1 - drop, z1)
    this.face([r0, r1, f1, f0], new THREE.Vector3(side * Math.sin(angle), Math.cos(angle), 0), piece)
    this.face([r0, b0, b1, r1], new THREE.Vector3(-side, 0, 0), piece)
    this.face([b0, f0, f1, b1], new THREE.Vector3(0, -1, 0), piece)
    const dz = Math.sign(z0 - z1)
    // A lip along the ridge, a body high: steer into the ramp as hard as you like, you never go over the top.
    const lip = 1.7, l0 = r0.clone().setY(top0 + lip), l1 = r1.clone().setY(top1 + lip)
    this.face([r0, r1, l1, l0], new THREE.Vector3(side, 0, 0), piece)
    this.face([l0, l1, l1.clone().setX(ridge - side * 0.25), l0.clone().setX(ridge - side * 0.25)], new THREE.Vector3(0, 1, 0), piece)
    this.face([r0, f0, b0, b0.clone()], new THREE.Vector3(0, 0, dz), piece)
    this.face([r1, b1, f1, f1.clone()], new THREE.Vector3(0, 0, -dz), piece)
  }

  finish() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('surface', new THREE.Float32BufferAttribute(this.surfaces, 1))
    // Triangles grouped by material, so a whole section draws in one call per material.
    const keys = [...new Set(this.quadMats)], sorted: number[] = []
    keys.forEach((key, m) => {
      const start = sorted.length
      this.quadMats.forEach((k, q) => { if (k === key) sorted.push(...this.indices.slice(q * 6, q * 6 + 6)) })
      geometry.addGroup(start, sorted.length - start, m)
    })
    geometry.setIndex(sorted)
    geometry.userData.materials = keys
    geometry.computeBoundingBox(); geometry.computeBoundingSphere()
    return geometry
  }
}
