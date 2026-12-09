import * as THREE from 'three'
import { box, gun, tube, type Gun } from '../../../lab/weapons/models/common'
import { setFittings } from '../../loot'
import type { WeaponName } from '../../types'

/**
 * Attachments: parts you fit to a gun in the Armory, that do what the real part does. A sight gets you on
 * target sooner, a grip tames the kick, a suppressor quietens the shot, a laser steadies the sideways
 * wander, a longer magazine holds more and takes longer to change. Every one is free and every one costs
 * something, so a fitted gun is a different gun, not simply a better one.
 *
 * Kept apart from the cosmetics profile on purpose: these change handling, cosmetics never do.
 */
export const ATTACHMENTS = ['red-dot', 'holo', 'acog', 'suppressor', 'brake', 'foregrip', 'angled-grip', 'laser', 'extended-mag', 'drum-mag'] as const
export type AttachmentId = typeof ATTACHMENTS[number]

const ALL: readonly WeaponName[] = ['pistol', 'smg', 'ak', 'shotgun', 'sniper', 'magnum', 'lmg', 'burst', 'pdw', 'lever']
/** A gun has one place for each kind of part: fitting a second sight takes the first one off. */
export type AttachmentSlot = 'sight' | 'muzzle' | 'grip' | 'side' | 'magazine'
export const SLOT_LABELS: Record<AttachmentSlot, string> = { sight: 'Sight', muzzle: 'Muzzle', grip: 'Grip', side: 'Side rail', magazine: 'Magazine' }
const SIGHTED = ALL.filter(name => name !== 'sniper')
const LONG: readonly WeaponName[] = ['smg', 'ak', 'shotgun', 'sniper', 'lmg', 'pdw', 'lever']
const MUZZLED: readonly WeaponName[] = ['pistol', 'smg', 'ak', 'sniper', 'lmg', 'burst', 'pdw']
const BOXED: readonly WeaponName[] = ['pistol', 'smg', 'ak', 'lmg', 'burst', 'pdw']
export const ATTACHMENT_INFO: Record<AttachmentId, { label: string; slot: AttachmentSlot; does: string; costs: string; movable: boolean; guns: readonly WeaponName[] }> = {
  'red-dot': { label: 'Red dot sight', slot: 'sight', does: 'Aim in 60% faster', costs: 'No zoom', movable: true, guns: SIGHTED },
  holo: { label: 'Holo sight', slot: 'sight', does: 'Aim in 30% faster, a little zoom', costs: 'A bigger frame in your view', movable: true, guns: SIGHTED },
  acog: { label: '4x scope', slot: 'sight', does: 'Twice the zoom when you aim', costs: 'Aim in 25% slower', movable: true, guns: ['smg', 'ak', 'shotgun', 'magnum', 'lmg', 'burst', 'pdw', 'lever'] },
  suppressor: { label: 'Suppressor', slot: 'muzzle', does: 'Quiet shot, small flash, a little less kick', costs: 'A longer gun', movable: false, guns: MUZZLED },
  brake: { label: 'Muzzle brake', slot: 'muzzle', does: '18% less recoil', costs: 'A bigger flash, and just as loud', movable: false, guns: MUZZLED },
  foregrip: { label: 'Vertical grip', slot: 'grip', does: '28% less recoil', costs: 'Nothing else changes', movable: true, guns: LONG },
  'angled-grip': { label: 'Angled grip', slot: 'grip', does: 'Aim in 25% faster, 10% less recoil', costs: 'Less recoil control than the vertical grip', movable: true, guns: LONG },
  laser: { label: 'Laser', slot: 'side', does: 'Recoil pulls sideways less than half as much', costs: 'A beam others can see', movable: true, guns: ALL },
  'extended-mag': { label: 'Extended magazine', slot: 'magazine', does: 'Half as many rounds again', costs: '12% slower reload', movable: false, guns: BOXED },
  'drum-mag': { label: 'Drum magazine', slot: 'magazine', does: 'Twice the rounds', costs: '30% slower reload, aim in 15% slower', movable: false, guns: ['smg', 'ak', 'lmg', 'pdw'] },
}

