import * as THREE from 'three'
import type { Mover } from '../movement/mover'
import type { Space } from '../world/space'

/**
 * Guards: people of the works standing in your way on some roofs. They are not a fight: run into one and he
 * shoves you (you lose most of your speed and half your flow); take him out and you go through him at full
 * speed. To take one out, strike when he is right in front of you, or lock onto one further off (the game slows
 * time while you hold the lock) and strike: you dash to him.
 *
 * This is the rule of it, with no drawing: the figures are look/guardFigures.ts.
 */
export type Post = { at: THREE.Vector3; yaw: number }
export type Guard = {
  at: THREE.Vector3; yaw: number; state: 'stand' | 'down'
  /** When (on the guards' clock) he last shoved, and when he went down; which way he was thrown. */
  shoved: number; fell: number; thrown: THREE.Vector3
}
export const GUARD = {
  /** How close is a collision, and how tall he stands (jump clear over his head and he cannot touch you). */
  reach: 1.05, tall: 1.9,
  /** Shoved: this much of your speed is left, and he cannot shove again for a moment. */
  keep: 0.4, again: 1.2,
  /** A lock reaches this far, within this of where you look (a cosine); a plain strike only this far. */
  see: 32, cone: 0.8, strike: 5.5,
  /** The dash to him: how fast, and the least speed you come out of it with. */
  dash: 38, least: 15,
  /** Time while locked, how long a lock can be held, how long it takes to come back. */
  slow: 0.3, hold: 2, recover: 4,
}

export class Guards {
  list: Guard[] = []
  clock = 0

  set(posts: Post[]) {
    this.list = posts.map(p => ({ at: p.at.clone(), yaw: p.yaw, state: 'stand' as const, shoved: -9, fell: -9, thrown: new THREE.Vector3() }))
  }

  /** The guard to go for: standing, in sight, within `reach` and within the cone of where you look; the nearest such. */
  target(eye: THREE.Vector3, forward: THREE.Vector3, world: Space | null, reach = GUARD.see): Guard | null {
    let best: Guard | null = null, bestD = Infinity
    const to = new THREE.Vector3()
    for (const g of this.list) {
      if (g.state !== 'stand') continue
      to.copy(g.at).setY(g.at.y + 1.3).sub(eye)
      const d = to.length()
      if (d > reach || d >= bestD || Math.abs(to.y) > 6) continue
      to.divideScalar(d)
      // Close in, the cone is wide: he is in your way whichever way you glance.
      if (to.dot(forward) < (d < 6 ? 0.35 : GUARD.cone)) continue
      if (world) { const hit = world.raycast(eye, to, d - 0.4); if (hit) continue }
      best = g; bestD = d
    }
    return best
  }

  /** Take him out: you dash to him and on through, he goes down. */
  takedown(g: Guard, mover: Mover) {
    const dir = new THREE.Vector3(g.at.x - mover.feet.x, 0, g.at.z - mover.feet.z)
    const dist = dir.length()
    if (dist < 1e-3) dir.set(-Math.sin(g.yaw), 0, -Math.cos(g.yaw)); else dir.divideScalar(dist)
    const speed = Math.max(mover.speed, GUARD.least)
    mover.dash(g.at.clone().addScaledVector(dir, 1.5).setY(g.at.y + 0.02), dir.clone().multiplyScalar(speed), Math.max(0.07, dist / GUARD.dash))
    g.state = 'down'; g.fell = this.clock + Math.max(0.07, dist / GUARD.dash) * 0.75; g.thrown.copy(dir)
  }

  /** Each step: a standing guard you run into shoves you. Returns the guards that did. */
  update(dt: number, mover: Mover) {
    this.clock += dt
    const shoved: Guard[] = []
    if (mover.state === 'vault') return shoved
    for (const g of this.list) {
      if (g.state !== 'stand' || this.clock - g.shoved < GUARD.again) continue
      const dx = mover.feet.x - g.at.x, dz = mover.feet.z - g.at.z, dy = mover.feet.y - g.at.y
      if (dy < -1.7 || dy > GUARD.tall - 0.3 || dx * dx + dz * dz > GUARD.reach * GUARD.reach) continue
      g.shoved = this.clock
      // Off to whichever side you were passing him, and back a little.
      const back = new THREE.Vector3(mover.vel.x, 0, mover.vel.z)
      if (back.lengthSq() < 0.01) back.set(-dx, 0, -dz)
      back.normalize()
      const side = new THREE.Vector3(-back.z, 0, back.x)
      if (side.x * dx + side.z * dz < 0) side.negate()
      mover.shove(side.multiplyScalar(2.4).addScaledVector(back, -1.2), GUARD.keep)
      shoved.push(g)
    }
    return shoved
  }
}
