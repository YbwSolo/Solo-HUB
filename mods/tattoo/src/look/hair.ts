import * as THREE from 'three'
import type { Ped } from './ped'

// Hair, brows and beards: shells grown from the head's own skin, textured with strands drawn here.

export const HAIRS = [
  ['none', 'Bald'], ['buzz', 'Buzz cut'], ['short', 'Short'], ['fade', 'Fade'], ['quiff', 'Quiff'], ['curly', 'Curls'],
  ['afro', 'Afro'], ['bun', 'Top bun'], ['long', 'Long'], ['braids', 'Braids'], ['mohawk', 'Mohawk'], ['twists', 'Twists'],
] as const
export const BROWS = [['natural', 'Natural'], ['thick', 'Thick'], ['thin', 'Thin'], ['arched', 'Arched'], ['slit', 'Slit'], ['none', 'None']] as const
export const BEARDS = [['none', 'Clean'], ['stubble', 'Stubble'], ['goatee', 'Goatee'], ['moustache', 'Moustache'], ['short', 'Short beard'], ['full', 'Full beard'], ['chin', 'Chin strap']] as const

const texCache = new Map<string, THREE.CanvasTexture>()
function strands(kind: 'straight' | 'curly' | 'coil' | 'stubble' | 'brow' | 'braid', seed = 1): THREE.CanvasTexture {
  const key = kind + seed
  if (texCache.has(key)) return texCache.get(key)!
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!
  let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280)
  g.fillStyle = 'rgba(255,255,255,0)'; g.clearRect(0, 0, S, S)
  if (kind === 'stubble') {
    for (let i = 0; i < 14000; i++) { const x = rnd() * S, y = rnd() * S; g.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.5})`; g.fillRect(x, y, 1.2, 2.2) }
  } else if (kind === 'brow') {
    g.lineCap = 'round'
    for (let i = 0; i < 900; i++) { const x = rnd() * S, y = rnd() * S, a = -0.35 + rnd() * 0.3; g.strokeStyle = `rgba(255,255,255,${0.5 + rnd() * 0.5})`; g.lineWidth = 1 + rnd() * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); g.stroke() }
  } else if (kind === 'braid') {
    for (let row = 0; row < S; row += 20) for (let col = 0; col < S; col += 32) {
      g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath(); g.ellipse(col + 16 + ((row / 20) % 2) * 6 - 3, row + 10, 9, 12, 0.5 * (((row / 20) % 2) ? 1 : -1), 0, Math.PI * 2); g.fill()
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.5; g.stroke()
    }
  } else {
    g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * S, y = rnd() * S, l = kind === 'straight' ? 40 + rnd() * 80 : 18 + rnd() * 30
      const shade = 0.55 + rnd() * 0.6
      g.strokeStyle = `rgba(${shade * 255 | 0},${shade * 255 | 0},${shade * 255 | 0},0.55)`; g.lineWidth = 0.8 + rnd() * 1.4
      g.beginPath(); g.moveTo(x, y)
      if (kind === 'straight') g.bezierCurveTo(x + rnd() * 6 - 3, y + l / 3, x + rnd() * 6 - 3, y + 2 * l / 3, x + rnd() * 8 - 4, y + l)
      else { const k = kind === 'coil' ? 5 : 9; for (let t = 1; t <= 10; t++) g.lineTo(x + Math.sin(t * 1.3 + i) * k, y + t * l / 10) }
      g.stroke()
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  texCache.set(key, t); return t
}

function hairMat(colour: string, tex: THREE.Texture, cut = false, repeat = 3) {
  const t = tex.clone(); t.repeat.set(repeat, repeat); t.needsUpdate = true
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(colour), map: t, roughness: 0.55, metalness: 0.05 })
  if (cut) { m.alphaMap = t; m.transparent = false; m.alphaTest = 0.3 }
  m.side = THREE.DoubleSide
  // a sheen across the strands
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 V = normalize(vViewPosition); float s = pow(1.0 - abs(dot(normalize(normal), V)), 3.0); reflectedLight.directSpecular += diffuseColor.rgb * s * 0.35; }`)
  }
  return m
}

const hairline = (u: number, v: number, w: number) => {
  // the scalp: above the forehead's line at the front, lower round the back and sides
  const frontLine = 0.78 - 0.08 * Math.abs(u)
  const line = w > 0.3 ? frontLine : w > -0.2 ? 0.58 : 0.42
  const ears = Math.abs(u) > 0.82 && v < 0.62 && w > -0.4 ? 0 : 1
  return v > line ? ears * Math.min(1, (v - line) / 0.05) : 0
}

