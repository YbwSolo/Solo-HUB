import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { NavGraph, type NavData } from '../src/game/zombies/navgraph'
import { DEAD_END } from '../src/game/zombies/city'
import { HOUSE, NEEDS, ROB, SHOPS, houseOf, hospital, robChance, snatch } from '../src/game/zombies/story/trade-rules'
import { COOK, COOKED, HOME_SPOTS, LOCKUP, RAID_FROM, STRAINS, TRADE, TRADE_SPOTS, act, cookQuality, lostThem, newCook, nick, stepCook, customersAtOnce, loadTrade, nameLevel, newTrade, nextPotCost, raidCount, raidDue, raidReward, salePrice, saveOf, stepTrade, take, put } from '../src/game/zombies/story/trade-rules'

// The Roads' rules (story/trade-rules.ts): pots, packing, pockets, customers, the crew's name, visits, and the save.
const dice = (seed: number) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }

// A pot, start to finish.
const state = newTrade()
assert.equal(state.pots.length, TRADE.pots.start); assert.equal(state.cash, TRADE.cash)
assert(!act(state, 0, { a: 'water', i: 0 }).ok && !act(state, 0, { a: 'harvest', i: 0 }).ok, 'an empty pot cannot be watered or cut')
assert(act(state, 0, { a: 'plant', i: 0 }).ok, 'planting'); assert.equal(state.cash, TRADE.cash - STRAINS[0].seed, 'costs the seed')
assert(!act(state, 0, { a: 'plant', i: 0 }).ok, 'a pot in use cannot be planted again')
stepTrade(state, 500, TRADE_SPOTS.length, () => 0.99); assert.equal(state.pots[0].stage, 'dry', 'unwatered, it does not grow')
assert(act(state, 0, { a: 'water', i: 0 }).ok); assert.equal(state.pots[0].stage, 'growing')
assert.equal(stepTrade(state, STRAINS[0].grow - 1, 0, () => 0.5).ready, 0, 'not ready a second early')
assert.equal(stepTrade(state, 1.5, 0, () => 0.5).ready, 1, 'ready when its time is up'); assert.equal(state.pots[0].stage, 'ready')
assert(act(state, 0, { a: 'harvest', i: 0 }).ok); assert.deepEqual(state.loose, { bags: STRAINS[0].bags, worth: STRAINS[0].bags * STRAINS[0].price }); assert.equal(state.pots[0].stage, 'empty')
assert(!act(state, 0, { a: 'take' }).ok, 'nothing in the stash until it is packed')
assert(act(state, 0, { a: 'pack' }).ok); assert.equal(state.stash.bags, Math.min(TRADE.pack, STRAINS[0].bags)); assert.equal(state.loose.bags, 0)
assert(act(state, 1, { a: 'take' }).ok); assert.equal(state.carry[1].bags, STRAINS[0].bags, 'a guest fills their own pockets'); assert.equal(state.stash.bags, 0)

// Selling.
state.customers = [{ spot: 2, want: 2, left: 50, look: 7 }]
assert(!act(state, 0, { a: 'sell', i: 2 }).ok, 'someone with nothing on them sells nothing')
assert(!act(state, 1, { a: 'sell', i: 5 }).ok, 'nobody is standing there')
const before = state.cash, sold = act(state, 1, { a: 'sell', i: 2 })
assert(sold.ok && sold.cash === 2 * STRAINS[0].price && state.cash === before + 2 * STRAINS[0].price && state.sales === 1 && state.customers.length === 0 && state.carry[1].bags === STRAINS[0].bags - 2, 'two bags for two bags\' worth, into the crew\'s cash')
state.customers = [{ spot: 0, want: 3, left: 50, look: 1 }]; state.carry[1] = { bags: 2, worth: 40 }
assert(!act(state, 1, { a: 'sell', i: 0 }).ok && state.customers.length === 1, 'not enough on you: no sale, and they stay')
assert(act(state, 1, { a: 'drop' }).ok && state.carry[1].bags === 0 && state.stash.bags === 2, 'pockets can be emptied back into the stash')

