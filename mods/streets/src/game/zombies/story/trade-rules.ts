/**
 * The Roads (ThaStreetsOfLondon, our own): the crew's own operation, played between and beside the campaign.
 * A lock-up with pots in it: plant, water, wait, harvest, pack, and then out onto the estate to sell to whoever
 * is asking. The money goes back in: more pots, a better strain. Sell enough on somebody else's estate and they
 * come to take their cut, which is where the blade comes back out.
 *
 * These are the rules, pure and checked in Node (scripts/trade-checks.ts). Everything here is a game's steps and
 * timings: nothing in it is how any of this is done anywhere real. trade.ts draws it and runtime.ts plays it;
 * the host (or a lone player) owns the state, and guests ask.
 */
export type Strain = { id: string; name: string; /** What a pot of it costs to plant. */ seed: number; /** Seconds from watered to ready. */ grow: number;
  /** Bags a pot gives, and what a bag of it is worth. */ bags: number; price: number; /** What the crew pays, once, to be able to plant it. */ unlock: number }
/** Made-up strains, each dearer, slower and worth more than the last. */
export const STRAINS: readonly Strain[] = [
  { id: 'estate', name: 'Estate Green', seed: 10, grow: 70, bags: 5, price: 20, unlock: 0 },
  { id: 'haze', name: 'Night Bus Haze', seed: 24, grow: 95, bags: 6, price: 36, unlock: 450 },
  { id: 'crown', name: 'Crown Jewel', seed: 55, grow: 125, bags: 7, price: 62, unlock: 1600 },
]

export const TRADE = { far: 1.35,
  /** Pots: how many the lock-up starts with, the most it holds, and what the next one costs (more each time). */
  pots: { start: 2, most: 10, cost: 120, more: 60 },
  /** What the crew starts with in its pocket. */
  cash: 40,
  /** Bags a player can carry. */
  carry: 12,
  /** Loose green packed into bags by one go at the bench. */
  pack: 6,
  /** Customers: seconds one waits, seconds before another comes, and how many bags one asks for at most. */
  patience: 110, gap: [6, 16] as const, most: 3,
  /** Every level of the crew's name is worth this much more on a bag, up to `cap` levels. */
  bonus: 0.06, cap: 8,
  /** Sales between visits from the estate's old owners, how many come (more with the crew's name), and what seeing them off pays. */
  raid: { every: 6, count: 3, reward: 80 },
  /** The stove: what it costs, what a batch costs and makes, seconds it cools between batches, and what a bag is worth from a poor hold to a perfect one. */
  stove: { cost: 300, batch: 60, bags: 6, rest: 45, worth: [38, 92] as const },
  /** The runner: what taking him on costs, seconds between his sales, bags a sale, and the cut he keeps. */
  runner: { cost: 250, every: 22, bags: 2, cut: 0.3 },
  /**
   * Heat: what a bag sold adds (more out on the High Road, less through the runner), the level the police come
   * at, seconds of quiet before it starts to cool and how fast it does, and what being caught costs: the share
   * of the crew's cash (up to `fineMost`), and where the heat stands after (or how much comes off it when they
   * find nothing on you).
   */
  heat: { sale: 5, far: 9, runner: 1, call: 60, most: 100, quiet: 8, cool: 2.2, fine: 0.25, fineMost: 150, after: 15, clean: 30 },
} as const
/**
 * The house: the lock-up, done up a tier at a time. Each tier costs what it costs and gives what it gives: room
 * for more pots, what the board will sell (the stove needs a done-up place, the runner a proper one), a stash
 * the police never look in, and how much of the crew's cash a stay in hospital costs. The Get Back's chapters
 * ask for a tier (rules.ts `CHAPTERS[].needs`).
 */
export const HOUSE = [
  { name: 'The Lock-Up', cost: 0, pots: 4, hospital: 0.15, blurb: 'A garage with a lock on it.' },
  { name: 'Done Up', cost: 400, pots: 6, hospital: 0.12, blurb: 'A sofa, a rug, a light that works. Room for a stove.' },
  { name: 'Proper Set-Up', cost: 1200, pots: 8, hospital: 0.08, blurb: 'A safe, a screen on the door, room for a runner.' },
  { name: 'The Castle', cost: 3200, pots: 10, hospital: 0.04, blurb: 'Everything. They talk about it on the estate.' },
] as const
export const houseOf = (state: Pick<TradeState, 'house'>) => HOUSE[Math.max(0, Math.min(HOUSE.length - 1, state.house | 0))]
/** What the stove and the runner need. */
export const NEEDS = { stove: 1, runner: 2 } as const

