import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { NavGraph, type NavData } from '../src/game/zombies/navgraph'
import { DEAD_END } from '../src/game/zombies/city'
import { LOCKUP, RAID_FROM, STRAINS, TRADE, TRADE_SPOTS, act, customersAtOnce, loadTrade, nameLevel, newTrade, nextPotCost, raidCount, raidDue, raidReward, salePrice, saveOf, stepTrade, take, put } from '../src/game/zombies/story/trade-rules'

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
for (let i = TRADE.pots.start; i < TRADE.pots.most; i++) { const cost = nextPotCost(rich.pots.length), cash = rich.cash; assert(act(rich, 0, { a: 'pot' }).ok); assert.equal(rich.cash, cash - cost) }
assert(!act(rich, 0, { a: 'pot' }).ok && rich.pots.length === TRADE.pots.most, 'the lock-up holds so many pots and no more')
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
console.log('trade checks: ok')
