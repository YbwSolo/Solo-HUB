import * as THREE from 'three'

/**
 * The minimap: the place seen from above, turned so that the way you face is up. Every surface you can stand on is
 * drawn once into a picture of the whole place (lighter the higher it is); each frame a round window of it is
 * shown about the runner, with the line of the course, the diamonds still to collect, the checkpoints and the rift.
 */
const PX = 2.2 // pixels a metre in the place's picture
const SIZE = 190, VIEW = 62 // the window: pixels across, metres across

export type MapMarks = { route: THREE.Vector3[]; checkpoints: THREE.Vector3[]; rift: THREE.Vector3; colour: string }

export class Minimap {
  readonly canvas = document.createElement('canvas')
  private g = this.canvas.getContext('2d')!
  private place: HTMLCanvasElement | null = null
  private origin = new THREE.Vector2()
  private marks: MapMarks | null = null
  private kept = new WeakMap<THREE.BufferGeometry, { picture: HTMLCanvasElement; origin: THREE.Vector2 }>()

  constructor(parent: HTMLElement) {
    this.canvas.id = 'minimap'
    this.canvas.width = this.canvas.height = SIZE * 2
    parent.append(this.canvas)
  }

  /** Draw the picture of a place from its collision geometry. */
  setPlace(geometry: THREE.BufferGeometry, marks: MapMarks) {
    this.marks = marks
    // Drawn once for each place and kept: coming through a rift must not stop to draw a map.
    const had = this.kept.get(geometry)
    if (had) { this.place = had.picture; this.origin.copy(had.origin); return }
    const pos = geometry.getAttribute('position'), nor = geometry.getAttribute('normal'), index = geometry.getIndex()!
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of marks.route) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y) }
    x0 -= 60; x1 += 60; z0 -= 60; z1 += 60
    this.origin.set(x0, z0)
    const c = document.createElement('canvas')
    c.width = Math.ceil((x1 - x0) * PX); c.height = Math.ceil((z1 - z0) * PX)
    const g = c.getContext('2d')!
    // Triangles facing up, lowest first so higher roofs draw over lower ones.
    const tris: { y: number; a: number; b: number; c: number }[] = []
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), d = index.getX(i + 2)
      if (nor.getY(a) < 0.5) continue
      const y = pos.getY(a)
      if (y < y0 - 12 || y > y1 + 30) continue
      tris.push({ y, a, b, c: d })
    }
    tris.sort((p, q) => p.y - q.y)
    for (const t of tris) {
      const k = THREE.MathUtils.clamp((t.y - y0 + 8) / (y1 - y0 + 16), 0, 1), l = Math.round(70 + k * 120)
      g.fillStyle = `rgb(${l},${l + 6},${l + 12})`
      g.beginPath()
      g.moveTo((pos.getX(t.a) - x0) * PX, (pos.getZ(t.a) - z0) * PX)
      g.lineTo((pos.getX(t.b) - x0) * PX, (pos.getZ(t.b) - z0) * PX)
      g.lineTo((pos.getX(t.c) - x0) * PX, (pos.getZ(t.c) - z0) * PX)
      g.fill()
    }
    // The line of the course.
    g.strokeStyle = marks.colour; g.globalAlpha = 0.55; g.lineWidth = 2.2; g.setLineDash([7, 6]); g.lineJoin = 'round'
    g.beginPath()
    marks.route.forEach((p, i) => { const x = (p.x - x0) * PX, z = (p.z - z0) * PX; if (i) g.lineTo(x, z); else g.moveTo(x, z) })
    g.stroke()
    g.globalAlpha = 1; g.setLineDash([])
    this.place = c
    this.kept.set(geometry, { picture: c, origin: this.origin.clone() })
  }

  draw(feet: THREE.Vector3, yaw: number, gems: { x: number; z: number; rare: boolean; bonus?: boolean }[], next: THREE.Vector3 | null, guards: { x: number; z: number }[] = [], ghost: { x: number; z: number } | null = null, others: { x: number; z: number; colour: string }[] = []) {
    const g = this.g, S = SIZE * 2, half = S / 2, scale = S / VIEW / PX
    g.clearRect(0, 0, S, S)
    if (!this.place || !this.marks) return
    g.save()
    g.beginPath(); g.arc(half, half, half - 4, 0, Math.PI * 2); g.clip()
    g.fillStyle = 'rgba(8,10,14,0.72)'; g.fillRect(0, 0, S, S)
    g.translate(half, half); g.rotate(yaw); g.scale(scale, scale)
    const px = (feet.x - this.origin.x) * PX, pz = (feet.z - this.origin.y) * PX
    g.translate(-px, -pz)
    g.drawImage(this.place, 0, 0)
    const at = (v: { x: number; z: number }) => [(v.x - this.origin.x) * PX, (v.z - this.origin.y) * PX] as const
    for (const d of gems) { const [x, z] = at(d); g.fillStyle = d.bonus ? '#ffd24a' : d.rare ? '#ff8fc0' : '#9fe8ff'; g.beginPath(); g.arc(x, z, d.bonus ? 3.6 : 2.6, 0, 7); g.fill() }
    for (const d of guards) { const [x, z] = at(d); g.fillStyle = '#ff5a2a'; g.beginPath(); g.moveTo(x, z - 5); g.lineTo(x + 4.5, z + 4); g.lineTo(x - 4.5, z + 4); g.closePath(); g.fill() }
    for (const c of this.marks.checkpoints) { const [x, z] = at(c); g.strokeStyle = '#ffe2a8'; g.lineWidth = 1.6; g.strokeRect(x - 3.5, z - 3.5, 7, 7) }
    if (ghost) { const [x, z] = at(ghost); g.fillStyle = 'rgba(143,230,255,0.9)'; g.strokeStyle = 'rgba(143,230,255,0.35)'; g.lineWidth = 3; g.beginPath(); g.arc(x, z, 4, 0, 7); g.fill(); g.beginPath(); g.arc(x, z, 8, 0, 7); g.stroke() }
    for (const o of others) { const [x, z] = at(o); g.fillStyle = o.colour; g.beginPath(); g.arc(x, z, 4.5, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1.5; g.stroke() }
    const [rx, rz] = at(this.marks.rift)
    g.strokeStyle = this.marks.colour; g.lineWidth = 3; g.beginPath(); g.arc(rx, rz, 9, 0, 7); g.stroke()
    g.restore()
    // The runner: an arrow, always pointing up.
    g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2
    g.beginPath(); g.moveTo(half, half - 13); g.lineTo(half + 9, half + 10); g.lineTo(half, half + 4); g.lineTo(half - 9, half + 10); g.closePath(); g.stroke(); g.fill()
    // The way to the next thing (a checkpoint, or the rift) when it is off the map: a mark on the rim.
    if (next) {
      const dx = next.x - feet.x, dz = next.z - feet.z, dist = Math.hypot(dx, dz)
      if (dist > VIEW / 2 - 3) {
        const a = Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -(dx * Math.sin(yaw) + dz * Math.cos(yaw)))
        const r = half - 10, x = half + Math.sin(a) * r, y = half - Math.cos(a) * r
        g.fillStyle = this.marks.colour; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill()
        g.fillStyle = '#fff'; g.font = '600 17px system-ui'; g.textAlign = 'center'
        g.fillText(`${Math.round(dist)} m`, half, S - 16)
      }
    }
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3; g.beginPath(); g.arc(half, half, half - 4, 0, Math.PI * 2); g.stroke()
  }
}
