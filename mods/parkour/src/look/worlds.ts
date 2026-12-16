import * as THREE from 'three'

/**
 * How a place looks and what the weather is doing there: the sky, the sun, the fog, the cloud sea below, and
 * rain, snow, wind, flying debris, lightning and drifting light. Each place has a look at its start and one at
 * its end; the run moves from one to the other as you go, so the weather turns while you run.
 */
export type Look = {
  skyTop: number; skyHorizon: number; glow: number
  /** Where the sun is: its bearing (0: ahead, -z) and height above the horizon, in degrees. */
  sunBearing: number; sunHeight: number
  sun: number; sunPower: number
  hemiSky: number; hemiGround: number; hemiPower: number
  fog: number; fogNear: number; fogFar: number
  seaLow: number; seaHigh: number; seaY: number
  exposure: number; env: number; bloom: number
  /** 0 to 1 each: how much of it. Wind in m/s (blows rain, snow and debris; pushes you a little in the air). */
  stars: number; rain: number; snow: number; debris: number; motes: number
  wind: [number, number]
  /** Strikes a minute. */
  lightning: number
}

const base: Look = {
  skyTop: 0x6f8791, skyHorizon: 0xc9d3d2, glow: 0xf2e6d4, sunBearing: 25, sunHeight: 33, sun: 0xffeedb, sunPower: 2.6,
  hemiSky: 0xdfe8ea, hemiGround: 0x8c8b80, hemiPower: 2.3, fog: 0xa9b7b8, fogNear: 45, fogFar: 520,
  seaLow: 0x8f9ea8, seaHigh: 0xedf0ee, seaY: -42, exposure: 0.95, env: 1.1, bloom: 0.3,
  stars: 0, rain: 0, snow: 0, debris: 0, motes: 0, wind: [0, 0], lightning: 0,
}
const look = (l: Partial<Look>): Look => ({ ...base, ...l })

export type Place = { key: string; name: string; weather: string; start: Look; end: Look; rift: number }

/** The Yard (world/arena/yard.ts): where tag is played. Not one of the run's places. High cloud, the sun well up so that the walls throw short shadows. */
export const YARD_PLACE: Place = (() => { const l = look({ sunBearing: 150, sunHeight: 58, sunPower: 3.0, hemiPower: 2.6, fogFar: 640, motes: 0.2 }); return { key: 'yard', name: 'The Yard', weather: 'High cloud, sun overhead', rift: 0xffd9a0, start: l, end: l } })()

