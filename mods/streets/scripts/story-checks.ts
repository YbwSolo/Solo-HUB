import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { NavGraph, type NavData } from '../src/game/zombies/navgraph'
import { DEAD_END } from '../src/game/zombies/city'
import { BLADE, BOSS_HEAVY, CHAPTERS, MOVES, armOf, COMBO, CREW, DEFAULT_CALLOUTS, GOONS, HEAT, canFinish, cleanCallouts, cleanLine, coldHeat, coolHeat, crowd, finisherDamage,
  goonHealth, grade, guard, heatDamage, heatSpeed, heatUp, newRun, nextCut, pickCallout, scoreKill, stageCount, stepRun, waveKinds } from '../src/game/zombies/story/rules'

// Get Back's rules (story/rules.ts): the blade, the guard, the finisher, the heat, the mark, and chapter one's places.

// The chain: forehand, backhand, sweep, and round again; left too long, it starts over.
assert.equal(nextCut(-1, 0), 0, 'the first cut is the forehand')
assert.equal(nextCut(0, 0.2), 1, 'a click soon after it is the backhand')
assert.equal(nextCut(1, 0.2), 2, 'then the sweep')
assert.equal(nextCut(2, 0.2), 0, 'and round to the forehand'); assert.equal(nextCut(2, 0.2, 5), 3, 'a five-cut chain goes on to the fourth'); assert.equal(nextCut(4, 0.2, 5), 0, 'and round from the fifth')
assert.equal(nextCut(1, BLADE.chain + 0.01), 0, 'left too long, the chain starts again')
assert.equal(nextCut(0, -0.2), 1, 'a click before the cut has ended still carries it on')
assert(MOVES.short.cuts[2].arc > MOVES.short.cuts[0].arc && MOVES.short.cuts[2].damage > MOVES.short.cuts[0].damage, 'the sweep is wider and harder than the cuts before it')
assert(MOVES.short.hold.reach > MOVES.short.cuts[0].reach && MOVES.short.hold.damage > MOVES.short.cuts[2].damage && MOVES.short.hold.arc < MOVES.short.cuts[0].arc, 'the thrust reaches further and hits harder, at one target')
for (const cut of [...MOVES.short.cuts, MOVES.short.hold]) assert(cut.land < cut.time, 'every move lands before it ends')

// What is in the hand changes everything about the swing: a knife, something long, or nothing.
assert.equal(armOf('machete'), 'long'); assert.equal(armOf('reaper'), 'long'); assert.equal(armOf('hunter'), 'short'); assert.equal(armOf('knuckle'), 'short'); assert.equal(armOf('combat'), 'short')
for (const [name, set] of Object.entries(MOVES)) {
  assert.equal(set.cuts.length, 5, `${name}: a chain of five`)
  assert(set.run.damage < set.hold.damage && set.run.lunge > 0, `${name}: the running attack carries the run but is not the hardest blow`)
  for (const move of [...set.cuts, set.hold, set.run]) assert(move.land < move.time && move.most >= 1 && move.damage > 0 && move.reach > 1.5, `${name}: ${move.name} lands before it ends, on someone, within reach`)
  assert(set.hold.damage > Math.max(...set.cuts.map(cut => cut.damage)) && set.hold.hold > 0.2, `${name}: the held blow is its hardest, and takes a real hold`)
}
assert(MOVES.long.cuts.every((cut, i) => cut.time > MOVES.short.cuts[i].time && cut.reach > MOVES.short.cuts[i].reach), 'a long blade is slower than a knife and reaches further')
assert(MOVES.long.cuts[1].arc > MOVES.short.cuts[2].arc - 1 && MOVES.long.cuts[1].most > MOVES.short.cuts[2].most, 'and its flat slash goes through more of them')
assert(MOVES.fists.cuts.every((cut, i) => cut.time < MOVES.short.cuts[i].time && cut.damage < MOVES.short.cuts[i].damage && cut.reach < MOVES.short.cuts[i].reach), 'fists are faster, closer and lighter than a knife')
assert(MOVES.fists.heat > MOVES.short.heat && MOVES.fists.daze > 0 && MOVES.short.daze === 0 && MOVES.long.daze === 0, 'but they heat you up faster, and a hook leaves a younger open')
assert(guard(1, 10, false, MOVES.fists.guard).taken > guard(1, 10, false, MOVES.short.guard).taken && guard(1, 10, false, MOVES.long.guard).taken < guard(1, 10, false, MOVES.short.guard).taken, 'bare forearms turn less of a blow than a knife, a long blade more')
assert.equal(guard(0.1, 10, false, MOVES.fists.guard).kind, 'parry', 'a parry is a parry with anything')

