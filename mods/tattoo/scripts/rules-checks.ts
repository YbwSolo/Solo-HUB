import { DESIGNS, INKS } from '../src/game/designs'
import { quality, stars, tip, repChange, levelOf, designsFor, infects, CLEAN, MACHINES, hygieneScore, clientsPerDay } from '../src/game/rules'

let bad = 0
const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL ' + m) } }

ok(new Set(DESIGNS.map(d => d.id)).size === DESIGNS.length, 'design ids unique')
for (const d of DESIGNS) {
  ok(d.lines.length > 0, d.id + ' has lines')
  for (const f of d.fills) ok(f.ink in INKS, d.id + ' fill ink ' + f.ink + ' exists')
  ok(d.pay > 0 && d.level >= 1, d.id + ' pay and level')
}
ok(designsFor(1).length >= 3, 'a new artist has at least three designs')
ok(designsFor(99).length === DESIGNS.length, 'everything opens in the end')
// Nobody fails: an awful piece still gets a star and no negative tip.
const awful = { lines: 0, wander: 1, fill: 0, bleed: 1, minutes: 30 }
ok(stars(quality(awful)) === 1, 'worst piece is one star')
ok(tip(100, quality(awful), CLEAN, false) >= 0, 'tips never negative')
const perfect = { lines: 1, wander: 0, fill: 1, bleed: 0, minutes: 10 }
ok(stars(quality(perfect)) === 5, 'perfect piece is five stars')
ok(tip(100, quality(perfect), CLEAN, true) > tip(100, quality(perfect), { ...CLEAN, newNeedle: false }, true), 'care earns more')
ok(repChange(quality(perfect), CLEAN) > 0 && repChange(quality(awful), { ...CLEAN, gloves: false }) < 0, 'rep moves both ways')
ok(levelOf(0) === 1 && levelOf(10) === 2 && levelOf(25) === 3, 'levels')
// Illness only passes from a carrier, only with a used needle or a dirty station.
ok(!infects({ reusedNeedle: true, dirtyStation: true, lastClientCarrier: false }, 0), 'no carrier, no illness')
ok(!infects({ reusedNeedle: false, dirtyStation: false, lastClientCarrier: true }, 0), 'clean kit, no illness')
ok(infects({ reusedNeedle: true, dirtyStation: false, lastClientCarrier: true }, 0.1), 'used needle can pass it on')
ok(hygieneScore(CLEAN) === 1, 'clean is clean')
for (let i = 1; i < MACHINES.length; i++) ok(MACHINES[i].steady > MACHINES[i - 1].steady && MACHINES[i].price > MACHINES[i - 1].price, 'machines get better and dearer')
ok(clientsPerDay(1, false) >= 2 && clientsPerDay(50, true) <= 6, 'clients per day')
console.log(bad ? bad + ' failed' : 'rules: ok')
process.exit(bad ? 1 : 0)