/** What is fitted to one gun: each attachment present, and where along the gun it sits (-1 back to 1 forward). */
export type Fitted = Partial<Record<AttachmentId, number>>
export type AttachmentEffects = { capacity: number; reload: number; kick: number; yaw: number; aim: number; quiet: boolean; zoom: number; flash: number }
const PLAIN: AttachmentEffects = { capacity: 1, reload: 1, kick: 1, yaw: 1, aim: 1, quiet: false, zoom: 1, flash: 1 }

const KEY = 'dead-ink-attachments'
let store: Partial<Record<WeaponName, Fitted>> | null = null
const listeners = new Set<() => void>()
const effects = new Map<WeaponName, AttachmentEffects>()

function load() {
  if (store) return store
  store = {}
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Record<string, unknown>>
    for (const name of ALL) {
      const fitted: Fitted = {}
      for (const id of ATTACHMENTS) {
        const place = data?.[name]?.[id]
        if (typeof place === 'number' && Number.isFinite(place) && ATTACHMENT_INFO[id].guns.includes(name)) fitted[id] = THREE.MathUtils.clamp(place, -1, 1)
      }
      if (Object.keys(fitted).length) store[name] = fitted
    }
  } catch { /* nothing saved, or storage is off: every gun starts bare */ }
  return store
}

/**
 * Gun levels. Every kill with a gun counts toward that gun (zombies or players), a level every `kills` of them,
 * and each attachment opens at a level: the first sight at once, the drum magazine last.
 */
export const GUN_LEVEL = { kills: 20, max: 25 } as const
export const gunLevel = (kills: number) => Math.min(GUN_LEVEL.max, 1 + Math.floor(Math.max(0, Number.isFinite(kills) ? kills : 0) / GUN_LEVEL.kills))
export const killsForLevel = (level: number) => (Math.max(1, level) - 1) * GUN_LEVEL.kills
export const UNLOCK_LEVEL: Record<AttachmentId, number> = {
  'red-dot': 1, laser: 2, 'extended-mag': 3, foregrip: 4, suppressor: 5, holo: 6, 'angled-grip': 8, brake: 10, acog: 12, 'drum-mag': 15,
}
/** Where a gun's kills are read from: the profile, once the game sets it. Until then (and in checks) nothing is locked. */
let killsWith: (name: WeaponName) => number = () => Infinity
export function setGunKills(read: (name: WeaponName) => number) { killsWith = read; refreshAttachments() }
export const gunKills = (name: WeaponName) => { const kills = killsWith(name); return Number.isFinite(kills) ? Math.max(0, Math.floor(kills)) : Infinity }
export const gunLevelOf = (name: WeaponName) => killsWith(name) === Infinity ? GUN_LEVEL.max : gunLevel(killsWith(name))
export const attachmentUnlocked = (name: WeaponName, id: AttachmentId) => gunLevelOf(name) >= UNLOCK_LEVEL[id]
/** What a level opens on this gun: the parts that suit it and unlock exactly then. */
export const unlocksAt = (name: WeaponName, level: number) => ATTACHMENTS.filter(id => UNLOCK_LEVEL[id] === level && ATTACHMENT_INFO[id].guns.includes(name))
/** A gun reached a new level, or the kills changed: work the handling out again and re-dress the gun in hand. */
export function refreshAttachments() { effects.clear(); for (const listener of listeners) listener() }

/** The parts on a gun that are in use: fitted, and unlocked for it. A part fitted before it was earned waits in the save. */
export function fittedOn(name: WeaponName): Fitted {
  const saved = load()[name]
  if (!saved) return {}
  const fitted: Fitted = {}
  for (const id of ATTACHMENTS) if (id in saved && attachmentUnlocked(name, id)) fitted[id] = saved[id]
  return fitted
}

