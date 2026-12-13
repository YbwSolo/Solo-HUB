import { Path, type Vent } from './path'
import type { Course } from './monolith'
import type { Skin } from './kit'

/**
 * The places after the Monolith Gate, each its own world with its own ground, walls, light and weather:
 * a city at night in the rain, a mountain plant in a whiteout, an industrial ruin in a hurricane, and old
 * overgrown stone at sunset. Every one starts on a roof heading -z and ends at a rift to the next.
 */

export type Place = Course & { vents: Vent[] }

const NEON: Skin = { floor: 'wetRoof', panel: 'nightPanel', cast: 'nightCast', run: 'runNeon', edge: 'neonCyan', lamp: 'neonPink', mark: 'neonPink' }
const FROST: Skin = { floor: 'snowDeck', panel: 'plantPanel', cast: 'coldCast', run: 'runIce', edge: 'iceStrip', lamp: 'lampCold', mark: 'iceStrip' }
const STORM: Skin = { floor: 'stormDeck', panel: 'rustPanel', cast: 'stormCast', run: 'runHazard', edge: 'warnStrip', lamp: 'lampSodium', mark: 'warnStrip' }
const RUIN: Skin = { floor: 'ruinStone', panel: 'ruinWall', cast: 'ruinCast', run: 'runMoss', edge: 'gold', lamp: 'gold', mark: 'gold' }

/** The rift's frame at the end: two piers and a lintel round the way through. */
function frame(p: Path, finish: Course['finish'], pier: string, glow: string) {
  const x = (finish.x0 + finish.x1) / 2, y = finish.y, z = finish.z
  for (const s of [-1, 1]) {
    p.b.span(x + s * 7.2, x + s * 9.2, y, y + 15, z + 1.2, z - 1.2, { mat: pier, surface: 'concrete' })
    p.decor.span(glow, x + s * 7.18, x + s * 7.12, y + 0.3, y + 14.5, z + 0.3, z - 0.3)
  }
  p.decor.span(pier, x - 9.4, x + 9.4, y + 15, y + 17.5, z + 1.5, z - 1.5)
}

/** Lamps along the line, every so far, alternating colours. */
function lamps(p: Path, colours: number[], every = 45, power = 14) {
  let last = Infinity, n = 0
  for (const r of p.route) if (last - r.at.z > every) {
    last = r.at.z
    p.lights.push({ at: r.at.clone().setY(r.at.y + 3.2), colour: colours[n++ % colours.length], power })
  }
}

// ---- Neon Downpour: rooftops at night in the rain. Ducts and AC units, a slide under a sign, a spire up
// between two towers, slabs, a steam vent, a rail between towers, the rift.
export function buildNeon(): Place {
  const p = new Path(NEON)
  p.roof({ len: 40, things: ['ac', 'duct', 'crates'] })
  p.roof({ gap: 4.5, dx: 2.5, dy: -1, len: 34, things: ['fence', 'beam'] }).checkpoint('The wet roofs')
  p.wallrun(-1, 18, { len: 30, things: ['pipes'] })
  p.checkpoint('Under the towers')
  p.spire(1, 4, { rise: 4.4, then: { len: 30, things: ['ac'] } })
  p.checkpoint('Top of the spire')
  p.roof({ gap: 5, dy: -3, len: 30, things: ['crates', 'duct'] })
  p.slabs([[4, -1.8, 0.3, 6, 4], [4, 2, 0, 6, 4], [4, -0.6, -0.5, 7, 4.5]])
  p.roof({ gap: 4, dy: -1.2, len: 32, things: ['fence'] }).checkpoint('The vents')
  p.launch(15, { len: 30, things: ['ac'] })
  p.rail(24, { things: ['beam'], len: 30 })
  const finish = p.end()
  frame(p, finish, 'nightCast', 'neonPink')
  lamps(p, [0xff2aa0, 0x2ad8ff, 0x9a5aff], 34, 26)
  // The city: towers of lit windows, neon down their corners, signs on the roofs.
  p.scenery(110, (x, z, _n, r) => {
    const w = 10 + r(1) * 26, d = 8 + r(2) * 22, h = 10 + r(3) * 110
    if (!p.clear(x, z, Math.max(w, d) / 2)) return 0
    p.decor.span(r(4) < 0.6 ? 'facadeNight' : 'facadeNightWarm', x - w / 2, x + w / 2, -90, h, z - d / 2, z + d / 2)
    const neon = r(5) < 0.5 ? 'neonPink' : 'neonCyan'
    if (r(6) < 0.6) for (const sx of [-1, 1]) p.decor.span(neon, x + sx * w / 2 - 0.15, x + sx * w / 2 + 0.15, -40, h, z + d / 2 - 0.15, z + d / 2 + 0.15)
    if (r(7) < 0.4) p.decor.span(neon, x - w * 0.3, x + w * 0.3, h + 1, h + 3.5, z - 0.2, z + 0.2)
    return w
  }, { near: 24, far: 190, seed: 2 })
  return p.finish(finish)
}

