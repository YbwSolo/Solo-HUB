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
export type GameMode = 'zombies' | 'story' | 'ffa' | 'tdm' | 'duel' | 'duel2' | 'gun' | 'snipe'
export const MODES: Record<GameMode, { label: string; blurb: string }> = {
  zombies: { label: 'Zombies', blurb: 'Survive the rounds together' },
  // Solo Hub: Get Back (story/), a campaign for a crew, fought with blades. Co-op, like zombies: nobody is anybody's enemy.
  story: { label: 'Get Back', blurb: 'A campaign for your crew: blades only, chapter by chapter' },
  ffa: { label: 'Free-for-all', blurb: 'Everyone for themselves, first to 15 kills' },
  tdm: { label: 'Team deathmatch', blurb: 'Blue against Orange, first team to 25 kills' },
  duel: { label: '1v1 rounds', blurb: 'One life a round, last one standing takes it, first to 5 rounds' },
  duel2: { label: '2v2 rounds', blurb: 'Two teams, one life a round, first team to 5 rounds' },
  gun: { label: 'Gun game', blurb: 'Every kill swaps your gun; first through all ten wins' },
  snipe: { label: 'Snipers only', blurb: 'One shot, one kill, first to 10' },
}
/** Two teams by player number: the host and the third player are Blue, the second and fourth Orange. */
export const TEAMS = [{ name: 'Blue', color: 0x2f7fe0, css: '#2f7fe0' }, { name: 'Orange', color: 0xe08a1e, css: '#e08a1e' }] as const
export const teamOf = (id: number) => Math.abs(Math.floor(id)) % 2
export const isTeamMode = (mode: GameMode) => mode === 'tdm' || mode === 'duel2'
/** One life a round, and the host runs the rounds. */
export const isRoundMode = (mode: GameMode) => mode === 'duel' || mode === 'duel2'
/** Whom a player scores for: their team in a team mode, themselves otherwise. */
export const sideOf = (mode: GameMode, id: number) => isTeamMode(mode) ? teamOf(id) : id
export const enemies = (mode: GameMode, a: number, b: number) => mode !== 'zombies' && mode !== 'story' && a !== b && sideOf(mode, a) !== sideOf(mode, b)
export const sideName = (mode: GameMode, side: number, name: (id: number) => string) => isTeamMode(mode) ? `${TEAMS[teamOf(side)].name} team` : name(side)
export const isMode = (value: unknown): value is GameMode => typeof value === 'string' && value in MODES
export const MODE_KEY = 'dead-ink-mode'