/** Fit, move (a number, -1 to 1) or take off (null) one attachment on one gun. */
export function setFitted(name: WeaponName, id: AttachmentId, place: number | null) {
  if (!ATTACHMENT_INFO[id].guns.includes(name) || (place !== null && !attachmentUnlocked(name, id))) return
  const all = load()
  const fitted = { ...all[name] }
  if (place === null) delete fitted[id]
  else {
    // One part to a slot: the new one takes the old one's place.
    for (const other of ATTACHMENTS) if (other !== id && ATTACHMENT_INFO[other].slot === ATTACHMENT_INFO[id].slot) delete fitted[other]
    fitted[id] = THREE.MathUtils.clamp(place, -1, 1)
  }
  all[name] = fitted
  effects.delete(name)
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* it still holds for this game */ }
  for (const listener of listeners) listener()
}

export function onAttachmentsChange(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** What this gun's attachments do to how it handles. */
export function attachmentEffects(name: WeaponName): AttachmentEffects {
  const cached = effects.get(name)
  if (cached) return cached
  const fitted = fittedOn(name)
  const result = { ...PLAIN }
  if ('red-dot' in fitted) result.aim *= 1.6
  if ('holo' in fitted) { result.aim *= 1.3; result.zoom = 1.25 }
  if ('acog' in fitted) { result.aim *= 0.75; result.zoom = 2 }
  if ('suppressor' in fitted) { result.quiet = true; result.kick *= 0.93; result.flash = 0.35 }
  if ('brake' in fitted) { result.kick *= 0.82; result.flash = 1.5 }
  if ('foregrip' in fitted) result.kick *= 0.72
  if ('angled-grip' in fitted) { result.kick *= 0.9; result.aim *= 1.25 }
  if ('laser' in fitted) result.yaw = 0.45
  if ('extended-mag' in fitted) { result.capacity = 1.5; result.reload = 1.12 }
  if ('drum-mag' in fitted) { result.capacity = 2; result.reload = 1.3; result.aim *= 0.85 }
  effects.set(name, result)
  return result
}

// The rules every part of the game reads (magazine size, reload time, kick) take the fittings into account.
setFittings(name => {
  const { capacity, reload, kick } = attachmentEffects(name)
  return capacity === 1 && reload === 1 && kick === 1 ? null : { capacity, reload, kick }
})

// ---------------------------------------------------------------- the parts themselves, drawn like the guns

const drawn = (id: string, build: (g: THREE.Group) => void) => gun('pistol', 'pistol', false, [0, 0, 0], [0, 0, 0], g => build(g), `attachment:${id}`)
const BEAM = new THREE.MeshBasicMaterial({ color: 0xe23b3b, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
const DOT = new THREE.MeshBasicMaterial({ color: 0xe23b3b, toneMapped: false })

const BUILDERS: Record<AttachmentId, () => THREE.Object3D> = {
  // An open frame on a low base: you look through it, with a red dot floating in the window.
  'red-dot': () => {
    const sight = drawn('red-dot', g => {
      g.add(box(0.026, 0.006, 0.05, [0, 0.003, 0]))
      g.add(box(0.003, 0.024, 0.008, [-0.0115, 0.018, 0.012]), box(0.003, 0.024, 0.008, [0.0115, 0.018, 0.012]))
      g.add(box(0.026, 0.003, 0.008, [0, 0.0315, 0.012]))
      g.add(box(0.012, 0.008, 0.016, [0, 0.01, -0.014]))
    })
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 8, 6), DOT)
    dot.position.set(0, 0.018, 0.012)
    sight.add(dot)
    return sight
  },
  // A taller, squarer window than the red dot, with a hood over it.
  holo: () => {
    const sight = drawn('holo', g => {
      g.add(box(0.03, 0.007, 0.056, [0, 0.0035, 0]))
      g.add(box(0.0035, 0.03, 0.03, [-0.0145, 0.022, 0.008]), box(0.0035, 0.03, 0.03, [0.0145, 0.022, 0.008]))
      g.add(box(0.0325, 0.0035, 0.034, [0, 0.0385, 0.008]))
      g.add(box(0.016, 0.012, 0.014, [0, 0.013, -0.02]))
    })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0042, 0.0005, 6, 20), DOT)
    ring.position.set(0, 0.022, 0.008)
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0009, 8, 6), DOT)
    dot.position.copy(ring.position)
    sight.add(ring, dot)
    return sight
  },
  // A short tube on a block mount: the long sight for a long shot.
  acog: () => drawn('acog', g => {
    g.add(box(0.022, 0.012, 0.06, [0, 0.006, 0]))
    g.add(tube(0.0135, 0.086, [0, 0.027, 0]))
    g.add(tube(0.0165, 0.02, [0, 0.027, 0.05]), tube(0.0155, 0.014, [0, 0.027, -0.048]))
    g.add(box(0.008, 0.006, 0.012, [0, 0.0435, 0.004]))
  }),
  // A short, wide cage with ports cut in it.
  brake: () => drawn('brake', g => {
    g.add(tube(0.0125, 0.012, [0, 0, 0.006]))
    g.add(box(0.03, 0.024, 0.044, [0, 0, 0.034]))
    g.add(box(0.034, 0.006, 0.008, [0, 0.006, 0.024]), box(0.034, 0.006, 0.008, [0, 0.006, 0.04]))
  }),
  suppressor: () => drawn('suppressor', g => {
    g.add(tube(0.0125, 0.014, [0, 0, 0.007]))
    g.add(tube(0.019, 0.15, [0, 0, 0.089]))
  }),
  // Hangs below the barrel, raked a little forward.
  foregrip: () => drawn('foregrip', g => {
    g.add(box(0.024, 0.008, 0.034, [0, -0.004, 0]))
    g.add(box(0.02, 0.066, 0.022, [0, -0.04, 0.004], undefined, [-9, 0, 0]))
  }),
  // A low wedge to pull back against.
  'angled-grip': () => drawn('angled-grip', g => {
    g.add(box(0.024, 0.008, 0.07, [0, -0.004, 0]))
    g.add(box(0.022, 0.02, 0.06, [0, -0.02, -0.006], undefined, [24, 0, 0]))
  }),
  laser: () => {
    const unit = drawn('laser', g => {
      g.add(box(0.008, 0.016, 0.03, [0.004, 0, 0]))
      g.add(tube(0.0085, 0.056, [0.0165, 0, 0.004]))
    })
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0007, 0.9, 5), BEAM)
    beam.rotation.x = Math.PI / 2
    beam.position.set(0.0165, 0, 0.482)
    unit.add(beam)
    return unit
  },
  'extended-mag': () => drawn('extended-mag', g => { g.add(box(1, 1, 1, [0, 0, 0])) }),
  // A round drum under the magazine well, lying across the gun.
  'drum-mag': () => drawn('drum-mag', g => { g.add(tube(0.5, 1, [0, 0, 0], undefined, [0, 0, 90])) }),
}

