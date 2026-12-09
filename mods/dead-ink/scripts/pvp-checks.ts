import assert from 'node:assert/strict'
import * as THREE from 'three'
import { BODY, FFA_PRIMARIES, GUN_LADDER, MODES, PVP, enemies, isMode, isRoundMode, isTeamMode, pickSpawn, pvpDamage, pvpHit, pvpLine, pvpWinner, roundSpawns, roundWinner, sideOf, spreadSpawns, teamOf } from '../src/game/zombies/pvp'
import { WEAPON_RULES } from '../src/game/balance'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

// Modes: only the three that exist are accepted from another player.
assert.deepEqual(['zombies', 'ffa', 'gun', 'tdm', 'duel', 'duel2', 'snipe', 'ctf', 7, null].map(isMode), [true, true, true, true, true, true, true, false, false, false])

// Damage against 100 health: nothing kills in one body shot but the sniper, every gun kills in a sensible number.
const shotsToKill = (name: keyof typeof WEAPON_RULES, head = false) => Math.ceil(100 / pvpDamage(name, WEAPON_RULES[name].damage, head))
assert.equal(shotsToKill('sniper'), 1, 'a sniper body shot kills')
for (const name of [...GUN_LADDER, ...FFA_PRIMARIES]) {
  const body = shotsToKill(name), head = shotsToKill(name, true)
  if (name !== 'sniper' && name !== 'shotgun') assert(body >= 2 && body <= 8, `${name}: ${body} body shots`)
  assert(head <= body, `${name}: a head shot is never worse`)
}
assert.equal(new Set(GUN_LADDER).size, GUN_LADDER.length, 'no gun twice in the ladder')
for (const name of [...GUN_LADDER, ...FFA_PRIMARIES]) assert(name in WEAPON_RULES, `${name} is a real gun`)

// Hits: the body, the head, a miss, the nearer of two, nothing past the wall, a crouched player under the shot.
const eye = v(0, 1.65, 0), ahead = v(0, 0, -1)
const stand = { id: 1, feet: v(0, 0, -10), stance: 0 as const }
let hit = pvpHit(eye, v(0, -0.05, -1).normalize(), 50, [stand])
assert(hit && hit.id === 1 && !hit.head && Math.abs(hit.distance - 10) < 0.6, 'a body shot')
hit = pvpHit(eye, ahead, 50, [stand])
assert(hit && hit.head, 'level with the eyes is a head shot')
assert.equal(pvpHit(eye, v(0.2, 0, -1).normalize(), 50, [stand]), null, 'two metres wide is a miss')
assert.equal(pvpHit(eye, ahead, 8, [stand]), null, 'a wall in between stops it')
assert.equal(pvpHit(eye, v(0, 0, 1), 50, [stand]), null, 'nobody behind you is hit')
hit = pvpHit(eye, v(0, -0.05, -1).normalize(), 50, [{ id: 2, feet: v(0, 0, -20), stance: 0 }, stand])
assert.equal(hit?.id, 1, 'the nearer player takes it')
assert.equal(pvpHit(eye, ahead, 50, [{ ...stand, stance: 1 }]), null, 'a shot at standing head height passes over a crouched player')
assert(pvpHit(v(0, 1.3, 0), ahead, 50, [{ ...stand, stance: 1 }])?.head, 'and a crouched head is lower')
// The head is where the stickman's head is drawn: 1.53 m up at its middle, and a known head bone wins over the guess.
assert(pvpHit(v(0, 1.4, 0), ahead, 50, [stand])?.head, 'the lower half of the head is the head')
assert.equal(pvpHit(v(0, 1.85, 0), ahead, 50, [stand]), null, 'above the head is a miss')
assert(pvpHit(v(0.5, 1.2, 0), ahead, 50, [{ ...stand, head: v(0.5, 1.2, -10) }])?.head, 'a leaning head is hit where it is')
assert(pvpHit(v(0.5, 1.2, 0), ahead, 50, [stand]) === null && pvpHit(v(0.5, 1.2, 0), ahead, 50, [stand], 1.8), 'the generous test third person aims with catches a near miss')
assert(BODY.heights[2] < BODY.heights[1] && BODY.heights[1] < BODY.heights[0])

// Spawns: spread out, and you come back away from the others.
const grid: THREE.Vector3[] = []
for (let x = 0; x <= 40; x += 4) for (let z = 0; z <= 40; z += 4) grid.push(v(x, 0, z))
const spawns = spreadSpawns(grid, 12)
assert.equal(spawns.length, 12)
let closest = Infinity
for (const a of spawns) for (const b of spawns) if (a !== b) closest = Math.min(closest, a.distanceTo(b))
assert(closest >= 10, `spawns keep ${closest.toFixed(1)} m apart`)
for (let i = 0; i < 20; i++) {
  const spawn = pickSpawn(spawns, [v(0, 0, 0), v(4, 0, 4)], Math.random)!
  assert(spawn.distanceTo(v(0, 0, 0)) > 30, 'back on the far side of the others')
}
assert.equal(pickSpawn([], [v(0, 0, 0)]), null)
assert(pickSpawn(spawns, []), 'with nobody about, anywhere')

