import { Path, type Vent } from './path'
import type { Course } from './monolith'
import type { Skin } from './kit'

/**
 * The places after the Monolith Gate, each its own world with its own ground, walls, light and weather:
 * a city at night in the rain, a mountain plant in a whiteout, an industrial ruin in a hurricane, the inside of
 * the great works in blue fog, and old overgrown stone at sunset. Every one starts on a roof heading -z and ends at a rift to the next.
 */

export type Place = Course & { vents: Vent[] }

const NEON: Skin = { floor: 'wetRoof', panel: 'facadeDim', cast: 'nightCast', run: 'formNight', edge: 'neonCyan', lamp: 'lampSodium', mark: 'neonPink', wall: 'formNight', slit: 'slitWarm', pool: 'poolDim' }
const FROST: Skin = { floor: 'snowDeck', panel: 'formCold', cast: 'coldCast', run: 'runIce', edge: 'iceStrip', lamp: 'lampCold', mark: 'iceStrip', wall: 'formCold', slit: 'slitCool', pool: 'poolCool' }
const STORM: Skin = { floor: 'stormDeck', panel: 'formStorm', cast: 'stormCast', run: 'runHazard', edge: 'warnStrip', lamp: 'lampSodium', mark: 'warnStrip', wall: 'formStorm', slit: 'slitWarm', pool: 'poolDim' }
const DEEP: Skin = { floor: 'deepFloor', panel: 'formDeep', cast: 'formDeep', run: 'formDeep', edge: 'iceStrip', lamp: 'lampWarm', mark: 'lampWarm', wall: 'formDeep', slit: 'slitWarm', pool: 'poolAmber' }
const RUIN: Skin = { floor: 'ruinStone', panel: 'ruinWall', cast: 'ruinCast', run: 'runMoss', edge: 'gold', lamp: 'gold', mark: 'gold', wall: 'formWarm', slit: 'slitWarm', pool: 'poolGold' }

/** The rift's frame at the end: two piers and a lintel round the way through. */
function frame(p: Path, finish: Course['finish'], pier: string, glow: string) {
  p.b.setFrame(null); p.decor.frame = null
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
  p.roof({ len: 44, things: ['boost', 'ac', 'duct'], walls: 'left', wallH: 26 })
  p.turn(0.55)
  p.roof({ gap: 4.5, dx: 1.5, dy: -1, len: 34, things: ['fence', 'beam'], walls: 'both', wallH: 30 }).checkpoint('The wet roofs')
  p.zip(26, 5, { len: 26, things: ['ac'] })
  p.wallrun(-1, 18, { len: 28, things: ['pipes'] })
  p.checkpoint('Under the towers')
  p.corridor(30, { things: ['beam'], over: 22 })
  p.turn(-1.0)
  p.spire(1, 4, { rise: 4.4, then: { len: 30, things: ['ac'] } })
  p.checkpoint('Top of the spire')
  p.slope(22, 6, { len: 24, things: ['crates'] })
  p.roof({ gap: 5, dy: -2, len: 28, things: ['duct', 'fence'], walls: 'right', wallH: 24 })
  p.turn(0.45)
  p.slabs([[4, -1.8, 0.3, 6, 4], [4, 2, 0, 6, 4], [4, -0.6, -0.5, 7, 4.5]])
  p.roof({ gap: 4, dy: -1.2, len: 40, things: ['boost', 'barrier'], bonus: 'right' }).checkpoint('The vents')
  p.launch(15, { len: 30, things: ['ac'] })
  p.rail(24, { things: ['beam'], len: 30 })
  const finish = p.end()
  frame(p, finish, 'nightCast', 'neonPink')
  lamps(p, [0xff2aa0, 0x2ad8ff, 0x9a5aff, 0xffb070], 22, 26)
  // The city: towers of lit windows, each with its own top (a plant room, a crown of light, masts), neon on a
  // few corners, a sign or two; low blocks nearer, tall ones further out.
  p.scenery(120, (x, z, _n, r) => {
    const near = Math.min(...p.route.map(q => Math.hypot(q.at.x - x, q.at.z - z)))
    const w = 14 + r(1) * 22, d = 12 + r(2) * 18, h = near < 60 ? 6 + r(3) * 30 : 30 + r(3) * 130
    if (!p.clear(x, z, Math.max(w, d) / 2)) return 0
    p.decor.span(r(4) < 0.6 ? 'facadeNight' : 'facadeNightWarm', x - w / 2, x + w / 2, -90, h, z - d / 2, z + d / 2)
    // Its top: a set-back plant room, a parapet, masts, maybe a crown.
    p.decor.span('nightCast', x - w / 2 - 0.3, x + w / 2 + 0.3, h, h + 1.2, z - d / 2 - 0.3, z + d / 2 + 0.3)
    p.decor.span('nightPanel', x - w * 0.25, x + w * 0.2, h + 1.2, h + 5, z - d * 0.2, z + d * 0.25)
    if (r(8) < 0.5) for (let k = 0; k < 2; k++) p.decor.post('steel', x + (r(9 + k) - 0.5) * w * 0.6, h + 5, h + 12 + r(11 + k) * 14, z + (r(13 + k) - 0.5) * d * 0.5, 0.12)
    if (r(10) < 0.25) p.decor.span(r(5) < 0.5 ? 'neonPink' : 'neonCyan', x - w / 2 - 0.35, x + w / 2 + 0.35, h + 1.0, h + 1.25, z - d / 2 - 0.35, z + d / 2 + 0.35)
    if (r(6) < 0.25) for (const sx of [-1, 1]) p.decor.span(r(5) < 0.5 ? 'neonPink' : 'neonCyan', x + sx * w / 2 - 0.12, x + sx * w / 2 + 0.12, h - 40, h, z + d / 2 - 0.12, z + d / 2 + 0.12)
    if (r(7) < 0.2) p.decor.span(r(12) < 0.5 ? 'neonPink' : 'neonCyan', x - w * 0.2, x + w * 0.2, h - 8, h - 6.5, z + d / 2 + 0.2, z + d / 2 + 0.35)
    return w
  }, { near: 24, far: 200, seed: 2 })
  p.megastructures(34, ['monolith', 'viaduct', 'drum', 'slab', 'gate'], { near: 34, far: 220, seed: 12 })
  return p.finish(finish)
}

