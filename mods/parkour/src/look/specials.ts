/**
 * Special skins (from 0.81.0): knife skins drawn in code that change how a knife looks, not only its colour. Each
 * is a tiling picture laid on as a camo is, and most have a light of their own that moves: lava that creeps through
 * cracks, a hologram's scan running over it, a circuit's pulses, stars that come and go, veins that beat. They go on
 * every knife (look/viewmodel.ts `setSpecial`). Earned at a level (game/earn.ts `SKIN`) or from a case; never sold.
 * Nothing here comes from anywhere else: every line is drawn below.
 */
import * as THREE from 'three'

export type Special = { key: string; name: string; line: string; glow: number; power: number; move: 'flow' | 'scan' | 'pulse' | 'still'; speed: number }

export const SPECIALS: Special[] = [
  { key: 'damascus', name: 'Damascus', line: 'Folded steel, wave on wave', glow: 0, power: 0, move: 'still', speed: 0 },
  { key: 'molten', name: 'Molten', line: 'Lava creeping through the cracks', glow: 0xff5a10, power: 2.2, move: 'flow', speed: 0.02 },
  { key: 'circuit', name: 'Circuit', line: 'Pulses running down the traces', glow: 0x3dff8a, power: 2.0, move: 'flow', speed: 0.05 },
  { key: 'hologram', name: 'Hologram', line: 'A scan rolling over a light grid', glow: 0x40f0ff, power: 2.4, move: 'scan', speed: 0.09 },
  { key: 'nebula', name: 'Nebula', line: 'Clouds of a far sky, stars that come and go', glow: 0xc090ff, power: 1.8, move: 'pulse', speed: 1.6 },
  { key: 'bloodline', name: 'Bloodline', line: 'Veins that beat', glow: 0xff1830, power: 2.2, move: 'pulse', speed: 3.4 },
]
export const specialOf = (key: string) => SPECIALS.find(s => s.key === key) ?? null
/** A camo key that names a special skin ('sp:<key>'). */
export const specialKey = (camo: string) => camo.startsWith('sp:') ? camo.slice(3) : ''

const N = 512
type Pair = { look: HTMLCanvasElement; light: HTMLCanvasElement | null }
const made = new Map<string, Pair>()

function rand(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647 }
function sheet(fill: string) { const c = Object.assign(document.createElement('canvas'), { width: N, height: N }); const g = c.getContext('2d')!; g.fillStyle = fill; g.fillRect(0, 0, N, N); return { c, g } }
/** Draw `fn` nine times over, so that whatever crosses an edge comes in at the other: the picture tiles. */
function wrap(g: CanvasRenderingContext2D, fn: () => void) { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.save(); g.translate(dx, dy); fn(); g.restore() } }
function cracks(g: CanvasRenderingContext2D, r: () => number, count: number, width: number, style: string) {
  const lines: [number, number][][] = []
  for (let i = 0; i < count; i++) { let x = r() * N, y = r() * N, a = r() * 6.28; const pts: [number, number][] = [[x, y]]; for (let s = 0; s < 14; s++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 18; y += Math.sin(a) * 18; pts.push([x, y]) } lines.push(pts) }
  wrap(g, () => { g.strokeStyle = style; g.lineWidth = width; g.lineJoin = 'round'; for (const pts of lines) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke() } })
}