// Loads keep their worth through every split.
const load = { bags: 7, worth: 7 * 62 }, part = take(load, 3)
assert.deepEqual([part, load], [{ bags: 3, worth: 186 }, { bags: 4, worth: 248 }]); put(load, part); assert.deepEqual(load, { bags: 7, worth: 434 })
assert.deepEqual(take(load, 99), { bags: 7, worth: 434 }); assert.deepEqual(load, { bags: 0, worth: 0 }); assert.deepEqual(take(load, 1), { bags: 0, worth: 0 })

// The crew's name.
assert.equal(nameLevel(0), 0); assert(nameLevel(12) > nameLevel(2)); assert.equal(nameLevel(1e9), TRADE.cap)
assert(customersAtOnce(0) === 1 && customersAtOnce(1e9) === 4, 'more people ask at once as the name grows, up to four')
assert(salePrice({ bags: 4, worth: 80 }, 2, 300) > salePrice({ bags: 4, worth: 80 }, 2, 0), 'and they pay a little more')
assert.equal(salePrice({ bags: 0, worth: 0 }, 2, 0), 0)

// Buying.
const rich = newTrade(); rich.cash = 5000
for (let i = TRADE.pots.start; i < HOUSE[0].pots; i++) { const cost = nextPotCost(rich.pots.length), cash = rich.cash; assert(act(rich, 0, { a: 'pot' }).ok); assert.equal(rich.cash, cash - cost) }
assert(!act(rich, 0, { a: 'pot' }).ok && rich.pots.length === HOUSE[0].pots, 'the lock-up holds so many pots and no more')
// ---- The house: done up a step at a time, each step paid for, each with room for more.
rich.cash = 1e5
for (let tier = 1; tier < HOUSE.length; tier++) { const cash = rich.cash; assert(act(rich, 0, { a: 'house' }).ok && rich.house === tier && rich.cash === cash - HOUSE[tier].cost, `the house goes up to ${HOUSE[tier].name}`) }
assert(!act(rich, 0, { a: 'house' }).ok, 'and no further than the top')
assert(HOUSE.every((h, i) => i === 0 || (h.cost > HOUSE[i - 1].cost && h.pots > HOUSE[i - 1].pots && h.hospital < HOUSE[i - 1].hospital)), 'each step costs more, holds more and softens a fall')
while (act(rich, 0, { a: 'pot' }).ok) { /* fill it */ }
assert.equal(rich.pots.length, TRADE.pots.most, 'the top of the house holds the most pots')
assert.equal(houseOf(rich).pots, TRADE.pots.most)
rich.cash = 5000
{
  const poor = newTrade(); poor.cash = HOUSE[1].cost - 1
  assert(!act(poor, 0, { a: 'house' }).ok && poor.house === 0, 'doing the place up is paid for')
}
// ---- Robbers: more likely for a big order, out on the road, and once the name is known; never past a quarter.
assert(robChance(1, 0, 0) === ROB.base, 'a small sale at home is the smallest risk')
assert(robChance(4, 0, 0) > robChance(1, 0, 0) && robChance(1, HOME_SPOTS, 0) > robChance(1, 0, 0) && robChance(1, 0, 300) > robChance(1, 0, 0), 'bigger, further and better known are riskier')
assert(robChance(20, HOME_SPOTS, 1e6) === ROB.most, 'but never past the most')
{
  const state = newTrade(); state.carry[0] = { bags: 5, worth: 5 * 40 }
  const took = snatch(state, 0)
  assert(took.bags === ROB.snatch && state.carry[0].bags === 5 - ROB.snatch, 'a robber takes a few bags off you')
}
// ---- Dropped: you wake at your place with empty pockets and a bill, smaller for a better house.
{
  const a = newTrade(); a.cash = 1000; a.carry[0] = { bags: 4, worth: 160 }
  const lost = hospital(a, 0)
  assert(lost.bags === 4 && a.carry[0].bags === 0 && a.cash === 1000 - Math.round(1000 * HOUSE[0].hospital), 'dropped: pockets emptied and a bill')
  const b = newTrade(); b.cash = 1000; b.house = 3
  hospital(b, 0)
  assert(b.cash > a.cash, 'a better house softens it')
  const c = newTrade(); c.cash = 1e6; hospital(c, 0)
  assert(c.cash >= 1e6 - 250, 'the bill has a ceiling')
}
assert(nextPotCost(TRADE.pots.start + 1) > nextPotCost(TRADE.pots.start), 'each pot dearer than the last')
assert(act(rich, 0, { a: 'unlock' }).ok && rich.unlocked === 1 && rich.planting === 1, 'a better strain is bought once, and planted from then')
assert(act(rich, 0, { a: 'strain' }).ok && rich.planting === 0 && act(rich, 0, { a: 'strain' }).ok && rich.planting === 1, 'and the crew chooses which to plant')
const poor = newTrade(); poor.cash = 3
assert(!act(poor, 0, { a: 'plant', i: 0 }).ok && !act(poor, 0, { a: 'pot' }).ok && !act(poor, 0, { a: 'unlock' }).ok && poor.cash === 3, 'no money, no seed, no pot, no strain')
for (let i = 1; i < STRAINS.length; i++) assert(STRAINS[i].price > STRAINS[i - 1].price && STRAINS[i].seed > STRAINS[i - 1].seed && STRAINS[i].grow > STRAINS[i - 1].grow && STRAINS[i].unlock > STRAINS[i - 1].unlock, `${STRAINS[i].name} is dearer, slower and worth more`)
for (const strain of STRAINS) assert(strain.bags * strain.price > strain.seed * 3, `${strain.name} pays for itself`)

