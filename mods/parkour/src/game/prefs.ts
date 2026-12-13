/** What the player has chosen, kept on this computer: the knife's camo, their skin, what is on the screen. */
export type Prefs = {
  /** A camo's key (public/camos/camos.json), or '' for the knife as it comes. */
  camo: string
  /** Where the camo goes: the handles only, or the blade too. */
  wrap: 'handles' | 'full'
  skin: number
  /** A tattoo's key (look/tattoos.ts), or '' for bare arms. */
  tattoo: string
  minimap: boolean
  speed: boolean
  arms: boolean
  crosshair: boolean
}
export const DEFAULT_PREFS: Prefs = { camo: '', wrap: 'handles', skin: 0, tattoo: '', minimap: true, speed: true, arms: true, crosshair: true }
const KEY = 'runaway-prefs'
export function loadPrefs(): Prefs {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { ...DEFAULT_PREFS } }
}
export function savePrefs(prefs: Prefs) { try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* not kept */ } }

/** Skin tones: what the arms' own colour is multiplied by. */
export const SKINS: { name: string; tint: number }[] = [
  { name: 'Light', tint: 0xffffff }, { name: 'Warm', tint: 0xf0cdb0 }, { name: 'Tan', tint: 0xd6a67e },
  { name: 'Brown', tint: 0xa87550 }, { name: 'Deep', tint: 0x74503a }, { name: 'Dark', tint: 0x4f3628 },
]