/** The High Road's counters. A burner phone brings customers sooner; the launderette takes some heat off; anything else costs no more than this. */
export const SHOPS = { phone: 60, phoneGap: 0.6, wash: 3, washHeat: 35, most: 100 } as const

/**
 * Some of the people who ask are not buying: when you come to sell they pull a blade. More so for a bigger
 * order, out on the High Road, and once the crew's name is known; never more than one in four.
 */
export const ROB = { base: 0.08, perBag: 0.03, far: 0.06, perLevel: 0.012, most: 0.25, reward: [25, 70] as const, snatch: 3 } as const
export function robChance(want: number, spot: number, sales: number) {
  return Math.min(ROB.most, ROB.base + ROB.perBag * Math.max(0, want - 1) + (spot >= HOME_SPOTS ? ROB.far : 0) + ROB.perLevel * nameLevel(sales))
}
/** A robber reached somebody with bags on them: he takes a few. What he took. */
export function snatch(state: TradeState, player: number) {
  const mine = pocket(state, player)
  return take(mine, ROB.snatch)
}
/**
 * Dropped: you wake at your place. What was on you is gone, and so is a share of the crew's cash (less in a
 * better house). The heat is off: the police are not looking for someone in a hospital bed.
 */
export function hospital(state: TradeState, player: number) {
  const mine = pocket(state, player), bags = mine.bags
  mine.bags = 0; mine.worth = 0
  const bill = Math.min(250, Math.round(state.cash * houseOf(state).hospital))
  state.cash -= bill
  state.police = 0; state.heat = Math.min(state.heat, 20)
  return { bags, bill }
}

/** What comes off the stove. A made-up name for a made-up thing: the game has a needle to hold and a timer, and that is all there is to it. */
export const COOKED = 'Blue Sherbet'
/** The stove's game: seconds it lasts, how fast the needle climbs while F is held and falls when it is not, how wide the band is and how far it wanders. */
export const COOK = { seconds: 8, heat: 0.75, cool: 0.4, band: 0.2, drift: 0.12 } as const
export type Cook = { left: number; needle: number; centre: number; good: number; clock: number }
export const newCook = (): Cook => ({ left: COOK.seconds, needle: 0.2, centre: 0.6, good: 0, clock: 0 })
/** One step at the stove; true when the batch is done. */
export function stepCook(cook: Cook, held: boolean, dt: number) {
  const step = Math.max(0, Math.min(dt, cook.left))
  cook.clock += step; cook.left -= step
  cook.needle = Math.max(0, Math.min(1, cook.needle + (held ? COOK.heat : -COOK.cool) * step))
  cook.centre = 0.6 + Math.sin(cook.clock * 1.3) * COOK.drift
  if (Math.abs(cook.needle - cook.centre) <= COOK.band / 2) cook.good += step
  return cook.left <= 1e-9
}
/** How good the batch was: the share of the time the needle was in the band. */
export const cookQuality = (cook: Cook) => Math.max(0, Math.min(1, cook.good / COOK.seconds))

export type PotStage = 'empty' | 'dry' | 'growing' | 'ready'
export type Pot = { stage: PotStage; strain: number; /** Seconds of growing left. */ left: number }
export type Customer = { /** Where they stand (a place in TRADE_SPOTS), how many bags they want, seconds they will wait, and a number their look is made from. */ spot: number; want: number; left: number; look: number }
/** Bags and what they are worth together: a pocket, or the stash. */
export type Load = { bags: number; worth: number }
export type TradeState = {
  cash: number
  pots: Pot[]
  /** The best strain unlocked, and the one new pots are planted with. */
  unlocked: number; planting: number
  /** Harvested and not yet packed; packed and in the stash; in each player's pockets, by player number. */
  loose: Load; stash: Load; carry: Load[]
  sales: number
  customers: Customer[]
  /** Seconds until the next customer may come. */
  next: number
  /** A visit is on: this many of them left. */
  raid: number
  /** The house's tier (HOUSE). */
  house: number
  /** The stove is in, and seconds until it can be used again. The runner is on, and seconds until his next sale. */
  stove: boolean; stoveLeft: number; runner: boolean; runnerNext: number
  /** A burner phone from the phone shop: customers call ahead, so they come sooner. */
  phone: boolean
  /** Police heat, 0 to 100; seconds since anything was sold; officers out looking; and the spot of the last sale. */
  heat: number; quiet: number; police: number; lastSpot: number
  /** The officers as they stand, for the guests to draw: x, y, z, the way they face, moving or not. */
  cops?: number[][]
}