// Customers come, wait and go; never two at one spot, never more than the name allows.
const busy = newTrade(), roll = dice(11); busy.sales = 300
let came = 0, gone = 0
for (let t = 0; t < 600; t += 0.5) { const e = stepTrade(busy, 0.5, TRADE_SPOTS.length, roll); came += e.came.length; gone += e.left.length
  assert(busy.customers.length <= customersAtOnce(busy.sales) && new Set(busy.customers.map(c => c.spot)).size === busy.customers.length)
  for (const c of busy.customers) assert(c.want >= 1 && c.want <= TRADE.most && c.spot >= 0 && c.spot < TRADE_SPOTS.length) }
assert(came >= 6 && gone >= 2, `in ten minutes several come, and the unserved give up (${came} came, ${gone} left)`)
const shut = newTrade(); shut.raid = 3; shut.next = 0
assert.equal(stepTrade(shut, 5, TRADE_SPOTS.length, () => 0.5).came.length, 0, 'nobody comes to buy while a visit is on')

// Visits.
const visited = newTrade(); visited.sales = TRADE.raid.every
assert(raidDue(visited, 0) && !raidDue(visited, TRADE.raid.every), 'a visit is due every few sales, once')
visited.raid = 2; assert(!raidDue(visited, 0), 'not while one is on')
assert(raidCount(0, 1) === TRADE.raid.count && raidCount(300, 4) > raidCount(0, 1) && raidReward(300) > raidReward(0))

// The save: what is in pockets goes back in the stash, and nonsense is read as a fresh start.
const kept = newTrade(); kept.cash = 321; kept.sales = 9; kept.stash = { bags: 3, worth: 60 }; kept.carry[2] = { bags: 4, worth: 80 }; kept.pots[1] = { stage: 'growing', strain: 0, left: 30 }; kept.customers = [{ spot: 1, want: 1, left: 9, look: 3 }]
const back = loadTrade(JSON.parse(JSON.stringify(saveOf(kept))))
assert(back.cash === 321 && back.sales === 9 && back.stash.bags === 7 && back.stash.worth === 140 && back.pots[1].stage === 'growing' && back.pots[1].left === 30 && back.customers.length === 0 && back.carry.length === 0)
for (const junk of [null, 5, 'x', [], { cash: -4, pots: 'no', unlocked: 99, planting: 99, stash: { bags: 'lots' } }, { pots: [{ stage: 'exploding', strain: 44, left: 1e9 }, {}] }]) {
  const fresh = loadTrade(junk)
  assert(fresh.cash >= 0 && fresh.pots.length >= TRADE.pots.start && fresh.pots.length <= TRADE.pots.most && fresh.unlocked < STRAINS.length && fresh.planting <= fresh.unlocked && fresh.stash.bags >= 0 && fresh.pots.every(p => ['empty', 'dry', 'growing', 'ready'].includes(p.stage) && p.strain <= fresh.unlocked && p.left <= STRAINS[p.strain].grow))
}

