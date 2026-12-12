/**
 * The menu's backdrop: an estate at night, drawn here as an SVG so it costs nothing to load. Tower blocks with
 * some windows lit, a terrace roofline in front, the railway viaduct, sodium haze over the rooftops. Invented:
 * no real building or skyline.
 */
export function skylineDataUrl(seed = 7) {
  let state = seed >>> 0
  const random = () => { state = (state + 0x6d2b79f5) >>> 0; let v = Math.imul(state ^ state >>> 15, 1 | state); v ^= v + Math.imul(v ^ v >>> 7, 61 | v); return ((v ^ v >>> 14) >>> 0) / 4294967296 }
  const W = 1600, H = 900, parts: string[] = []
  const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') => parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"${extra}/>`)
  // A block of flats: its slab, and a grid of windows, some of them with the light on.
  const block = (x: number, w: number, top: number, fill: string, lit: number, pane: number, gapX: number, gapY: number) => {
    rect(x, top, w, H - top, fill)
    rect(x + w * 0.35, top - 18, w * 0.3, 18, fill)
    for (let y = top + 14; y < H - 120; y += gapY) for (let wx = x + 8; wx < x + w - pane - 4; wx += gapX) {
      const roll = random()
      if (roll < lit) rect(wx, y, pane, pane * 1.25, roll < lit * 0.25 ? '#bfd8ff' : '#ffc46a', ` opacity="${(0.45 + random() * 0.5).toFixed(2)}"`)
    }
  }
  parts.push(`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070f"/><stop offset="0.5" stop-color="#16152a"/><stop offset="0.78" stop-color="#4a1a22"/><stop offset="1" stop-color="#6a2418"/></linearGradient>`
    + `<radialGradient id="lamp"><stop offset="0" stop-color="#ffb060" stop-opacity="0.35"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient><radialGradient id="haze" cx="0.62" cy="1" r="0.7"><stop offset="0" stop-color="#ff7a2e" stop-opacity="0.45"/><stop offset="1" stop-color="#ff7a2e" stop-opacity="0"/></radialGradient></defs>`)
  rect(0, 0, W, H, 'url(#sky)')
  // A moon behind the haze.
  parts.push(`<circle cx="1330" cy="150" r="46" fill="#e9e4d4" opacity="0.85"/><circle cx="1330" cy="150" r="90" fill="#e9e4d4" opacity="0.06"/>`)
  // Far blocks, faint.
  for (let x = 560; x < W; x += 70 + random() * 60) block(x, 60 + random() * 60, 380 + random() * 200, '#1a1b2c', 0.16, 4, 11, 13)
  rect(0, 0, W, H, 'url(#haze)')
  // Two towers close up, and lower blocks between them.
  block(820, 210, 150, '#06070b', 0.26, 9, 22, 26)
  block(1240, 190, 230, '#06070b', 0.22, 9, 22, 26)
  for (const [x, w, top] of [[1060, 160, 470], [1450, 170, 520], [640, 150, 560]] as const) block(x, w, top, '#08090e', 0.3, 7, 18, 22)
  // The viaduct across the middle distance: its deck and its arches.
  rect(560, 640, W - 560, 26, '#07080d')
  for (let x = 580; x < W; x += 120) parts.push(`<path d="M${x} 900 V700 a48 48 0 0 1 96 0 V900 Z" fill="#07080d"/>`)
  // The terrace in front: chimneys, a lit shop or two along the bottom, lamp glows.
  let x = 520
  while (x < W) {
    const w = 90 + random() * 80, top = 735 + random() * 25
    rect(x, top, w, H - top, '#050609')
    if (random() < 0.7) rect(x + w * 0.3, top - 16, 10, 16, '#050609')
    if (random() < 0.35) rect(x + 10, H - 46, w - 20, 22, random() < 0.5 ? '#ff5a5a' : '#ffd27a', ' opacity="0.55"')
    x += w + 4
  }
  for (const lx of [700, 980, 1260, 1520]) parts.push(`<circle cx="${lx}" cy="${H - 70}" r="60" fill="url(#lamp)"/><circle cx="${lx}" cy="${H - 70}" r="5" fill="#ffd9a0"/>`)
  // Fade the left side to black, where the menu sits.
  parts.push(`<linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#050508" stop-opacity="1"/><stop offset="0.36" stop-color="#050508" stop-opacity="0.9"/><stop offset="0.6" stop-color="#050508" stop-opacity="0"/></linearGradient>`)
  rect(0, 0, W, H, 'url(#fade)')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMaxYMax slice">${parts.join('')}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** Rain, as a tile of short streaks to scroll over the backdrop. */
export function rainDataUrl(seed = 3) {
  let state = seed >>> 0
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296 }
  const lines: string[] = []
  for (let i = 0; i < 16; i++) {
    const x = random() * 160, y = random() * 200, length = 14 + random() * 18
    lines.push(`<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x - length * 0.22).toFixed(1)}" y2="${(y + length).toFixed(1)}" stroke="#c8d6ee" stroke-opacity="${(0.06 + random() * 0.1).toFixed(2)}" stroke-width="1"/>`)
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200">${lines.join('')}</svg>`)}")`
}
