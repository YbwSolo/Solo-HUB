import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { NavGraph, type NavData } from '../src/game/zombies/navgraph'
import { DEAD_END } from '../src/game/zombies/city'
import { BLADE, BOSS_HEAVY, CHAPTERS, COMBO, CREW, DEFAULT_CALLOUTS, GOONS, HEAT, canFinish, cleanCallouts, cleanLine, coldHeat, coolHeat, crowd, finisherDamage,
  goonHealth, grade, guard, heatDamage, heatSpeed, heatUp, newRun, nextCut, pickCallout, scoreKill, stageCount, stepRun, waveKinds } from '../src/game/zombies/story/rules'

// Get Back's rules (story/rules.ts): the blade, the guard, the finisher, the heat, the mark, and chapter one's places.

// The chain: forehand, backhand, sweep, and round again; left too long, it starts over.
assert.equal(nextCut(-1, 0), 0, 'the first cut is the forehand')
assert.equal(nextCut(0, 0.2), 1, 'a click soon after it is the backhand')
assert.equal(nextCut(1, 0.2), 2, 'then the sweep')
assert.equal(nextCut(2, 0.2), 0, 'and round to the forehand')
assert.equal(nextCut(1, BLADE.chain + 0.01), 0, 'left too long, the chain starts again')
assert.equal(nextCut(0, -0.2), 1, 'a click before the cut has ended still carries it on')
assert(BLADE.cuts[2].arc > BLADE.cuts[0].arc && BLADE.cuts[2].damage > BLADE.cuts[0].damage, 'the sweep is wider and harder than the cuts before it')
assert(BLADE.thrust.reach > BLADE.cuts[0].reach && BLADE.thrust.damage > BLADE.cuts[2].damage && BLADE.thrust.arc < BLADE.cuts[0].arc, 'the thrust reaches further and hits harder, at one target')
for (const cut of [...BLADE.cuts, BLADE.thrust]) assert(cut.land < cut.time, 'every move lands before it ends')

// The guard.
assert.deepEqual(guard(-1, 0, false), { kind: 'open', taken: 1 }, 'no guard, the whole blow lands')
assert.deepEqual(guard(NaN, 0, false), { kind: 'open', taken: 1 }, 'a guard that was never raised is no guard')
assert.equal(guard(0.1, 10, false).kind, 'parry', 'a guard just raised is a parry')
assert.equal(guard(0.1, 10, true).kind, 'parry', 'and it turns a bat too')
assert.equal(guard(0.1, 10, false).taken, 0, 'a parry lets nothing through')
assert.equal(guard(1, 10, false).kind, 'block', 'held longer, it is a block')
assert(Math.abs(guard(1, 10, false).taken - (1 - BLADE.guard.cut)) < 1e-9, 'which turns most of the blow')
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
    assert(Math.abs(stage.at[0]) < DEAD_END.halfWidth && Math.abs(stage.at[1]) < DEAD_END.halfDepth, `${chapter.title}: ${stage.id} is inside the block`)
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
console.log('story checks: ok')
