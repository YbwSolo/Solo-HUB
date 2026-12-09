import * as THREE from 'three'
import type { WeaponName } from '../types'

/**
 * Player against player, in the same rooms co-op uses. Pure rules, checked in Node (scripts/pvp-checks.ts);
 * runtime.ts does the playing.
 *
 * Nobody referees: the shooter's game decides it hit (against the stickmen it is drawing, so what you see is
 * what you hit), the one who was hit takes the damage and says when they died, and the host passes messages on
 * and calls the winner. That is fair among friends, which is who plays here.
 */
export type GameMode = 'zombies' | 'ffa' | 'gun'
export const MODES: Record<GameMode, { label: string; blurb: string }> = {
  zombies: { label: 'Zombies', blurb: 'Survive the rounds together' },
  ffa: { label: 'Free-for-all', blurb: 'Everyone for themselves, first to 15 kills' },
  gun: { label: 'Gun game', blurb: 'Every kill swaps your gun; first through all ten wins' },
}
export const isMode = (value: unknown): value is GameMode => typeof value === 'string' && value in MODES
export const MODE_KEY = 'dead-ink-mode'

export const PVP = {
  ffaGoal: 15,
  /** Seconds on the floor before you are back, and seconds nothing can hurt you after. */
  respawn: 3, shield: 2,
  /** Seconds the result stays up before the next match. */
  over: 8,
  /** Health is 100. Guns keep their zombies damage times `body`; a head shot is `head` times that. */
  body: 0.75, head: 1.6,
  knife: 100, knifeReach: 2.3,
  killPoints: 100,
} as const
/** Guns whose worth against a player is not their worth against a horde: a sniper's body shot kills. */
const SCALE: Partial<Record<WeaponName, number>> = { sniper: 1.7, shotgun: 0.6, lmg: 0.6, magnum: 0.8 }
export function pvpDamage(weapon: WeaponName | string, base: number, head: boolean) {
  const scale = SCALE[weapon as WeaponName] ?? PVP.body
  return Math.max(1, Math.round(Math.max(0, base) * scale * (head ? PVP.head : 1)))
}

/** Gun game's ladder: a kill with each moves you to the next, and a kill with the last wins. */
export const GUN_LADDER: readonly WeaponName[] = ['pistol', 'burst', 'smg', 'pdw', 'shotgun', 'ak', 'lever', 'lmg', 'magnum', 'sniper']
/** Free-for-all: one of these with the pistol each time you come back. */
export const FFA_PRIMARIES: readonly WeaponName[] = ['smg', 'ak', 'shotgun', 'pdw', 'lever', 'burst']

/** 0 standing, 1 crouched, 2 sliding: how tall the target stands. */
export type PvpTarget = { id: number; feet: THREE.Vector3; stance: 0 | 1 | 2 }
export const BODY = { radius: 0.36, head: 0.21, heights: [1.86, 1.3, 1.0] } as const
export type PvpHit = { id: number; distance: number; head: boolean; point: THREE.Vector3 }

const ray = new THREE.Ray(), low = new THREE.Vector3(), high = new THREE.Vector3(), crown = new THREE.Vector3(), onRay = new THREE.Vector3()

/** The first player a shot meets within `reach` metres (the distance to the wall behind, or the gun's range). */
export function pvpHit(origin: THREE.Vector3, direction: THREE.Vector3, reach: number, targets: readonly PvpTarget[]): PvpHit | null {
  ray.origin.copy(origin); ray.direction.copy(direction).normalize()
  let best: PvpHit | null = null
  for (const target of targets) {
    const height = BODY.heights[target.stance] ?? BODY.heights[0]
    crown.copy(target.feet).setY(target.feet.y + height - BODY.head)
    const along = crown.clone().sub(origin).dot(ray.direction)
    let found: { distance: number; head: boolean } | null = null
    if (along > 0 && ray.distanceSqToPoint(crown) < BODY.head * BODY.head) found = { distance: along, head: true }
    else {
      low.copy(target.feet).setY(target.feet.y + BODY.radius * 0.6)
      high.copy(target.feet).setY(target.feet.y + height - BODY.head * 2)
      if (ray.distanceSqToSegment(low, high, onRay) < BODY.radius * BODY.radius) {
        const distance = onRay.distanceTo(origin)
        if (distance > 0.05) found = { distance, head: false }
      }
    }
    if (!found || found.distance > reach || (best && found.distance >= best.distance)) continue
    best = { id: target.id, ...found, point: origin.clone().addScaledVector(ray.direction, found.distance) }
  }
  return best
}

/** `count` places from `points`, as far from each other as they can be: the places players come back at. */
export function spreadSpawns(points: readonly THREE.Vector3[], count: number, first = 0) {
  if (!points.length) return []
  const chosen = [points[Math.min(first, points.length - 1)]]
  const nearest = points.map(point => point.distanceToSquared(chosen[0]))
  while (chosen.length < Math.min(count, points.length)) {
    let far = 0
    for (let i = 1; i < points.length; i++) if (nearest[i] > nearest[far]) far = i
    if (nearest[far] <= 0) break
    chosen.push(points[far])
    for (let i = 0; i < points.length; i++) nearest[i] = Math.min(nearest[i], points[i].distanceToSquared(points[far]))
  }
  return chosen
}

/** Where to come back: one of the three places furthest from everyone else, so you are not shot as you land. */
export function pickSpawn(spawns: readonly THREE.Vector3[], others: readonly THREE.Vector3[], random: () => number = Math.random) {
  if (!spawns.length) return null
  const ranked = spawns.map(spawn => ({ spawn, room: others.length ? Math.min(...others.map(other => other.distanceTo(spawn))) : Infinity }))
    .sort((a, b) => b.room - a.room)
  const best = others.length ? ranked.slice(0, Math.min(3, ranked.length)) : ranked
  return best[Math.floor(random() * best.length) % best.length].spawn
}

export type PvpScore = { id: number; kills: number; rung: number }
/** The winner's number once somebody has won, else null. */
export function pvpWinner(mode: GameMode, players: readonly PvpScore[]) {
  if (mode === 'zombies') return null
  const done = players.filter(player => mode === 'ffa' ? player.kills >= PVP.ffaGoal : player.rung >= GUN_LADDER.length)
  if (!done.length) return null
  return done.sort((a, b) => (mode === 'ffa' ? b.kills - a.kills : b.rung - a.rung) || a.id - b.id)[0].id
}

/** The line under the round counter: where you stand in the match. */
export function pvpLine(mode: GameMode, me: PvpScore, players: readonly PvpScore[]) {
  if (mode === 'zombies') return ''
  const leader = [...players].sort((a, b) => (mode === 'ffa' ? b.kills - a.kills : b.rung - a.rung) || a.id - b.id)[0]
  const top = leader ? (mode === 'ffa' ? leader.kills : leader.rung) : 0
  return mode === 'ffa' ? `Free-for-all · ${me.kills} / ${PVP.ffaGoal} · best ${top}`
    : `Gun game · gun ${Math.min(me.rung + 1, GUN_LADDER.length)} / ${GUN_LADDER.length} · best ${Math.min(top + 1, GUN_LADDER.length)}`
}
