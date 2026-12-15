/**
 * Emotes: a short move the runner you made does where it stands, when a race or a round is over (and on the
 * Runner page, to see it). They are made here, in code, as turns of a handful of the body's bones laid over its
 * standing pose: no clip is played. Each says, for a moment `t` (seconds in) and how far into it the body is
 * (`u`, 0 to 1, eased in and out), which bones turn and by how much: radians about x, y and z, axes that lie
 * along the body's own at rest (x to its left, y up, z ahead) and are carried with the bone. For an arm that
 * hangs: x swings it ahead (negative) or back, z lifts it out to the side (positive for the left arm, negative
 * for the right) and y twists it along its length. For the spine and the neck: x bends forward.
 *
 * Each was looked at on the runner from four sides before it was kept (ROADMAP, "Emotes").
 * An emote goes between players as its key (in the runner's look), never as anything else.
 */
export type Turn = [bone: string, x: number, y: number, z: number]
export type Emote = { key: string; name: string; seconds: number; pose: (u: number, t: number) => Turn[] }

const arm = (side: 'L' | 'R') => ({ upper: `SKEL_${side}_UpperArm`, fore: `SKEL_${side}_Forearm`, clav: `SKEL_${side}_Clavicle` })
const L = arm('L'), R = arm('R')
export const EMOTES: Emote[] = [
  { key: 'armsup', name: 'Arms up', seconds: 2.4, pose: (u, t) => { const pump = Math.sin(t * 8) * 0.1 * u; return [
    [L.upper, -0.6 * u, 0, (2.2 + pump) * u], [R.upper, -0.6 * u, 0, -(2.2 + pump) * u], [L.fore, 0, 0, -0.3 * u], [R.fore, 0, 0, 0.3 * u],
    ['SKEL_Spine2', -0.05 * u, 0, 0], ['SKEL_Neck_1', -0.15 * u, 0, 0],
  ] } },
  { key: 'point', name: 'Point', seconds: 2.2, pose: u => [
    [R.upper, -1.5 * u, 0, 0], [L.upper, 0, 0.6 * u, 0.7 * u], [L.fore, 0, 0, -2.0 * u], ['SKEL_Spine2', 0, 0.2 * u, 0],
  ] },
  { key: 'shrug', name: 'Shrug', seconds: 2, pose: (u, t) => { const up = u * (0.8 + Math.sin(t * 5) * 0.2); return [
    [L.clav, 0, 0, 0.25 * up], [R.clav, 0, 0, -0.25 * up], [L.upper, 0, 0.8 * u, 0.1 * u], [R.upper, 0, -0.8 * u, -0.1 * u],
    [L.fore, -1.3 * u, 0, 0], [R.fore, -1.3 * u, 0, 0], ['SKEL_Head', 0, 0, 0.18 * u],
  ] } },
  { key: 'bow', name: 'Bow', seconds: 2.6, pose: u => [
    ['SKEL_Spine0', 0.35 * u, 0, 0], ['SKEL_Spine1', 0.3 * u, 0, 0], ['SKEL_Spine2', 0.25 * u, 0, 0], ['SKEL_Neck_1', 0.25 * u, 0, 0],
    [R.upper, -0.4 * u, 0, 0], [R.fore, -0.3 * u, 0, 1.6 * u], [L.upper, 0.3 * u, 0, 0.6 * u],
  ] },
]
/** The one everybody has. */
export const FIRST_EMOTE = 'armsup'
const BY = new Map(EMOTES.map(e => [e.key, e]))
/** An emote's key as it may be kept or sent: itself if there is such an emote, or none. */
export const cleanEmote = (key: unknown) => typeof key === 'string' && BY.has(key) ? key : ''
export const emoteOf = (key: string) => BY.get(key) ?? null
/** How far into an emote the body is at `t`: in over the first moments, out over the last. */
export const emoteEase = (t: number, seconds: number) => { const k = Math.max(0, Math.min(1, Math.min(t / 0.4, (seconds - t) / 0.4))); return k * k * (3 - 2 * k) }