export const emptyLoad = (): Load => ({ bags: 0, worth: 0 })
export function newTrade(): TradeState {
  return { cash: TRADE.cash, pots: Array.from({ length: TRADE.pots.start }, () => ({ stage: 'empty' as PotStage, strain: 0, left: 0 })), unlocked: 0, planting: 0,
    loose: emptyLoad(), stash: emptyLoad(), carry: [], sales: 0, customers: [], next: 4, raid: 0,
    house: 0, stove: false, stoveLeft: 0, runner: false, phone: false, runnerNext: TRADE.runner.every, heat: 0, quiet: 0, police: 0, lastSpot: 0 }
}

/** The crew's name: it grows with what they have sold. More people ask at once, and pay a little more. */
export const nameLevel = (sales: number) => Math.min(TRADE.cap, Math.floor(Math.sqrt(Math.max(0, sales) / 3)))
export const customersAtOnce = (sales: number) => Math.min(4, 1 + Math.floor(nameLevel(sales) / 2))
export const nextPotCost = (pots: number) => TRADE.pots.cost + TRADE.pots.more * Math.max(0, pots - TRADE.pots.start)
/** What a customer pays for `want` bags out of a pocket: what the bags are worth, and the crew's name on top. */
/** The first of the customers' spots are in Dead End, by the lock-up; the rest are out in Canal Side, and pay `TRADE.far` times as much. */
export const HOME_SPOTS = 8
export function salePrice(load: Load, want: number, sales: number, spot = 0) {
  if (load.bags <= 0) return 0
  return Math.round(load.worth / load.bags * want * (1 + TRADE.bonus * nameLevel(sales)) * (spot >= HOME_SPOTS ? TRADE.far : 1))
}
/** Take `bags` out of a load (as many as there are), with their share of its worth. */
export function take(load: Load, bags: number): Load {
  const count = Math.max(0, Math.min(load.bags, Math.floor(bags)))
  if (!count) return emptyLoad()
  const worth = count === load.bags ? load.worth : Math.round(load.worth * count / load.bags)
  load.bags -= count; load.worth -= worth
  return { bags: count, worth }
}
export function put(load: Load, more: Load) { load.bags += more.bags; load.worth += more.worth }

export type TradeAction =
  | { a: 'plant'; i: number } | { a: 'water'; i: number } | { a: 'harvest'; i: number }
  | { a: 'pack' } | { a: 'take' } | { a: 'drop' }
  | { a: 'sell'; i: number }
  | { a: 'pot' } | { a: 'unlock' } | { a: 'strain' }
  | { a: 'stove' } | { a: 'cook'; q: number } | { a: 'runner' } | { a: 'house' } | { a: 'hospital' }
  /** At a shop's counter: something bought for what it says (its effect is the buyer's own), a burner phone, clothes washed. */
  | { a: 'buy'; what: string; cost: number } | { a: 'phone' } | { a: 'wash' }
/** What happened, for the screen to say; `ok` false is why not. */
export type TradeResult = { ok: boolean; say: string; cash?: number }

const pocket = (state: TradeState, player: number) => state.carry[player] ??= emptyLoad()

