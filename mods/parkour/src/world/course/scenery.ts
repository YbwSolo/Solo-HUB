import * as THREE from 'three'
import type { Decor } from '../endless/decor'
import type { Skin } from './kit'

/**
 * The great structures that stand round a course: built things, each with a foot in the cloud and a top with
 * something on it. Drawn only, and only ever placed clear of the line.
 * `r(k)`: this structure's own random numbers. `size`: roughly how far across. `top`: how high it stands.
 */
export type Structure = 'monolith' | 'drum' | 'gate' | 'slab' | 'cooling' | 'stack' | 'viaduct' | 'crane' | 'boxes'

const BOX = ['boxBlue', 'boxRed', 'boxTeal', 'boxSand', 'boxWhite', 'boxBlue', 'boxRed']

export function megastructure(d: Decor, kind: Structure, x: number, z: number, size: number, top: number, k: Skin, r: (n: number) => number, signs = 0) {
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz)
  const slits = (x0: number, x1: number, zf: number, y0: number, y1: number, facing: number) => {
    // Rows of slit windows on a face at z = zf (facing ±z), a few lit.
    for (let y = y0; y < y1 - 2; y += 4.4) for (let sx = x0 + 1.5; sx < x1 - 1; sx += 2.4) {
      const n = Math.round(sx * 7 + y * 13)
      if (r(n) < 0.5) continue
      d.span(r(n + 1) < 0.2 ? k.slit : 'dark', sx - 0.17, sx + 0.17, y, y + 1.5, zf + facing * 0.03, zf - facing * 0.06)
    }
  }
  if (kind === 'monolith') {
    // A battered tower: tiers that step in as they rise, a deep band between them, a head that oversails.
    const tiers = 3 + Math.floor(r(1) * 3), w = size, dpt = size * (0.6 + r(2) * 0.4)
    let y0 = -90
    for (let t = 0; t < tiers; t++) {
      const s = 1 - t * 0.09, y1 = t === tiers - 1 ? top : -20 + (top + 20) * (t + 1) / tiers
      d.span(k.wall, x - w * s / 2, x + w * s / 2, y0, y1, z - dpt * s / 2, z + dpt * s / 2)
      d.span('dark', x - w * s / 2 + 0.4, x + w * s / 2 - 0.4, y1 - 1.2, y1, z - dpt * s / 2 + 0.4, z + dpt * s / 2 - 0.4)
      if (t > 0) for (const f of [-1, 1]) slits(x - w * s / 2, x + w * s / 2, z + f * dpt * s / 2, y0 + 3, y1 - 2, f)
      y0 = y1
    }
    const s = 1 - (tiers - 1) * 0.09
    // Signs of light (where a place has them): a tall bar up one corner, a ladder of short ones beside it.
    if (r(40) < signs) {
      const f = r(41) < 0.5 ? 1 : -1, sx = r(42) < 0.5 ? 1 : -1, zf = z + f * (dpt / 2 + 0.06), h0 = top * (0.2 + r(43) * 0.2), h1 = top * (0.62 + r(44) * 0.3), bx = x + sx * (w / 2 - 1.6)
      d.span(r(45) < 0.5 ? k.mark : k.edge, bx - 0.3, bx + 0.3, h0, h1, zf - 0.05, zf + 0.05)
      const rungs = 3 + Math.floor(r(46) * 5), other = r(45) < 0.5 ? k.edge : k.mark
      for (let i = 0; i < rungs; i++) { const y = h0 + (h1 - h0) * (i + 0.5) / rungs, len = 1.5 + r(50 + i) * (w * 0.5); d.span(other, bx - sx * 1.2, bx - sx * (1.2 + len), y, y + 0.35, zf - 0.05, zf + 0.05) }
    }
    d.span(k.wall, x - w * s / 2 - 1.5, x + w * s / 2 + 1.5, top, top + 3.5, z - dpt * s / 2 - 1.5, z + dpt * s / 2 + 1.5)
    if (r(3) < 0.6) d.post('steel', x + w * 0.2, top + 3.5, top + 14 + r(4) * 12, z, 0.15)
  } else if (kind === 'drum') {
    // A round tower: a tapering shaft, ring beams, a wider drum for a head.
    const rad = size / 2
    d.drum(k.wall, x, -90, top - 9, z, rad, 0.86)
    for (let y = -10; y < top - 14; y += 14) d.drum(k.cast, x, y, y + 1.2, z, rad * (0.99 - (y + 90) / (top + 81) * 0.13) + 0.5)
    d.drum(k.wall, x, top - 9, top, z, rad * 1.18)
    d.drum('dark', x, top - 9.6, top - 9, z, rad * 0.9)
    d.drum(k.slit, x, top - 5.2, top - 4.6, z, rad * 1.185)
  } else if (kind === 'gate') {
    // Two piers and a tower between them, tied together by struts that branch up and in.
    const gap = size * 0.9, pw = size * 0.22
    for (const s of [-1, 1]) {
      d.span(k.wall, x + s * gap - pw, x + s * gap + pw, -90, top, z - pw * 1.4, z + pw * 1.4)
      for (const h of [0.35, 0.55, 0.75]) d.rod(k.wall, v(x + s * (gap - pw), top * h, z), v(x + s * pw * 0.9, top * (h + 0.22), z), pw * 0.32)
    }
    d.span(k.wall, x - pw * 1.2, x + pw * 1.2, -90, top * 1.12, z - pw * 1.6, z + pw * 1.6)
    for (const f of [-1, 1]) slits(x - pw * 1.2, x + pw * 1.2, z + f * pw * 1.6, 4, top, f)
    d.span(k.lamp, x - pw * 0.7, x + pw * 0.7, 0.2, 4.2, z + pw * 1.6, z + pw * 1.62)
  } else if (kind === 'slab') {
    // A long slab block: fins the whole height, floors of deep-set windows between them.
    const w = size * 1.6, dpt = Math.max(8, size * 0.45)
    d.span(k.wall, x - w / 2, x + w / 2, -90, top, z - dpt / 2, z + dpt / 2)
    for (let fx = x - w / 2; fx <= x + w / 2 + 0.1; fx += 4.8) for (const f of [-1, 1]) d.span(k.wall, fx - 0.35, fx + 0.35, -60, top + 1.5, z + f * dpt / 2, z + f * (dpt / 2 + 0.9))
    // Between the fins: a deep shadowed band at each floor and a narrow slot or two, very few of them lit
    // (a wall of lit panes reads as an office block; this is a works).
    for (let y = -30; y < top - 3; y += 6.6) for (const f of [-1, 1]) for (let fx = x - w / 2 + 0.6; fx < x + w / 2 - 4; fx += 4.8) {
      const n = Math.round(fx * 5 + y * 3 + f)
      d.span('dark', fx, fx + 3.6, y, y + 0.5, z + f * (dpt / 2 + 0.02), z + f * (dpt / 2 - 0.1))
      if (r(n) < 0.3) d.span(r(n + 1) < 0.22 ? k.slit : 'dark', fx + 1.5, fx + 1.9, y + 1.6, y + 4.4, z + f * (dpt / 2 + 0.02), z + f * (dpt / 2 - 0.1))
    }
    d.span(k.cast, x - w / 2 - 0.6, x + w / 2 + 0.6, top, top + 1.6, z - dpt / 2 - 1.2, z + dpt / 2 + 1.2)
  } else if (kind === 'crane') {
    // A quay crane: four legs, a machinery house, a long boom out over the drop with a box hanging from it.
    const w = Math.max(10, size * 0.7), deck = top * 0.55, turn = r(1) < 0.5 ? 1 : -1, reach = size * 2.2
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) d.span('craneYellow', x + sx * w / 2 - 0.7, x + sx * w / 2 + 0.7, -90, deck, z + sz * w / 2 - 0.7, z + sz * w / 2 + 0.7)
    for (const sx of [-1, 1]) { d.rod('craneYellow', v(x + sx * w / 2, deck * 0.35, z - w / 2), v(x + sx * w / 2, deck * 0.8, z + w / 2), 0.35); d.rod('craneYellow', v(x + sx * w / 2, deck * 0.35, z + w / 2), v(x + sx * w / 2, deck * 0.8, z - w / 2), 0.35) }
    d.span('craneYellow', x - w / 2 - 1, x + w / 2 + 1, deck, deck + 2.2, z - w / 2 - 1, z + w / 2 + 1)
    d.span('cab', x - w * 0.3, x + w * 0.3, deck + 2.2, deck + 6.5, z - w * 0.35, z + w * 0.35)
    // The boom: two chords and a tie back to the tall frame over the house.
    const tip = v(x + turn * reach, deck + 5, z), heel = v(x - turn * w * 0.9, deck + 5, z), apex = v(x, top, z)
    for (const s of [-1, 1]) d.rod('craneYellow', v(heel.x, heel.y, z + s * 1.6), v(tip.x, tip.y, z + s * 1.6), 0.45)
    for (let t = 0.1; t < 1; t += 0.12) { const bx = heel.x + (tip.x - heel.x) * t; d.rod('craneYellow', v(bx, deck + 5, z - 1.6), v(bx, deck + 5, z + 1.6), 0.18) }
    for (const s of [-1, 1]) d.rod('craneYellow', v(x + s * 1.2, deck + 6.5, z), apex, 0.4)
    d.rod('cable', apex, v(x + turn * reach * 0.85, deck + 5.3, z), 0.12); d.rod('cable', apex, heel, 0.12)
    d.span(k.mark, apex.x - 0.25, apex.x + 0.25, apex.y, apex.y + 0.5, z - 0.25, z + 0.25)
    const hx = x + turn * reach * (0.45 + r(2) * 0.4), drop = 8 + r(3) * 22
    d.rod('cable', v(hx, deck + 4.6, z), v(hx, deck + 4.6 - drop, z), 0.07)
    d.span(BOX[Math.floor(r(4) * BOX.length)], hx - 3, hx + 3, deck + 4.6 - drop - 2.6, deck + 4.6 - drop, z - 1.25, z + 1.25)
  } else if (kind === 'boxes') {
    // A stack of boxes on a deck: rows of them, in faded colours, some rows higher than others.
    const rows = 2 + Math.floor(r(1) * 3), cols = 2 + Math.floor(r(2) * 4), base = Math.min(top * 0.4, 14) - 10, along = r(3) < 0.5
    d.span(k.cast, x - size * 0.7, x + size * 0.7, -90, base, z - size * 0.7, z + size * 0.7)
    d.span(k.wall, x - size * 0.75 - 1, x + size * 0.75 + 1, base, base + 0.8, z - size * 0.75 - 1, z + size * 0.75 + 1)
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const high = 1 + Math.floor(r(10 + i * 7 + j) * 5), u = (i - (rows - 1) / 2) * 6.3, w2 = (j - (cols - 1) / 2) * 2.75
      for (let h = 0; h < high; h++) {
        const mat = BOX[Math.floor(r(40 + i * 31 + j * 7 + h) * BOX.length)], y0 = base + 0.8 + h * 2.62
        if (along) d.span(mat, x + u - 3.05, x + u + 3.05, y0, y0 + 2.6, z + w2 - 1.25, z + w2 + 1.25)
        else d.span(mat, x + w2 - 1.25, x + w2 + 1.25, y0, y0 + 2.6, z + u - 3.05, z + u + 3.05)
      }
    }
  } else if (kind === 'cooling') {
    // A cooling tower: a wide waisted shell.
    const rad = size / 2, waist = top * 0.62
    d.drum(k.wall, x, -90, waist, z, rad, 0.62)
    d.drum(k.wall, x, waist, top, z, rad * 0.62, 1.14)
    d.drum(k.cast, x, top - 1.2, top, z, rad * 0.62 * 1.14 + 0.4)
  } else if (kind === 'stack') {
    // A chimney stack with a lit ring, and a tank or two at its foot.
    const rad = Math.max(1.6, size * 0.12)
    d.drum(k.wall, x, -90, top, z, rad, 0.7)
    d.drum(k.mark, x, top - 7, top - 6.2, z, rad * 0.72 + 0.12)
    d.drum(k.mark, x, top * 0.55, top * 0.55 + 0.6, z, rad * 0.83 + 0.12)
    for (let i = 0; i < 2; i++) { const a = r(5 + i) * 6.28, tr = size * 0.22; d.drum(k.panel, x + Math.cos(a) * size * 0.4, -90, 6 + r(7 + i) * 14, z + Math.sin(a) * size * 0.4, tr); }
  } else {
    // A viaduct: a deck striding across on round piers.
    const len = size * 4, turn = r(1) * Math.PI, dx = Math.cos(turn), dz = Math.sin(turn)
    for (let s = -2; s <= 2; s++) {
      const px = x + dx * len * s / 4, pz = z + dz * len * s / 4
      d.drum(k.wall, px, -90, top - 2.5, pz, 2.6, 0.8)
      d.drum(k.wall, px, top - 2.5, top - 1.2, pz, 4.4)
    }
    d.rod(k.wall, v(x - dx * len / 2, top, z - dz * len / 2), v(x + dx * len / 2, top, z + dz * len / 2), 2.6)
    d.rod(k.edge, v(x - dx * len / 2, top + 2.65, z - dz * len / 2), v(x + dx * len / 2, top + 2.65, z + dz * len / 2), 0.08)
  }
}
