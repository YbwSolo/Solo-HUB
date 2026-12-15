import * as THREE from 'three'
import type { DoerKind } from '../game/edit'
import { PLAY } from '../game/edit-play'

/**
 * How the things that do something look (game/edit.ts, `DOERS`): made here in code from plain shapes, bright
 * enough to be read at a run. Each is made at size 1 with its foot at its own origin, facing -z; the editor
 * sizes and turns it. Nothing here comes from a file.
 */
const glow = (colour: number) => new THREE.MeshBasicMaterial({ color: colour })
const sheet = (colour: number, opacity: number) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
const dark = () => new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.6, metalness: 0.3 })
/** Something to click on: the thin shapes are hard to hit. (Not drawn; the picking ray meets it all the same.) */
function grab(w: number, h: number, d: number, y = h / 2) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, y, 0), new THREE.MeshBasicMaterial())
  m.visible = false
  return m
}
/** An arrow lying on the ground, pointing -z: a shaft and a head. */
function arrow(colour: number, long = 1.4, y = 0.04) {
  const g = new THREE.Group(), m = glow(colour)
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, long).translate(0, y, 0), m))
  const head = new THREE.Shape(); head.moveTo(0, 0.5); head.lineTo(0.42, 0); head.lineTo(-0.42, 0); head.closePath()
  const tip = new THREE.Mesh(new THREE.ShapeGeometry(head), sheet(colour, 1))
  tip.rotation.x = -Math.PI / 2; tip.position.set(0, y + 0.015, -long / 2)
  g.add(tip)
  return g
}
/** A chevron on a pad, pointing -z. */
function chevron(colour: number, z: number, wide: number) {
  const g = new THREE.Group(), m = glow(colour), arm = wide * 0.62
  for (const s of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(arm, 0.03, 0.2), m)
    bar.position.set(s * arm * 0.4, 0.085, z + 0.22); bar.rotation.y = -s * 0.62
    g.add(bar)
  }
  return g
}

export function makeDoer(kind: DoerKind, colour = 0x8fe6ff): THREE.Group {
  const g = new THREE.Group()
  if (kind === 'start') {
    const c = 0x9dffb0
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 8, 40), glow(c)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05
    g.add(ring, arrow(c, 1.1), grab(2, 0.5, 2))
  } else if (kind === 'checkpoint') {
    const c = 0xffd36a
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8).translate(0, 1.3, 0), glow(c))
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5).translate(0.42, 2.3, 0), sheet(c, 0.9))
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 8, 40), glow(c)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05
    g.add(post, flag, ring, grab(1.6, 2.7, 1.6))
  } else if (kind === 'finish') {
    const r = PLAY.gate, c = 0xffffff
    for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, r * 2, 10).translate(s * r, r, 0), glow(c)))
    g.add(new THREE.Mesh(new THREE.BoxGeometry(r * 2 + 0.2, 0.34, 0.2).translate(0, r * 2 + 0.07, 0), glow(0xff2d46)))
    // Its sheet, squared like a flag.
    const n = 6, cell = r * 2 / n
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) g.add(new THREE.Mesh(new THREE.PlaneGeometry(cell, cell).translate(-r + cell * (i + 0.5), r * 2 - 0.1 - cell * (j + 0.5), 0), sheet(c, 0.75)))
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2 - cell * 2 - 0.1).translate(0, (r * 2 - cell * 2 - 0.1) / 2, 0), sheet(c, 0.08)))
    g.add(grab(r * 2, r * 2, 0.6))
  } else if (kind === 'portal') {
    const r = PLAY.ring
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 10, 56).translate(0, r, 0), glow(colour)))
    g.add(new THREE.Mesh(new THREE.CircleGeometry(r - 0.06, 48).translate(0, r, 0), sheet(colour, 0.2)))
    g.add(grab(r * 2, r * 2, 0.6))
  } else if (kind === 'exit') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.06, 8, 40), glow(colour)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.74, 36), sheet(colour, 0.16)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04
    g.add(ring, disc, arrow(colour, 1.2), grab(1.8, 0.5, 1.8))
  } else if (kind === 'boost') {
    const c = 0x4be3ff, w = PLAY.padWide * 2, l = PLAY.padLong * 2
    g.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, l).translate(0, 0.035, 0), dark()))
    for (const z of [-1.2, 0, 1.2]) g.add(chevron(c, z, w))
    for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, l).translate(s * (w / 2 - 0.05), 0.085, 0), glow(c)))
    g.add(grab(w, 0.4, l))
  } else {
    const c = 0xffa040, h = PLAY.bounceHalf
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(h, h, 0.08, 40).translate(0, 0.04, 0), dark()))
    for (const r of [h * 0.86, h * 0.5]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 44), glow(c)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring) }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(h * 0.3, 28), sheet(c, 0.85)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.1
    g.add(disc, grab(h * 2, 0.4, h * 2))
  }
  return g
}
