import * as THREE from 'three'

/**
 * Every material in the world, by the key the builders give each piece (`mat` on a solid, the key on decor).
 * Surfaces use CC0 scans from Poly Haven (public/textures); the facades, the run walls' chevrons and the lights
 * are drawn here. The builders' UVs are in metres, so `repeat` is "one texture per so many metres".
 */

const loader = new THREE.TextureLoader()
const base = import.meta.env.BASE_URL

function scan(name: string, metres: number, renderer: THREE.WebGLRenderer) {
  const load = (file: string, colour: boolean) => {
    const t = loader.load(`${base}textures/${name}/${file}.jpg`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / metres, 1 / metres)
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    if (colour) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  return { map: load('color', true), normalMap: load('normal', false), roughnessMap: load('rough', false) }
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw(c.getContext('2d')!)
  return c
}
function texture(c: HTMLCanvasElement, metresX: number, metresY: number, colour = true) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / metresX, 1 / metresY)
  t.anisotropy = 8
  if (colour) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** A seeded random, so the windows lit are the same each time. */
function random(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) }

/**
 * A facade: 8 bays by 8 floors (32 m by 28 m) of concrete frame and deep glass, some windows lit for the
 * evening. Its colour map, its glow map and its roughness map (glass is smooth, so it takes the sky).
 */
