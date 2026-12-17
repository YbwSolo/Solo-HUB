import * as THREE from 'three'
import { B } from '../engine/assets'

// The street round the shop at night: a wet road, pavements and blocks of flats and shops with lit windows.
// All made here: boxes, and window textures drawn on a canvas.

function windows(seed: number, lit: number, cols = 6, rows = 10) {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  let r = seed * 7919 + 13; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280)
  g.fillStyle = '#16181d'; g.fillRect(0, 0, W, H)
  const cw = W / cols, rh = H / rows
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const on = rnd() < lit
    const warm = rnd()
    g.fillStyle = on ? (warm < 0.7 ? `hsl(${32 + rnd() * 12}, 80%, ${48 + rnd() * 20}%)` : `hsl(${200 + rnd() * 20}, 50%, ${55 + rnd() * 15}%)`) : `hsl(220, 10%, ${8 + rnd() * 6}%)`
    g.fillRect(x * cw + cw * 0.18, y * rh + rh * 0.2, cw * 0.64, rh * 0.55)
    if (on && rnd() < 0.4) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x * cw + cw * 0.18, y * rh + rh * 0.2, cw * 0.32 * rnd(), rh * 0.55) } // a curtain
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
function brick(seed: number, hue: number) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!
  let r = seed; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280)
  g.fillStyle = `hsl(${hue}, 18%, 16%)`; g.fillRect(0, 0, S, S)
  for (let y = 0; y < S; y += 8) for (let x = -((y / 8) % 2) * 8; x < S; x += 16) { g.fillStyle = `hsl(${hue + rnd() * 8}, 22%, ${14 + rnd() * 8}%)`; g.fillRect(x + 1, y + 1, 14, 6) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

export function buildStreet(): THREE.Group {
  const G = new THREE.Group(); G.name = 'street'
  // road and pavements: dark and glossy, as if it has been raining all night
  const road = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.22, metalness: 0.1 }))
  road.position.copy(B(18, 5, -0.02)); road.receiveShadow = true; G.add(road)
  const kerb = new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.4 })
  for (const x of [24.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(4, 0.14, 120), kerb); p.position.copy(B(x + 2, 5, 0.05)); p.receiveShadow = true; G.add(p) }
  // the white lines down the middle
  const line = new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.5 })
  for (let y = -50; y < 60; y += 6) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 3).rotateX(-Math.PI / 2), line); l.position.copy(B(19.6, y, -0.005)); G.add(l) }
  // blocks across the road, and either side
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  let seed = 3
  const block = (cx: number, cy: number, w: number, d: number, h: number, faceX: number) => {
    const lit = 0.25 + ((seed * 37) % 10) / 30
    const win = windows(seed++, lit, Math.max(3, Math.round(w / 2.4)), Math.max(3, Math.round(h / 3)))
    const wall = brick(seed++, 15 + (seed % 5) * 8)
    wall.repeat.set(w / 4, h / 4)
    const side = new THREE.MeshStandardMaterial({ map: wall, roughness: 0.9 })
    const front = new THREE.MeshStandardMaterial({ map: win, emissiveMap: win, emissive: new THREE.Color(1, 0.9, 0.75), emissiveIntensity: 1.4, roughness: 0.6 })
    const top = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.9 })
    // BoxGeometry faces: +x, -x, +y, -y, +z, -z (in game space); the windows go on the side facing the road
    const mats = [side, side, top, top, side, side]
    const fi = faceX > 0 ? 0 : 1; mats[fi] = front
    const m = new THREE.Mesh(box, mats)
    m.scale.set(d, h, w)          // game x = blender x (depth), game z = -blender y (width along the street)
    m.position.copy(B(cx, cy, 0))
    G.add(m)
    return m
  }
  // across the road: a row facing the shop
  for (let y = -46, i = 0; y < 60; i++) { const w = 8 + ((i * 53) % 7); const h = 9 + ((i * 31) % 4) * 4; block(30 + ((i * 17) % 3), y + w / 2, w, 10, h, -1); y += w + 0.6 }
  // further back, taller: the skyline
  for (let y = -60, i = 0; y < 80; i++) { const w = 10 + ((i * 29) % 9); const h = 22 + ((i * 41) % 6) * 6; block(48 + ((i * 13) % 6), y + w / 2, w, 12, h, -1); y += w + 3 }
  // along the shop's side of the street, past either end of it
  for (const [y0, y1] of [[-46, -13], [26, 60]]) for (let y = y0, i = 0; y < y1; i++) { const w = 7 + ((i * 19) % 6); const h = 8 + ((i * 23) % 4) * 3; block(6, y + w / 2, w, 12, h, 1); y += w + 0.4 }
  // behind the shop
  for (let y = -40, i = 0; y < 50; i++) { const w = 9 + ((i * 11) % 8); const h = 14 + ((i * 7) % 5) * 5; block(-14, y + w / 2, w, 10, h, 1); y += w + 1 }
  // a few parked cars: low dark shapes with a glint
  const carMat = new THREE.MeshStandardMaterial({ color: 0x1c2030, roughness: 0.25, metalness: 0.6 })
  for (const [y, c] of [[-20, 0x1c2030], [-6, 0x2a1414], [32, 0x1a2a22], [44, 0x202024]] as const) {
    const car = new THREE.Group()
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 4.3).translate(0, 0.55, 0), carMat.clone()); (body.material as THREE.MeshStandardMaterial).color.setHex(c)
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 2.2).translate(0, 1.15, -0.2), new THREE.MeshStandardMaterial({ color: 0x0a0b0e, roughness: 0.1, metalness: 0.8 }))
    car.add(body, cab); car.position.copy(B(16.6, y, 0)); G.add(car)
  }
  return G
}

// A sky for the night: a big dome, dark blue at the top to a sodium glow at the horizon.
export function nightSky(): THREE.Mesh {
  const g = new THREE.SphereGeometry(500, 32, 16)
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {},
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 top = vec3(0.012,0.016,0.035), hor = vec3(0.16,0.09,0.06); gl_FragColor = vec4(mix(hor, top, pow(h, 0.45)), 1.0); }',
  })
  const s = new THREE.Mesh(g, m); s.name = 'sky'; s.renderOrder = -1
  return s
}
