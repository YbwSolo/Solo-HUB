// The runner's moves: Shay's Mixamo clips, put onto the ped's own skeleton and written out as one small file
// the game plays (public/runner/clips.bin). The FBX files themselves stay on his computer and are never
// committed or shipped: Mixamo's terms allow the animations inside a game, not the files passed on.
//
//   node scripts/bake-clips.mjs "<folder of the .fbx files>"
//
// How a clip is carried over: both skeletons stand the same way round (x its left, y up, z ahead). For each
// bone, how far the Mixamo bone has turned from its rest *in the world* is given to the ped's bone, after the
// ped's limbs have been lined up with Mixamo's rest (a T; the ped rests with its arms down). The hips' travel
// is scaled by leg length; the game moves the body itself, so travel along the ground is taken out.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from '../src/vendor/meshopt-decoder.js'
globalThis.self = globalThis
const here = path.dirname(fileURLToPath(import.meta.url)), dir = process.argv[2]
if (!dir) { console.error('give the folder of .fbx files'); process.exit(1) }
const FPS = 30
const buffer = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }

// The ped's bone <- Mixamo's. `aim`: the child that says which way the bone points, on each side, for lining the rests up.
const side = (S, s) => [
  [`SKEL_${S}_Clavicle`, `${s}Shoulder`], [`SKEL_${S}_UpperArm`, `${s}Arm`, `SKEL_${S}_Forearm`, `${s}ForeArm`], [`SKEL_${S}_Forearm`, `${s}ForeArm`, `SKEL_${S}_Hand`, `${s}Hand`],
  [`SKEL_${S}_Hand`, `${s}Hand`, `SKEL_${S}_Finger20`, `${s}HandMiddle1`],
  // The fingers: thumb, index, middle, ring, little; three joints each (the last has nothing to aim at).
  ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f, i) => [0, 1, 2].map(j => j < 2
    ? [`SKEL_${S}_Finger${i}${j}`, `${s}Hand${f}${j + 1}`, `SKEL_${S}_Finger${i}${j + 1}`, `${s}Hand${f}${j + 2}`]
    : [`SKEL_${S}_Finger${i}${j}`, `${s}Hand${f}${j + 1}`])),
  [`SKEL_${S}_Thigh`, `${s}UpLeg`, `SKEL_${S}_Calf`, `${s}Leg`], [`SKEL_${S}_Calf`, `${s}Leg`, `SKEL_${S}_Foot`, `${s}Foot`], [`SKEL_${S}_Foot`, `${s}Foot`, `SKEL_${S}_Toe0`, `${s}ToeBase`], [`SKEL_${S}_Toe0`, `${s}ToeBase`],
]
const MAP = [['SKEL_Pelvis', 'Hips'], ['SKEL_Spine_Root', 'Hips'], ['SKEL_Spine0', 'Spine'], ['SKEL_Spine1', 'Spine1'], ['SKEL_Spine2', 'Spine2'], ['SKEL_Spine3', 'Spine2'], ['SKEL_Neck_1', 'Neck'], ['SKEL_Head', 'Head'], ...side('L', 'Left'), ...side('R', 'Right')]
const other = n => n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n

