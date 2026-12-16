import { FACTORY, type Finish } from '../look/viewmodel'
import { DEFAULT_VOLUMES, type Volumes } from '../audio/sound'
import { DEFAULT_LOOK, SKIN_TONES, cleanLook, type RunnerLook } from '../look/runner'

/** What the player has chosen, kept on this computer: the knife's camo and finish, their skin, what is on the screen. */
export type Prefs = {
  /** The title worn (game/titles.ts: a key), or none. */
  title?: string
  /** The knife held (game/knives.ts: a key; from 0.78.0), or the butterfly. */
  knife?: string
  /** A camo's key (public/camos/camos.json), 'steel' for bare metal handles, or '' for the knife as it comes. */
  camo: string
  /** Where the camo goes: the handles only, or the blade too. */
  wrap: 'handles' | 'full'
  /** The knife's finish, and which ready-made one it started as ('' once changed by hand). */
  finish: Finish
  finishKey: string
  /** Which of the skins (`SKINS`) the runner's skin is nearest: the arms and the body are one skin, `runner.skin`. */
  skin: number
  /** The arms' skin and the runner's have been made one (they were chosen apart before 0.40.0). */
  oneSkin?: boolean
  /** A tattoo's key (look/tattoos.ts), or '' for bare arms. */
  tattoo: string
  minimap: boolean
  speed: boolean
  arms: boolean
  /** Your own runner's body under you when you look down. */
  body: boolean
  crosshair: boolean
  /** The frame rate, written in a corner: frames a second, and the slowest frame of the last half second. */
  fps: boolean
  /** Your best run, run beside you; and the lines that teach the moves the first time you meet them. */
  ghost: boolean
  hints: boolean
  /** Looking up and down the other way round; flashes of light toned down. */
  invertY: boolean
  calm: boolean
  /** How your runner looks: to the others in a race, as your ghost, in your photographs. */
  runner: RunnerLook
  /** The player has made their runner (the first thing the game asks of a new player). */
  made: boolean
  /** How loud: everything, effects, the weather and places, the music. 0 to 1 each. */
  volumes: Volumes
}
export const DEFAULT_PREFS: Prefs = { camo: '', wrap: 'handles', finish: { ...FACTORY }, finishKey: 'factory', skin: 0, tattoo: '', minimap: true, speed: true, arms: true, body: true, crosshair: true, fps: false, ghost: true, hints: true, invertY: false, calm: false, made: false, runner: { ...DEFAULT_LOOK }, volumes: { ...DEFAULT_VOLUMES } }
const KEY = 'runaway-prefs'
export function loadPrefs(): Prefs {
  let prefs: Prefs
  try { const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}'); prefs = { ...DEFAULT_PREFS, ...kept, finish: { ...FACTORY, ...(kept.finish ?? {}) }, volumes: { ...DEFAULT_VOLUMES, ...(kept.volumes ?? {}) }, runner: cleanLook(kept.runner) } } catch { prefs = { ...DEFAULT_PREFS, finish: { ...FACTORY }, volumes: { ...DEFAULT_VOLUMES }, runner: { ...DEFAULT_LOOK } } }
  // One skin: where the two were chosen apart, the body's is kept if the runner has a body with skin to see,
  // and the arms' if it is a figure of light.
  if (!prefs.oneSkin) { if (prefs.runner.figure !== 'ped') prefs.runner = { ...prefs.runner, skin: SKIN_TONES[prefs.skin] ?? prefs.runner.skin }; prefs.oneSkin = true }
  prefs.skin = nearestSkin(prefs.runner.skin)
  return prefs
}
export function savePrefs(prefs: Prefs) { try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* not kept */ } }

/** The skins, lightest first: each is the colour of the same place in `SKIN_TONES` (the runner's body and the arms alike). */
export const SKINS: { name: string }[] = [{ name: 'Light' }, { name: 'Warm' }, { name: 'Tan' }, { name: 'Brown' }, { name: 'Deep' }, { name: 'Dark' }]
/** Which skin a colour is nearest. */
export function nearestSkin(colour: number) {
  let best = 0, least = Infinity
  SKIN_TONES.forEach((t, i) => { const d = ((t >> 16) - (colour >> 16)) ** 2 + (((t >> 8) & 255) - ((colour >> 8) & 255)) ** 2 + ((t & 255) - (colour & 255)) ** 2; if (d < least) { least = d; best = i } })
  return best
}