// ---- Whiteout: a plant on a mountain in a blizzard. Pipe runs, a climb, a long rail through the snow, an ice
// wall over a chasm, a vent, an ice spire, slabs, the rift. The snow eases off and the sky clears as you go.
export function buildWhiteout(): Place {
  const p = new Path(FROST)
  p.roof({ len: 40, things: ['boost', 'pipes', 'kerb'], walls: 'right', wallH: 24 })
  p.roof({ gap: 5, dy: -2, len: 30, things: ['duct'], walls: 'both', wallH: 28 }).checkpoint('The pipe yard')
  p.turn(-0.6)
  p.launch(19, { dy: 6.6, len: 26 })
  p.checkpoint('Up the plant')
  p.rail(30, { len: 28, things: ['pipes'] })
  p.zip(30, 6, { len: 26, things: ['fence'] })
  p.turn(0.9)
  p.wallrun(1, 18, { len: 30, things: ['fence', 'beam'] })
  p.checkpoint('The ice wall')
  p.corridor(28, { things: ['duct'], over: 18 })
  p.roof({ len: 18 })
  p.launch(16, { dy: 4.5, len: 30, things: ['crates'] })
  p.spire(-1, 3, { rise: 4.4, then: { len: 28, things: ['pipes'] } })
  p.checkpoint('Above the cloud')
  p.slope(26, 7, { len: 26, things: ['pipes'] })
  p.turn(-0.3)
  p.slabs([[4, 1.5, -0.5, 6, 4], [4.5, -1.5, -0.8, 6, 4], [4, 0.5, 0.4, 6, 4]])
  p.roof({ gap: 4, dy: -1, len: 40, things: ['boost', 'duct', 'barrier'], bonus: 'left' })
  const finish = p.end()
  frame(p, finish, 'coldCast', 'iceStrip')
  lamps(p, [0xa8dcff, 0xe8f4ff], 50, 10)
  // The mountains: great rock masses capped with snow, pines, the plant's tanks and stacks.
  p.scenery(40, (x, z, _n, r) => {
    const s = 30 + r(1) * 90
    if (!p.clear(x, z, s * 0.5, 20)) return 0
    const top = -20 + r(2) * 90
    p.decor.blob('rock', x, top - s * 0.6, z, s, s * 1.4, s * 0.9)
    p.decor.blob('snowDeck', x, top + s * 0.05, z, s * 0.55, s * 0.35, s * 0.5)
    return s
  }, { near: 70, far: 320, seed: 3 })
  p.megastructures(70, ['cooling', 'drum', 'stack', 'monolith', 'viaduct', 'slab', 'drum'], { near: 30, far: 230, seed: 4 })
  return p.finish(finish)
}

