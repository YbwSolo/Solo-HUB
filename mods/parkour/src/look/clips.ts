/**
 * The runner's moves: Shay's Mixamo clips, already carried over to the ped's skeleton by scripts/bake-clips.mjs
 * (runner/clips.bin: a header, then for every clip a turn for each bone at each frame and where the hips are).
 */
import { assetUrl } from './asset'

export type Clip = { name: string; loop: boolean; frames: number; length: number; quats: Int16Array; places: Int16Array }
export type Clips = { fps: number; bones: string[]; clips: Map<string, Clip> }

let clips: Clips | null = null
let loading: Promise<Clips | null> | null = null
export function loadClips(): Promise<Clips | null> {
  return loading ??= assetUrl(`${import.meta.env.BASE_URL}runner/clips.bin`).then(url => fetch(url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(buf => {
    const n = new DataView(buf).getUint32(0, true)
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { fps: number; bones: string[]; clips: { name: string; loop: boolean; frames: number; quats: number; places: number }[] }
    const data = new Int16Array(buf.slice(4 + n)), nb = head.bones.length
    clips = { fps: head.fps, bones: head.bones, clips: new Map(head.clips.map(c => [c.name, { name: c.name, loop: c.loop, frames: c.frames, length: (c.loop ? c.frames : c.frames - 1) / head.fps, quats: data.subarray(c.quats, c.quats + c.frames * nb * 4), places: data.subarray(c.places, c.places + c.frames * 3) }])) }
    return clips
  }).catch(() => null)
}
export const clipsReady = () => clips

/** The pose at `time` into a clip, written to `out`: four numbers a bone, then the hips' three (metres, the model's space). */
export function sample(all: Clips, clip: Clip, time: number, out: Float32Array) {
  const nb = all.bones.length, at = Math.max(0, time) * all.fps
  let a = Math.floor(at), b = a + 1; const u = at - a
  if (clip.loop) { a %= clip.frames; b %= clip.frames } else { a = Math.min(a, clip.frames - 1); b = Math.min(b, clip.frames - 1) }
  const q = clip.quats, A = a * nb * 4, B = b * nb * 4
  for (let i = 0; i < nb * 4; i += 4) {
    // The short way round between the two frames.
    const dot = q[A + i] * q[B + i] + q[A + i + 1] * q[B + i + 1] + q[A + i + 2] * q[B + i + 2] + q[A + i + 3] * q[B + i + 3], s = dot < 0 ? -u : u
    let x = q[A + i] * (1 - u) + q[B + i] * s, y = q[A + i + 1] * (1 - u) + q[B + i + 1] * s, z = q[A + i + 2] * (1 - u) + q[B + i + 2] * s, w = q[A + i + 3] * (1 - u) + q[B + i + 3] * s
    const l = Math.hypot(x, y, z, w) || 1; x /= l; y /= l; z /= l; w /= l
    out[i] = x; out[i + 1] = y; out[i + 2] = z; out[i + 3] = w
  }
  const p = clip.places
  for (let k = 0; k < 3; k++) out[nb * 4 + k] = (p[a * 3 + k] * (1 - u) + p[b * 3 + k] * u) / 10000
}