// What the game calls each clip. `loop`; `ground`: 'drift' takes the steady travel out (a loop keeps its sway),
// 'pin' holds the hips over the spot; `height`: 'keep', 'flat' (the game makes the jump) or 'drift';
// `land`: start where the fall meets the ground; `mirror`: also written the other way round under that name.
const CLIPS = [
  { name: 'run', file: 'Running', loop: true, ground: 'drift' },
  { name: 'walk', file: 'Walking', loop: true, ground: 'drift' },
  { name: 'back', file: 'Walking Backward', loop: true, ground: 'drift' },
  { name: 'strafe-l', file: 'Left Strafe Walking', loop: true, ground: 'drift' },
  { name: 'strafe-r', file: 'Right Strafe Walking', loop: true, ground: 'drift' },
  { name: 'fall', file: 'Falling Idle', loop: true, ground: 'pin' },
  // A running jump (0.9 s: off the ground at 0.05, highest at 0.33, down at 0.6); the game makes the jump itself.
  { name: 'jump', file: 'Running Jump', ground: 'pin', height: 'flat' },
  { name: 'hang', file: 'Hanging Idle', loop: true, ground: 'pin' },
  { name: 'start', file: 'Idle To Sprint', ground: 'pin' },
  { name: 'start-walk', file: 'Start Walking', ground: 'pin' },
  { name: 'land', file: 'Hard Landing', ground: 'pin', land: true },
  { name: 'land-roll', file: 'Falling To Roll', ground: 'pin', land: true },
  { name: 'roll', file: 'Sprinting Forward Roll', ground: 'pin' },
  { name: 'slide', file: 'Running Slide', ground: 'pin' },
  { name: 'vault', file: 'Vaulting', ground: 'pin' },
  // Mixamo's wall run has the wall on the runner's left (the feet reach left, the head leans right).
  { name: 'wall-l', file: 'Wall Run', ground: 'pin', height: 'flat', mirror: 'wall-r' },
  { name: 'wall-jump', file: 'Jump From Wall', ground: 'pin', height: 'flat' },
  { name: 'flip', file: 'Front Flip', ground: 'pin', height: 'flat' },
  { name: 'flip-twist', file: 'Front Twist Flip', ground: 'pin', height: 'flat' },
  { name: 'flip-kick', file: 'Flip Kick', ground: 'pin', height: 'flat' },
  { name: 'flip-run', file: 'Run To Flip', ground: 'pin', height: 'flat' },
  { name: 'swing', file: 'Swinging', ground: 'pin', height: 'flat' },
  { name: 'swing-run', file: 'Run And Swing', ground: 'pin' },
]

const gltf = await new Promise((ok, no) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buffer(path.join(here, '../public/runner/ped.glb')), '', ok, no))
gltf.scene.updateMatrixWorld(true)
const ped = new Map(); gltf.scene.traverse(o => { if (o.isBone) ped.set(o.name, o) })
const wq = o => o.getWorldQuaternion(new THREE.Quaternion()), wp = o => o.getWorldPosition(new THREE.Vector3())
const order = MAP.map(m => m[0])
const rest = new Map(order.map(n => [n, { q: wq(ped.get(n)), p: wp(ped.get(n)), parent: ped.get(n).parent }]))
const legPed = rest.get('SKEL_Pelvis').p.y - rest.get('SKEL_L_Foot').p.y