const GROUP = 'Attachments'
const ray = new THREE.Raycaster()
const inverse = new THREE.Matrix4(), point = new THREE.Vector3(), heading = new THREE.Vector3()

/** The gun's own paper faces: what an attachment has to sit on. */
function surfaces(model: THREE.Object3D) {
  const list: THREE.Mesh[] = []
  model.traverse(object => {
    if (object instanceof THREE.Mesh && (object.material as THREE.Material & { isMeshBasicMaterial?: boolean }).isMeshBasicMaterial &&
      object.geometry.getAttribute('position') && !object.geometry.getAttribute('penSide')) list.push(object)
  })
  return list
}

/**
 * Where a line through the gun first meets it, in the gun's own space: from `from`, heading `towards`.
 * Null if it misses. This is how a sight finds the top of whatever gun it is put on.
 */
function meet(model: THREE.Object3D, faces: THREE.Mesh[], from: THREE.Vector3, towards: THREE.Vector3) {
  ray.set(model.localToWorld(point.copy(from)), heading.copy(towards).transformDirection(model.matrixWorld))
  ray.far = Infinity
  const hit = ray.intersectObjects(faces, false)[0]
  return hit ? model.worldToLocal(hit.point.clone()) : null
}

export function unmountAttachments(model: THREE.Object3D) {
  delete model.userData.sightEye
  const stale: THREE.Object3D[] = []
  model.traverse(object => {
    if (object.name === GROUP) stale.push(object)
    if (object.userData.putAway) { object.visible = true; delete object.userData.putAway }
  })
  for (const group of stale) {
    group.traverse(object => { if (object instanceof THREE.Mesh && !object.geometry.userData.shared) object.geometry.dispose() })
    group.removeFromParent()
  }
}