// The guard.
assert.deepEqual(guard(-1, 0, false), { kind: 'open', taken: 1 }, 'no guard, the whole blow lands')
assert.deepEqual(guard(NaN, 0, false), { kind: 'open', taken: 1 }, 'a guard that was never raised is no guard')
assert.equal(guard(0.1, 10, false).kind, 'parry', 'a guard just raised is a parry')
assert.equal(guard(0.1, 10, true).kind, 'parry', 'and it turns a bat too')
assert.equal(guard(0.1, 10, false).taken, 0, 'a parry lets nothing through')
assert.equal(guard(1, 10, false).kind, 'block', 'held longer, it is a block')
assert(Math.abs(guard(1, 10, false).taken - (1 - MOVES.short.guard)) < 1e-9, 'which turns most of the blow')
assert.equal(guard(1, 10, true).kind, 'broken', 'a bat breaks a held guard')
assert(guard(1, 10, true).taken > guard(1, 10, false).taken && guard(1, 10, true).taken < 1, 'and most of it comes through, but not all')
assert.equal(guard(0.1, BLADE.guard.front + 5, false).kind, 'open', 'a blow from the side or behind is not met')
assert.equal(guard(0.1, -30, false).kind, 'parry', 'either side of straight ahead counts')
assert(BLADE.guard.parry < GOONS.younger.attack.windup, 'the parry window is shorter than the quickest wind-up: it has to be read, not held')

// The finisher.
assert(canFinish(true, 100, 110, false), 'anyone reeling can be finished')
assert(canFinish(false, 30, 110, false), 'and anyone nearly done')
assert(!canFinish(false, 100, 110, false), 'not someone fresh')
assert(!canFinish(false, 100, 1500, true) && !canFinish(false, 300, 1500, true), 'a boss only when it reels')
assert(canFinish(true, 300, 1500, true), 'which it does after a parry')
assert(!canFinish(true, 0, 110, false), 'never the dead')
assert.equal(finisherDamage(80, 110, false), 80, 'it kills')
assert.equal(finisherDamage(1500, 1500, true), BLADE.finisher.bossDamage, 'a boss with plenty left loses a piece')
assert.equal(finisherDamage(400, 1500, true), 400, 'a boss low enough dies of it')
assert(finisherDamage(200, 1500, true) === 200, 'and so does one nearly gone')

// Heat.
const heat = coldHeat()
let tipped = false
for (let i = 0; i < 40 && !tipped; i++) tipped = heatUp(heat, 'kill')
assert(tipped && heat.boil === HEAT.boil, 'enough kills and it boils over')
assert.equal(heatDamage(heat), HEAT.damage, 'boiling, the blade hits harder')
assert(heatSpeed(heat) < 1, 'and moves faster')
assert(!heatUp(heat, 'kill'), 'it cannot tip over again while it boils')
coolHeat(heat, HEAT.boil + 0.1)
assert(heat.boil === 0 && heat.value === 0 && heatDamage(heat) === 1, 'when it has boiled away it is cold again')
const warm = coldHeat(); heatUp(warm, 'parry'); const before = warm.value
coolHeat(warm, HEAT.hold - 0.5); assert.equal(warm.value, before, 'heat holds for a few seconds after a hit')
coolHeat(warm, 2); assert(warm.value < before, 'then it cools')
heatUp(warm, 'hurt'); assert(warm.value >= 0, 'being hit costs heat, never below nothing')

// The run and the mark.
const run = newRun()
const first = scoreKill(run, 100, false), second = scoreKill(run, 100, false), third = scoreKill(run, 100, true)
assert(first === 100 && second === Math.round(100 * (1 + COMBO.step)) && third > second * 1.3, 'each kill in a run is worth more, a finisher more again')
stepRun(run, COMBO.hold + 0.1); assert.equal(run.combo, 0, 'left too long, the run ends'); assert.equal(run.best, 3, 'but its best is kept')
const clean = { ...newRun(), score: 6000, hurt: 60 }, rough = { ...newRun(), score: 6000, hurt: 420 }, poor = { ...newRun(), score: 900, hurt: 0 }
assert.equal(grade(clean, 5200), 'S'); assert.equal(grade(rough, 5200), 'B', 'taking a lot of hits costs letters'); assert.equal(grade(poor, 5200), 'D')

// More of them for more players.
assert.equal(crowd(4, 1), 4); assert.equal(crowd(4, 2), 6); assert.equal(crowd(4, 4), 10)
assert(goonHealth('boss', 4, 1) > goonHealth('boss', 1, 1) && goonHealth('younger', 4, 1) === goonHealth('younger', 1, 1), 'a boss is tougher for a full crew; the rest just come in numbers')
assert(GOONS.bat.heavy && !GOONS.younger.heavy && BOSS_HEAVY.windup > GOONS.boss.attack.windup, 'a bat breaks a guard; a boss telegraphs its big one longer')

