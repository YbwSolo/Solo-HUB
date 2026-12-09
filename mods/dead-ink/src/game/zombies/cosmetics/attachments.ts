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
export const ATTACHMENTS = ['red-dot', 'suppressor', 'foregrip', 'laser', 'extended-mag'] as const
export type AttachmentId = typeof ATTACHMENTS[number]

const ALL: readonly WeaponName[] = ['pistol', 'smg', 'ak', 'shotgun', 'sniper', 'magnum', 'lmg', 'burst', 'pdw', 'lever']
export const ATTACHMENT_INFO: Record<AttachmentId, { label: string; does: string; costs: string; movable: boolean; guns: readonly WeaponName[] }> = {
  'red-dot': { label: 'Red dot sight', does: 'Aim in 60% faster', costs: 'Sits in your view', movable: true, guns: ALL.filter(name => name !== 'sniper') },
  suppressor: { label: 'Suppressor', does: 'Quiet shot, small flash, a little less kick', costs: 'A longer gun', movable: false,
    guns: ['pistol', 'smg', 'ak', 'sniper', 'lmg', 'burst', 'pdw'] },
  foregrip: { label: 'Foregrip', does: '28% less recoil', costs: 'Nothing else changes', movable: true, guns: ['smg', 'ak', 'shotgun', 'sniper', 'lmg', 'pdw', 'lever'] },
  laser: { label: 'Laser', does: 'Recoil pulls sideways less than half as much', costs: 'A beam others can see', movable: true, guns: ALL },
  'extended-mag': { label: 'Extended magazine', does: 'Half as many rounds again', costs: '12% slower reload', movable: false,
    guns: ['pistol', 'smg', 'ak', 'lmg', 'burst', 'pdw'] },
}

/** What is fitted to one gun: each attachment present, and where along the gun it sits (-1 back to 1 forward). */
export type Fitted = Partial<Record<AttachmentId, number>>
export type AttachmentEffects = { capacity: number; reload: number; kick: number; yaw: number; aim: number; quiet: boolean }
const PLAIN: AttachmentEffects = { capacity: 1, reload: 1, kick: 1, yaw: 1, aim: 1, quiet: false }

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

export const fittedOn = (name: WeaponName): Fitted => load()[name] ?? {}

/** Fit, move (a number, -1 to 1) or take off (null) one attachment on one gun. */
export function setFitted(name: WeaponName, id: AttachmentId, place: number | null) {
  if (!ATTACHMENT_INFO[id].guns.includes(name)) return
  const all = load()
  const fitted = { ...all[name] }
  if (place === null) delete fitted[id]
  else fitted[id] = THREE.MathUtils.clamp(place, -1, 1)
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
  if ('red-dot' in fitted) result.aim = 1.6
  if ('suppressor' in fitted) { result.quiet = true; result.kick *= 0.93 }
  if ('foregrip' in fitted) result.kick *= 0.72
  if ('laser' in fitted) result.yaw = 0.45
  if ('extended-mag' in fitted) { result.capacity = 1.5; result.reload = 1.12 }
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
  suppressor: () => drawn('suppressor', g => {
    g.add(tube(0.0125, 0.014, [0, 0, 0.007]))
    g.add(tube(0.019, 0.15, [0, 0, 0.089]))
  }),
  // Hangs below the barrel, raked a little forward.
  foregrip: () => drawn('foregrip', g => {
    g.add(box(0.024, 0.008, 0.034, [0, -0.004, 0]))
    g.add(box(0.02, 0.066, 0.022, [0, -0.04, 0.004], undefined, [-9, 0, 0]))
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
  const stale: THREE.Object3D[] = []
  model.traverse(object => { if (object.name === GROUP) stale.push(object) })
  for (const group of stale) {
    group.traverse(object => { if (object instanceof THREE.Mesh && !object.geometry.userData.shared) object.geometry.dispose() })
    group.removeFromParent()
  }
}

/** Put this gun's fitted attachments on its model, each found a seat on the gun's own surface. */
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
    else if (id === 'red-dot') {
      const z = along(0.5, 0.22, place)
      const seat = meet(model, faces, new THREE.Vector3(0, bounds.max.y + 0.3, z), new THREE.Vector3(0, -1, 0)) ??
        meet(model, faces, new THREE.Vector3(0.004, bounds.max.y + 0.3, z), new THREE.Vector3(0, -1, 0))
      part.position.set(0, seat ? seat.y : bounds.max.y, z)
    } else if (id === 'foregrip') {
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
      const floor = Math.min(...corners.map(corner => corner.y))
      const foot = new THREE.Box3().setFromPoints(corners.filter(corner => corner.y < floor + 0.006))
      const size = foot.getSize(new THREE.Vector3())
      const drop = 0.03
      part.scale.set(Math.max(0.012, size.x) * 1.1, drop, Math.max(0.016, size.z) * 1.08)
      part.position.set((foot.min.x + foot.max.x) / 2, floor - drop / 2, (foot.min.z + foot.max.z) / 2)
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