export const PVP = {
  ffaGoal: 15, tdmGoal: 25, snipeGoal: 10,
  /** Round modes: rounds to win the match, seconds before a round can be decided, and between rounds. */
  rounds: 5, roundGrace: 2, roundBreak: 3.5,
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
/** `head`: where their head is drawn right now (the stickman's own head bone), when it is known. */
export type PvpTarget = { id: number; feet: THREE.Vector3; stance: 0 | 1 | 2; head?: THREE.Vector3 }
/** The stickman's head is a big ball: `drawnHead` is its radius where the bone says it is, `head` the guess without. */
// Measured on the stickman: its head is a ball 0.42 m across whose top is 1.74 m up when it stands. (The first
// version had the head 12 cm higher than it is drawn, so a crosshair on the lower half of a head missed it.)
export const BODY = { radius: 0.34, head: 0.21, drawnHead: 0.23, heights: [1.74, 1.52, 1.2] } as const
export type PvpHit = { id: number; distance: number; head: boolean; point: THREE.Vector3 }

const ray = new THREE.Ray(), low = new THREE.Vector3(), high = new THREE.Vector3(), crown = new THREE.Vector3(), onRay = new THREE.Vector3()

/** The first player a shot meets within `reach` metres (the distance to the wall behind, or the gun's range). */
export function pvpHit(origin: THREE.Vector3, direction: THREE.Vector3, reach: number, targets: readonly PvpTarget[], grow = 1): PvpHit | null {
  ray.origin.copy(origin); ray.direction.copy(direction).normalize()
  let best: PvpHit | null = null
  for (const target of targets) {
    const height = BODY.heights[target.stance] ?? BODY.heights[0]
    // The head where it is drawn (it moves with a lean, a crouch and the walk), or where a head would be.
    const size = (target.head ? BODY.drawnHead : BODY.head) * grow
    if (target.head) crown.copy(target.head)
    else crown.copy(target.feet).setY(target.feet.y + height - BODY.head)
    const along = crown.clone().sub(origin).dot(ray.direction)
    let found: { distance: number; head: boolean } | null = null
    if (along > 0 && ray.distanceSqToPoint(crown) < size * size) found = { distance: along, head: true }
    else {
      low.copy(target.feet).setY(target.feet.y + BODY.radius * 0.6)
      high.copy(target.feet).setY(Math.max(low.y, (target.head ? crown.y : target.feet.y + height - BODY.head) - size * 0.9))
      if (ray.distanceSqToSegment(low, high, onRay) < BODY.radius * BODY.radius * grow * grow) {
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
/**
 * A custom game's rules, the host's to set (multiplayer.ts): kills to win (0: each mode's own), rounds to win
 * a round mode, and seconds before you are back.
 */
export const pvpRules = { goal: 0, rounds: PVP.rounds as number, respawn: PVP.respawn as number }
export function setPvpRules(rules: Partial<typeof pvpRules>) {
  const whole = (value: unknown, low: number, high: number, otherwise: number) => Number.isFinite(Number(value)) ? Math.min(high, Math.max(low, Math.round(Number(value)))) : otherwise
  if (rules.goal !== undefined) pvpRules.goal = whole(rules.goal, 0, 100, 0)
  if (rules.rounds !== undefined) pvpRules.rounds = whole(rules.rounds, 1, 20, PVP.rounds)
  if (rules.respawn !== undefined) pvpRules.respawn = whole(rules.respawn, 0, 30, PVP.respawn)
}
export const goalOf = (mode: GameMode) => mode === 'gun' ? GUN_LADDER.length : pvpRules.goal > 0 ? pvpRules.goal
  : mode === 'tdm' ? PVP.tdmGoal : mode === 'snipe' ? PVP.snipeGoal : PVP.ffaGoal
/** Each side's score: kills (a team's are its players' together), or the gun game's rung. */
export function sideScores(mode: GameMode, players: readonly PvpScore[]) {
  const scores = new Map<number, number>()
  for (const player of players) {
    const side = sideOf(mode, player.id)
    scores.set(side, (scores.get(side) ?? 0) + (mode === 'gun' ? player.rung : player.kills))
  }
  return scores
}
/**
 * The winning side once somebody has won, else null: a player's number, or the team's in a team mode. Round
 * modes are not decided here: the host counts round wins (roundWinner).
 */
export function pvpWinner(mode: GameMode, players: readonly PvpScore[]) {
  if (mode === 'zombies' || mode === 'story' || isRoundMode(mode)) return null
  const done = [...sideScores(mode, players)].filter(([, score]) => score >= goalOf(mode)).sort((a, b) => b[1] - a[1] || a[0] - b[0])
  return done.length ? done[0][0] : null
}

/** A round is over when one side or nobody is left: that side, -1 for nobody, null while it is still on. */
export function roundWinner(mode: GameMode, alive: readonly number[]) {
  const sides = [...new Set(alive.map(id => sideOf(mode, id)))]
  return sides.length > 1 ? null : sides.length === 1 ? sides[0] : -1
}

/**
 * Where everyone starts a round, by place number: players far apart from each other, or in a team mode each
 * team together at its own end. Places are the same list on every game, so the host can just send numbers.
 */
export function roundSpawns(mode: GameMode, ids: readonly number[], spawns: readonly THREE.Vector3[], random: () => number = Math.random) {
  const places = new Map<number, number>()
  if (!spawns.length) return places
  const first = Math.floor(random() * spawns.length) % spawns.length
  const sides = [...new Set(ids.map(id => sideOf(mode, id)))]
  const ends = spreadSpawns(spawns, sides.length, first)
  const taken = new Set<number>()
  for (const [index, side] of sides.entries()) {
    const end = ends[index % ends.length]
    const near = spawns.map((spawn, place) => ({ place, far: spawn.distanceToSquared(end) })).sort((a, b) => a.far - b.far)
    for (const id of ids.filter(each => sideOf(mode, each) === side)) {
      const free = near.find(each => !taken.has(each.place)) ?? near[0]
      taken.add(free.place)
      places.set(id, free.place)
    }
  }
  return places
}

/** The line at the top of the screen: where you stand in the match. `wins`: round wins by side, in round modes. */
export function pvpLine(mode: GameMode, me: PvpScore, players: readonly PvpScore[], wins: Readonly<Record<number, number>> = {}, round = 0) {
  if (mode === 'zombies' || mode === 'story') return ''
  const mine = sideOf(mode, me.id)
  if (isRoundMode(mode)) {
    const other = Math.max(0, ...Object.entries(wins).filter(([side]) => Number(side) !== mine).map(([, won]) => won))
    return `${MODES[mode].label} · round ${Math.max(1, round)} · you ${wins[mine] ?? 0} – ${other} · first to ${pvpRules.rounds}`
  }
  const scores = sideScores(mode, players)
  const top = Math.max(0, ...[...scores].filter(([side]) => side !== mine).map(([, score]) => score))
  if (mode === 'gun') return `Gun game · gun ${Math.min(me.rung + 1, GUN_LADDER.length)} / ${GUN_LADDER.length} · best other ${Math.min(top + 1, GUN_LADDER.length)}`
  if (mode === 'tdm') return `Team deathmatch · ${TEAMS[mine].name} ${scores.get(mine) ?? 0} – ${top} · first to ${goalOf(mode)}`
  return `${MODES[mode].label} · ${me.kills} / ${goalOf(mode)} · best other ${top}`
}