function facade(tone: string, seed: number) {
  const W = 1024, H = 896, bay = W / 8, floor = H / 8, r = random(seed)
  const lit: boolean[] = []
  for (let i = 0; i < 64; i++) lit.push(r() < 0.22)
  const window = (fill: (x: number, y: number, w: number, h: number, i: number) => void) => {
    for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 8; bx++) fill(bx * bay + 12, fy * floor + 20, bay - 24, floor - 46, fy * 8 + bx)
  }
  const colour = canvas(W, H, g => {
    g.fillStyle = tone; g.fillRect(0, 0, W, H)
    // Panel joints and weathering streaks down from each sill.
    g.fillStyle = 'rgba(0,0,0,0.13)'
    for (let fy = 0; fy < 8; fy++) g.fillRect(0, fy * floor + floor - 10, W, 3)
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(30,24,22,${0.03 + r() * 0.06})`; g.fillRect(r() * W, r() * H, 2 + r() * 5, 30 + r() * 90) }
    window((x, y, w, h, i) => {
      const glass = g.createLinearGradient(0, y, 0, y + h)
      glass.addColorStop(0, '#5d6b7d'); glass.addColorStop(0.5, '#2b3340'); glass.addColorStop(1, '#1a1f28')
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 4, y - 4, w + 8, h + 8)
      g.fillStyle = lit[i] ? '#d9a86a' : glass; g.fillRect(x, y, w, h)
      g.fillStyle = '#3a3a3e'; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.62, w, 3)
    })
  })
  const glow = canvas(W, H, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
    window((x, y, w, h, i) => {
      if (!lit[i]) return
      const warm = r() < 0.8
      g.fillStyle = warm ? `hsl(${32 + r() * 10}, 90%, ${55 + r() * 15}%)` : `hsl(200, 60%, ${60 + r() * 10}%)`
      g.fillRect(x, y, w, h)
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.62, w, 3)
      if (r() < 0.5) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x + r() * w * 0.6, y, w * 0.3, h) }
    })
  })
  const rough = canvas(W, H, g => {
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, W, H)
    window((x, y, w, h) => { g.fillStyle = '#1c1c1c'; g.fillRect(x, y, w, h) })
  })
  return { map: texture(colour, 32, 28), emissiveMap: texture(glow, 32, 28), roughnessMap: texture(rough, 32, 28, false) }
}

/**
 * A brutalist facade, 16 m square: board-marked concrete (a scan, drawn in once it has loaded), deep floor bands,
 * and one of three patterns of openings: long ribbon windows between fins, a waffle of deep square recesses, or
 * a near-blank monolith cut with tall slits. A few windows lit for the evening.
 */
function brutalFacade(style: 'ribbon' | 'waffle' | 'slits', tone: string, seed: number, scan: string) {
  const S = 1024, m = S / 16, r = random(seed)
  const openings: [number, number, number, number, boolean][] = []
  if (style === 'ribbon') for (let f = 0; f < 4; f++) for (let b = 0; b < 8; b++) openings.push([b * 2 * m + 0.14 * m, f * 4 * m + 1.4 * m, 1.72 * m, 1.5 * m, r() < 0.12])
  if (style === 'waffle') for (let f = 0; f < 4; f++) for (let b = 0; b < 6; b++) openings.push([b * (16 / 6) * m + 0.35 * m, f * 4 * m + 0.7 * m, 1.95 * m, 2.5 * m, r() < 0.1])
  if (style === 'slits') for (let b = 0; b < 10; b++) if (r() < 0.7) openings.push([b * 1.6 * m + 0.6 * m, (r() < 0.5 ? 0.5 : 8.5) * m, 0.32 * m, 6.5 * m, r() < 0.2])
  const draw = (g: CanvasRenderingContext2D, image: HTMLImageElement | null) => {
    g.fillStyle = tone; g.fillRect(0, 0, S, S)
    if (image) {
      for (let y = 0; y < S; y += 3 * m) for (let x = 0; x < S; x += 3 * m) g.drawImage(image, x, y, 3 * m, 3 * m)
      g.globalCompositeOperation = 'multiply'; g.fillStyle = tone; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'
    }
    // Floor slabs: a lighter band with a shadow under its lip.
    for (let f = 0; f < 4; f++) {
      const y = f * 4 * m
      g.fillStyle = 'rgba(255,248,235,0.10)'; g.fillRect(0, y, S, 0.5 * m)
      g.fillStyle = 'rgba(30,20,10,0.25)'; g.fillRect(0, y + 0.5 * m, S, 0.08 * m)
    }
    // Form-tie holes in a grid.
    g.fillStyle = 'rgba(30,22,16,0.35)'
    for (let y = 0.5 * m; y < S; y += 1.2 * m) for (let x = 0.4 * m; x < S; x += 1.2 * m) { g.beginPath(); g.arc(x, y, 0.035 * m, 0, Math.PI * 2); g.fill() }
    for (const [x, y, w, h, lit] of openings) {
      // The reveal: shadow on the top and one side, the glass deep inside.
      g.fillStyle = 'rgba(20,14,10,0.55)'; g.fillRect(x - 0.06 * m, y - 0.06 * m, w + 0.12 * m, h + 0.12 * m)
      const glass = g.createLinearGradient(0, y, 0, y + h)
      glass.addColorStop(0, lit ? '#d8a868' : '#232a33'); glass.addColorStop(1, lit ? '#a8743e' : '#151a20')
      g.fillStyle = glass; g.fillRect(x + 0.1 * m, y + 0.14 * m, w - 0.2 * m, h - 0.2 * m)
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + 0.1 * m, y + 0.14 * m, w - 0.2 * m, 0.16 * m)
    }
    if (style === 'ribbon') for (let b = 0; b <= 8; b++) {
      // Fins between the windows.
      const x = b * 2 * m - 0.12 * m
      g.fillStyle = 'rgba(255,246,230,0.16)'; g.fillRect(x, 0, 0.24 * m, S)
      g.fillStyle = 'rgba(25,18,12,0.3)'; g.fillRect(x + 0.24 * m, 0, 0.1 * m, S)
    }
  }
  const colour = canvas(S, S, g => draw(g, null))
  const map = texture(colour, 16, 16)
  const image = new Image()
  image.onload = () => { draw(colour.getContext('2d')!, image); map.needsUpdate = true }
  image.src = scan
  const glow = canvas(S, S, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S)
    for (const [x, y, w, h, lit] of openings) if (lit) {
      g.fillStyle = `hsl(${30 + r() * 10}, 75%, ${48 + r() * 12}%)`; g.fillRect(x + 0.1 * m, y + 0.3 * m, w - 0.2 * m, h - 0.36 * m)
    }
  })
  const rough = canvas(S, S, g => {
    g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, S, S)
    g.fillStyle = '#202020'
    for (const [x, y, w, h] of openings) g.fillRect(x + 0.1 * m, y + 0.14 * m, w - 0.2 * m, h - 0.2 * m)
  })
  return { map, emissiveMap: texture(glow, 16, 16), roughnessMap: texture(rough, 16, 16, false) }
}

/** A curtain wall: tall glass panels in thin frames, a floor's spandrel band, a few floors lit. */
function curtain(glass: string, frame: string, seed: number) {
  const W = 512, H = 1024, r = random(seed)
  const colour = canvas(W, H, g => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const shade = g.createLinearGradient(0, y * 128, 0, y * 128 + 128)
      shade.addColorStop(0, glass); shade.addColorStop(1, '#2d3a48')
      g.fillStyle = shade; g.fillRect(x * 128, y * 128, 128, 128)
    }
    g.fillStyle = frame
    for (let x = 0; x <= 4; x++) g.fillRect(x * 128 - 3, 0, 6, H)
    for (let y = 0; y <= 8; y++) g.fillRect(0, y * 128 - 10, W, 20)
  })
  const glow = canvas(W, H, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
    for (let y = 0; y < 8; y++) if (r() < 0.3) {
      g.fillStyle = `hsl(${36 + r() * 12}, 70%, ${45 + r() * 20}%)`
      for (let x = 0; x < 4; x++) if (r() < 0.75) g.fillRect(x * 128 + 4, y * 128 + 12, 120, 104)
    }
  })
  const rough = canvas(W, H, g => {
    g.fillStyle = '#121212'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#9a9a9a'
    for (let x = 0; x <= 4; x++) g.fillRect(x * 128 - 3, 0, 6, H)
    for (let y = 0; y <= 8; y++) g.fillRect(0, y * 128 - 10, W, 20)
  })
  return { map: texture(colour, 8, 32), emissiveMap: texture(glow, 8, 32), roughnessMap: texture(rough, 8, 32, false) }
}

/**
 * A tower at night: 24 m wide by 48 m (16 bays of 1.5 m, 14 floors of 3.4 m), each window its own: most dark
 * glass, some lit warm or cool behind blinds, a few with a lamp or a screen's glow, the odd lit floor; slab edges
 * and mullions between. Lit windows are not evenly spread: whole stretches are dark.
 */
function towerAtNight(seed: number, warmth: number) {
  const W = 1024, H = 1024, bays = 16, floors = 14, r = random(seed)
  const bw = W / bays, fh = H / floors
  const lit: number[][] = []
  for (let f = 0; f < floors; f++) {
    lit.push([])
    const floorLit = r() < 0.12, busy = r()
    for (let b = 0; b < bays; b++) lit[f].push(floorLit ? 0.6 + r() * 0.4 : r() < busy * 0.42 * (0.5 + Math.sin(b * 0.7 + f) * 0.5) ? 0.3 + r() * 0.7 : 0)
  }
  const colour = canvas(W, H, g => {
    g.fillStyle = '#15181d'; g.fillRect(0, 0, W, H)
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
      const x = b * bw + 3, y = f * fh + 10, w = bw - 6, h = fh - 18
      const sky = g.createLinearGradient(0, y, 0, y + h)
      sky.addColorStop(0, '#2b3442'); sky.addColorStop(1, '#161b24')
      g.fillStyle = sky; g.fillRect(x, y, w, h)
    }
    g.fillStyle = '#3a3f47'
    for (let f = 0; f <= floors; f++) g.fillRect(0, f * fh - 5, W, 12)
  })
  const glow = canvas(W, H, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
      const v = lit[f][b]
      if (!v) continue
      const x = b * bw + 3, y = f * fh + 10, w = bw - 6, h = fh - 18
      const warm = r() < warmth
      const hue = warm ? 30 + r() * 14 : 200 + r() * 30, light = 30 + v * 35
      const fill = g.createLinearGradient(0, y, 0, y + h)
      fill.addColorStop(0, `hsl(${hue}, ${warm ? 60 : 35}%, ${light * 0.7}%)`); fill.addColorStop(1, `hsl(${hue}, ${warm ? 70 : 40}%, ${light}%)`)
      g.fillStyle = fill; g.fillRect(x, y, w, h)
      // Blinds part-drawn, a figure or a plant against the light.
      if (r() < 0.5) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, y, w, h * (0.2 + r() * 0.5)) }
      if (r() < 0.15) { g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x + w * (0.2 + r() * 0.5), y + h * 0.45, w * 0.18, h * 0.55) }
    }
  })
  const rough = canvas(W, H, g => {
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#a0a0a0'
    for (let f = 0; f <= floors; f++) g.fillRect(0, f * fh - 5, W, 12)
  })
  return { map: texture(colour, 24, 48), emissiveMap: texture(glow, 24, 48), roughnessMap: texture(rough, 24, 48, false) }
}

/**
 * Cast concrete as it comes off the formwork, 9.6 m square: a scan underneath, the joints between the 2.4 by
 * 1.2 m shutter panels, four tie holes to a panel, pour lines, and the dark streaks rain leaves down from the
 * joints. With a bump map of the joints and holes, so a low light picks them out.
 */
function formwork(tone: string, seed: number, scan: string, streaks = 1) {
  const S = 1024, m = S / 9.6, r = random(seed)
  const draw = (g: CanvasRenderingContext2D, image: HTMLImageElement | null) => {
    g.fillStyle = tone; g.fillRect(0, 0, S, S)
    if (image) {
      for (let y = 0; y < S; y += 3.2 * m) for (let x = 0; x < S; x += 3.2 * m) g.drawImage(image, x, y, 3.2 * m + 1, 3.2 * m + 1)
      g.globalCompositeOperation = 'multiply'; g.fillStyle = tone; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'
    }
    // Each panel a touch lighter or darker than its neighbours (different pours, different boards).
    for (let py = 0; py < 8; py++) for (let px = 0; px < 4; px++) {
      const v = r() - 0.5
      g.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.1})` : `rgba(0,0,0,${-v * 0.14})`
      g.fillRect(((px + (py % 2) * 0.5) % 4) * 2.4 * m, py * 1.2 * m, 2.4 * m, 1.2 * m)
    }
    // Streaks down from the joints.
    for (let i = 0; i < 70 * streaks; i++) {
      const x = r() * S, y = Math.floor(r() * 8) * 1.2 * m, h = (0.4 + r() * 2.2) * m, w = 2 + r() * 9
      const fade = g.createLinearGradient(0, y, 0, y + h)
      fade.addColorStop(0, `rgba(22,20,18,${0.1 + r() * 0.2})`); fade.addColorStop(1, 'rgba(22,20,18,0)')
      g.fillStyle = fade; g.fillRect(x, y, w, h)
    }
    // Joints (a dark line with a light lip) and tie holes.
    for (let py = 0; py <= 8; py++) {
      const y = py * 1.2 * m
      g.fillStyle = 'rgba(15,13,12,0.55)'; g.fillRect(0, y - 1.5, S, 3)
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, y + 1.5, S, 1.5)
      for (let px = 0; px <= 4; px++) { const x = ((px + (py % 2) * 0.5) % 4) * 2.4 * m; g.fillStyle = 'rgba(15,13,12,0.5)'; g.fillRect(x - 1.2, y, 2.4, 1.2 * m) }
    }
    for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) for (const dy of [0.3, 0.9]) {
      const x = (px * 1.2 + 0.6 + (py % 2) * 1.2) * m % S, y = (py * 1.2 + dy) * m
      g.fillStyle = 'rgba(12,10,9,0.7)'; g.beginPath(); g.arc(x, y, 0.045 * m, 0, 7); g.fill()
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(x, y + 0.02 * m, 0.045 * m, 0.2, 2.9); g.fill()
    }
  }
  const colour = canvas(S, S, g => draw(g, null))
  const map = texture(colour, 9.6, 9.6)
  const image = new Image()
  image.onload = () => { draw(colour.getContext('2d')!, image); map.needsUpdate = true }
  image.src = scan
  const bump = canvas(S, S, g => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S)
    g.fillStyle = '#202020'
    for (let py = 0; py <= 8; py++) {
      const y = py * 1.2 * m
      g.fillRect(0, y - 2, S, 4)
      for (let px = 0; px <= 4; px++) g.fillRect(((px + (py % 2) * 0.5) % 4) * 2.4 * m - 1.5, y, 3, 1.2 * m)
    }
    for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) for (const dy of [0.3, 0.9]) { g.beginPath(); g.arc((px * 1.2 + 0.6 + (py % 2) * 1.2) * m % S, (py * 1.2 + dy) * m, 0.05 * m, 0, 7); g.fill() }
  })
  return { map, bumpMap: texture(bump, 9.6, 9.6, false), bumpScale: 1.6 }
}