function bake(cfg, mirrored) {
  const g = new FBXLoader().parse(buffer(path.join(dir, cfg.file + '.fbx')), '')
  g.updateMatrixWorld(true)
  const src = n => g.getObjectByName('mixamorig' + n)
  const srcRest = new Map(); g.traverse(o => { if (o.isBone) srcRest.set(o.name.replace('mixamorig', ''), { q: wq(o), p: wp(o) }) })
  const k = legPed / (srcRest.get('Hips').p.y - srcRest.get('LeftFoot').p.y)
  // Line the ped's limbs up with Mixamo's rest: turn each so it points the way Mixamo's does.
  const line = new Map()
  for (const [t, s, tAim, sAim] of MAP) {
    const c = new THREE.Quaternion()
    if (tAim) c.setFromUnitVectors(rest.get(tAim)?.p.clone().sub(rest.get(t).p).normalize() ?? wp(ped.get(tAim)).sub(rest.get(t).p).normalize(), srcRest.get(sAim).p.clone().sub(srcRest.get(s).p).normalize())
    line.set(t, c)
  }
  const clip = g.animations.sort((a, b) => b.duration - a.duration)[0], mixer = new THREE.AnimationMixer(g), action = mixer.clipAction(clip); action.play()
  const hipsAt = t => { mixer.setTime(t); g.updateMatrixWorld(true); return wp(src('Hips')) }
  let from = 0
  if (cfg.land) { const ground = srcRest.get('Hips').p.y * 1.12; for (let t = 0; t < clip.duration; t += 1 / FPS) if (hipsAt(t).y < ground) { from = Math.max(0, t - 2 / FPS); break } }
  const frames = Math.max(2, Math.round((clip.duration - from) * FPS) + (cfg.loop ? 0 : 1))
  const first = hipsAt(from).clone(), last = hipsAt(Math.min(clip.duration, from + (frames - (cfg.loop ? 0 : 1)) / FPS) - 1e-4).clone()
  const quats = new Int16Array(frames * order.length * 4), places = new Int16Array(frames * 3)
  const mirror = q => mirrored ? q.set(q.x, -q.y, -q.z, q.w) : q
  for (let f = 0; f < frames; f++) {
    const u = cfg.loop ? f / frames : f / (frames - 1), t = Math.min(clip.duration - 1e-4, from + f / FPS)
    mixer.setTime(t); g.updateMatrixWorld(true)
    const world = new Map()
    order.forEach((name, i) => {
      const s = MAP[i][1], sn = mirrored ? other(s) : s
      const turned = mirror(wq(src(sn)).multiply(srcRest.get(sn).q.clone().invert()))
      const w = turned.multiply(line.get(name)).multiply(rest.get(name).q); world.set(name, w)
      const parent = rest.get(name).parent, pw = world.get(parent.name) ?? wq(parent)
      const local = pw.clone().invert().multiply(w).normalize()
      if (local.w < 0) local.set(-local.x, -local.y, -local.z, -local.w)
      quats.set([local.x, local.y, local.z, local.w].map(v => Math.round(v * 32767)), (f * order.length + i) * 4)
    })
    // The hips: off their rest by Mixamo's travel, scaled to the ped's legs.
    const h = wp(src('Hips')), r = srcRest.get('Hips').p, off = new THREE.Vector3()
    off.x = cfg.ground === 'drift' ? h.x - first.x - (last.x - first.x) * u + (first.x - r.x) : 0
    off.z = cfg.ground === 'drift' ? h.z - first.z - (last.z - first.z) * u + (first.z - r.z) : 0
    off.y = cfg.height === 'flat' ? 0 : cfg.height === 'drift' ? h.y - first.y - (last.y - first.y) * u + (first.y - r.y) : h.y - r.y
    off.multiplyScalar(k); if (mirrored) off.x = -off.x
    places.set([off.x, off.y, off.z].map(v => Math.max(-32767, Math.min(32767, Math.round(v * 10000)))), f * 3)
  }
  return { name: mirrored ? cfg.mirror : cfg.name, loop: !!cfg.loop, frames, quats, places }
}

const baked = []
for (const cfg of CLIPS) { baked.push(bake(cfg, false)); if (cfg.mirror) baked.push(bake(cfg, true)) }
let at = 0
const header = { fps: FPS, bones: order, clips: baked.map(c => { const e = { name: c.name, loop: c.loop, frames: c.frames, quats: at, places: at + c.quats.length }; at += c.quats.length + c.places.length; return e }) }
let head = Buffer.from(JSON.stringify(header)); if (head.length % 2) head = Buffer.concat([head, Buffer.from(' ')])
const data = new Int16Array(at); let o = 0
for (const c of baked) { data.set(c.quats, o); o += c.quats.length; data.set(c.places, o); o += c.places.length }
const len = Buffer.alloc(4); len.writeUInt32LE(head.length)
const out = path.join(here, '../public/runner/clips.bin')
fs.writeFileSync(out, Buffer.concat([len, head, Buffer.from(data.buffer)]))
console.log(baked.map(c => `${c.name} ${c.frames}`).join(', '))
console.log('clips.bin', fs.statSync(out).size, 'bytes')