// ---- Whiteout: a plant on a mountain in a blizzard. Pipe runs, a climb, a long rail through the snow, an ice
// wall over a chasm, a vent, an ice spire, slabs, the rift. The snow eases off and the sky clears as you go.
export function buildWhiteout(): Place {
  const p = new Path(FROST)
  p.roof({ len: 34, things: ['pipes', 'kerb'] })
  p.roof({ gap: 5, dy: -2, len: 28, things: ['duct'] }).checkpoint('The pipe yard')
  p.climb([2.4, 2.6, 2.6], { len: 22 })
  p.checkpoint('Up the plant')
  p.rail(30, { len: 28, things: ['pipes'] })
  p.wallrun(1, 18, { len: 30, things: ['fence', 'beam'] })
  p.checkpoint('The ice wall')
  p.launch(16, { dy: 4.5, len: 30, things: ['crates'] })
  p.spire(-1, 3, { rise: 4.4, then: { len: 28, things: ['pipes'] } })
  p.checkpoint('Above the cloud')
  p.slabs([[4, 1.5, -0.5, 6, 4], [4.5, -1.5, -0.8, 6, 4], [4, 0.5, 0.4, 6, 4]])
  p.roof({ gap: 4, dy: -1, len: 30, things: ['duct', 'ac'] })
  const finish = p.end()
  frame(p, finish, 'coldCast', 'iceStrip')
  lamps(p, [0xa8dcff, 0xe8f4ff], 50, 10)
  // The mountains: great rock masses capped with snow, pines, the plant's tanks and stacks.
  p.scenery(70, (x, z, _n, r) => {
    const s = 30 + r(1) * 90
    if (!p.clear(x, z, s * 0.5, 20)) return 0
    const top = -20 + r(2) * 90
    p.decor.blob('rock', x, top - s * 0.6, z, s, s * 1.4, s * 0.9)
    p.decor.blob('snowDeck', x, top + s * 0.05, z, s * 0.55, s * 0.35, s * 0.5)
    return s
  }, { near: 70, far: 320, seed: 3 })
  p.scenery(120, (x, z, _n, r) => {
    if (!p.clear(x, z, 4)) return 0
    // Tanks and stacks, snow on their tops.
    const h = 12 + r(2) * 55, rad = r(1) < 0.5 ? 1.5 + r(3) * 1.5 : 4 + r(3) * 5
    p.decor.post('coldCast', x, -90, h, z, rad); p.decor.post('snowDeck', x, h, h + 0.5, z, rad + 0.15)
    if (rad < 3) p.decor.post('iceStrip', x, h - 4, h - 3.6, z, rad + 0.05)
    return 6
  }, { near: 20, far: 140, seed: 4 })
  return p.finish(finish)
}

// ---- The Eye: a plant torn up by a hurricane. Crates and fences, long slabs in the wind, a hazard wall, a tall
// spire up into the storm's eye, a vent, a rail, the rift in the calm.
export function buildEye(): Place {
  const p = new Path(STORM)
  p.roof({ len: 36, things: ['crates', 'ac', 'fence'] })
  p.slabs([[4, 2, -0.5, 7, 5], [4.5, -1, 0, 6, 4.5], [4, 1.5, 0.5, 6, 4], [4.5, -2, -0.6, 7, 5]])
  p.roof({ gap: 4, dy: -1, len: 30, things: ['duct'] }).checkpoint('In the wind')
  p.wallrun(1, 20, { len: 28, things: ['pipes'] })
  p.roof({ gap: 5, dx: -2, dy: -1.5, len: 26, things: ['crates'] }).checkpoint('Foot of the eye')
  p.spire(-1, 5, { rise: 4.4, then: { len: 32, things: ['fence'] } })
  p.checkpoint('The eye')
  p.launch(15, { len: 30, things: ['ac', 'beam'] })
  p.rail(26, { len: 28, things: ['crates'] })
  const finish = p.end()
  frame(p, finish, 'stormCast', 'warnStrip')
  lamps(p, [0xffb040, 0xff7a20], 45, 12)
  // Chimneys, tanks and broken towers, and wreckage hanging in the air.
  p.scenery(110, (x, z, _n, r) => {
    const kind = r(1)
    if (kind < 0.3) { if (!p.clear(x, z, 4)) return 0; const h = 40 + r(2) * 90; p.decor.post('stormCast', x, -90, h, z, 2 + r(3) * 3); p.decor.post('warnStrip', x, h - 6, h - 5, z, 2.2 + r(3) * 3) }
    else if (kind < 0.55) { if (!p.clear(x, z, 10)) return 0; const h = 5 + r(2) * 20; p.decor.post('rustPanel', x, -90, h, z, 6 + r(3) * 6) }
    else if (kind < 0.85) { const w = 8 + r(2) * 18, h = 15 + r(3) * 60; if (!p.clear(x, z, w / 2)) return 0; p.decor.span('rustPanel', x - w / 2, x + w / 2, -90, h, z - w / 3, z + w / 3) }
    else { if (!p.clear(x, z, 6)) return 0; const y = 10 + r(2) * 50; p.decor.box('stormCast', x, y, z, 3 + r(3) * 8, 1 + r(4) * 3, 2 + r(5) * 6) }
    return 8
  }, { near: 22, far: 170, seed: 5 })
  return p.finish(finish)
}

