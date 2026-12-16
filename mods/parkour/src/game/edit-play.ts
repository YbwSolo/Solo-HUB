import { LIMITS, PORTAL_COLOUR, type Added, type Edit, type Vec } from './edit'

/**
 * What the things that do something (game/edit.ts, `DOERS`) do when a map is played: the rules alone, with no
 * page and no drawing, so that they can be checked by themselves (scripts/edit-checks.ts). main.ts asks these
 * each step of the game while a map is played from the editor, and does what they say with the game's own
 * machinery (the mover's launch and boost, its teleport).
 *
 * A way faced is a turn about the vertical, as everywhere in the game: turned by `t`, a thing faces
 * (-sin t, 0, -cos t).
 */
export const PLAY = {
  /** How near a checkpoint's post your feet must come (metres). */
  reach: 2.5,
  /** A finish gate's and a portal's ring: how big across at size 1 (their radius), and how high their middle is above their foot. */
  gate: 2.2, ring: 1.5,
  /** A pad at size 1: half its width, half its length, and how far above or below it your feet may be. */
  padWide: 1.5, padLong: 2, padNear: 0.6, bounceHalf: 1.5,
  /** After a portal, how long before another takes you (seconds): its exit may stand in front of one. */
  again: 0.6,
  /** How hard the game pulls on someone thrown up (the mover's own): what a height comes to as a speed. */
  pull: 19,
  /** A player, for what touches them: how wide either side of the middle, and the heights (above the feet) tried. */
  wide: 0.35, body: [0.02, 0.85, 1.65],
}
/** The speed upward that carries someone `metres` up. */
export const upFor = (metres: number) => Math.sqrt(2 * PLAY.pull * Math.max(0, metres))
/** The way a thing faces. */
export const facing = (turn: number): Vec => [-Math.sin(turn), 0, -Math.cos(turn)]

export type Doing = { start: Added | null; checkpoints: Added[]; finishes: Added[]; portals: { way: Added; out: Added }[]; boosts: Added[]; bounces: Added[]; deadly: Added[] }
/** Everything in an edit that does something, sorted out once (when the edit changes, not each step). */
export function doingOf(edit: Edit): Doing {
  const of = (kind: string) => edit.added.filter(a => a.kind === kind)
  const portals: Doing['portals'] = []
  for (const way of of('portal')) { const out = edit.added.find(a => a.kind === 'exit' && a.of === way.id); if (out) portals.push({ way, out }) }
  return { start: of('start')[0] ?? null, checkpoints: of('checkpoint'), finishes: of('finish'), portals, boosts: of('boost'), bounces: of('bounce'), deadly: edit.added.filter(a => a.deadly && !!a.size) }
}
/** Has an edit anything that does something? */
export const doesAnything = (d: Doing) => !!d.start || d.checkpoints.length + d.finishes.length + d.portals.length + d.boosts.length + d.bounces.length + d.deadly.length > 0

/** Are these feet on this pad? (A booster is longer than it is wide, along the way it faces; a bounce pad is square.) */
export function onPad(pad: Added, feet: Vec) {
  const dx = feet[0] - pad.at[0], dz = feet[2] - pad.at[2], c = Math.cos(pad.turn), s = Math.sin(pad.turn)
  const across = dx * c - dz * s, along = dx * s + dz * c
  const wide = (pad.kind === 'bounce' ? PLAY.bounceHalf : PLAY.padWide) * pad.scale, long = (pad.kind === 'bounce' ? PLAY.bounceHalf : PLAY.padLong) * pad.scale
  return Math.abs(across) < wide && Math.abs(along) < long && Math.abs(feet[1] - pad.at[1]) < PLAY.padNear
}
/** The middle of a gate or a ring standing on its foot, and how big it is. */
export function ringOf(thing: Added): { mid: Vec; r: number } {
  const r = (thing.kind === 'finish' ? PLAY.gate : PLAY.ring) * thing.scale
  return { mid: [thing.at[0], thing.at[1] + r, thing.at[2]], r }
}
/** Is a body (its middle) inside a gate or a ring? */
export function inRing(thing: Added, body: Vec) {
  const { mid, r } = ringOf(thing)
  return Math.hypot(body[0] - mid[0], body[1] - mid[1], body[2] - mid[2]) < r
}
/** The portal a body is in, if any. */
export const portalAt = (d: Doing, body: Vec) => d.portals.find(p => inRing(p.way, body)) ?? null
/**
 * Through a portal: where you come out (your feet, just above its exit), the way you face, and how you are
 * moving: as fast along the ground as you went in, but the way the exit faces; rising or falling as you were.
 */