/** The run's places, in order. `rift`: the colour of the way through into each. */
export const PLACES: Place[] = [
  {
    key: 'monolith', name: 'The Monolith Gate', weather: 'High cloud, then sun', rift: 0xffd9a0,
    start: look({}),
    end: look({ skyTop: 0x4f86b0, skyHorizon: 0xd8e2e4, glow: 0xfff0d0, sunHeight: 38, sunPower: 3.4, fog: 0xb4c4cc, fogFar: 700, seaHigh: 0xf6f8f8, exposure: 0.9, motes: 0.3 }),
  },
  {
    key: 'neon', name: 'Neon Downpour', weather: 'Night, heavy rain', rift: 0xff3cb4,
    // Night, but never black: the cloud is lit from below by the works, the rain hangs in a violet haze, and
    // a cold moon gives everything an edge and a shadow.
    start: look({ skyTop: 0x141a36, skyHorizon: 0x4a3c72, glow: 0x8a5aa8, sunBearing: -40, sunHeight: 48, sun: 0xa8b8ff, sunPower: 1.5,
      hemiSky: 0x8f9ee0, hemiGround: 0x5a4670, hemiPower: 3.3, fog: 0x39305c, fogNear: 14, fogFar: 250, seaLow: 0x1c1a30, seaHigh: 0x4a3c70, seaY: -60,
      exposure: 1.22, env: 1.5, bloom: 0.6, stars: 0.15, rain: 1, wind: [2.5, 1], lightning: 3 }),
    end: look({ skyTop: 0x181e3e, skyHorizon: 0x5a4284, glow: 0xb060a0, sunBearing: -40, sunHeight: 48, sun: 0xb4c0ff, sunPower: 1.7,
      hemiSky: 0x98a6e6, hemiGround: 0x604a78, hemiPower: 3.4, fog: 0x443668, fogNear: 18, fogFar: 300, seaLow: 0x1c1a30, seaHigh: 0x574482, seaY: -60,
      exposure: 1.22, env: 1.5, bloom: 0.65, stars: 0.3, rain: 0.55, wind: [1, 0.5], lightning: 5 }),
  },
  {
    key: 'whiteout', name: 'Whiteout', weather: 'Snow, clearing to blue', rift: 0x9fe4ff,
    start: look({ skyTop: 0xb7c4d0, skyHorizon: 0xe8eef2, glow: 0xffffff, sunHeight: 20, sun: 0xe6eeff, sunPower: 1.4, hemiSky: 0xeef4fa, hemiGround: 0xa8b4c0, hemiPower: 2.6,
      fog: 0xdfe6ec, fogNear: 18, fogFar: 230, seaLow: 0xc8d2da, seaHigh: 0xffffff, seaY: -50, exposure: 0.82, env: 1, bloom: 0.25, snow: 1, wind: [-3, 1] }),
    end: look({ skyTop: 0x2f6fae, skyHorizon: 0xdce8f2, glow: 0xfff6e8, sunHeight: 26, sun: 0xfff4e6, sunPower: 3.2, hemiSky: 0xd8e8f6, hemiGround: 0x9aa8b8, hemiPower: 2.2,
      fog: 0xcad9e6, fogNear: 60, fogFar: 800, seaLow: 0xb8c8d6, seaHigh: 0xffffff, seaY: -50, exposure: 0.78, env: 1.1, bloom: 0.3, snow: 0.2, motes: 0.2, wind: [-1, 0] }),
  },
  {
    key: 'eye', name: 'The Eye', weather: 'Hurricane, then the calm in its eye', rift: 0x7dffb0,
    start: look({ skyTop: 0x2c3639, skyHorizon: 0x66736f, glow: 0x93a69a, sunBearing: 60, sunHeight: 40, sun: 0xc4d4cc, sunPower: 1.4, hemiSky: 0xa4b4b2, hemiGround: 0x545448, hemiPower: 2.5,
      fog: 0x566360, fogNear: 12, fogFar: 230, seaLow: 0x283032, seaHigh: 0x6c7a78, seaY: -55, exposure: 1.12, env: 0.9, bloom: 0.4, rain: 0.9, debris: 1, wind: [11, -3], lightning: 9 }),
    end: look({ skyTop: 0x3f7fb8, skyHorizon: 0xc8d8cc, glow: 0xfff2c8, sunBearing: 0, sunHeight: 62, sun: 0xfff2d8, sunPower: 3.4, hemiSky: 0xd4e4e0, hemiGround: 0x6a6a5c, hemiPower: 2.1,
      fog: 0x8fa4a2, fogNear: 40, fogFar: 520, seaLow: 0x4a5858, seaHigh: 0xdde4e0, seaY: -55, exposure: 0.88, env: 1.1, bloom: 0.35, rain: 0, debris: 0.25, wind: [2, 0], lightning: 0.5, motes: 0.4 }),
  },
  {
    key: 'harbour', name: 'High Harbour', weather: 'A clear cold morning', rift: 0xffc46a,
    // The one clear place: you can see for miles. Deep blue overhead, peach along the cloud, the sun just up.
    start: look({ skyTop: 0x2f62a8, skyHorizon: 0xffd2a6, glow: 0xffe0bc, sunBearing: 118, sunHeight: 33, sun: 0xffdcb4, sunPower: 3.0, hemiSky: 0xcfe0ff, hemiGround: 0x9a8a84, hemiPower: 2.0,
      fog: 0xf0d2c0, fogNear: 90, fogFar: 1100, seaLow: 0x7088b4, seaHigh: 0xffe2d0, seaY: -52, exposure: 0.86, env: 1.1, bloom: 0.3, stars: 0.12, motes: 0.15, wind: [2.5, 0.5] }),
    end: look({ skyTop: 0x3a7ad0, skyHorizon: 0xffecd4, glow: 0xfff4e0, sunBearing: 118, sunHeight: 42, sun: 0xffeccc, sunPower: 3.2, hemiSky: 0xd4e4ff, hemiGround: 0x9a8e88, hemiPower: 2.0,
      fog: 0xf4e2d4, fogNear: 100, fogFar: 1200, seaLow: 0x7c94c0, seaHigh: 0xfff0e2, seaY: -52, exposure: 0.84, env: 1.1, bloom: 0.3, motes: 0.2, wind: [2, 0.5] }),
  },
  {
    key: 'deep', name: 'The Deep', weather: 'Still air and blue fog, inside the great works', rift: 0x6fc8ff,
    start: look({ skyTop: 0x3f5666, skyHorizon: 0x8499a8, glow: 0xb4cddb, sunBearing: 10, sunHeight: 54, sun: 0xcfe0ec, sunPower: 1.5, hemiSky: 0xb4cbdb, hemiGround: 0x4a5a66, hemiPower: 2.5,
      fog: 0x748b9b, fogNear: 6, fogFar: 135, seaLow: 0x3c4f5c, seaHigh: 0x7d95a5, seaY: -70, exposure: 0.92, env: 0.9, bloom: 0.45, motes: 0.25 }),
    end: look({ skyTop: 0x4a6478, skyHorizon: 0x93a9b8, glow: 0xcfe2ee, sunBearing: 10, sunHeight: 54, sun: 0xdcebf4, sunPower: 2.1, hemiSky: 0xbcd3e2, hemiGround: 0x526370, hemiPower: 2.5,
      fog: 0x8198a8, fogNear: 12, fogFar: 210, seaLow: 0x42566a, seaHigh: 0x8aa2b2, seaY: -70, exposure: 0.9, env: 1, bloom: 0.45, motes: 0.4 }),
  },
  {
    key: 'ember', name: 'Emberfall', weather: 'Ash and embers over the pour', rift: 0xff7a2a,
    // Lit from below: the pour glows under everything, and the sky over it is black with smoke.
    start: look({ skyTop: 0x0d0808, skyHorizon: 0x4a1c10, glow: 0xff7a30, sunBearing: 20, sunHeight: 16, sun: 0xff8a4a, sunPower: 1.6, hemiSky: 0xb88468, hemiGround: 0x8a4420, hemiPower: 2.7,
      fog: 0x3a1a12, fogNear: 14, fogFar: 260, seaLow: 0x5a1404, seaHigh: 0xff7a1e, seaY: -48, exposure: 1.1, env: 1.1, bloom: 0.7, debris: 0.3, motes: 1, wind: [1.5, -0.5] }),
    end: look({ skyTop: 0x120a0a, skyHorizon: 0x6a2a14, glow: 0xff9040, sunBearing: 20, sunHeight: 16, sun: 0xff9a5a, sunPower: 2.0, hemiSky: 0xc4927a, hemiGround: 0x96502a, hemiPower: 2.8,
      fog: 0x48221a, fogNear: 18, fogFar: 330, seaLow: 0x6a1a06, seaHigh: 0xffa040, seaY: -48, exposure: 1.08, env: 1.1, bloom: 0.7, debris: 0.2, motes: 1, wind: [1, -0.3] }),
  },
  {
    key: 'golden', name: 'Golden Hour', weather: 'Sunset over the ruins', rift: 0xffb84a,
    start: look({ skyTop: 0x3d5f8c, skyHorizon: 0xf0b878, glow: 0xffb060, sunBearing: -5, sunHeight: 9, sun: 0xffb070, sunPower: 3.2, hemiSky: 0xf0d0b0, hemiGround: 0x6a5040, hemiPower: 1.9,
      fog: 0xd9a77a, fogNear: 40, fogFar: 560, seaLow: 0x9a6a5a, seaHigh: 0xffd6a8, seaY: -46, exposure: 0.92, env: 1.1, bloom: 0.5, motes: 1, wind: [0.5, 0] }),
    end: look({ skyTop: 0x241c48, skyHorizon: 0xff8a5a, glow: 0xff7a40, sunBearing: -5, sunHeight: 2, sun: 0xff8a50, sunPower: 2.6, hemiSky: 0xd8a8b8, hemiGround: 0x4a3040, hemiPower: 1.6,
      fog: 0xb8786a, fogNear: 40, fogFar: 520, seaLow: 0x5a3a4a, seaHigh: 0xff9a80, seaY: -46, exposure: 1.0, env: 1.1, bloom: 0.6, motes: 1, stars: 0.3, wind: [0.5, 0] }),
  },
  {
    key: 'bluehour', name: 'Blue Hour', weather: 'Dusk, the first lights coming on', rift: 0x7aa8ff,
    // After the sun: the sky deep blue with a last warm band, the towers glass, every light just lit.
    start: look({ skyTop: 0x0e1c4a, skyHorizon: 0x6a86d8, glow: 0xffb890, sunBearing: 0, sunHeight: 5, sun: 0x9ab4ff, sunPower: 1.7, hemiSky: 0x93aaf0, hemiGround: 0x464e74, hemiPower: 2.7,
      fog: 0x40569a, fogNear: 40, fogFar: 720, seaLow: 0x1e2c5e, seaHigh: 0x8098e0, seaY: -50, exposure: 1.15, env: 1.5, bloom: 0.55, stars: 0.7, motes: 0.1, wind: [1, 0] }),
    end: look({ skyTop: 0x0a1438, skyHorizon: 0x4a64c0, glow: 0xd890a0, sunBearing: 0, sunHeight: 5, sun: 0x8aa4f8, sunPower: 1.6, hemiSky: 0x889ee8, hemiGround: 0x424a70, hemiPower: 2.7,
      fog: 0x344888, fogNear: 40, fogFar: 680, seaLow: 0x182452, seaHigh: 0x6a82d0, seaY: -50, exposure: 1.18, env: 1.5, bloom: 0.6, stars: 1, motes: 0.1, wind: [1, 0] }),
  },
  {
    key: 'crossing', name: 'The Crossing', weather: 'A thunderstorm over the city, then the storm breaks', rift: 0xb48cff,
    // (From 0.84.0, the finale.) The city at night under a storm: violet cloud lit by the lightning, red in the
    // haze; at the end the rain eases and a clear band opens over the sea.
    start: look({ skyTop: 0x16102e, skyHorizon: 0x5a2c5c, glow: 0xc04a6a, sunBearing: 60, sunHeight: 40, sun: 0xb8a8ff, sunPower: 1.4,
      hemiSky: 0x9a8ee0, hemiGround: 0x5a3c60, hemiPower: 3.2, fog: 0x3a2850, fogNear: 16, fogFar: 300, seaLow: 0x1a1428, seaHigh: 0x523a6a, seaY: -60,
      exposure: 1.2, env: 1.5, bloom: 0.65, stars: 0.1, rain: 1, wind: [3, 1.5], lightning: 5 }),
    end: look({ skyTop: 0x1a1a40, skyHorizon: 0x8a5a8a, glow: 0xff8a8a, sunBearing: 60, sunHeight: 30, sun: 0xd0c0ff, sunPower: 2, hemiSky: 0xa8a0e8, hemiGround: 0x60466a, hemiPower: 3.0,
      fog: 0x4a3a66, fogNear: 30, fogFar: 520, seaLow: 0x201a34, seaHigh: 0x6a5088, seaY: -60, exposure: 1.15, env: 1.5, bloom: 0.6, stars: 0.6, rain: 0.3, wind: [1.5, 0.5] }),
  },
]

const ca = new THREE.Color(), cb = new THREE.Color()
const mixHex = (a: number, b: number, t: number) => ca.setHex(a).lerp(cb.setHex(b), t).getHex()

/** Between two looks, `t` of the way. */
export function blend(a: Look, b: Look, t: number): Look {
  const out = { ...a } as Record<string, unknown>
  for (const key of Object.keys(a) as (keyof Look)[]) {
    const x = a[key], y = b[key]
    if (key === 'wind') out.wind = [a.wind[0] + (b.wind[0] - a.wind[0]) * t, a.wind[1] + (b.wind[1] - a.wind[1]) * t]
    else if (key === 'skyTop' || key === 'skyHorizon' || key === 'glow' || key === 'sun' || key === 'hemiSky' || key === 'hemiGround' || key === 'fog' || key === 'seaLow' || key === 'seaHigh') out[key] = mixHex(x as number, y as number, t)
    else out[key] = (x as number) + ((y as number) - (x as number)) * t
  }
  return out as Look
}