/** A pool of light on a floor or wall: bright in the middle, gone at the edge. Added to what is under it. */
function pool(r: number, g: number, b: number) {
  const c = canvas(128, 128, ctx => {
    const fade = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
    fade.addColorStop(0, 'rgba(255,255,255,0.8)'); fade.addColorStop(0.4, 'rgba(255,255,255,0.28)'); fade.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = fade; ctx.fillRect(0, 0, 128, 128)
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(r, g, b), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
}

/** Hazard paint: yellow and black diagonal bands, a metre apart. */
function hazard() {
  const c = canvas(256, 256, g => {
    g.fillStyle = '#e8b21c'; g.fillRect(0, 0, 256, 256)
    g.fillStyle = '#1b1b1d'
    for (let k = -256; k < 512; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 0); g.lineTo(k + 64 - 256, 256); g.lineTo(k - 256, 256); g.closePath(); g.fill() }
  })
  return { map: texture(c, 2, 2), emissive: new THREE.Color(0x3a2a04), emissiveIntensity: 0.5 }
}

/** The run walls' chevrons: a band of white arrows on red, pointing the way on. One arrow per 1.6 m. */
function chevrons() {
  const c = canvas(256, 128, g => {
    g.fillStyle = '#9e1d1d'; g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#f3ece4'
    g.beginPath(); g.moveTo(60, 10); g.lineTo(150, 64); g.lineTo(60, 118); g.lineTo(110, 118); g.lineTo(200, 64); g.lineTo(110, 10); g.closePath(); g.fill()
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 256, 6); g.fillRect(0, 122, 256, 6)
  })
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

/**
 * A surf ramp's face (world/surf): dark, with lines of light on it. A line along it every two metres of height
 * (how high you are on the face, and how fast it is falling away), a rib across it every four metres (how
 * fast you are going). One tile is 8 m by 4 m.
 */
function surfFace(base: string, line: string) {
  const draw = (g: CanvasRenderingContext2D, lit: boolean) => {
    g.fillStyle = lit ? '#000' : base; g.fillRect(0, 0, 512, 256)
    if (!lit) { g.fillStyle = 'rgba(255,255,255,0.035)'; for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 32, 256) }
    g.fillStyle = lit ? '#fff' : line
    for (const y of [0, 128]) { g.fillRect(0, y === 0 ? 0 : y - 2, 512, y === 0 ? 2 : 4); g.fillRect(0, 254, 512, 2) }
    g.globalAlpha = lit ? 0.45 : 0.6
    for (const x of [0, 256]) g.fillRect(x === 0 ? 0 : x - 1, 0, x === 0 ? 1 : 2, 256)
    g.fillRect(511, 0, 1, 256)
    g.globalAlpha = 1
  }
  return { map: texture(canvas(512, 256, g => draw(g, false)), 8, 4), emissiveMap: texture(canvas(512, 256, g => draw(g, true)), 8, 4), emissive: new THREE.Color(line) }
}