function draw(key: string): Pair {
  const r = rand(key.length * 977 + key.charCodeAt(0) * 31)
  if (key === 'damascus') {
    const { c, g } = sheet('#8d9198'), img = g.getImageData(0, 0, N, N), d = img.data
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * Math.PI * 2, v = y / N * Math.PI * 2
      const w = Math.sin(v * 6 + Math.sin(u * 2) * 2.2 + Math.sin(u * 3 + v) * 0.8) * 0.5 + 0.5, b = 70 + Math.pow(w, 0.6) * 150
      const i = (y * N + x) * 4; d[i] = b; d[i + 1] = b + 2; d[i + 2] = b + 8; d[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
    return { look: c, light: null }
  }
  if (key === 'molten') {
    const { c, g } = sheet('#1a1412')
    for (let i = 0; i < 260; i++) { const x = r() * N, y = r() * N, s = 6 + r() * 30; wrap(g, () => { g.fillStyle = `rgba(${40 + r() * 30},${30 + r() * 20},${28},0.5)`; g.beginPath(); g.arc(x, y, s, 0, 6.3); g.fill() }) }
    const light = sheet('#000')
    cracks(g, r, 22, 7, '#5a1a06'); cracks(g, rand(9), 22, 3, '#ff6a14')
    cracks(light.g, rand(9), 22, 9, 'rgba(255,90,20,0.35)'); cracks(light.g, rand(9), 22, 3, '#ffd2a0')
    return { look: c, light: light.c }
  }
  if (key === 'circuit') {
    const { c, g } = sheet('#06140c'), light = sheet('#000')
    const traces: number[][] = []
    for (let i = 0; i < 70; i++) { let x = Math.round(r() * 32) * 16, y = Math.round(r() * 32) * 16; const t = [x, y]; for (let s = 0; s < 6; s++) { if (r() < 0.5) x += (r() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(r() * 4)); else y += (r() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(r() * 4)); t.push(x, y) } traces.push(t) }
    for (const [gg, colour, w] of [[g, '#1d5a35', 4], [light.g, '#3dff8a', 2]] as const) wrap(gg, () => {
      gg.strokeStyle = colour; gg.lineWidth = w; gg.fillStyle = colour
      for (const t of traces) { gg.beginPath(); for (let i = 0; i < t.length; i += 2) i ? gg.lineTo(t[i], t[i + 1]) : gg.moveTo(t[i], t[i + 1]); gg.stroke(); gg.fillRect(t[t.length - 2] - 4, t[t.length - 1] - 4, 8, 8) }
    })
    return { look: c, light: light.c }
  }
  if (key === 'hologram') {
    const { c, g } = sheet('#03181e'), light = sheet('#000')
    for (const [gg, a] of [[g, 0.35], [light.g, 1]] as const) {
      gg.strokeStyle = `rgba(64,240,255,${a})`; gg.lineWidth = 1.5
      for (let i = 0; i <= N; i += 32) { gg.beginPath(); gg.moveTo(i, 0); gg.lineTo(i, N); gg.moveTo(0, i); gg.lineTo(N, i); gg.stroke() }
    }
    // The scan: a bright band across, which the light's own move rolls over the knife.
    const band = light.g.createLinearGradient(0, 200, 0, 320); band.addColorStop(0, 'rgba(64,240,255,0)'); band.addColorStop(0.5, 'rgba(180,255,255,0.9)'); band.addColorStop(1, 'rgba(64,240,255,0)')
    light.g.fillStyle = band; light.g.fillRect(0, 200, N, 120)
    for (let y = 0; y < N; y += 4) { g.fillStyle = 'rgba(64,240,255,0.06)'; g.fillRect(0, y, N, 1) }
    return { look: c, light: light.c }
  }
  if (key === 'nebula') {
    const { c, g } = sheet('#140c2c'), light = sheet('#000')
    for (let i = 0; i < 40; i++) { const x = r() * N, y = r() * N, s = 40 + r() * 120, hue = 230 + r() * 80; wrap(g, () => { const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `hsla(${hue},85%,62%,0.6)`); gr.addColorStop(1, `hsla(${hue},80%,40%,0)`); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2) }) }
    for (let i = 0; i < 300; i++) { const x = r() * N, y = r() * N, s = r() < 0.08 ? 2.2 : 1; g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(x, y, s, s); light.g.fillStyle = '#fff'; light.g.fillRect(x - s / 2, y - s / 2, s * 1.6, s * 1.6) }
    return { look: c, light: light.c }
  }
  // bloodline
  const { c, g } = sheet('#1c0608'), light = sheet('#000')
  for (let i = 0; i < 120; i++) { const x = r() * N, y = r() * N, s = 10 + r() * 40; wrap(g, () => { g.fillStyle = `rgba(${60 + r() * 40},8,12,0.45)`; g.beginPath(); g.arc(x, y, s, 0, 6.3); g.fill() }) }
  cracks(g, rand(5), 30, 4, '#8a0f1a'); cracks(light.g, rand(5), 30, 3, '#ff3040')
  return { look: c, light: light.c }
}

/** A special skin's picture (as an address a camo is loaded from) and its moving light, made once. */
const urls = new Map<string, string>()
export function specialLook(key: string) {
  let p = made.get(key)
  if (!p) { p = draw(key); made.set(key, p) }
  let url = urls.get(key)
  if (!url) { url = p.look.toDataURL('image/png'); urls.set(key, url) }
  return { url, light: p.light }
}
/** A swatch for the Loadout page. */
export function specialSwatch(key: string) { return specialLook(key).url }
/** The light as a texture that tiles (one per skin, made once). */
const lights = new Map<string, THREE.CanvasTexture>()
export function specialLight(key: string) {
  const l = specialLook(key).light
  if (!l) return null
  let t = lights.get(key)
  if (!t) { t = new THREE.CanvasTexture(l); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); lights.set(key, t) }
  return t
}