export function through(out: Added, vel: Vec): { at: Vec; yaw: number; vel: Vec } {
  const speed = Math.hypot(vel[0], vel[2]), f = facing(out.turn)
  return { at: [out.at[0], out.at[1] + 0.05, out.at[2]], yaw: out.turn, vel: [f[0] * speed, vel[1], f[2] * speed] }
}
/** The checkpoint these feet have reached, if it is not the one already held. */
export function reached(d: Doing, held: string | null, feet: Vec) {
  return d.checkpoints.find(c => c.id !== held && Math.hypot(feet[0] - c.at[0], feet[1] - c.at[1], feet[2] - c.at[2]) < PLAY.reach) ?? null
}
/** The finish a body has gone through, if any. */
export const finishAt = (d: Doing, body: Vec) => d.finishes.find(f => inRing(f, body)) ?? null
/** What a booster does: the way it sends you, how fast, and (a speed jump) how fast upward. */
export function boostOf(pad: Added): { dir: Vec; speed: number; up: number } {
  return { dir: facing(pad.turn), speed: pad.speed ?? 20, up: pad.lift ? upFor(pad.lift) : 0 }
}
/** A portal's colour (its exit's too). */
export const colourOf = (portal: Added) => portal.colour ?? PORTAL_COLOUR

/**
 * Where a piece that moves is at time `t` (seconds since play began, or since a race's GO): there and back again
 * from where it was put to `go` away, at its pace, waiting at each end. A plain function of time, so that
 * everyone in a room sees it in the same place. `out` gets the offset from where it was put; returns its speed
 * along the way (metres a second, signed: + going out, - coming back).
 */
export function moverAt(a: { go?: Vec; rate?: number; wait?: number }, t: number, out: Vec): number {
  const go = a.go ?? [0, 0, 0], len = Math.hypot(...go), rate = a.rate ?? LIMITS.rate[2], wait = a.wait ?? LIMITS.wait[2]
  if (len < 1e-6) { out[0] = out[1] = out[2] = 0; return 0 }
  const run = len / rate, period = 2 * (run + wait), u = ((t % period) + period) % period
  let f: number, v = 0
  if (u < wait) f = 0
  else if (u < wait + run) { f = (u - wait) / run; v = rate }
  else if (u < 2 * wait + run) f = 1
  else { f = 1 - (u - 2 * wait - run) / run; v = -rate }
  out[0] = go[0] * f; out[1] = go[1] * f; out[2] = go[2] * f
  return v
}

/**
 * Is a player touching a deadly piece (from 0.62.0)? The player is taken as a body standing on `feet`, as wide as
 * the mover and as tall as it stands; the piece is where it was put, moved by `off` (a piece that moves: `moverAt`),
 * turned and tipped as it is drawn (Y, then X, then Z). A block, a floor and a wall are their box; a pillar is
 * round; a ramp is the wedge it is (rising to its far edge, -z); a plane is a sheet. Standing on one counts.
 */
export function touches(a: Added, off: Vec, feet: Vec, spun = 0): boolean {
  const [w, h, d] = a.size ?? [1, 1, 1], side = PLAY.wide, up = 0.12
  const cy = Math.cos(-(a.turn + spun)), sy = Math.sin(-(a.turn + spun)), cx = Math.cos(-(a.tilt?.[0] ?? 0)), sx = Math.sin(-(a.tilt?.[0] ?? 0)), cz = Math.cos(-(a.tilt?.[1] ?? 0)), sz = Math.sin(-(a.tilt?.[1] ?? 0))
  for (const lift of PLAY.body) {
    const px = feet[0] - a.at[0] - off[0], py = feet[1] + lift - a.at[1] - off[1], pz = feet[2] - a.at[2] - off[2]
    // Into the piece's own frame: undo its turn, then its tilt.
    const x1 = px * cy + pz * sy, z1 = -px * sy + pz * cy
    const y2 = py * cx - z1 * sx, z = py * sx + z1 * cx
    const x = x1 * cz - y2 * sz, y = x1 * sz + y2 * cz
    if (y < -up || y > h + up) continue
    if (a.kind === 'plane') { if (Math.abs(x) < w / 2 + side && Math.abs(z) < side) return true; continue }
    if (a.kind === 'pillar') { if ((x / (w / 2 + side)) ** 2 + (z / (d / 2 + side)) ** 2 < 1) return true; continue }
    if (Math.abs(x) > w / 2 + side || Math.abs(z) > d / 2 + side) continue
    if (a.kind === 'ramp' && y > h * (0.5 - Math.max(-d / 2, Math.min(d / 2, z)) / d) + up) continue
    return true
  }
  return false
}

/** How far a spinning piece has turned at time `t` (radians, not wrapped: a step's change is the new less the old). */
export const spinAt = (a: { spin?: number }, t: number) => (a.spin ?? 0) * Math.PI / 180 * t
