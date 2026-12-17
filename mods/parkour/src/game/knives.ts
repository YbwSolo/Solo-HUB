/**
 * The knives (from 0.78.0): the butterfly the arms came with, and fixed blades held in the same hand. A fixed
 * blade cannot be flipped open and shut, so it has moves of its own, made in code (look/viewmodel.ts):
 *  - `toss`: thrown up out of the fist, turning end over end once, and caught by the handle;
 *  - `ring`: spun round the finger in its ring, twice (the karambit);
 *  - `twirl`: lifted and turned over along its length, the heavy blade shown on both sides (the kukri).
 * Every one of them is looked at (F) by turning it in the hand. From 0.85.0 a fixed blade is held on the hand itself
 * and every move of it (drawn, slashes, looked at, its trick) moves the arm, the wrist and the fingers: look/knifemoves.ts.
 *
 * `grip`: a nudge along the hand's knife bone (metres, + towards the blade) after the handle is set in the fist by
 * `hilt`; `pivot`: the
 * point of the knife (its own metres, laid along +x with the handle at +x) a move turns round. Camos and finishes
 * go on them as on the butterfly: a camo where the knife is coloured (its handle), or on the steel too.
 */
export type Knife = { key: string; name: string; line: string; file: string | null; move: 'flip' | 'toss' | 'ring' | 'twirl'; grip: number; pivot: [number, number, number]; /** Drawn this many times its model's size (the kukri is a machete). */ size?: number; /** Where its handle is along it (its own metres, before `size`): the fist closes on the middle of this, round the handle's own centre. */ hilt?: [number, number] }

export const KNIVES: Knife[] = [
  { key: 'butterfly', name: 'Butterfly', line: 'Flips open and shut', file: null, move: 'flip', grip: 0, pivot: [0, 0, 0] },
  { key: 'tactical', name: 'Tactical', line: 'Thrown up and caught', file: 'fps/knives/tactical.glb', move: 'toss', grip: 0, pivot: [0, 0, 0], hilt: [0.055, 0.14] },
  { key: 'karambit', name: 'Karambit', line: 'Spun round the finger', file: 'fps/knives/karambit.glb', move: 'ring', grip: 0, pivot: [0.088, 0.012, 0], hilt: [0.012, 0.07] },
  { key: 'kukri', name: 'Kukri', line: 'A machete: heavy, turned over', file: 'fps/knives/kukri.glb', move: 'twirl', grip: 0, pivot: [0.125, 0, 0], size: 1.25, hilt: [0.075, 0.185] },
]
export const knifeOf = (key: unknown) => KNIVES.find(k => k.key === key) ?? KNIVES[0]