// ---- The Eye: a plant torn up by a hurricane. Crates and fences, long slabs in the wind, a hazard wall, a tall
// spire up into the storm's eye, a vent, a rail, the rift in the calm.
export function buildEye(): Place {
  const p = new Path(STORM)
  p.roof({ len: 42, things: ['boost', 'barrier', 'ac'], walls: 'left', wallH: 20 })
  p.turn(0.7)
  p.slabs([[4, 2, -0.5, 7, 5], [4.5, -1, 0, 6, 4.5], [4, 1.5, 0.5, 6, 4], [4.5, -2, -0.6, 7, 5]])
  p.roof({ gap: 4, dy: -1, len: 32, things: ['duct'], walls: 'both', wallH: 26 }).checkpoint('In the wind')
  p.wallrun(1, 20, { len: 28, things: ['pipes'] })
  p.zip(28, 6, { len: 26, things: ['crates'] })
  p.turn(-1.2)
  p.roof({ gap: 5, dx: -2, dy: -1.5, len: 42, things: ['boost', 'barrier'], bonus: 'right' }).checkpoint('Foot of the eye')
  p.spire(-1, 5, { rise: 4.4, then: { len: 32, things: ['fence'] } })
  p.checkpoint('The eye')
  p.turn(0.5)
  p.launch(15, { len: 30, things: ['ac', 'beam'] })
  p.slope(24, 6, { len: 24 })
  p.corridor(28, { things: ['crates'], over: 14 })
  p.rail(26, { len: 28, things: ['crates'] })
  const finish = p.end()
  frame(p, finish, 'stormCast', 'warnStrip')
  lamps(p, [0xffb040, 0xff7a20], 30, 16)
  // The plant: stacks with lit rings, cooling towers, tanks, gantries and blocks, and viaducts striding off.
  p.megastructures(90, ['stack', 'cooling', 'monolith', 'gate', 'drum', 'viaduct', 'slab', 'stack'], { near: 28, far: 220, seed: 5 })
  return p.finish(finish)
}

// ---- The Deep: the inside of the great works, in still blue fog. Canyons between walls that go up out of
// sight, corridors through them, a bridge curving over the void on one pier, a climb up a shaft, a zip line.
export function buildDeep(): Place {
  const p = new Path(DEEP)
  p.roof({ len: 44, things: ['boost', 'barrier', 'duct'], walls: 'both', wallH: 40 })
  p.corridor(30, { things: ['beam'], over: 30 })
  p.turn(0.6)
  p.roof({ gap: 4.5, dy: -1.5, len: 32, things: ['pipes'], walls: 'both', wallH: 44 }).checkpoint('The floor of the shaft')
  p.bridge(30, 7, { len: 26, walls: 'right', wallH: 36 })
  p.wallrun(1, 18, { len: 28, things: ['fence'], walls: 'left', wallH: 30 })
  p.checkpoint('Over the void')
  p.spire(-1, 4, { rise: 4.4, then: { len: 30, walls: 'left', wallH: 30 } })
  p.checkpoint('Top of the shaft')
  p.zip(30, 7, { len: 30, things: ['barrier'], walls: 'both', wallH: 40 })
  p.turn(-1.1)
  p.corridor(28, { things: ['crates'], over: 26 })
  p.roof({ len: 40, things: ['boost', 'barrier'], walls: 'left', wallH: 34, bonus: 'right' }).checkpoint('The long gallery')
  p.slope(24, 6, { len: 24, walls: 'both', wallH: 38 })
  p.turn(0.5)
  p.launch(15, { len: 30, things: ['duct'] })
  p.rail(24, { len: 28, walls: 'right', wallH: 32 })
  const finish = p.end()
  frame(p, finish, 'formDeep', 'lampWarm')
  lamps(p, [0xffb060, 0xffc890], 30, 18)
  // The works themselves: towers and slabs close on every side, tall enough to be lost in the fog.
  p.megastructures(130, ['monolith', 'slab', 'drum', 'gate', 'viaduct', 'monolith', 'slab'], { near: 24, far: 190, seed: 21, low: 26 })
  return p.finish(finish)
}