export type Materials = Map<string, THREE.Material>

export function makeMaterials(renderer: THREE.WebGLRenderer): Materials {
  const m = new Map<string, THREE.Material>()
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...p })
  const glow = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) })

  const roof = scan('concrete_floor_02', 3, renderer)
  const wall = scan('concrete_wall_008', 3, renderer)
  const plate = scan('metal_plate', 2, renderer)
  const iron = scan('corrugated_iron_02', 2.5, renderer)
  const grate = scan('metal_grate_rusty', 1.5, renderer)
  const wood = scan('plank_flooring_04', 2.5, renderer)

  m.set('roof', std({ ...roof, color: 0xf2ece6, roughness: 1, envMapIntensity: 0.6 }))
  m.set('parapet', std({ ...wall, color: 0xc9bfb6 }))
  m.set('facade', std({ ...facade('#a69c95', 5), emissive: 0xffffff, emissiveIntensity: 1.0, envMapIntensity: 1.2 }))
  m.set('facadeDark', std({ ...facade('#6f6a6b', 9), emissive: 0xffffff, emissiveIntensity: 1.0, envMapIntensity: 1.2 }))
  m.set('metal', std({ ...plate, color: 0xbfc3c8, metalness: 0.6, roughness: 0.55 }))
  m.set('frame', std({ ...plate, color: 0x55585e, metalness: 0.7, roughness: 0.45 }))
  m.set('deck', std({ ...wood, color: 0xc9a27c }))
  m.set('grate', std({ ...grate, color: 0x8f8f94, metalness: 0.7, roughness: 0.6 }))
  m.set('crane', std({ ...plate, color: 0xe0a321, metalness: 0.35, roughness: 0.55 }))
  m.set('cab', std({ ...plate, color: 0xd7d2c8, metalness: 0.3, roughness: 0.5 }))
  m.set('container', std({ ...iron, color: 0xb3342c, metalness: 0.4, roughness: 0.6 }))
  m.set('glassSolid', new THREE.MeshStandardMaterial({ color: 0x9fbcc6, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.12, envMapIntensity: 0.25, side: THREE.DoubleSide, depthWrite: false }))
  m.set('grey', std({ color: 0x9a9ca3 }))
  // Solid but not drawn: the collision under a 3D model that draws itself.
  m.set('none', new THREE.MeshBasicMaterial({ visible: false }))
  // The brutalist city: sand-coloured board-marked and cast concrete (ambientCG scans).
  const sand = scan('acg_sand', 3, renderer), board = scan('acg_board', 3, renderer), cast = scan('acg_cast', 3, renderer)
  const ribbed = scan('acg_ribbed', 2.5, renderer), plaster = scan('acg_plaster', 3, renderer)
  const boardSrc = `${base}textures/acg_board/color.jpg`, castSrc = `${base}textures/acg_cast/color.jpg`
  const brut = (style: 'ribbon' | 'waffle' | 'slits', tone: string, seed: number, src: string) =>
    std({ ...brutalFacade(style, tone, seed, src), normalMap: board.normalMap, emissive: 0xffffff, emissiveIntensity: 1.1, envMapIntensity: 0.8 })
  m.set('roofSand', std({ ...sand, color: 0xf4e9d8, roughness: 1, envMapIntensity: 0.5 }))
  m.set('parapetSand', std({ ...cast, color: 0xf0dcc0 }))
  m.set('wallSand', std({ ...board, color: 0xf2e2c8 }))
  m.set('facadeRibbon', brut('ribbon', '#d9c4a4', 41, boardSrc))
  m.set('facadeWaffle', brut('waffle', '#cdb595', 43, boardSrc))
  m.set('facadeSlits', brut('slits', '#c9b08c', 47, castSrc))
  m.set('facadeDarkBrut', brut('waffle', '#8a7d70', 53, castSrc))
  m.set('ribbedSand', std({ ...ribbed, color: 0xe8d6bc }))
  m.set('plaster', std({ ...plaster, color: 0xf6efe6 }))
  m.set('pipe', std({ color: 0x8e6e4e, metalness: 0.7, roughness: 0.45 }))
  m.set('runwall', std({ ...ribbed, color: 0xd04a38, emissive: 0x4a0d09 }))

  // Section 01: cool grey concrete, panelled and cast, with warm lamps.
  const tiles = scan('acg_tiles', 4, renderer)
  m.set('courseFloor', std({ ...scan('acg_tiles', 3, renderer), color: 0xe6ebf6, roughness: 1, envMapIntensity: 0.6 }))
  m.set('coursePanel', std({ ...tiles, color: 0xe4eaf6, envMapIntensity: 0.7 }))
  m.set('courseCast', std({ ...cast, color: 0xe8ecf4, envMapIntensity: 0.7 }))
  m.set('lampWarm', glow(6, 4.2, 2.4))

  // Cast concrete off the formwork, for the great walls and towers of each place, and pools of lamplight.
  const castScan = `${base}textures/acg_cast/color.jpg`, boardScan = `${base}textures/acg_board/color.jpg`
  m.set('formPale', std({ ...formwork('#dcdfe6', 11, castScan), roughness: 0.92, envMapIntensity: 0.7 }))
  m.set('formGrey', std({ ...formwork('#a9aca8', 13, boardScan, 1.4), roughness: 0.95, envMapIntensity: 0.6 }))
  m.set('formNight', std({ ...formwork('#8590a4', 17, castScan, 1.3), roughness: 0.65, envMapIntensity: 1.2 }))
  m.set('formCold', std({ ...formwork('#c3ccd6', 19, castScan, 0.8), roughness: 0.9, envMapIntensity: 0.8 }))
  m.set('formEmber', std({ ...formwork('#7d6a60', 37, boardScan, 1.8), roughness: 0.8, envMapIntensity: 0.9 }))
  m.set('laneMark', new THREE.MeshBasicMaterial({ color: new THREE.Color(0.82, 0.82, 0.78) }))
  m.set('shaft', new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.9, 0.72), transparent: true, opacity: 0.022, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }))
  m.set('formStorm', std({ ...formwork('#b0bac4', 23, castScan, 1.8), roughness: 0.8, envMapIntensity: 0.9 }))
  m.set('formWarm', std({ ...formwork('#cdbda4', 29, boardScan, 1.2), roughness: 0.95, envMapIntensity: 0.6 }))
  m.set('formDeep', std({ ...formwork('#b4c1cd', 31, castScan, 1.5), roughness: 0.8, envMapIntensity: 0.9 }))
  m.set('deepFloor', std({ ...scan('acg_tiles', 3.2, renderer), color: 0xaebbc6, roughness: 0.82, envMapIntensity: 0.9 }))
  m.set('poolAmber', pool(0.5, 0.33, 0.15))
  // A boost strip: chevrons of light on the floor, running the way they push you (its picture is slid along by the game).
  {
    const c = canvas(256, 256, g => {
      g.clearRect(0, 0, 256, 256)
      g.strokeStyle = '#fff'; g.lineWidth = 26; g.lineJoin = 'miter'
      for (const y of [64, 192]) { g.beginPath(); g.moveTo(28, y + 44); g.lineTo(128, y - 40); g.lineTo(228, y + 44); g.stroke() }
    })
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
    m.set('boostPad', new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.5, 2.6, 3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  }
  m.set('poolWarm', pool(1.2, 0.8, 0.42))
  m.set('poolCool', pool(0.45, 0.8, 1.2))
  m.set('poolPink', pool(0.36, 0.08, 0.24))
  m.set('poolGold', pool(0.62, 0.44, 0.16))
  m.set('poolDim', pool(0.2, 0.125, 0.06))
  m.set('slitWarm', glow(2.1, 1.4, 0.65))
  m.set('slitCool', glow(0.9, 1.5, 2.1))

  // The other places the run goes through.
  const snow = scan('snow_02', 3, renderer), rock = scan('rock_face', 7, renderer), stone = scan('medieval_blocks_02', 3, renderer)
  const rust = scan('rusty_metal_02', 2.5, renderer), asphalt = scan('asphalt_02', 4, renderer)
  // Neon Downpour: rain-black roofs that shine, dark towers, neon.
  m.set('wetRoof', std({ ...asphalt, color: 0x6a6e78, roughness: 0.42, metalness: 0.15, envMapIntensity: 1.6 }))
  m.set('nightPanel', std({ ...wall, color: 0x3a404c, roughness: 0.6, envMapIntensity: 1.2 }))
  m.set('nightCast', std({ ...cast, color: 0x484c57, roughness: 0.5, envMapIntensity: 1.2 }))
  m.set('runNeon', std({ ...ribbed, color: 0x4a1a46, emissive: 0xff2aa0, emissiveIntensity: 0.09, roughness: 0.35, envMapIntensity: 1.4 }))
  m.set('facadeNight', std({ ...towerAtNight(57, 0.35), metalness: 0.5, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.9, envMapIntensity: 1.5 }))
  m.set('facadeNightWarm', std({ ...towerAtNight(61, 0.8), metalness: 0.5, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.8, envMapIntensity: 1.5 }))
  m.set('facadeDim', std({ ...towerAtNight(67, 0.6), color: 0x9a9a9a, metalness: 0.3, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.25, envMapIntensity: 1 }))
  m.set('neonCyan', glow(0.3, 2.8, 3.4))
  m.set('neonPink', glow(3.6, 0.45, 2.3))
  // Whiteout: snow on everything, cold metal, ice-blue light.
  m.set('snowDeck', std({ ...snow, color: 0xf6f9fc, roughness: 0.95, envMapIntensity: 0.8 }))
  m.set('plantPanel', std({ ...plate, color: 0x8f9aa6, metalness: 0.45, roughness: 0.55 }))
  m.set('coldCast', std({ ...cast, color: 0xcfd6de, envMapIntensity: 0.8 }))
  m.set('runIce', std({ ...ribbed, color: 0x86c9ec, emissive: 0x0b3a58, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.1 }))
  m.set('iceStrip', glow(0.7, 2.0, 3.0))
  m.set('lampCold', glow(2.6, 3.6, 4.4))
  m.set('rock', std({ ...rock, color: 0x9aa0a8, roughness: 1 }))
  // The Eye: rusted plant in the storm, hazard paint, sodium lamps.
  m.set('stormDeck', std({ normalMap: plate.normalMap, roughnessMap: plate.roughnessMap, color: 0x56626d, metalness: 0.55, roughness: 0.5, envMapIntensity: 1.3 }))
  m.set('rustPanel', std({ ...iron, color: 0x8c7d70, metalness: 0.5, roughness: 0.65 }))
  m.set('stormCast', std({ ...cast, color: 0x7a7d82 }))
  m.set('runHazard', std({ ...hazard(), roughness: 0.5, metalness: 0.2 }))
  m.set('warnStrip', glow(3.4, 1.7, 0.3))
  m.set('emberFloor', std({ ...rust, color: 0x75675f, metalness: 0.5, roughness: 0.6 }))
  m.set('emberCast', std({ ...cast, color: 0x5a4c46, roughness: 0.7 }))
  m.set('emberStrip', glow(3.8, 1.2, 0.25))
  m.set('poolEmber', pool(0.6, 0.26, 0.08))
  m.set('lampSodium', glow(4.2, 2.5, 0.8))
  // High Harbour: a pale quay in the morning, painted steel, boxes in clean colours (the iron's ribs, none of its rust).
  const ribs = { normalMap: iron.normalMap, roughnessMap: iron.roughnessMap }
  m.set('harbourDeck', std({ normalMap: cast.normalMap, roughnessMap: cast.roughnessMap, color: 0xa2adba, roughness: 0.95, envMapIntensity: 0.6 }))
  m.set('harbourSteel', std({ ...ribs, color: 0x8296ac, metalness: 0.2, roughness: 0.6 }))
  m.set('craneYellow', std({ ...ribs, color: 0xe2a416, metalness: 0.3, roughness: 0.5 }))
  m.set('boxBlue', std({ ...ribs, color: 0x2f6f9f, metalness: 0.25, roughness: 0.55 }))
  m.set('boxRed', std({ ...ribs, color: 0xc24a34, metalness: 0.25, roughness: 0.55 }))
  m.set('boxTeal', std({ ...ribs, color: 0x2f9a8a, metalness: 0.25, roughness: 0.55 }))
  m.set('boxSand', std({ ...ribs, color: 0xe0b450, metalness: 0.25, roughness: 0.55 }))
  m.set('boxWhite', std({ ...ribs, color: 0xe6e4dc, metalness: 0.2, roughness: 0.6 }))
  m.set('dawnStrip', glow(3.4, 2.3, 1.3))
  // Blue Hour: glass towers that hold the last of the sky, white frames, a pale deck.
  m.set('blueDeck', std({ normalMap: cast.normalMap, roughnessMap: cast.roughnessMap, color: 0x8f9cb2, roughness: 0.9, envMapIntensity: 0.7 }))
  m.set('glassTower', std({ color: 0x6484b4, metalness: 0.92, roughness: 0.16, envMapIntensity: 1.7 }))
  m.set('whiteCast', std({ ...ribs, color: 0xc6d0e0, metalness: 0.15, roughness: 0.6 }))
  m.set('glassRun', std({ color: 0x3fa8c8, metalness: 0.7, roughness: 0.2, emissive: 0x0a4458, emissiveIntensity: 0.9, envMapIntensity: 1.4 }))
  m.set('poolBlue', pool(0.3, 0.42, 0.7))
  m.set('craneMark', glow(4, 2.6, 0.45))
  m.set('poolDawn', pool(0.6, 0.42, 0.28))
  // Golden Hour: old stone, moss, gold light.
  m.set('ruinStone', std({ ...scan('concrete_floor_02', 3.5, renderer), color: new THREE.Color(1.5, 1.38, 1.16), roughness: 0.95, envMapIntensity: 0.6 }))
  m.set('rockWarm', std({ ...rock, color: 0xd8c2a4, roughness: 1 }))
  m.set('ruinWall', std({ ...stone, color: 0x9c958b }))
  m.set('cypress', std({ color: 0x2f4a26, roughness: 1, emissive: 0x060c03, emissiveIntensity: 0.5 }))
  m.set('ivy', std({ color: 0x45622e, roughness: 1 }))
  m.set('ruinCast', std({ ...sand, color: 0xe0cdaa }))
  m.set('runMoss', std({ ...stone, color: 0x86a35c, emissive: 0x1a2a08, emissiveIntensity: 0.5 }))
  m.set('gold', glow(4.6, 3.2, 1.3))
  m.set('leaf', std({ color: 0x5b7f34, roughness: 0.9, emissive: 0x0e1a04, emissiveIntensity: 0.4 }))
  m.set('leafGold', std({ color: 0xd2a246, roughness: 0.85, emissive: 0x3a2208, emissiveIntensity: 0.4 }))

  // The districts' own surfaces.
  m.set('roofLight', std({ ...roof, color: 0xffffff, roughness: 1, envMapIntensity: 0.6 }))
  m.set('roofDark', std({ ...roof, color: 0xb9b0a8, roughness: 1, envMapIntensity: 0.6 }))
  m.set('parapetLight', std({ ...wall, color: 0xf1eeea }))
  m.set('facadeBrick', std({ ...facade('#8a4f3e', 13), emissive: 0xffffff, emissiveIntensity: 1.0 }))
  m.set('facadeGlass', std({ ...curtain('#7d93a6', '#d7dadd', 21), metalness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.8, envMapIntensity: 1.5 }))
  m.set('facadeGlassBlue', std({ ...curtain('#5d7f9c', '#2a2f36', 33), metalness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.8, envMapIntensity: 1.5 }))
  m.set('surf', std({ ...plate, color: 0x2fa7bd, metalness: 0.45, roughness: 0.35, envMapIntensity: 1.2 }))
  m.set('glassRoof', std({ color: 0x9fc4d2, roughness: 0.06, metalness: 0.3, envMapIntensity: 1.6 }))
  m.set('hedge', std({ color: 0x3d6b33, roughness: 1 }))
  m.set('lightCool', glow(0.45, 1.5, 2.1))

  // Decor.
  m.set('steel', std({ color: 0x8c8f95, metalness: 0.8, roughness: 0.35 }))
  m.set('dark', std({ color: 0x2a2b2e, roughness: 0.6 }))
  m.set('tank', std({ ...plate, color: 0x9aa3a7, metalness: 0.5, roughness: 0.5 }))
  m.set('glass', new THREE.MeshPhysicalMaterial({ color: 0x8fb0c2, roughness: 0.05, metalness: 0.1, envMapIntensity: 1.8 }))
  m.set('soil', std({ color: 0x3b2c22, roughness: 1 }))
  m.set('bark', std({ color: 0x4a3a32, roughness: 0.9 }))
  m.set('blossom', std({ color: 0xf2a7bd, roughness: 0.8, emissive: 0x3a1018, emissiveIntensity: 0.4 }))
  m.set('cable', std({ color: 0x1c1c1e, roughness: 0.5 }))
  m.set('water', new THREE.MeshPhysicalMaterial({ color: 0x1f4a52, roughness: 0.06, metalness: 0, envMapIntensity: 1.4 }))
  m.set('lightWarm', glow(5, 3.4, 1.8))
  m.set('lightRed', glow(6, 0.5, 0.35))
  m.set('lightStrip', glow(1.5, 1.05, 0.6))
  // The surf maps' ramps: one face for each map's light.
  m.set('surfBlue', std({ ...surfFace('#16243e', '#6fd8ff'), emissiveIntensity: 1.5, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.6 }))
  m.set('surfEmber', std({ ...surfFace('#2a1a16', '#ff8a3a'), emissiveIntensity: 1.7, roughness: 0.55, metalness: 0.3, envMapIntensity: 0.6 }))
  m.set('surfNight', std({ ...surfFace('#1c1430', '#ff5ac8'), emissiveIntensity: 1.7, roughness: 0.35, metalness: 0.4, envMapIntensity: 0.9 }))
  m.set('surfGold', std({ ...surfFace('#3a2a1c', '#ffc85a'), emissiveIntensity: 1.5, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.6 }))
  m.set('surfIce', std({ ...surfFace('#273545', '#d6f1ff'), emissiveIntensity: 1.3, roughness: 0.45, metalness: 0.3, envMapIntensity: 0.6 }))
  const arrows = chevrons()
  m.set('chevron', new THREE.MeshStandardMaterial({ map: arrows, roughness: 0.6, emissive: 0xffffff, emissiveMap: arrows, emissiveIntensity: 0.3, side: THREE.DoubleSide }))
  return m
}
