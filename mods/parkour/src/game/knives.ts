/**
 * The knives (from 0.78.0): the butterfly the arms came with, and fixed blades held in the same hand, on the
 * butterfly's own bone. From 0.87.0 every knife moves with the butterfly's own hand-made moves (fps/arms.json):
 * the draw, the slashes, the look (F; for a fixed blade `look`, the butterfly's turning it over before it is shut),
 * and of the tricks only those in `tricks`: the ones where the fist stays closed while the knife turns in it (in
 * the others the hand opens wide to throw the butterfly's handles, and a fixed blade would hang in the air).
 *
 * `grip`: a nudge along the hand's knife bone (metres, + towards the blade) after the handle is set in the fist by
 * `hilt`; `pivot`: the point of the knife (its own metres, laid along +x with the handle at +x) it turns round.
 * Camos and finishes go on them as on the butterfly: a camo where the knife is coloured (its handle), or on the
 * steel too.
 */
export type Knife = { key: string; name: string; line: string; file: string | null; /** The butterfly's tricks this knife does. */ tricks: string[]; grip: number; pivot: [number, number, number]; /** Drawn this many times its model's size (the kukri is a machete). */ size?: number; /** Where its handle is along it (its own metres, before `size`): the fist closes on the middle of this, round the handle's own centre. */ hilt?: [number, number]; /** How much of the butterfly's turning in the hand it follows (1: all; the heavy kukri less). */ turn?: number; /** Then moved this far across the fist (its own y and z, metres), to sit in the palm rather than on the fingers. */ seat?: [number, number] }

export const KNIVES: Knife[] = [
  { key: 'butterfly', name: 'Butterfly', line: 'Flips open and shut', file: null, tricks: ['trick1', 'trick2', 'trick3', 'trick4'], grip: 0, pivot: [0, 0, 0] },
  { key: 'tactical', name: 'Tactical', line: 'Spun through the fingers', file: 'fps/knives/tactical.glb', tricks: ['trick2', 'trick4'], grip: 0, pivot: [0, 0, 0], hilt: [0.055, 0.14], seat: [0, 0.013] },
  { key: 'karambit', name: 'Karambit', line: 'Spun round the finger', file: 'fps/knives/karambit.glb', tricks: ['trick4', 'trick2'], grip: 0, pivot: [0.088, 0.012, 0], hilt: [0.012, 0.07], seat: [0.008, -0.037] },
  { key: 'kukri', name: 'Kukri', line: 'A machete: heavy, turned over', file: 'fps/knives/kukri.glb', tricks: ['trick2', 'trick4'], turn: 0.7, grip: 0, pivot: [0.125, 0, 0], size: 1.25, hilt: [0.075, 0.185] },
]
/** The knife everyone has (from 0.88.0; the butterfly is now the rarest thing in the cases). */
export const DEFAULT_KNIFE = 'tactical'
export const knifeOf = (key: unknown) => KNIVES.find(k => k.key === key) ?? KNIVES.find(k => k.key === DEFAULT_KNIFE)!