/** Put this gun's fitted attachments on its model, each found a seat on the gun's own surface. */
/** A gun's parts as a short string, for telling co-op teammates what to draw: "acog:0.2,brake:0". Empty with none. */
export function fittedCode(name: WeaponName) {
  const fitted = fittedOn(name)
  return ATTACHMENTS.filter(id => id in fitted).map(id => `${id}:${Math.round((fitted[id] ?? 0) * 10) / 10}`).join(',')
}

/** Read a teammate's parts back: only parts that exist and suit the gun, one to a slot, placed within the rail. */
export function fittedFromCode(code: unknown, name: WeaponName): Fitted {
  const fitted: Fitted = {}
  if (typeof code !== 'string' || code.length > 160) return fitted
  const slots = new Set<AttachmentSlot>()
  for (const entry of code.split(',')) {
    const [id, place] = entry.split(':')
    if (!(ATTACHMENTS as readonly string[]).includes(id)) continue
    const info = ATTACHMENT_INFO[id as AttachmentId]
    if (!info.guns.includes(name) || slots.has(info.slot)) continue
    slots.add(info.slot)
    fitted[id as AttachmentId] = THREE.MathUtils.clamp(Number(place) || 0, -1, 1)
  }
  return fitted
}

/** How far above its foot each sight's dot, ring or tube sits. */
const SIGHT_EYE = { 'red-dot': 0.018, holo: 0.022, acog: 0.027 } as const
/** The sight fitted (and unlocked) on this gun, if any: with one, any gun can be aimed. */
export const sightOn = (name: WeaponName) => ATTACHMENTS.find(id => ATTACHMENT_INFO[id].slot === 'sight' && id in fittedOn(name)) ?? null