/** One thing a player does. The host calls it; nothing else changes the state but `stepTrade`. */
export function act(state: TradeState, player: number, action: TradeAction): TradeResult {
  const no = (say: string): TradeResult => ({ ok: false, say })
  switch (action.a) {
    case 'plant': {
      const pot = state.pots[action.i], strain = STRAINS[state.planting]
      if (!pot || pot.stage !== 'empty') return no('That pot is in use.')
      if (state.cash < strain.seed) return no(`A pot of ${strain.name} is £${strain.seed}. You have £${state.cash}.`)
      state.cash -= strain.seed
      pot.stage = 'dry'; pot.strain = state.planting; pot.left = strain.grow
      return { ok: true, say: `Planted ${strain.name}. It wants water.`, cash: -strain.seed }
    }
    case 'water': {
      const pot = state.pots[action.i]
      if (!pot || pot.stage !== 'dry') return no('Nothing to water there.')
      pot.stage = 'growing'
      return { ok: true, say: 'Watered. Give it time.' }
    }
    case 'harvest': {
      const pot = state.pots[action.i]
      if (!pot || pot.stage !== 'ready') return no('Not ready.')
      const strain = STRAINS[pot.strain]
      put(state.loose, { bags: strain.bags, worth: strain.bags * strain.price })
      pot.stage = 'empty'; pot.left = 0
      return { ok: true, say: `Cut down: enough for ${strain.bags} bags. Pack it at the bench.` }
    }
    case 'pack': {
      if (state.loose.bags <= 0) return no('Nothing to pack.')
      const packed = take(state.loose, TRADE.pack)
      put(state.stash, packed)
      return { ok: true, say: `Packed ${packed.bags}. ${state.stash.bags} in the stash.` }
    }
    case 'take': {
      const mine = pocket(state, player), room = TRADE.carry - mine.bags
      if (state.stash.bags <= 0) return no('The stash is empty.')
      if (room <= 0) return no(`Your pockets are full (${TRADE.carry}).`)
      const got = take(state.stash, room)
      put(mine, got)
      return { ok: true, say: `${got.bags} on you. ${state.stash.bags} left in the stash.` }
    }
    case 'drop': {
      const mine = pocket(state, player)
      if (mine.bags <= 0) return no('Nothing on you.')
      put(state.stash, take(mine, mine.bags))
      return { ok: true, say: 'Back in the stash.' }
    }
    case 'sell': {
      const customer = state.customers.find(c => c.spot === action.i), mine = pocket(state, player)
      if (!customer) return no('They have gone.')
      if (mine.bags < customer.want) return no(mine.bags ? `They want ${customer.want}. You have ${mine.bags} on you.` : 'You have nothing on you. The stash is in the lock-up.')
      const paid = salePrice(mine, customer.want, state.sales, customer.spot)
      take(mine, customer.want)
      state.cash += paid; state.sales++
      state.heat = Math.min(TRADE.heat.most, state.heat + (customer.spot >= HOME_SPOTS ? TRADE.heat.far : TRADE.heat.sale) * customer.want)
      state.quiet = 0; state.lastSpot = customer.spot
      state.customers = state.customers.filter(c => c !== customer)
      state.next = Math.max(state.next, TRADE.gap[0])
      return { ok: true, say: `Sold ${customer.want} for £${paid}.`, cash: paid }
    }
    case 'pot': {
      const cost = nextPotCost(state.pots.length)
      if (state.pots.length >= houseOf(state).pots) return no(state.house + 1 < HOUSE.length ? `No room for another pot. ${HOUSE[state.house + 1].name} has room for ${HOUSE[state.house + 1].pots}.` : 'No room for another pot.')
      if (state.cash < cost) return no(`Another pot is £${cost}. You have £${state.cash}.`)
      state.cash -= cost
      state.pots.push({ stage: 'empty', strain: 0, left: 0 })
      return { ok: true, say: `Another pot: ${state.pots.length} now.`, cash: -cost }
    }
    case 'unlock': {
      const next = STRAINS[state.unlocked + 1]
      if (!next) return no('You have every strain there is.')
      if (state.cash < next.unlock) return no(`${next.name} is £${next.unlock}. You have £${state.cash}.`)
      state.cash -= next.unlock
      state.unlocked++; state.planting = state.unlocked
      return { ok: true, say: `${next.name} is yours to plant: £${next.price} a bag.`, cash: -next.unlock }
    }
    case 'strain': {
      state.planting = (state.planting + 1) % (state.unlocked + 1)
      return { ok: true, say: `Planting ${STRAINS[state.planting].name} from now.` }
    }
    case 'house': {
      const next = HOUSE[state.house + 1]
      if (!next) return no('The house is as done up as it gets.')
      if (state.cash < next.cost) return no(`${next.name} is £${next.cost}. You have £${state.cash}.`)
      state.cash -= next.cost
      state.house++
      return { ok: true, say: `${next.name}. ${next.blurb}`, cash: -next.cost }
    }
    case 'hospital': {
      const lost = hospital(state, player)
      return { ok: true, say: lost.bags ? `You woke up at your place. ${lost.bags} bag${lost.bags > 1 ? 's' : ''} gone, and £${lost.bill} for the trouble.` : `You woke up at your place. £${lost.bill} for the trouble.`, cash: -lost.bill }
    }
    case 'stove': {
      if (state.stove) return no('The stove is already in.')
      if (state.house < NEEDS.stove) return no(`A stove needs the place done up first (${HOUSE[NEEDS.stove].name}).`)
      if (state.cash < TRADE.stove.cost) return no(`A stove is £${TRADE.stove.cost}. You have £${state.cash}.`)
      state.cash -= TRADE.stove.cost
      state.stove = true
      return { ok: true, say: `The stove is in. A batch of ${COOKED} is £${TRADE.stove.batch}.`, cash: -TRADE.stove.cost }
    }
    case 'cook': {
      if (!state.stove) return no('There is no stove.')
      if (state.stoveLeft > 0) return no(`The stove is cooling: ${Math.ceil(state.stoveLeft)}s.`)
      if (state.cash < TRADE.stove.batch) return no(`A batch is £${TRADE.stove.batch}. You have £${state.cash}.`)
      const quality = Number.isFinite(action.q) ? Math.max(0, Math.min(1, action.q)) : 0
      const each = Math.round(TRADE.stove.worth[0] + (TRADE.stove.worth[1] - TRADE.stove.worth[0]) * quality)
      state.cash -= TRADE.stove.batch
      state.stoveLeft = TRADE.stove.rest
      put(state.loose, { bags: TRADE.stove.bags, worth: TRADE.stove.bags * each })
      return { ok: true, say: `${quality > 0.8 ? 'A clean batch' : quality > 0.45 ? 'A fair batch' : 'A rough batch'} of ${COOKED}: ${TRADE.stove.bags} bags at £${each}. Pack it at the bench.`, cash: -TRADE.stove.batch }
    }
    case 'buy': {
      const cost = Math.round(action.cost)
      if (!(cost > 0 && cost <= SHOPS.most)) return no('Not for sale.')
      if (state.cash < cost) return no(`${action.what} is £${cost}. You have £${state.cash}.`)
      state.cash -= cost
      return { ok: true, say: `${action.what}: £${cost}.`, cash: -cost }
    }
    case 'phone': {
      if (state.phone) return no('You already have a burner. It rings enough.')
      if (state.cash < SHOPS.phone) return no(`A burner is £${SHOPS.phone}. You have £${state.cash}.`)
      state.cash -= SHOPS.phone; state.phone = true
      return { ok: true, say: 'A burner phone. People will call ahead now: they come sooner.', cash: -SHOPS.phone }
    }
    case 'wash': {
      if (state.cash < SHOPS.wash) return no(`A wash is £${SHOPS.wash}. You have £${state.cash}.`)
      if (state.heat <= 0 && state.police <= 0) return no('Nobody is looking for you. Save your money.')
      state.cash -= SHOPS.wash; state.heat = Math.max(0, state.heat - SHOPS.washHeat)
      return { ok: true, say: 'Different clothes. Harder to pick out: some of the heat is off.', cash: -SHOPS.wash }
    }
    case 'runner': {
      if (state.runner) return no('He already works for you.')
      if (state.house < NEEDS.runner) return no(`A runner wants to see a proper set-up first (${HOUSE[NEEDS.runner].name}).`)
      if (state.cash < TRADE.runner.cost) return no(`A runner wants £${TRADE.runner.cost} up front. You have £${state.cash}.`)
      state.cash -= TRADE.runner.cost
      state.runner = true; state.runnerNext = TRADE.runner.every
      return { ok: true, say: 'He is on. He sells out of the stash by himself and keeps his cut. Keep it stocked.', cash: -TRADE.runner.cost }
    }
  }
}