// Winning: fifteen kills in free-for-all, the whole ladder in gun game, nobody in zombies.
assert.equal(pvpWinner('ffa', [{ id: 0, kills: PVP.ffaGoal - 1, rung: 0 }, { id: 1, kills: 3, rung: 0 }]), null)
assert.equal(pvpWinner('ffa', [{ id: 0, kills: 2, rung: 0 }, { id: 2, kills: PVP.ffaGoal, rung: 0 }]), 2)
assert.equal(pvpWinner('gun', [{ id: 0, kills: 40, rung: GUN_LADDER.length - 1 }, { id: 1, kills: 9, rung: 4 }]), null)
assert.equal(pvpWinner('gun', [{ id: 0, kills: 9, rung: 4 }, { id: 3, kills: 10, rung: GUN_LADDER.length }]), 3)
assert.equal(pvpWinner('zombies', [{ id: 0, kills: 999, rung: 99 }]), null)
assert.equal(pvpLine('ffa', { id: 0, kills: 4, rung: 0 }, [{ id: 0, kills: 4, rung: 0 }, { id: 1, kills: 9, rung: 0 }]), `Free-for-all · 4 / ${PVP.ffaGoal} · best other 9`)
assert.equal(pvpLine('gun', { id: 0, kills: 2, rung: 2 }, [{ id: 0, kills: 2, rung: 2 }, { id: 1, kills: 4, rung: 4 }]), `Gun game · gun 3 / ${GUN_LADDER.length} · best other 5`)

// Teams: the host and the third player against the second and fourth; no shooting your own side.
assert.deepEqual([0, 1, 2, 3].map(teamOf), [0, 1, 0, 1])
assert.deepEqual([enemies('tdm', 0, 2), enemies('tdm', 0, 1), enemies('ffa', 0, 2), enemies('ffa', 1, 1), enemies('zombies', 0, 1)], [false, true, true, false, false])
assert.deepEqual(Object.keys(MODES).filter(mode => isTeamMode(mode as 'tdm')), ['tdm', 'duel2'])
assert.deepEqual(Object.keys(MODES).filter(mode => isRoundMode(mode as 'tdm')), ['duel', 'duel2'])
assert.deepEqual([sideOf('tdm', 3), sideOf('ffa', 3)], [1, 3])
// Team deathmatch: a team's kills are its players' together.
const four = [{ id: 0, kills: 12, rung: 0 }, { id: 1, kills: 20, rung: 0 }, { id: 2, kills: 12, rung: 0 }, { id: 3, kills: 4, rung: 0 }]
assert.equal(pvpWinner('tdm', four), null, '24 each: nobody yet')
assert.equal(pvpWinner('tdm', four.map(p => p.id === 2 ? { ...p, kills: 13 } : p)), 0, 'Blue reach 25')
assert.equal(pvpLine('tdm', four[1], four), `Team deathmatch · Orange 24 – 24 · first to ${PVP.tdmGoal}`)
assert.equal(pvpWinner('snipe', [{ id: 1, kills: PVP.snipeGoal, rung: 0 }, { id: 0, kills: 9, rung: 0 }]), 1)
// Rounds: decided when one side is left; the host counts the wins, so kills never end a round match.
assert.equal(pvpWinner('duel', [{ id: 0, kills: 99, rung: 0 }]), null)
assert.deepEqual([roundWinner('duel', [0, 1]), roundWinner('duel', [1]), roundWinner('duel', [])], [null, 1, -1])
assert.deepEqual([roundWinner('duel2', [0, 2]), roundWinner('duel2', [0, 3]), roundWinner('duel2', [3])], [0, null, 1])
assert.equal(pvpLine('duel', { id: 1, kills: 0, rung: 0 }, [], { 0: 2, 1: 3 }, 6), `1v1 rounds · round 6 · you 3 – 2 · first to ${PVP.rounds}`)
// Round starts: two duellists at opposite ends, and in teams each pair together and the pairs apart.
const ends = roundSpawns('duel', [0, 1], spawns, () => 0)
assert(spawns[ends.get(0)!].distanceTo(spawns[ends.get(1)!]) > 40, 'duellists start far apart')
const teams = roundSpawns('duel2', [0, 1, 2, 3], spawns, () => 0.4)
assert.equal(new Set(teams.values()).size, 4, 'nobody shares a place')
const gap = (a: number, b: number) => spawns[teams.get(a)!].distanceTo(spawns[teams.get(b)!])
assert(gap(0, 2) < gap(0, 1) && gap(1, 3) < gap(1, 2), 'teammates start nearer each other than the other team')

console.log('pvp checks passed')