export function mountAttachments(model: Gun, name: WeaponName, fitted: Fitted = fittedOn(name)) {
  unmountAttachments(model)
  const ids = ATTACHMENTS.filter(id => id in fitted && ATTACHMENT_INFO[id].guns.includes(name))
  if (!ids.length) return
  model.updateWorldMatrix(true, true)
  const faces = surfaces(model)
  if (!faces.length) return
  inverse.copy(model.matrixWorld).invert()
  const bounds = new THREE.Box3()
  for (const face of faces) {
    face.geometry.computeBoundingBox()
    bounds.union(face.geometry.boundingBox!.clone().applyMatrix4(face.matrixWorld).applyMatrix4(inverse))
  }
  const muzzle = model.userData.muzzle
  const back = bounds.min.z, length = Math.max(0.05, muzzle.z - back)
  const along = (base: number, travel: number, place: number) => back + length * (base + travel * place)
  const group = new THREE.Group()
  group.name = GROUP
  for (const id of ids) {
    const place = fitted[id] ?? 0
    const part = BUILDERS[id]()
    part.name = `Attachment: ${id}`
    if (id === 'suppressor') part.position.copy(muzzle)
    else if (id === 'brake') part.position.copy(muzzle)
    else if (id === 'red-dot' || id === 'holo' || id === 'acog') {
      const z = along(0.5, 0.22, place)
      const seat = meet(model, faces, new THREE.Vector3(0, bounds.max.y + 0.3, z), new THREE.Vector3(0, -1, 0)) ??
        meet(model, faces, new THREE.Vector3(0.004, bounds.max.y + 0.3, z), new THREE.Vector3(0, -1, 0))
      part.position.set(0, seat ? seat.y : bounds.max.y, z)
      // Where the eye goes to look through it (weapons.ts lines the view up with this when you aim).
      model.userData.sightEye = new THREE.Vector3(0, part.position.y + SIGHT_EYE[id], z)
    } else if (id === 'foregrip' || id === 'angled-grip') {
      const z = along(0.7, 0.14, place)
      const seat = meet(model, faces, new THREE.Vector3(0, bounds.min.y - 0.3, z), new THREE.Vector3(0, 1, 0))
      part.position.set(0, seat ? seat.y : muzzle.y - 0.02, z)
    } else if (id === 'laser') {
      const z = along(0.74, 0.14, place)
      const seat = meet(model, faces, new THREE.Vector3(bounds.max.x + 0.3, muzzle.y - 0.006, z), new THREE.Vector3(-1, 0, 0))
      part.position.set(seat ? seat.x : 0.012, muzzle.y - 0.006, z)
    } else {
      // The extension is the bottom of the magazine carried on down, and rides with it through a reload.
      const magazine = model.userData.parts.magazine
      if (!magazine) continue
      // Measure the magazine's foot (its lowest few millimetres), not the whole of a long curved magazine.
      const local = new THREE.Matrix4().copy(magazine.matrixWorld).invert()
      const corners: THREE.Vector3[] = []
      magazine.traverse(object => {
        if (!(object instanceof THREE.Mesh) || !faces.includes(object)) return
        const positions = object.geometry.getAttribute('position')
        const toLocal = new THREE.Matrix4().multiplyMatrices(local, object.matrixWorld)
        for (let i = 0; i < positions.count; i++) corners.push(new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(toLocal))
      })
      if (!corners.length) continue
      const floor = Math.min(...corners.map(corner => corner.y)), roof = Math.max(...corners.map(corner => corner.y))
      const whole = new THREE.Box3().setFromPoints(corners)
      // Its foot is the lowest third, not a sliver: a curved or slanted magazine's very bottom is one thin corner,
      // and a part hung from that corner alone looks like it is floating.
      const foot = new THREE.Box3().setFromPoints(corners.filter(corner => corner.y < floor + Math.max(0.006, (roof - floor) * 0.3)))
      const size = foot.getSize(new THREE.Vector3())
      if (id === 'drum-mag') {
        // The drum takes the magazine's place: it hangs from where the magazine meets the gun, centred under it,
        // and the magazine itself is put away. Sized to the gun, within what a drum can be.
        const neck = new THREE.Box3().setFromPoints(corners.filter(corner => corner.y > roof - 0.012))
        const across = THREE.MathUtils.clamp(Math.max(size.x, 0.012) * 2.8, 0.07, 0.105)
        part.scale.set(THREE.MathUtils.clamp(size.x * 1.4, 0.03, 0.055), across, across)
        part.position.set((whole.min.x + whole.max.x) / 2, roof - across * 0.55, THREE.MathUtils.clamp((neck.min.z + neck.max.z) / 2, whole.min.z, whole.max.z))
        magazine.traverse(object => {
          if ((object instanceof THREE.Mesh || object instanceof THREE.Line) && object.visible) { object.visible = false; object.userData.putAway = true }
        })
      } else {
        // A boot over the magazine's foot: it reaches up over the last of the magazine, so it is always joined on.
        const drop = 0.03, lap = Math.min(0.014, (roof - floor) * 0.2)
        part.scale.set(Math.max(0.012, size.x) * 1.12, drop + lap, Math.max(0.016, size.z) * 1.06)
        part.position.set((foot.min.x + foot.max.x) / 2, floor - drop / 2 + lap / 2, (foot.min.z + foot.max.z) / 2)
      }
      const own = new THREE.Group()
      own.name = GROUP
      own.add(part)
      magazine.add(own)
      continue
    }
    group.add(part)
  }
  if (group.children.length) model.add(group)
}