export type TradeEvents = { /** Pots that came ready this step. */ ready: number; /** A customer came (their spot), or gave up and left. */ came: number[]; left: number[]; /** A visit is due: this many. */ raid: number
  /** What the runner brought in this step, and whether the heat has just got high enough for the police to come. */ runner: number; police: boolean }
/**
 * Time passes (on the host). Pots grow; customers come while there is room for one and somewhere free to stand,
 * wait, and leave; and every few sales the estate's old owners are due. `random`: 0 to 1, the caller's dice.
 * `spots`: how many places a customer can stand.
 */
export function stepTrade(state: TradeState, dt: number, spots: number, random: () => number): TradeEvents {
  const events: TradeEvents = { ready: 0, came: [], left: [], raid: 0, runner: 0, police: false }
  if (state.stoveLeft > 0) state.stoveLeft = Math.max(0, state.stoveLeft - dt)
  // Heat cools once it has been quiet for a bit; high enough, with nobody already out, and the police come.
  state.quiet += dt
  if (state.quiet > TRADE.heat.quiet && state.police <= 0) state.heat = Math.max(0, state.heat - TRADE.heat.cool * dt)
  if (state.heat >= TRADE.heat.call && state.police <= 0 && state.raid <= 0) events.police = true
  // The runner: every so often, a couple of bags out of the stash, less his cut. Not while a visit is on.
  if (state.runner && state.raid <= 0 && (state.runnerNext -= dt) <= 0) {
    state.runnerNext = TRADE.runner.every
    if (state.stash.bags > 0) {
      const sold = take(state.stash, TRADE.runner.bags)
      events.runner = Math.round(sold.worth * (1 + TRADE.bonus * nameLevel(state.sales)) * (1 - TRADE.runner.cut))
      state.cash += events.runner
      state.heat = Math.min(TRADE.heat.most, state.heat + TRADE.heat.runner * sold.bags)
      state.quiet = 0
    }
  }
  for (const pot of state.pots) {
    if (pot.stage !== 'growing') continue
    pot.left -= dt
    if (pot.left <= 0) { pot.left = 0; pot.stage = 'ready'; events.ready++ }
  }
  for (const customer of state.customers) customer.left -= dt
  for (const customer of state.customers) if (customer.left <= 0) events.left.push(customer.spot)
  if (events.left.length) state.customers = state.customers.filter(c => c.left > 0)
  state.next -= dt
  if (state.next <= 0 && state.customers.length < customersAtOnce(state.sales) && state.raid <= 0) {
    const free = Array.from({ length: spots }, (_, i) => i).filter(i => !state.customers.some(c => c.spot === i))
    if (free.length) {
      const spot = free[Math.floor(random() * free.length) % free.length]
      state.customers.push({ spot, want: 1 + Math.floor(random() * TRADE.most) % TRADE.most, left: TRADE.patience, look: Math.floor(random() * 100000) })
      events.came.push(spot)
    }
    state.next = (TRADE.gap[0] + random() * (TRADE.gap[1] - TRADE.gap[0])) * (state.phone ? SHOPS.phoneGap : 1)
  }
  return events
}
/** Is a visit due now? Every few sales, once: the caller starts it and sets `raid` to how many came. */
export function raidDue(state: TradeState, lastRaidAt: number) {
  return state.raid <= 0 && state.police <= 0 && state.sales > 0 && state.sales % TRADE.raid.every === 0 && state.sales !== lastRaidAt
}
export const raidCount = (sales: number, players: number) => TRADE.raid.count + Math.floor(nameLevel(sales) / 2) + (Math.max(1, players) - 1)
export const raidReward = (sales: number) => TRADE.raid.reward + 25 * nameLevel(sales)