// Where it all is: the lock-up's things and every place a customer stands or a visit comes from are on ground that can be walked to.
const graph = NavGraph.fromData(JSON.parse(readFileSync('public/nav/compound.json', 'utf8')) as NavData)
const here = (x: number, z: number) => new THREE.Vector3(DEAD_END.x + x, 0, DEAD_END.z + z)
graph.flow([here(-37, 0)])
const walkable = (x: number, z: number, within = 2.5) => { const spot = graph.nearest(here(x, z), within); return spot >= 0 && Number.isFinite(graph.distance(spot)) }
for (const [x, z] of TRADE_SPOTS) { assert(walkable(x, z, 1.5), `a customer can stand at ${x}, ${z}`); assert(Math.hypot(x - LOCKUP.door[0], z - LOCKUP.door[1]) > 8, `not at the lock-up's door (${x}, ${z})`) }
for (const [x, z] of RAID_FROM) assert(walkable(x, z), `a visit can walk in from ${x}, ${z}`)
for (const [x, z] of [LOCKUP.bench, LOCKUP.stash, LOCKUP.phone, LOCKUP.door, [LOCKUP.pots[0] + 1, LOCKUP.pots[1]], [LOCKUP.pots[0] + 1, LOCKUP.pots[1] + LOCKUP.potStep * (TRADE.pots.most - 1)]] as const) assert(walkable(x, z, 2.2), `the lock-up's own things can be walked up to (${x}, ${z})`)
assert(walkable(LOCKUP.stove[0], LOCKUP.stove[1] - 1.2, 2.2), 'and so can the stove')

// ---- The stove: a needle and a timer, and nothing else.
{
  // Left alone, the needle falls and the batch is poor; held down the whole time, it sits at the top and is no better.
  const idle = newCook(); let done = false
  for (let t = 0; t < 20 && !done; t += 1 / 60) done = stepCook(idle, false, 1 / 60)
  assert(done && Math.abs(idle.clock - COOK.seconds) < 0.02 && cookQuality(idle) < 0.05, `left alone it lasts ${COOK.seconds} s and comes to nothing (${cookQuality(idle).toFixed(2)})`)
  const hard = newCook(); for (let t = 0; t < 20; t += 1 / 60) if (stepCook(hard, true, 1 / 60)) break
  assert(cookQuality(hard) < 0.2, `F held down the whole time overshoots (${cookQuality(hard).toFixed(2)})`)
  // Worked properly (on below the band's middle, off above it) it is nearly perfect, and never more than perfect.
  const good = newCook(); for (let t = 0; t < 20; t += 1 / 60) if (stepCook(good, good.needle < good.centre, 1 / 60)) break
  assert(cookQuality(good) > 0.85 && cookQuality(good) <= 1, `a steady hand makes a clean batch (${cookQuality(good).toFixed(2)})`)
  // Somebody slower: reacting a quarter of a second late still makes a fair one.
  const slow = newCook(); let held = false, wait = 0
  for (let t = 0; t < 20; t += 1 / 60) { if ((wait -= 1 / 60) <= 0) { held = slow.needle < slow.centre; wait = 0.25 } if (stepCook(slow, held, 1 / 60)) break }
  assert(cookQuality(slow) > 0.45, `and a slower one a fair batch (${cookQuality(slow).toFixed(2)})`)

  const state = newTrade()
  assert(!act(state, 0, { a: 'cook', q: 1 }).ok, 'no cooking without a stove')
  assert(!act(state, 0, { a: 'stove' }).ok, 'and a stove costs more than the crew starts with')
  state.cash = 400
  assert(!act(state, 0, { a: 'stove' }).ok, 'and needs the place done up first')
  state.house = NEEDS.stove
  assert(act(state, 0, { a: 'stove' }).ok && state.stove && state.cash === 400 - TRADE.stove.cost && !act(state, 0, { a: 'stove' }).ok, 'a stove is bought once')
  const before = state.cash, batch = act(state, 0, { a: 'cook', q: 1 })
  assert(batch.ok && state.cash === before - TRADE.stove.batch && state.loose.bags === TRADE.stove.bags && state.loose.worth === TRADE.stove.bags * TRADE.stove.worth[1] && batch.say.includes(COOKED), 'a perfect batch: six bags at the top price, loose on the bench to be packed')
  assert(!act(state, 0, { a: 'cook', q: 1 }).ok && state.stoveLeft === TRADE.stove.rest, 'and the stove has to cool before the next')
  stepTrade(state, TRADE.stove.rest + 1, TRADE_SPOTS.length, () => 0.99)
  state.cash = 200
  const poor = act(state, 0, { a: 'cook', q: -5 })
  assert(poor.ok && state.loose.worth === TRADE.stove.bags * (TRADE.stove.worth[1] + TRADE.stove.worth[0]), 'a ruined one is the bottom price, and a quality out of range is brought in')
  assert(TRADE.stove.worth[0] > STRAINS[0].price && TRADE.stove.worth[1] > STRAINS[STRAINS.length - 1].price, 'even a rough batch beats the first strain, and a clean one beats the best')
  stepTrade(state, TRADE.stove.rest + 1, TRADE_SPOTS.length, () => 0.99)
  state.cash = TRADE.stove.batch - 1
  assert(!act(state, 0, { a: 'cook', q: 1 }).ok, 'a batch has to be paid for')
}

