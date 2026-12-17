/**
 * The moves of a fixed blade (from 0.85.0), made here in code: the arm, the wrist and the fingers, laid over the
 * arms' standing pose (look/viewmodel.ts puts them on the bones). The butterfly's own clips are its flips; a fixed
 * blade has these instead. Nothing here comes from any other game's files: every move is these numbers.
 *
 * A pose is turns (radians) and shifts (metres, the arms' own room) away from standing:
 *  - `p`, `y`, `r`: the whole arm turned at the shoulder: up (+), to the left (+), rolled anticlockwise (+);
 *  - `e`: the elbow bent (+) or opened;
 *  - `wr`, `wp`, `wy`: the wrist rolled about the forearm, cocked up (+), turned left (+);
 *  - `x`, `yy`, `z`: the hand moved right, up, back (towards the eye);
 *  - `g`: the fingers: tighter (+), opened (-); `gi`: the index finger more than that (-: straightened, for a
 *    karambit to spin round it).
 * A move is keys at times; between two keys the pose eases from one to the next. A key leaves out what is at rest.
 */
export type Pose = { p: number; y: number; r: number; e: number; wr: number; wp: number; wy: number; x: number; yy: number; z: number; g: number; gi: number }
export type Key = [number, Partial<Pose>]
/** What the knife itself does in the hand, and when (look/viewmodel.ts `moveKnife`). */
export type Spin = { kind: 'toss' | 'ring' | 'twirl'; at: number; dur: number; /** Whole turns (toss, ring). */ turns?: number; /** How high a toss goes above the hand (metres). */ height?: number }
export type Move = { dur: number; keys: Key[]; spin?: Spin; sound: 'draw' | 'attack' | 'inspect' | 'trick' }

const CH: (keyof Pose)[] = ['p', 'y', 'r', 'e', 'wr', 'wp', 'wy', 'x', 'yy', 'z', 'g', 'gi']
export const REST: Pose = { p: 0, y: 0, r: 0, e: 0, wr: 0, wp: 0, wy: 0, x: 0, yy: 0, z: 0, g: 0, gi: 0 }

/** The pose `t` seconds into move `m` (written into `out`). Keys are in order of time; the first is at 0. */
export function poseAt(m: Move, t: number, out: Pose = { ...REST }): Pose {
  const k = m.keys
  let i = 0
  while (i < k.length - 1 && k[i + 1][0] <= t) i++
  const a = k[i], b = k[Math.min(i + 1, k.length - 1)]
  const span = b[0] - a[0], u = span > 0 ? Math.min(1, Math.max(0, (t - a[0]) / span)) : 1, s = u * u * (3 - 2 * u)
  for (const c of CH) { const va = a[1][c] ?? 0, vb = b[1][c] ?? 0; out[c] = va + (vb - va) * s }
  return out
}

const end = (dur: number): Key => [dur, {}]

/** Brought up into view, from low and turned over. */
const DRAW: Record<string, Move> = {
  tactical: { dur: 0.75, sound: 'draw', spin: { kind: 'toss', at: 0.12, dur: 0.42, height: 0.14 }, keys: [
    [0, { p: -0.9, y: -0.25, wr: 1.3, wp: -0.5, g: -0.5 }], [0.22, { p: -0.25, wr: 0.5, g: -0.6 }], [0.5, { p: 0.08, wr: -0.12, wp: 0.12, g: 0.4 }], [0.62, { p: -0.03, g: 0.15 }], end(0.75)] },
  karambit: { dur: 0.85, sound: 'draw', spin: { kind: 'ring', at: 0.15, dur: 0.55, turns: 1 }, keys: [
    [0, { p: -0.95, y: 0.15, wr: -1.2, wy: 0.4, g: -0.2, gi: -0.8 }], [0.2, { p: -0.25, wr: -0.6, wp: 0.3, g: -0.5, gi: -1 }], [0.45, { p: 0.05, wr: 0.3, wp: 0.1, g: -0.5, gi: -1 }], [0.66, { p: 0.06, wr: 0.1, wy: -0.15, g: 0.35 }], [0.76, { p: -0.02 }], end(0.85)] },
  kukri: { dur: 0.9, sound: 'draw', keys: [
    [0, { p: -0.8, y: -0.4, wr: 0.9, wp: 0.6, e: 0.3 }], [0.3, { p: 0.25, y: -0.15, wr: 0.4, wp: 0.5, e: 0.4, z: 0.02 }], [0.55, { p: 0.12, wr: -0.25, wp: -0.35 }], [0.72, { p: -0.05, wp: 0.06 }], end(0.9)] },
}