/**
 * A player is caught by the police. With something on them it is gone, and so is a share of the crew's cash;
 * with nothing on them they are let go, and some of the heat comes off. Either way the officers are done.
 */
export function nick(state: TradeState, player: number) {
  const mine = pocket(state, player), bags = mine.bags
  state.police = 0
  if (!bags) { state.heat = Math.max(0, state.heat - TRADE.heat.clean); return { bags: 0, fine: 0 } }
  mine.bags = 0; mine.worth = 0
  const fine = Math.min(TRADE.heat.fineMost, Math.round(state.cash * TRADE.heat.fine))
  state.cash -= fine
  state.heat = TRADE.heat.after
  return { bags, fine }
}
/** The police gave up looking. */
export function lostThem(state: TradeState) { state.police = 0; state.heat = Math.min(state.heat, TRADE.heat.call - 25); state.quiet = TRADE.heat.quiet }

/** What is kept between games (the host's), and read back with care: a save somebody edited cannot break the game. */
export type TradeSave = Pick<TradeState, 'cash' | 'pots' | 'unlocked' | 'planting' | 'loose' | 'stash' | 'sales' | 'stove' | 'runner' | 'house' | 'phone'>
export function saveOf(state: TradeState): TradeSave {
  // What is in pockets goes back in the stash: nobody carries anything out of the game.
  const stash = { ...state.stash }
  for (const load of state.carry) if (load) put(stash, load)
  return { cash: state.cash, pots: state.pots.map(pot => ({ ...pot })), unlocked: state.unlocked, planting: state.planting, loose: { ...state.loose }, stash, sales: state.sales, stove: state.stove, runner: state.runner, house: state.house, phone: state.phone }
}
export function loadTrade(raw: unknown): TradeState {
  const state = newTrade()
  if (!raw || typeof raw !== 'object') return state
  const data = raw as Record<string, unknown>
  const whole = (value: unknown, most: number) => Number.isFinite(value) ? Math.max(0, Math.min(most, Math.floor(value as number))) : 0
  const load = (value: unknown): Load => { const l = (value ?? {}) as Record<string, unknown>; const bags = whole(l.bags, 9999); return { bags, worth: bags ? whole(l.worth, 9999999) : 0 } }
  state.cash = whole(data.cash, 99999999)
  state.unlocked = whole(data.unlocked, STRAINS.length - 1)
  state.planting = Math.min(state.unlocked, whole(data.planting, STRAINS.length - 1))
  state.sales = whole(data.sales, 9999999)
  state.loose = load(data.loose); state.stash = load(data.stash)
  state.stove = data.stove === true; state.runner = data.runner === true; state.phone = data.phone === true
  state.house = Number.isInteger(data.house) ? Math.max(0, Math.min(HOUSE.length - 1, data.house as number)) : (state.stove ? NEEDS.stove : 0)
  // A save from before the house had tiers: as done up as what was already bought from it.
  if (state.runner) state.house = Math.max(state.house, NEEDS.runner)
  if (state.pots.length > houseOf(state).pots) state.house = HOUSE.findIndex(tier => tier.pots >= state.pots.length)
  if (Array.isArray(data.pots) && data.pots.length >= TRADE.pots.start) {
    state.pots = data.pots.slice(0, TRADE.pots.most).map(value => {
      const pot = (value ?? {}) as Record<string, unknown>
      const stage = (['empty', 'dry', 'growing', 'ready'] as const).find(s => s === pot.stage) ?? 'empty'
      const strain = Math.min(state.unlocked, whole(pot.strain, STRAINS.length - 1))
      return { stage, strain, left: stage === 'growing' || stage === 'dry' ? Math.min(STRAINS[strain].grow, Math.max(0, Number(pot.left) || 0)) : 0 }
    })
  }
  return state
}

/** Where things are in the Dead End estate: metres east and south of the block's middle. */
export const LOCKUP = { pots: [-30.2, 13.2] as const, potStep: 0.95, bench: [-24, 21.3] as const, stash: [-22.3, 21.3] as const, phone: [-26.6, 21.5] as const, door: [-24, 11] as const, stove: [-25.7, 21.3] as const }
/** Where customers stand: out in the open, round the estate, none of them at the lock-up's door. */
export const TRADE_SPOTS: readonly (readonly [number, number])[] = [[5, 5.5], [-20, -10.5], [17, 9.5], [12, -10], [-10, 21], [30, 3], [-33, -2], [3, -22],
  // Canal Side (zombies/canal.ts): outside the shops, on the towpath, on the wharf. A ride away, and it pays for the ride.
  [63, -6.5], [112, 6.5], [150, -6.5], [200, 6.5], [245, 14], [222, 36]]
/** Where the estate's old owners come from when they visit. */
export const RAID_FROM: readonly (readonly [number, number])[] = [[-36, 2], [-8, 8], [0, 25], [-36, 25]]
