import * as THREE from 'three'
import { gltf, B } from '../engine/assets'
import { DESIGNS, INKS } from '../game/designs'

export type Shop = {
  root: THREE.Group
  // Where things are, in the game's coordinates.
  booth: { bed: THREE.Vector3; table: THREE.Vector3; artist: THREE.Vector3 }
  door: THREE.Vector3
  hall: THREE.Vector3
  lights: THREE.Light[]
  night(on: boolean): void
}

const ASSET = 'assets/shop.glb'

export async function loadShop(scene: THREE.Scene): Promise<Shop> {
  const g = await gltf(ASSET)
  const root = new THREE.Group(); root.name = 'shop'
  const src = g.scene.clone(true)
  // The file's own lights are too many for a game: keep none, light it here.
  const drop: THREE.Object3D[] = []
  src.traverse(o => {
    if ((o as THREE.Light).isLight) drop.push(o)
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.receiveShadow = true; m.castShadow = false
      for (const mat of [].concat(m.material as never) as THREE.MeshStandardMaterial[]) {
        if (!mat) continue
        const n = (mat.name || '').toLowerCase()
        if (mat.map) mat.map.anisotropy = 4
        // Leaves and decals: cut out rather than blended, so they sort right.
        if (mat.transparent && mat.map && !/glass|win/.test(n)) { mat.transparent = false; mat.alphaTest = 0.45 }
        if (/glass|win1/.test(n)) { mat.transparent = true; mat.opacity = 0.18; mat.roughness = 0.04; mat.metalness = 0.2; mat.depthWrite = false }
        if (/led|sign/.test(n) && mat.emissive) mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 2)
      }
    }
  })
  drop.forEach(o => o.parent?.remove(o))
  root.add(src)
  scene.add(root)

  // Warm lamps where the shop has them; a cool fill through the windows.
  const lights: THREE.Light[] = []
  const warm = 0xffc58a
  const lamp = (p: THREE.Vector3, i: number, d: number, col = warm, shadow = false) => {
    const l = new THREE.PointLight(col, i, d, 1.6); l.position.copy(p); l.castShadow = shadow
    if (shadow) { l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.radius = 4 }
    root.add(l); lights.push(l); return l
  }
  // main hall and booths (Blender coordinates from the shop file)
  lamp(B(6.6, -0.6, -2.0), 26, 9, warm, true)
  lamp(B(-2.5, -5.5, 0.5), 30, 14)
  lamp(B(-6.0, 2.0, 1.0), 22, 12)
  lamp(B(2.0, 5.5, -2.2), 14, 8)
  lamp(B(-2.0, 13.0, 0.5), 30, 14)
  lamp(B(5.0, 22.0, -2.0), 18, 10)
  lamp(B(-2.0, -6.5, -6.4), 10, 9)
  const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x2a1d14, 0.55); root.add(hemi); lights.push(hemi)
  const sun = new THREE.DirectionalLight(0x9fb8ff, 0.5); sun.position.set(30, 30, 10); root.add(sun); lights.push(sun)

  hangFlash(root, src)

  const shop: Shop = {
    root,
    booth: { bed: B(6.66, 0.41, -4.72), table: B(6.89, -3.3, -4.72), artist: B(5.6, -1.2, -4.8) },
    door: B(2.9, -7.2, -4.8),
    hall: B(-1.5, -3.0, -4.8),
    lights,
    night(on) { hemi.intensity = on ? 0.35 : 0.6; sun.intensity = on ? 0.12 : 0.6; sun.color.set(on ? 0x6f86c9 : 0xfff2dd) },
  }
  return shop
}

// Our own flash on the walls: framed sheets of the game's designs, hung where rays from the middle of the room
// meet a wall at eye height. Made once with the shop.
function flashSheet(seed: number) {
  const W = 360, H = 480, c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#efe5cf'; g.fillRect(0, 0, W, H)
  // aged paper: a few stains
  for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(150,110,60,${0.03 + (i % 3) * 0.02})`; g.beginPath(); g.arc((seed * 97 + i * 61) % W, (seed * 53 + i * 89) % H, 40 + i * 9, 0, 7); g.fill() }
  const pick = [0, 1, 2, 3].map(k => DESIGNS[(seed * 5 + k * 3) % DESIGNS.length])
  pick.forEach((d, k) => {
    g.save(); g.translate(20 + (k % 2) * 170, 30 + Math.floor(k / 2) * 220); g.scale(1.35, 1.35)
    for (const f of d.fills) { g.fillStyle = INKS[f.ink].hex; g.fill(new Path2D(f.d), 'evenodd') }
    g.lineWidth = 2.2; g.strokeStyle = '#141414'; g.lineJoin = 'round'; g.lineCap = 'round'; for (const p of d.lines) g.stroke(new Path2D(p))
    g.restore()
  })
  g.fillStyle = '#8a2a2a'; g.font = '600 20px Caveat, cursive'; g.fillText('flash · ask at the desk', 24, H - 16)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
function hangFlash(root: THREE.Group, shell: THREE.Object3D) {
  shell.updateMatrixWorld(true)
  const ray = new THREE.Raycaster(), frame = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.5 })
  const origins = [B(6.0, 1.5, -3.15), B(5.8, 6.0, -3.15), B(6.0, 11.0, -3.15)]
  let hung = 0
  const placed: THREE.Vector3[] = []
  for (const o of origins) for (let a = 0; a < 16 && hung < 6; a++) {
    const dir = new THREE.Vector3(Math.cos(a / 16 * Math.PI * 2), 0, Math.sin(a / 16 * Math.PI * 2))
    ray.set(o, dir); ray.far = 6
    const h = ray.intersectObject(shell, true)[0]
    if (!h || !h.face || h.distance < 1.2) continue
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld)
    if (Math.abs(n.y) > 0.2 || n.dot(dir) > -0.6) continue
    if (placed.some(p => p.distanceTo(h.point) < 1.4)) continue
    // a real wall, not a post: the same flat face half a metre either side, and above and below
    const along = new THREE.Vector3(-n.z, 0, n.x).normalize()
    const flat = [[0.45, 0], [-0.45, 0], [0, 0.4], [0, -0.4]].every(([u, v]) => {
      const p = h.point.clone().addScaledVector(along, u).add(new THREE.Vector3(0, v, 0)).addScaledVector(n, 0.3)
      ray.set(p, n.clone().negate()); ray.far = 0.6
      const q = ray.intersectObject(shell, true)[0]
      return !!q && Math.abs(q.distance - 0.3) < 0.04
    })
    ray.far = 6
    if (!flat) continue
    const sheet = new THREE.Group()
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.64, 0.025), frame)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.6), new THREE.MeshStandardMaterial({ map: flashSheet(hung + 1), roughness: 0.85, color: 0xd8d8d8 }))
    face.position.z = 0.0135; sheet.add(back, face)
    sheet.position.copy(h.point).addScaledVector(n, 0.02)
    sheet.lookAt(h.point.clone().addScaledVector(n, 1))
    sheet.rotateZ((hung % 3 - 1) * 0.012)
    root.add(sheet); placed.push(h.point.clone()); hung++
  }
}