/** The slashes, in turn: a fixed blade cuts with the whole arm. */
const ATTACKS: Record<string, Move[]> = {
  tactical: [
    // Forehand, right to left, the wrist turning over the cut.
    { dur: 0.48, sound: 'attack', keys: [[0, {}], [0.08, { y: -0.12, p: 0.16, wr: -0.5, wy: -0.35, e: 0.25, g: 0.4 }], [0.2, { y: 0.55, p: -0.12, wr: 0.45, wy: 0.4, e: -0.15, g: 0.5 }], [0.3, { y: 0.62, p: -0.16, wr: 0.55, wy: 0.45, g: 0.4 }], end(0.48)] },
    // Backhand, left to right and a little up.
    { dur: 0.48, sound: 'attack', keys: [[0, {}], [0.09, { y: 0.4, p: -0.05, wr: 0.7, wy: 0.35, e: 0.35, g: 0.4 }], [0.21, { y: -0.16, p: 0.16, wr: -0.35, wy: -0.45, e: -0.1, g: 0.5 }], [0.31, { y: -0.18, p: 0.17, wr: -0.4, wy: -0.3, g: 0.4 }], end(0.48)] },
    // A straight stab, the wrist locked.
    { dur: 0.42, sound: 'attack', keys: [[0, {}], [0.08, { z: 0.035, p: 0.05, e: 0.35, wp: 0.1, g: 0.5 }], [0.17, { z: -0.07, p: 0.1, y: 0.12, e: -0.35, wp: -0.15, g: 0.6 }], [0.25, { z: -0.07, p: 0.1, y: 0.12, e: -0.35, g: 0.5 }], end(0.42)] },
  ],
  karambit: [
    // A hooking rip across, the wrist rolling the claw through.
    { dur: 0.5, sound: 'attack', keys: [[0, {}], [0.09, { y: -0.12, p: 0.08, wr: -0.8, wy: -0.4, e: 0.3, g: 0.4 }], [0.22, { y: 0.55, p: -0.1, wr: 0.7, wy: 0.5, e: -0.1, g: 0.6 }], [0.32, { y: 0.6, p: -0.14, wr: 0.9, wy: 0.5, g: 0.4 }], end(0.5)] },
    // An upward rip, low to high.
    { dur: 0.5, sound: 'attack', keys: [[0, {}], [0.09, { p: -0.35, y: 0.15, wr: 0.5, wp: -0.5, e: 0.2, g: 0.4 }], [0.22, { p: 0.16, y: 0.02, wr: -0.4, wp: 0.6, e: -0.15, g: 0.6 }], [0.32, { p: 0.2, y: 0, wr: -0.5, wp: 0.6, g: 0.4 }], end(0.5)] },
  ],
  kukri: [
    // A chop, from up by the head down through.
    { dur: 0.62, sound: 'attack', keys: [[0, {}], [0.14, { p: 0.55, y: -0.15, wp: 0.7, wr: 0.2, e: 0.45, z: 0.02, g: 0.4 }], [0.3, { p: -0.5, y: 0.15, wp: -0.55, wr: -0.1, e: -0.15, g: 0.6 }], [0.42, { p: -0.55, y: 0.18, wp: -0.6, g: 0.5 }], end(0.62)] },
    // A wide cleave, right across, the weight carrying the arm on.
    { dur: 0.62, sound: 'attack', keys: [[0, {}], [0.15, { y: -0.15, p: 0.22, wr: -0.6, wy: -0.45, e: 0.4, g: 0.4 }], [0.31, { y: 0.7, p: -0.08, wr: 0.5, wy: 0.5, e: -0.1, g: 0.6 }], [0.43, { y: 0.78, p: -0.1, wr: 0.6, wy: 0.55, g: 0.5 }], end(0.62)] },
  ],
}