/** Ready-made finishes for the knife. `camo` (if given) is put on with it: 'steel' strips the handles to bare metal. */
export const FINISHES: { key: string; name: string; camo?: string; finish: Finish }[] = [
  { key: 'factory', name: 'Factory', finish: { ...FACTORY } },
  { key: 'satin', name: 'Satin', finish: { ...FACTORY, metal: 0.35, polish: 0.4 } },
  { key: 'stealth', name: 'Stealth', finish: { ...FACTORY, metal: 0.1, polish: 0.12, tint: 0x30333a } },
  { key: 'chrome', name: 'Chrome', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 1, tint: 0xffffff } },
  { key: 'black-chrome', name: 'Black chrome', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 0.96, tint: 0x4a4d57 } },
  { key: 'gold', name: 'Gold', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 0.94, tint: 0xffc35a } },
  { key: 'rose-gold', name: 'Rose gold', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 0.93, tint: 0xffa890 } },
  { key: 'candy', name: 'Candy coat', finish: { ...FACTORY, metal: 0.7, polish: 0.75, coat: 1 } },
  { key: 'pearl', name: 'Pearl', camo: 'steel', finish: { ...FACTORY, metal: 0.25, polish: 0.8, coat: 1, pearl: 1, tint: 0xf4f0ff } },
  { key: 'oil', name: 'Oil slick', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 0.9, pearl: 1, tint: 0x6a6f80 } },
  { key: 'neon', name: 'Neon pulse', finish: { ...FACTORY, metal: 0.4, polish: 0.7, glow: 0xff2aa0, glowPower: 2.4, glowOn: 'inlay', pulse: true } },
  { key: 'toxic', name: 'Toxic', finish: { ...FACTORY, metal: 0.3, polish: 0.5, tint: 0xd8ffd0, glow: 0x4dff6a, glowPower: 1.1 } },
  { key: 'ember', name: 'Ember', finish: { ...FACTORY, metal: 0.2, polish: 0.3, tint: 0x55504c, glow: 0xff6a1a, glowPower: 2.6, glowOn: 'inlay', pulse: true } },
  { key: 'ice', name: 'Ice', camo: 'steel', finish: { ...FACTORY, metal: 0.8, polish: 0.9, pearl: 0.6, tint: 0xdff4ff, glow: 0x39d5ff, glowPower: 1.4, glowOn: 'blade' } },
  // Earned, every one (game/earn.ts): steel that is lit from inside.
  { key: 'voltage', name: 'Voltage', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 0.95, tint: 0xcfe6ff, glow: 0x3a8bff, glowPower: 2.2, glowOn: 'blade', pulse: true } },
  { key: 'magma', name: 'Magma', camo: 'steel', finish: { ...FACTORY, metal: 0.2, polish: 0.25, tint: 0x2a2220, glow: 0xff3b12, glowPower: 3, glowOn: 'blade', pulse: true } },
  { key: 'phantom', name: 'Phantom', camo: 'steel', finish: { ...FACTORY, metal: 0.3, polish: 0.85, coat: 1, pearl: 0.8, tint: 0xf2ecff, glow: 0x9a5cff, glowPower: 2, glowOn: 'inlay' } },
  { key: 'royal', name: 'Royal', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 0.94, tint: 0xffc35a, glow: 0xb04cff, glowPower: 1.8, glowOn: 'inlay' } },
  { key: 'solar', name: 'Solar flare', camo: 'steel', finish: { ...FACTORY, metal: 0.9, polish: 0.9, tint: 0xfff0c8, glow: 0xffb21a, glowPower: 2.6, glowOn: 'blade', pulse: true } },
  { key: 'void', name: 'Void', camo: 'steel', finish: { ...FACTORY, metal: 1, polish: 0.97, pearl: 1, tint: 0x16171c, glow: 0x7df9ff, glowPower: 2.6, glowOn: 'inlay', pulse: true } },
]