// ---- Golden Hour: overgrown ruins at sunset. Kerbs and fences, steps of slabs, a mossy wall, a climb, a
// spire of old walls, a vent, the last rift: the end of the run.
export function buildGolden(): Place {
  const p = new Path(RUIN)
  p.roof({ len: 36, things: ['kerb', 'fence', 'crates'] })
  p.slabs([[4, -2, 0.4, 6, 4.5], [4, 0, 0.6, 6, 4.5], [4.5, 2, -0.4, 6, 4.5]])
  p.roof({ gap: 4, dy: -1.5, len: 30, things: ['beam'] }).checkpoint('The terrace')
  p.wallrun(-1, 18, { len: 26, things: ['kerb'] })
  p.climb([2.6, 2.6], { len: 24 })
  p.checkpoint('The old walls')
  p.spire(1, 3, { rise: 4.4, then: { len: 30, things: ['fence'] } })
  p.roof({ gap: 5, dy: -2.5, len: 30, things: ['duct', 'crates'] }).checkpoint('The long light')
  p.launch(15, { len: 28, things: ['kerb'] })
  p.slabs([[4, 1.5, -0.5, 6, 4.5], [4, -1.5, -0.5, 6, 4.5]])
  p.roof({ gap: 4, dy: -0.5, len: 26 })
  const finish = p.end(40)
  frame(p, finish, 'ruinWall', 'gold')
  lamps(p, [0xffc070, 0xffa050], 50, 10)
  // Ruined columns and arches, trees gold and green, islands of rock hanging in the haze.
  p.scenery(140, (x, z, _n, r) => {
    const kind = r(1)
    if (kind < 0.35) { if (!p.clear(x, z, 3)) return 0; const h = 6 + r(2) * 40; p.decor.post('ruinStone', x, -60, h, z, 1.2 + r(3) * 1.5); if (r(4) < 0.5) p.decor.tree(x, h, z, 4 + r(5) * 4, 'leaf', r(6) * 100) }
    else if (kind < 0.55) { if (!p.clear(x, z, 6)) return 0; p.decor.tree(x, -4 + r(2) * 8, z, 10 + r(3) * 12, r(4) < 0.3 ? 'leafGold' : 'leaf', r(5) * 100) }
    else if (kind < 0.85) { const w = 6 + r(2) * 10, h = 8 + r(3) * 30; if (!p.clear(x, z, w / 2)) return 0
      // A broken arch: two piers and what is left of the span.
      for (const sx of [-1, 1]) p.decor.span('ruinWall', x + sx * w / 2 - 1, x + sx * w / 2 + 1, -60, h * (sx > 0 ? 1 : 0.8), z - 1, z + 1)
      p.decor.span('ruinStone', x - w / 2 - 1, x + w * 0.1, h * 0.8, h * 0.8 + 2, z - 1.1, z + 1.1) }
    else { const s = 12 + r(2) * 26; if (!p.clear(x, z, s / 2)) return 0; const y = 10 + r(3) * 50; p.decor.blob('rockWarm', x, y - s * 0.35, z, s, s * 0.7, s * 0.8); p.decor.blob('leaf', x, y, z, s * 0.5, s * 0.1, s * 0.42) }
    return 6
  }, { near: 22, far: 190, seed: 6 })
  return p.finish(finish)
}

export const BUILDERS = [buildNeon, buildWhiteout, buildEye, buildGolden]
