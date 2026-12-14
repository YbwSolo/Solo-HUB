/**
 * Tattoos on the runner itself (the "Full body" half of the tattoo studio): the ped's skin as one thing to
 * draw on, face and neck and all, with its own picture (the body's UV map, laid out afresh in Blender so no
 * two parts share a place in it). Kept on this computer; worn by the player's own runner.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SkinPaint } from './skinpaint'

const KEY = 'runaway-body-ink'
/** An attribute as plain floats of its own (the file keeps normals as bytes in a shared strip, which cannot be merged as they are). */
function flat(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const out = new Float32Array(a.count * a.itemSize)
  for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c)
  return new THREE.BufferAttribute(out, a.itemSize)
}
let ink: SkinPaint | null = null

export function hasBodyInk() {
  if (ink) return ink.made
  try { return !!localStorage.getItem(KEY) } catch { return false }
}
/** The body's picture as it now is, if it is made ready and inked (to send to the others). */
export function bodyCanvas() { return ink && ink.made ? ink.canvas : null }

/** The ped's own parts as one shape at rest: those whose material's name passes `want` (to stand under what is being painted). */
export function bodyShape(template: THREE.Object3D, want: (name: string) => boolean) {
  const parts: THREE.BufferGeometry[] = []
  template.traverse(o => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh || !want((m.material as THREE.Material).name)) return
    const g = new THREE.BufferGeometry()
    for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, flat(m.geometry.getAttribute(a)))
    g.setIndex(m.geometry.getIndex())
    parts.push(g)
  })
  return parts.length ? mergeGeometries(parts) : null
}

/** The body's painting, made ready from the ped's own meshes if it is not yet. */
export function bodyInk(template: THREE.Object3D, skin: number) {
  if (!ink) {
    const parts: THREE.BufferGeometry[] = []
    template.traverse(o => {
      const m = o as THREE.SkinnedMesh
      if (!m.isSkinnedMesh || (m.material as THREE.Material).name.includes('eye')) return
      const g = new THREE.BufferGeometry()
      for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, flat(m.geometry.getAttribute(a)))
      g.setIndex(m.geometry.getIndex())
      parts.push(g)
    })
    ink = new SkinPaint({ geometry: mergeGeometries(parts), unit: 0.27 }, skin, { size: 2048, key: KEY, body: true })
  }
  ink.setBase(skin)
  return ink
}