// ---- Heat and the police.
{
  const state = newTrade(); state.next = 1e9
  const sell = (spot: number, want: number) => { state.carry[0] = { bags: want, worth: want * 20 }; state.customers = [{ spot, want, left: 99, look: 1 }]; return act(state, 0, { a: 'sell', i: spot }) }
  assert(sell(0, 2).ok && state.heat === 2 * TRADE.heat.sale, 'a sale by the lock-up warms things up')
  const home = state.heat
  assert(sell(HOME_SPOTS, 2).ok && state.heat === home + 2 * TRADE.heat.far && TRADE.heat.far > TRADE.heat.sale, 'one out on the High Road more')
  let events = stepTrade(state, TRADE.heat.quiet - 1, TRADE_SPOTS.length, () => 0.99)
  assert(state.heat === home + 2 * TRADE.heat.far && !events.police, 'it does not cool at once')
  stepTrade(state, 6, TRADE_SPOTS.length, () => 0.99)
  assert(state.heat < home + 2 * TRADE.heat.far && state.heat > 0, 'then it does')
  stepTrade(state, 200, TRADE_SPOTS.length, () => 0.99)
  assert.equal(state.heat, 0, 'all the way, given time')
  for (let i = 0; i < 4 && state.heat < TRADE.heat.call; i++) sell(HOME_SPOTS + 1, 3)
  assert(state.heat >= TRADE.heat.call && state.heat <= TRADE.heat.most, 'a run of sales in the open takes it over the line')
  events = stepTrade(state, 0.1, TRADE_SPOTS.length, () => 0.99)
  assert(events.police, 'and the police are due')
  state.police = 2
  assert(!stepTrade(state, 0.1, TRADE_SPOTS.length, () => 0.99).police && !raidDue({ ...state, sales: TRADE.raid.every }, 0), 'once: not again while they are out, and no visit from the Cinders on top of them')
  const hot = state.heat; stepTrade(state, 30, TRADE_SPOTS.length, () => 0.99)
  assert.equal(state.heat, hot, 'nor does it cool while they are looking')
  // Caught with it on you: it is gone, with a share of the cash, and they are done.
  state.cash = 400; state.carry[0] = { bags: 5, worth: 100 }; state.stash = { bags: 9, worth: 180 }
  const caught = nick(state, 0)
  assert.deepEqual(caught, { bags: 5, fine: 100 }, 'five bags and a quarter of the cash')
  assert(state.carry[0].bags === 0 && state.cash === 300 && state.stash.bags === 9 && state.police === 0 && state.heat === TRADE.heat.after, 'the stash is left alone, and the heat is off')
  state.cash = 5000; state.carry[0] = { bags: 1, worth: 20 }; state.police = 2
  assert.equal(nick(state, 0).fine, TRADE.heat.fineMost, 'the fine has a top')
  // Caught with nothing on you: let go.
  state.police = 2; state.heat = 80; const kept = state.cash
  assert.deepEqual(nick(state, 0), { bags: 0, fine: 0 }, 'nothing on you, nothing taken')
  assert(state.cash === kept && state.heat === 80 - TRADE.heat.clean && state.police === 0, 'and some of the heat comes off')
  state.police = 2; state.heat = 90; lostThem(state)
  assert(state.police === 0 && state.heat < TRADE.heat.call, 'lost them: they go, and they are not straight back')
  assert(!stepTrade(state, 0.1, TRADE_SPOTS.length, () => 0.99).police, 'not at once')
}