export function applyHair(ped: Ped) {
  const L = ped.look
  ped.dropExtras('hair'); ped.dropExtras('brow'); ped.dropExtras('beard')
  const col = L.hairColour
  switch (L.hair) {
    case 'none': break
    case 'buzz': ped.shell('hair-buzz', hairline, 0.004, hairMat(col, strands('stubble', 2), true, 4)); break
    case 'fade': ped.shell('hair-fade', (u, v, w) => hairline(u, v, w) * (v > 0.75 ? 1 : 0.6), (_u, v) => v > 0.8 ? 0.025 : 0.004, hairMat(col, strands('straight', 3))); break
    case 'short': ped.shell('hair-short', hairline, (_u, v, w) => 0.012 + 0.02 * Math.max(0, v - 0.7) + (w > 0.4 ? 0.008 : 0), hairMat(col, strands('straight', 4))); break
    case 'quiff': ped.shell('hair-quiff', hairline, (_u, v, w) => 0.012 + (w > 0.2 ? 0.1 * Math.max(0, v - 0.75) * 4 * Math.max(0, w) : 0.01), hairMat(col, strands('straight', 5))); break
    case 'curly': ped.shell('hair-curly', hairline, (u, v, w) => 0.03 + 0.012 * Math.sin(u * 23 + v * 31) * Math.cos(w * 19 + v * 17), hairMat(col, strands('curly', 6), false, 4)); break
    case 'afro': ped.shell('hair-afro', (u, v, w) => hairline(u, v, w), (u, v, w) => 0.11 + 0.04 * Math.max(0, v - 0.6) + 0.006 * Math.sin(u * 40) * Math.sin(v * 37) * Math.sin(w * 29), hairMat(col, strands('coil', 7), false, 5)); break
    case 'bun': {
      ped.shell('hair-bun-base', hairline, 0.008, hairMat(col, strands('straight', 8)))
      ped.shell('hair-bun', (u, v, w) => (v > 0.88 && Math.abs(u) < 0.32 && w < 0.3 && w > -0.5 ? 1 : 0), (u, v, w) => 0.12 * Math.max(0, 1 - (u * u) / 0.1 - ((w + 0.1) ** 2) / 0.16) * Math.min(1, (v - 0.88) / 0.05), hairMat(col, strands('straight', 9), false, 2))
      break
    }
    case 'long': {
      ped.shell('hair-long', hairline, (_u, v, w) => 0.016 + (w < 0.2 ? 0.02 * Math.max(0, 0.75 - v) * 4 : 0), hairMat(col, strands('straight', 10)))
      // the fall of it down the back: the back of the neck's skin, pushed out further the lower it goes
      ped.shell('hair-long-back', (u, v, w) => (w < -0.1 && v < 0.62 && v > 0.02 && Math.abs(u) < 0.95 ? 1 : 0), (_u, v) => 0.03 + 0.08 * (0.62 - v), hairMat(col, strands('straight', 11)))
      break
    }
    case 'braids': ped.shell('hair-braids', hairline, 0.014, hairMat(col, strands('braid', 12), false, 2)); break
    case 'mohawk': ped.shell('hair-mohawk', (u, v, w) => hairline(u, v, w) * (Math.abs(u) < 0.2 ? 1 : 0), (u, v) => 0.12 * Math.max(0, 1 - Math.abs(u) / 0.2) * Math.min(1, (v - 0.6) * 4), hairMat(col, strands('straight', 13))); break
    case 'twists': ped.shell('hair-twists', hairline, (u, v, w) => 0.04 + 0.03 * Math.max(0, Math.sin(u * 30) * Math.sin(w * 30 + v * 10)), hairMat(col, strands('coil', 14), false, 4)); break
  }
  // brows: a strip of strokes along the brow ridge
  if (L.brows !== 'none') {
    const thick = L.brows === 'thick' ? 0.045 : L.brows === 'thin' ? 0.018 : 0.03
    const arch = L.brows === 'arched' ? 0.03 : 0.012
    const slit = L.brows === 'slit'
    const m = hairMat(L.hairColour, strands('brow', 21), true, 1)
    ped.shell('brow', (u, v, w) => {
      const au = Math.abs(u); if (au < 0.12 || au > 0.62 || w < 0.45) return 0
      if (slit && au > 0.4 && au < 0.46) return 0
      const centre = 0.665 + arch * Math.sin((au - 0.12) / 0.5 * Math.PI) - 0.02 * (au - 0.12)
      return Math.abs(v - centre) < thick ? 1 : 0
    }, 0.002, m, (u, v) => [Math.abs(u) * 2, v * 6])
  }
  // beard
  const B = L.beard
  if (B !== 'none') {
    const below = (v: number, top: number) => v < top ? 1 : 0
    const shape = (u: number, v: number, w: number) => {
      const au = Math.abs(u), face = w > -0.15
      const mouth = au < 0.28 && Math.abs(v - 0.31) < 0.035 && w > 0.6
      if (mouth) return 0
      switch (B) {
        case 'stubble': case 'short': case 'full': return face && v < 0.44 - 0.12 * Math.max(0, au - 0.6) && v > (B === 'full' ? -0.2 : 0.0) && !(au < 0.62 && v > 0.36) ? 1 : 0
        case 'goatee': return face && au < 0.3 && v < 0.36 && w > 0.3 ? 1 : 0
        case 'moustache': return face && au < 0.34 && v > 0.33 && v < 0.39 && w > 0.5 ? 1 : 0
        case 'chin': return face && v < 0.4 && ((au > 0.6 && v > 0.05) || (v < 0.17 && v > 0.0)) && w > -0.15 ? 1 : 0
      }
      return below(v, 0)
    }
    const thick = B === 'full' ? 0.035 : B === 'short' ? 0.014 : B === 'stubble' ? 0.002 : 0.01
    const tex = B === 'stubble' ? strands('stubble', 31) : strands('curly', 32)
    ped.shell('beard', shape, (_u, v) => thick * (B === 'full' ? 1 + Math.max(0, 0.2 - v) * 2 : 1), hairMat(L.beardColour, tex, B === 'stubble', B === 'stubble' ? 3 : 4))
  }
}
