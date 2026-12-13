/**
 * Tattoo sleeves: each drawn as flat black ink on a sheet that wraps the forearm (across: once round the arm;
 * down: elbow at the top, wrist at the bottom, the back of the hand below that). The viewmodel wraps the sheet
 * onto the arms. Black is ink, white is bare skin.
 */
export type Tattoo = { key: string; name: string; draw: (g: CanvasRenderingContext2D, W: number, H: number) => void }

const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const ink = (g: CanvasRenderingContext2D, soft = 1.2) => { g.fillStyle = '#000'; g.strokeStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = soft; g.lineCap = 'round'; g.lineJoin = 'round' }
/** The forearm is the top two thirds of the sheet. */
const ARM = 0.66

export const TATTOOS: Tattoo[] = [
  {
    key: 'bands', name: 'Blackwork bands',
    draw(g, W, H) {
      ink(g)
      const a = H * ARM
      g.fillRect(0, a * 0.80, W, a * 0.13)
      g.fillRect(0, a * 0.74, W, a * 0.025); g.fillRect(0, a * 0.955, W, a * 0.012)
      g.fillRect(0, a * 0.30, W, a * 0.07); g.fillRect(0, a * 0.39, W, a * 0.015); g.fillRect(0, a * 0.27, W, a * 0.012)
      // A row of teeth under the upper band.
      for (let x = 0; x < W; x += W / 16) { g.beginPath(); g.moveTo(x, a * 0.42); g.lineTo(x + W / 32, a * 0.47); g.lineTo(x + W / 16, a * 0.42); g.fill() }
    },
  },
  {
    key: 'geometry', name: 'Sacred geometry',
    draw(g, W, H) {
      ink(g, 0.6)
      const a = H * ARM, cx = W * 0.5
      g.lineWidth = 2.2
      // A lattice of circles (a flower of life) down the outside of the arm, a diamond chain down the inside.
      const rad = W * 0.085
      for (let row = 0; row < 9; row++) for (let col = -2; col <= 2; col++) {
        const x = cx + col * rad + (row % 2) * rad / 2, y = a * 0.14 + row * rad * 0.87
        if (Math.hypot(x - cx, (y - a * 0.42) * 0.6) > W * 0.2) continue
        g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.stroke()
      }
      g.lineWidth = 3
      g.beginPath(); g.arc(cx, a * 0.42, W * 0.215, 0, 7); g.stroke(); g.beginPath(); g.arc(cx, a * 0.42, W * 0.235, 0, 7); g.stroke()
      for (let i = 0; i < 9; i++) {
        const y = a * 0.72 + i * a * 0.03, s = W * (0.05 - i * 0.004)
        g.beginPath(); g.moveTo(cx, y - s); g.lineTo(cx + s, y); g.lineTo(cx, y + s); g.lineTo(cx - s, y); g.closePath(); i % 2 ? g.stroke() : g.fill()
      }
      // Dotwork fading down from the circle.
      const r = rand(5)
      for (let i = 0; i < 900; i++) { const y = a * (0.55 + r() * 0.2), x = cx + (r() - 0.5) * W * 0.5; if (r() > (y / a - 0.55) * 5) { g.beginPath(); g.arc(x, y, 1.1, 0, 7); g.fill() } }
      for (const x of [0, W]) { g.fillRect(x - 3, a * 0.05, 6, a * 0.9) }
    },
  },
  {
    key: 'wire', name: 'Barbed wire',
    draw(g, W, H) {
      ink(g, 0.8)
      const a = H * ARM
      for (const [y0, k] of [[a * 0.22, 1], [a * 0.8, -1]] as const) {
        // Two strands twisted round each other, wrapping the arm, with a barb at each crossing.
        g.lineWidth = 4
        for (const ph of [0, Math.PI]) { g.beginPath(); for (let x = 0; x <= W; x += 4) { const y = y0 + Math.sin(x / W * Math.PI * 12 + ph) * 7 + k * x / W * 26; if (x) g.lineTo(x, y); else g.moveTo(x, y) } g.stroke() }
        g.lineWidth = 3
        for (let i = 0; i < 6; i++) {
          const x = (i + 0.5) * W / 6, y = y0 + k * x / W * 26
          for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x - 9, y + s * 3); g.lineTo(x + 2, y - s * 15); g.stroke(); g.beginPath(); g.moveTo(x + 9, y - s * 3); g.lineTo(x - 2, y + s * 15); g.stroke() }
        }
      }
    },
  },
  {
    key: 'flames', name: 'Flames',
    draw(g, W, H) {
      ink(g, 1.5)
      const a = H * ARM, r = rand(11)
      // Tongues of flame rising from the wrist towards the elbow, all the way round.
      for (let i = 0; i < 9; i++) {
        const x = (i + 0.5) * W / 9, h = a * (0.3 + r() * 0.35), w = W / 9 * 0.62, lean = (r() - 0.5) * W * 0.08
        g.beginPath(); g.moveTo(x - w, a)
        g.bezierCurveTo(x - w * 1.3, a - h * 0.35, x - w * 0.2 + lean, a - h * 0.55, x + lean * 2, a - h)
        g.bezierCurveTo(x + w * 0.5 + lean, a - h * 0.6, x + w * 1.4, a - h * 0.4, x + w, a)
        g.closePath(); g.fill()
        // A hollow inside each tongue, so it reads as line work, not a blot.
        g.globalCompositeOperation = 'destination-out'
        g.beginPath(); g.moveTo(x - w * 0.45, a)
        g.bezierCurveTo(x - w * 0.6, a - h * 0.3, x + lean, a - h * 0.4, x + lean * 1.4, a - h * 0.72)
        g.bezierCurveTo(x + w * 0.3 + lean, a - h * 0.4, x + w * 0.7, a - h * 0.25, x + w * 0.45, a)
        g.closePath(); g.fill()
        g.globalCompositeOperation = 'source-over'
      }
      g.fillRect(0, a - 4, W, 10)
    },
  },
  {
    key: 'storm', name: 'Storm',
    draw(g, W, H) {
      ink(g, 0.8)
      const a = H * ARM, r = rand(23)
      // Forked lightning down the arm, stars scattered beside it.
      const bolt = (x: number, y: number, len: number, w: number, depth: number) => {
        let px = x, py = y
        g.lineWidth = w
        g.beginPath(); g.moveTo(px, py)
        for (let i = 0; i < 7; i++) {
          px += (r() - 0.5) * W * 0.12; py += len / 7
          g.lineTo(px, py)
          if (depth > 0 && r() < 0.4) { g.stroke(); bolt(px, py, len * 0.4, w * 0.6, depth - 1); g.lineWidth = w; g.beginPath(); g.moveTo(px, py) }
        }
        g.stroke()
      }
      bolt(W * 0.5, a * 0.08, a * 0.85, 6, 2); bolt(W * 0.15, a * 0.3, a * 0.5, 3.5, 1); bolt(W * 0.85, a * 0.2, a * 0.55, 3.5, 1)
      for (let i = 0; i < 16; i++) {
        const x = r() * W, y = a * (0.08 + r() * 0.85), s = 4 + r() * 9
        g.beginPath(); for (let k = 0; k < 8; k++) { const ang = k * Math.PI / 4, rad = k % 2 ? s * 0.32 : s; g.lineTo(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad) } g.closePath(); g.fill()
      }
    },
  },
  {
    key: 'chain', name: 'Chain and cuff',
    draw(g, W, H) {
      ink(g, 0.8)
      const a = H * ARM
      // A solid cuff at the wrist, and a chain spiralling up from it.
      g.fillRect(0, a * 0.86, W, a * 0.1)
      g.globalCompositeOperation = 'destination-out'
      for (let x = W / 24; x < W; x += W / 12) { g.beginPath(); g.arc(x, a * 0.91, 5, 0, 7); g.fill() }
      g.globalCompositeOperation = 'source-over'
      g.lineWidth = 5
      for (let i = 0; i < 26; i++) {
        const t = i / 26, x = (t * W * 2.2) % W, y = a * (0.84 - t * 0.74), tilt = i % 2 ? 0.5 : -0.5
        g.save(); g.translate(x, y); g.rotate(-0.33 + tilt)
        g.beginPath(); g.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2); g.stroke()
        g.restore()
      }
    },
  },
]
