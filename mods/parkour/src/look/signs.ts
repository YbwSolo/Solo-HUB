/**
 * What is painted on the deck where each place starts: its number, huge, and its name, the way a runway or a
 * loading bay is marked. Worn, as paint on concrete is. Only looked at, never touched.
 */
import * as THREE from 'three'

/** Paint that shows on each place's own ground (dark on the pale ones). */
const PAINT: Record<string, number> = { whiteout: 0x34424f, harbour: 0x1f4468, neon: 0xff5cc0, ember: 0xffb070 }

export function deckSign(index: number, key: string, name: string, at: THREE.Vector3) {
  const W = 1024, H = 512, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'
  g.font = 'italic 800 400px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; g.textBaseline = 'alphabetic'
  const num = String(index + 1).padStart(2, '0')
  g.fillText(num, 18, 400)
  const x = 40 + g.measureText(num).width + 34
  g.fillRect(x, 96, 10, 304)
  g.font = '600 62px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
  const words = name.toUpperCase().split(' '), lines: string[] = []
  for (const w of words) { const last = lines[lines.length - 1]; if (last !== undefined && g.measureText(`${last} ${w}`).width < W - x - 70) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w) }
  lines.forEach((l, i) => g.fillText(l.split('').join(' '), x + 40, 170 + i * 74))
  g.font = '600 30px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
  g.fillText(`PLACE ${num}  /  START`, x + 40, 396)
  // Chevrons pointing the way on, along the top.
  g.lineWidth = 14; g.lineJoin = 'miter'
  for (let i = 0; i < 9; i++) { const cx = 60 + i * 112; g.beginPath(); g.moveTo(cx - 34, 64); g.lineTo(cx, 22); g.lineTo(cx + 34, 64); g.stroke() }
  // Wear: specks and scuffs rubbed out of it.
  g.globalCompositeOperation = 'destination-out'
  let s = 7 + index * 131
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.25 + r() * 0.6; const w = 1 + r() * 5; g.fillRect(r() * W, r() * H, w * (1 + r() * 6), w) }
  for (let i = 0; i < 26; i++) { g.globalAlpha = 0.2 + r() * 0.3; g.fillRect(r() * W, r() * H, 60 + r() * 220, 2 + r() * 5) }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const lit = key === 'neon' || key === 'ember'
  const material = lit
    ? new THREE.MeshBasicMaterial({ map, color: new THREE.Color(PAINT[key]).multiplyScalar(1.6), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    : new THREE.MeshStandardMaterial({ map, color: PAINT[key] ?? 0xf1efe8, transparent: true, opacity: 0.86, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(at.x, at.y + 0.03, at.z - 11)
  mesh.receiveShadow = !lit
  return mesh
}

/**
 * A name painted on a wall, the same way: big letters, a line under them, a smaller line, chevrons out to both
 * sides. `at` is its middle; it faces +z. Made once, when its place is made.
 */
export function wallSign(name: string, under: string, at: THREE.Vector3, wide = 13) {
  const W = 1024, H = 384, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  g.font = 'italic 800 210px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
  g.fillText(name.toUpperCase(), W / 2, 226)
  g.fillRect(W / 2 - 300, 256, 600, 8)
  g.font = '600 44px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'
  g.fillText(under.toUpperCase().split('').join(' '), W / 2, 326)
  // Chevrons pointing out to each side, the ways round.
  g.lineWidth = 14; g.lineJoin = 'miter'
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const cx = W / 2 + s * (372 + i * 46); g.beginPath(); g.moveTo(cx - s * 14, 262); g.lineTo(cx + s * 20, 304); g.lineTo(cx - s * 14, 346); g.stroke() }
  g.globalCompositeOperation = 'destination-out'
  let s = 977
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 2200; i++) { g.globalAlpha = 0.25 + r() * 0.6; const w = 1 + r() * 5; g.fillRect(r() * W, r() * H, w * (1 + r() * 6), w) }
  for (let i = 0; i < 20; i++) { g.globalAlpha = 0.2 + r() * 0.3; g.fillRect(r() * W, r() * H, 60 + r() * 220, 2 + r() * 5) }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide * H / W), new THREE.MeshStandardMaterial({ map, color: 0xf1efe8, transparent: true, opacity: 0.86, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  mesh.position.copy(at)
  mesh.receiveShadow = true
  return mesh
}