// ---- The runner.
{
  const state = newTrade(); state.next = 1e9
  assert(!act(state, 0, { a: 'runner' }).ok, 'a runner wants paying up front')
  state.cash = TRADE.runner.cost
  assert(!act(state, 0, { a: 'runner' }).ok, 'and a proper set-up to work from')
  state.house = NEEDS.runner
  assert(act(state, 0, { a: 'runner' }).ok && state.runner && state.cash === 0 && !act(state, 0, { a: 'runner' }).ok, 'taken on once')
  let events = stepTrade(state, TRADE.runner.every + 0.1, TRADE_SPOTS.length, () => 0.99)
  assert(events.runner === 0 && state.cash === 0, 'with an empty stash he sells nothing')
  state.stash = { bags: 5, worth: 100 }
  events = stepTrade(state, TRADE.runner.every + 0.1, TRADE_SPOTS.length, () => 0.99)
  assert(events.runner === Math.round(2 * 20 * (1 - TRADE.runner.cut)) && state.cash === events.runner && state.stash.bags === 3 && state.sales === 0, `two bags out of the stash, less his cut (£${events.runner})`)
  assert(state.heat === TRADE.heat.runner * 2 && TRADE.heat.runner < TRADE.heat.sale, 'which warms things far less than selling it yourself')
  state.raid = 2
  assert.equal(stepTrade(state, TRADE.runner.every * 3, TRADE_SPOTS.length, () => 0.99).runner, 0, 'he keeps his head down while the Cinders are about')
  state.raid = 0
  let brought = 0; for (let t = 0; t < 300; t += 0.5) brought += stepTrade(state, 0.5, TRADE_SPOTS.length, () => 0.99).runner
  assert(state.stash.bags === 0 && brought === Math.round(40 * 0.7) + Math.round(20 * 0.7), 'and he sells the stash down to nothing and no further')
  // The stove and the runner are kept between games; the heat is not.
  state.stove = true; state.heat = 70; state.police = 2
  const again = loadTrade(JSON.parse(JSON.stringify(saveOf(state))))
  assert(again.stove && again.runner && again.heat === 0 && again.police === 0, 'kept: the stove and the runner; not the heat')
  assert(!loadTrade({ stove: 'yes', runner: 1 }).stove && !loadTrade({ stove: 'yes', runner: 1 }).runner, 'and only a true is a true')
}

// ---- The High Road's counters: a purchase, a burner phone, a wash.
{
  const state = newTrade(); state.cash = 10
  assert(act(state, 0, { a: 'buy', what: 'Wings and chips', cost: 4 }).ok && state.cash === 6, 'something from a counter is paid for')
  assert(!act(state, 0, { a: 'buy', what: 'A fry-up', cost: 9 }).ok && state.cash === 6, 'and not without the money')
  assert(!act(state, 0, { a: 'buy', what: 'Nothing', cost: 0 }).ok && !act(state, 0, { a: 'buy', what: 'A car', cost: 5000 }).ok && state.cash === 6, 'a counter sells nothing free and nothing dear')
  state.cash = SHOPS.phone
  assert(act(state, 0, { a: 'phone' }).ok && state.phone && state.cash === 0 && !act(state, 0, { a: 'phone' }).ok, 'a burner is bought once')
  assert.equal(loadTrade(saveOf(state)).phone, true, 'and kept')
  const gaps = (phone: boolean) => { const s = newTrade(); s.phone = phone; s.next = 0; stepTrade(s, 0.01, TRADE_SPOTS, () => 0.5); return s.next }
  assert(gaps(true) < gaps(false), 'with it customers come sooner')
  state.cash = 10; state.heat = 50
  assert(act(state, 0, { a: 'wash' }).ok && state.heat === 50 - SHOPS.washHeat && state.cash === 10 - SHOPS.wash, 'a wash takes heat off')
  state.heat = 0
  assert(!act(state, 0, { a: 'wash' }).ok, 'and is not sold to someone nobody is looking for')
}
console.log('trade checks: ok')