/** F: brought in to the middle and turned to show one side and the other, then a trick, and back. */
const LOOK: Record<string, Move> = {
  tactical: { dur: 3.2, sound: 'inspect', spin: { kind: 'toss', at: 2.1, dur: 0.6, height: 0.3, turns: 2 }, keys: [
    [0, {}], [0.45, { y: 0.3, p: 0.22, x: -0.015, z: 0.02, wr: 1.25, wp: 0.2, e: 0.25 }], [1.0, { y: 0.32, p: 0.24, x: -0.015, z: 0.02, wr: 1.4, wp: 0.28, e: 0.25 }],
    [1.45, { y: 0.28, p: 0.2, x: -0.012, z: 0.02, wr: -0.75, wp: 0.1, wy: 0.3, e: 0.2 }], [1.85, { y: 0.26, p: 0.18, x: -0.01, z: 0.015, wr: -0.85, wp: 0.1, wy: 0.35, e: 0.2 }],
    [2.0, { y: 0.18, p: 0.12, wr: -0.3, wp: -0.35, g: 0.4 }], [2.12, { y: 0.15, p: 0.3, wr: -0.1, wp: 0.45, g: -0.8, gi: -0.2 }], [2.45, { y: 0.1, p: 0.12, wp: 0.1, g: -0.9 }], [2.62, { y: 0.08, p: 0.18, wp: 0.15, g: -0.9 }], [2.7, { y: 0.08, p: 0.1, g: 0.5 }], [2.82, { p: -0.08, wp: -0.1, g: 0.3 }], end(3.2)] },
  karambit: { dur: 3.2, sound: 'inspect', spin: { kind: 'ring', at: 2.05, dur: 0.8, turns: 2 }, keys: [
    [0, {}], [0.45, { y: 0.3, p: 0.2, x: -0.015, z: 0.02, wr: -1.2, wp: 0.25, e: 0.25 }], [1.0, { y: 0.32, p: 0.22, x: -0.015, z: 0.02, wr: -1.35, wp: 0.3, e: 0.25 }],
    [1.45, { y: 0.26, p: 0.2, x: -0.012, z: 0.02, wr: 0.8, wp: 0.05, wy: -0.25, e: 0.2 }], [1.9, { y: 0.24, p: 0.18, x: -0.01, z: 0.015, wr: 0.9, wy: -0.3, e: 0.2 }],
    [2.0, { y: 0.15, p: 0.12, wr: 0.2, wy: 0.2, g: -0.5, gi: -1 }], [2.25, { y: 0.14, p: 0.14, wr: 0.45, wy: 0.3, g: -0.6, gi: -1.05 }], [2.5, { y: 0.12, p: 0.1, wr: 0.05, wy: -0.1, g: -0.6, gi: -1.05 }], [2.75, { y: 0.1, p: 0.12, wr: 0.4, wy: 0.25, g: -0.6, gi: -1 }], [2.92, { y: 0.04, g: 0.35 }], end(3.2)] },
  kukri: { dur: 3.4, sound: 'inspect', spin: { kind: 'twirl', at: 2.1, dur: 0.8 }, keys: [
    [0, {}], [0.5, { y: 0.35, p: 0.15, x: -0.02, z: 0.025, wr: 1.3, wp: 0.15, e: 0.3 }], [1.1, { y: 0.37, p: 0.17, x: -0.02, z: 0.025, wr: 1.45, wp: 0.2, e: 0.3 }],
    [1.55, { y: 0.3, p: 0.25, x: -0.015, z: 0.02, wr: -0.6, wp: 0.45, wy: 0.25, e: 0.25 }], [2.0, { y: 0.28, p: 0.25, x: -0.012, z: 0.02, wr: -0.7, wp: 0.5, wy: 0.25, e: 0.25 }],
    [2.25, { y: 0.15, p: 0.3, wr: -0.2, wp: 0.2, g: -0.2 }], [2.75, { y: 0.08, p: 0.2, wr: 0.2, g: -0.3 }], [3.0, { p: -0.04, wp: -0.1, g: 0.3 }], end(3.4)] },
}