// The crew's own words.
assert.equal(cleanLine('  say <b>less</b>\n now '), 'say b less /b now', 'markup and line breaks come out of a line')
assert.equal(cleanLine('x'.repeat(200)).length, CREW.lineMax, 'and it is cut to length')
assert.deepEqual(cleanCallouts(['a', '', ' ', 'b', 3, null, 'c', 'd', 'e', 'f', 'g']), ['a', 'b', '3', 'c', 'd', 'e'], 'empty ones go, and no more than six are kept')
assert.deepEqual(cleanCallouts('nope'), [])
assert.equal(pickCallout(['mine', 'also mine'], 3), 'also mine', "a player's own lines are said in turn")
assert(DEFAULT_CALLOUTS.includes(pickCallout([], 7)), 'with none of their own, a stock line')

// Chapter one: every place it names is ground the other side can walk on, joined to where the crew starts, inside Dead End.
const graph = NavGraph.fromData(JSON.parse(readFileSync('public/nav/compound.json', 'utf8')) as NavData)
for (const chapter of CHAPTERS) {
  assert(chapter.stages.length >= 3 && chapter.intro.length && chapter.outro.length, `${chapter.title} has a beginning, a middle and an end`)
  assert(chapter.stages.at(-1)!.waves.some(wave => wave.boss), `${chapter.title} ends on its boss`)
  const here = (x: number, z: number) => new THREE.Vector3(DEAD_END.x + x, 0, DEAD_END.z + z)
  const start = here(...chapter.start)
  assert(graph.nearest(start, 2.5) >= 0, `${chapter.title}: the crew starts on walkable ground`)
  graph.flow([start])
  let total = 0
  for (const stage of chapter.stages) {
    const spot = graph.nearest(here(...stage.at), 3)
    assert(spot >= 0 && Number.isFinite(graph.distance(spot)), `${chapter.title}: ${stage.id} can be walked to from the start`)
    const bounds = chapter.bounds ?? { minX: -DEAD_END.halfWidth, maxX: DEAD_END.halfWidth, minZ: -DEAD_END.halfDepth, maxZ: DEAD_END.halfDepth }
    assert(stage.at[0] > bounds.minX && stage.at[0] < bounds.maxX && stage.at[1] > bounds.minZ && stage.at[1] < bounds.maxZ, `${chapter.title}: ${stage.id} is inside its district`)
    for (const wave of stage.waves) {
      assert(waveKinds(wave, 1).length > 0, `${chapter.title}: ${stage.id} has someone in every wave`)
      for (const [x, z] of wave.from) {
        const from = graph.nearest(here(x, z), 2.5)
        assert(from >= 0 && Number.isFinite(graph.distance(from)), `${chapter.title}: ${stage.id}: they can walk in from ${x}, ${z}`)
        assert(Math.hypot(x - stage.at[0], z - stage.at[1]) > 6, `${chapter.title}: ${stage.id}: nobody appears on top of the crew (${x}, ${z})`)
      }
    }
    total += stageCount(stage, 1)
    assert(stageCount(stage, 4) > stageCount(stage, 1), `${chapter.title}: ${stage.id} is bigger for a full crew`)
  }
  assert(total >= 20 && total <= 45, `${chapter.title} is about a quarter of an hour of fighting alone (${total} to drop)`)
}

// ---- Side jobs: every giver is a room with a counter, every place is on the walked map, and each pays.
{
  const { JOBS, jobFor } = await import('../src/game/zombies/story/jobs')
  const ids = new Set(JOBS.map(job => job.id))
  assert.equal(ids.size, JOBS.length, 'every job has its own id')
  for (const job of JOBS) {
    assert(job.pay > 0 && job.pay <= 200 && job.name >= 1, `${job.id} pays something and grows the name`)
    assert(job.ask.length > 20 && job.thanks.length > 10 && job.who.length > 1, `${job.id} is asked for and thanked for`)
    if (job.kind === 'run') assert(job.seconds >= 20, `${job.id} leaves time to get there`)
    else assert(job.goons.length >= 1 && job.goons.length <= 5 && !job.goons.includes('boss'), `${job.id} is a few of them, no boss`)
    if (job.kind === 'clear') assert(graph.nearest(new THREE.Vector3(DEAD_END.x + job.at[0], 0, DEAD_END.z + job.at[1]), 3) >= 0, `${job.id}: ${job.where} is on walkable ground`)
  }
  assert.equal(jobFor('THE CAFF', new Set())?.id, 'caff-dine', 'a giver offers their job')
  assert.equal(jobFor('THE CAFF', new Set(['caff-dine'])), null, 'and nothing once it is done')
}
console.log('story checks: ok')