// ---- Golden Hour: overgrown ruins at sunset. Kerbs and fences, steps of slabs, a mossy wall, a climb, a
// spire of old walls, a vent, the last rift: the end of the run.
export function buildGolden(): Place {
  const p = new Path(RUIN)
  p.roof({ len: 42, things: ['boost', 'kerb', 'fence'], walls: 'right', wallH: 16 })
  p.slabs([[4, -2, 0.4, 6, 4.5], [4, 0, 0.6, 6, 4.5], [4.5, 2, -0.4, 6, 4.5]])
  p.turn(-0.5)
  p.roof({ gap: 4, dy: -1.5, len: 32, things: ['beam'], walls: 'both', wallH: 18 }).checkpoint('The terrace')
  p.wallrun(-1, 18, { len: 26, things: ['kerb'] })
  p.launch(16, { dy: 4.6, len: 24 })
  p.checkpoint('The old walls')
  p.spire(1, 3, { rise: 4.4, then: { len: 30, things: ['fence'] } })
  p.turn(0.9)
  p.zip(32, 7, { len: 28, things: ['fence'] })
  p.slope(28, 8, { len: 26, things: ['duct', 'crates'] }).checkpoint('The long light')
  p.corridor(24, { over: 10 })
  p.turn(-0.4)
  p.launch(15, { len: 28, things: ['kerb'] })
  p.slabs([[4, 1.5, -0.5, 6, 4.5], [4, -1.5, -0.5, 6, 4.5]])
  p.roof({ gap: 4, dy: -0.5, len: 38, things: ['boost'], bonus: 'left' })
  const finish = p.end(40)
  frame(p, finish, 'ruinWall', 'gold')
  lamps(p, [0xffc070, 0xffa050], 50, 10)
  // Old stone: ruined houses with empty windows, broken walls, colonnades, tall dark cypresses, ivy.
  p.scenery(130, (x, z, _n, r) => {
    const kind = r(1), base = -6 + r(14) * 6
    if (kind < 0.35) {
      const w = 7 + r(2) * 9, d = 6 + r(3) * 8, h = 6 + r(4) * 14
      if (!p.clear(x, z, Math.max(w, d) / 2)) return 0
      // Four walls of different heights (the roof long gone), windows as dark slots, ivy up one corner.
      p.decor.span('ruinWall', x - w / 2, x + w / 2, base - 40, base + h, z - d / 2, z - d / 2 + 0.7)
      p.decor.span('ruinWall', x - w / 2, x + w / 2, base - 40, base + h * (0.5 + r(5) * 0.4), z + d / 2 - 0.7, z + d / 2)
      p.decor.span('ruinWall', x - w / 2, x - w / 2 + 0.7, base - 40, base + h * (0.6 + r(6) * 0.4), z - d / 2, z + d / 2)
      p.decor.span('ruinWall', x + w / 2 - 0.7, x + w / 2, base - 40, base + h * 0.4, z - d / 2, z + d / 2)
      for (let k = 0; k < Math.floor(w / 2.6); k++) for (let f = 0; f < Math.floor(h / 4); f++)
        p.decor.span('dark', x - w / 2 + 1.4 + k * 2.6, x - w / 2 + 2.3 + k * 2.6, base + 1.5 + f * 4, base + 3.4 + f * 4, z - d / 2 - 0.02, z - d / 2 + 0.72)
      p.decor.blob('ivy', x + w / 2, base + h * 0.3, z - d / 2, 1.6, h * 0.7, 1.6)
    } else if (kind < 0.55) {
      if (!p.clear(x, z, 8)) return 0
      // A colonnade: a row of columns, a few fallen short, a lintel over the ones that stand.
      const n = 4 + Math.floor(r(2) * 5), h = 6 + r(3) * 5, turn = r(4) < 0.5
      for (let k = 0; k < n; k++) {
        const cx = x + (turn ? k * 3 : 0), cz = z + (turn ? 0 : k * 3), short = r(5 + k) < 0.3
        p.decor.post('ruinStone', cx, base - 20, base + (short ? h * r(20 + k) : h), cz, 0.55)
        if (!short) p.decor.span('ruinStone', cx - 0.8, cx + 0.8, base + h, base + h + 0.6, cz - 0.8, cz + 0.8)
      }
    } else if (kind < 0.85) {
      if (!p.clear(x, z, 3)) return 0
      // A cypress: tall, narrow, dark.
      const h = 9 + r(2) * 10
      p.decor.post('bark', x, base, base + 1.5, z, 0.25)
      for (let k = 0; k < 4; k++) p.decor.blob('cypress', x, base + 1.5 + h * (0.2 + k * 0.22), z, h * (0.24 - k * 0.04), h * 0.34, h * (0.24 - k * 0.04))
    } else {
      if (!p.clear(x, z, 6)) return 0
      p.decor.tree(x, base, z, 8 + r(3) * 8, r(4) < 0.3 ? 'leafGold' : 'leaf', r(5) * 100)
    }
    return 6
  }, { near: 22, far: 190, seed: 6 })
  p.megastructures(22, ['viaduct', 'gate', 'drum'], { near: 50, far: 240, seed: 16 })
  return p.finish(finish)
}

export const BUILDERS = [buildNeon, buildWhiteout, buildEye, buildDeep, buildGolden]