/** The trick of each (and, running, now and then): short, and back into the hand. */
const TRICK: Record<string, Move> = {
  // Popped up out of the fist, the hand open under it, and caught with a dip.
  // Dipped, flicked up from the wrist: the hand opens and lets go, the knife spins twice over the hand, and the hand
  // comes up under it and closes on the handle as it lands, the weight taking it down a little.
  tactical: { dur: 1.15, sound: 'trick', spin: { kind: 'toss', at: 0.16, dur: 0.66, height: 0.32, turns: 2 }, keys: [
    [0, {}], [0.1, { p: -0.14, wp: -0.45, wr: -0.15, g: 0.45 }], [0.17, { p: 0.2, wp: 0.5, wr: 0.1, g: -0.4 }], [0.24, { p: 0.16, wp: 0.3, g: -0.9, gi: -0.2 }],
    [0.55, { p: 0.06, wp: 0.05, g: -0.9 }], [0.74, { p: 0.15, wp: 0.15, g: -0.85 }], [0.82, { p: 0.08, wp: 0.05, g: 0.55 }], [0.92, { p: -0.1, wp: -0.15, g: 0.4 }], [1.03, { p: 0.02, g: 0.1 }], end(1.15)] },
  // Wrist cocked out, the claw spun twice round the finger, snapped back in.
  // The hand opens and the index finger straightens through the ring; the claw goes round it twice, the wrist
  // rolling with each turn to keep it going, and the hand closes on it as it comes back.
  karambit: { dur: 1.05, sound: 'trick', spin: { kind: 'ring', at: 0.12, dur: 0.75, turns: 2 }, keys: [
    [0, {}], [0.1, { y: -0.08, wy: -0.25, wr: 0.2, g: -0.5, gi: -1 }], [0.3, { y: -0.04, p: 0.06, wy: 0.15, wr: 0.5, g: -0.6, gi: -1.05 }], [0.5, { y: 0, p: 0.08, wy: -0.1, wr: 0.05, g: -0.6, gi: -1.05 }],
    [0.7, { y: 0.02, p: 0.06, wy: 0.15, wr: 0.45, g: -0.6, gi: -1 }], [0.88, { y: -0.03, wy: -0.15, wr: 0.1, g: 0.45 }], end(1.05)] },
  // Lifted, turned over along its length with the wrist circling under it, and set back.
  kukri: { dur: 1.15, sound: 'trick', spin: { kind: 'twirl', at: 0.15, dur: 0.75 }, keys: [
    [0, {}], [0.15, { p: 0.2, wp: 0.2, e: 0.2, g: -0.2 }], [0.4, { p: 0.25, wr: 0.6, wy: 0.25, g: -0.3 }], [0.65, { p: 0.22, wr: -0.5, wy: -0.25, g: -0.3 }], [0.9, { p: -0.06, wp: -0.15, g: 0.4 }], end(1.15)] },
}

export const knifeMoves = (key: string) => ({ draw: DRAW[key], attacks: ATTACKS[key] ?? [], look: LOOK[key], trick: TRICK[key] })
/** Every move, by name, for the checks and the stills. */
export const ALL_MOVES = (key: string): Record<string, Move> => {
  const m = knifeMoves(key), out: Record<string, Move> = {}
  if (m.draw) out.draw = m.draw
  m.attacks.forEach((a, i) => { out['attack' + (i + 1)] = a })
  if (m.look) out.look = m.look
  if (m.trick) out.trick = m.trick
  return out
}
