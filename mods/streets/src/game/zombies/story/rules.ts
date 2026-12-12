/**
 * Get Back (Solo Hub, our own): a campaign fought with a blade and nothing else. These are its rules, pure
 * and checked in Node (scripts/story-checks.ts); story.ts runs the chapters and runtime.ts does the playing.
 *
 * The fight is close and has a rhythm: cuts chain into each other, a held press is a lunging thrust, the guard
 * turns most of a blow and, raised at the last moment, beats the blade aside and leaves its owner open. Someone
 * left open (or nearly dead) can be finished. Every hit heats you up; kept hot, you boil over.
 */
export type Cut = { name: string; /** Seconds the cut takes, and when in it the edge lands. */ time: number; land: number;
  /** Metres it reaches, half the angle it covers (degrees), what it does to whoever is inside both, and how many it can go through. */ reach: number; arc: number; damage: number; most: number }
/** What a held click does: a thrust, an overhead chop, a haymaker. `lunge`: the push behind it, m/s. */
export type Hold = Cut & { /** Seconds the click has to be held. */ hold: number; lunge: number }
/** What is in the hand. A knife and a machete are not swung the same way, and neither is a fist. */
export type ArmKind = 'fists' | 'short' | 'long'
export type Moveset = { cuts: readonly Cut[]; hold: Hold;
  /** Clicked while sprinting: the running attack, with the run behind it. */ run: Hold;
  /** The share of a blow its guard turns. */ guard: number;
  /** Heat for a hit, times this. */ heat: number;
  /** The third of the chain, landed on a younger, puts him on his heels this long (seconds): open to a finisher. */ daze: number }

export const MOVES: Record<ArmKind, Moveset> = {
  // A knife: quick, close, and a thrust with the body behind it.
  short: {
    cuts: [
      { name: 'forehand', time: 0.36, land: 0.14, reach: 2.4, arc: 50, damage: 55, most: 2 },
      { name: 'backhand', time: 0.34, land: 0.13, reach: 2.4, arc: 50, damage: 55, most: 2 },
      { name: 'sweep', time: 0.5, land: 0.2, reach: 2.7, arc: 80, damage: 90, most: 5 },
      { name: 'reverse stab', time: 0.4, land: 0.2, reach: 2.4, arc: 30, damage: 85, most: 1 },
      { name: 'gut rip', time: 0.42, land: 0.21, reach: 2.5, arc: 40, damage: 95, most: 2 },
    ],
    hold: { name: 'thrust', hold: 0.26, time: 0.52, land: 0.16, reach: 3.2, arc: 18, damage: 140, most: 1, lunge: 6.5 },
    run: { name: 'leaping stab', hold: 0, time: 0.5, land: 0.22, reach: 3.4, arc: 22, damage: 120, most: 1, lunge: 7 },
    guard: 0.75, heat: 1, daze: 0,
  },
  // A machete or anything as long: slower, further, harder, and it goes through a crowd.
  long: {
    cuts: [
      { name: 'chop', time: 0.5, land: 0.25, reach: 3.0, arc: 28, damage: 100, most: 2 },
      { name: 'slash', time: 0.54, land: 0.27, reach: 3.1, arc: 85, damage: 80, most: 6 },
      { name: 'rise', time: 0.56, land: 0.25, reach: 3.0, arc: 60, damage: 90, most: 4 },
      { name: 'spin', time: 0.6, land: 0.3, reach: 3.1, arc: 90, damage: 95, most: 6 },
      { name: 'drive', time: 0.56, land: 0.28, reach: 3.6, arc: 20, damage: 150, most: 2 },
    ],
    hold: { name: 'overhead', hold: 0.3, time: 0.72, land: 0.4, reach: 3.2, arc: 35, damage: 210, most: 2, lunge: 4 },
    run: { name: 'running cleave', hold: 0, time: 0.62, land: 0.3, reach: 3.3, arc: 45, damage: 180, most: 3, lunge: 6 },
    guard: 0.8, heat: 1, daze: 0,
  },
  // Bare hands: fast and close. They do not kill quickly, but they heat you up twice as fast, and a hook that
  // lands leaves a younger open.
  fists: {
    cuts: [
      { name: 'jab', time: 0.24, land: 0.09, reach: 1.9, arc: 30, damage: 22, most: 1 },
      { name: 'cross', time: 0.28, land: 0.12, reach: 2.0, arc: 30, damage: 30, most: 1 },
      { name: 'hook', time: 0.38, land: 0.17, reach: 1.9, arc: 65, damage: 42, most: 2 },
      { name: 'uppercut', time: 0.34, land: 0.16, reach: 1.9, arc: 30, damage: 38, most: 1 },
      { name: 'body shot', time: 0.32, land: 0.14, reach: 1.9, arc: 40, damage: 34, most: 1 },
    ],
    hold: { name: 'haymaker', hold: 0.26, time: 0.56, land: 0.3, reach: 2.2, arc: 40, damage: 85, most: 1, lunge: 5 },
    run: { name: 'flying punch', hold: 0, time: 0.5, land: 0.24, reach: 2.6, arc: 30, damage: 60, most: 1, lunge: 7 },
    guard: 0.6, heat: 2, daze: 1.3,
  },
}
/** How a blade is held: by its length. */
export const armOf = (knife: string): ArmKind => knife === 'machete' || knife === 'reaper' ? 'long' : 'short'

export const BLADE = {
  /** Seconds after a cut ends in which the next press carries the chain on; later, it starts again. */
  chain: 0.75,
  guard: {
    /** A blow from within this many degrees of where you look is met by the guard. */
    front: 75,
    /** The share of a heavy blow (a bat) any held guard turns: it breaks through. */
    heavyCut: 0.35,
    /** Raised this recently (seconds) it is a parry: nothing gets through, and the attacker reels for `stun`. */
    parry: 0.3, stun: 2.4, bossStun: 1.3,
  },
  finisher: {
    /** Who can be finished: anyone reeling from a parry, or below this share of their health, within reach and in front. */
    reach: 2.8, arc: 60, below: 0.34,
    /** What it gives back, and what it does to a boss who is not yet low enough to die of it. */
    heal: 30, bossDamage: 320, time: 0.62,
  },
} as const

/** The cut the next press makes: `last` is the one before (-1 for none), `since` the seconds since it ended. */
export function nextCut(last: number, since: number, of = 3) {
  return last < 0 || since > BLADE.chain ? 0 : (last + 1) % of
}

export type GuardResult = { kind: 'open' | 'block' | 'broken' | 'parry'; /** The share of the blow that lands. */ taken: number }
/**
 * What the guard does with a blow. `heldFor`: seconds the guard has been up (negative or NaN when it is down);
 * `angle`: degrees between where the player looks and where the blow comes from; `heavy`: a bat, which a held
 * guard only half stops (a parry still turns it); `turned`: the share of a blow this guard turns (a blade's, or
 * bare forearms').
 */
export function guard(heldFor: number, angle: number, heavy: boolean, turned: number = MOVES.short.guard): GuardResult {
  if (!(heldFor >= 0) || !(Math.abs(angle) <= BLADE.guard.front)) return { kind: 'open', taken: 1 }
  if (heldFor <= BLADE.guard.parry) return { kind: 'parry', taken: 0 }
  return heavy ? { kind: 'broken', taken: 1 - BLADE.guard.heavyCut } : { kind: 'block', taken: 1 - turned }
}

/** May this one be finished? A boss only when it reels. */
export function canFinish(stunned: boolean, health: number, maxHealth: number, boss: boolean) {
  if (!(health > 0)) return false
  return stunned || (!boss && health <= maxHealth * BLADE.finisher.below)
}
/** What a finisher does: kills, or, to a boss with plenty left, takes a piece out of it. */
export function finisherDamage(health: number, maxHealth: number, boss: boolean) {
  return boss && health > maxHealth * BLADE.finisher.below ? Math.min(health - 1, BLADE.finisher.bossDamage) : health
}

// ---------------------------------------------------------------- heat

export const HEAT = {
  full: 100, hit: 4, kill: 12, parry: 16, finisher: 24,
  /** Seconds without landing anything before it starts to cool, and how fast it cools. */
  hold: 4, cool: 9,
  /** Boiling over: seconds it lasts, what it does to your damage and to the time a cut takes. */
  boil: 9, damage: 1.6, speed: 0.78,
  /** A hit taken costs this much (a blocked one nothing). */
  hurt: 10,
} as const
export type HeatEvent = 'hit' | 'kill' | 'parry' | 'finisher' | 'hurt'
export type Heat = { value: number; /** Seconds of boiling left. */ boil: number; /** Seconds since anything landed. */ idle: number }
export const coldHeat = (): Heat => ({ value: 0, boil: 0, idle: 0 })
/** Something happened. Returns true when this is what tipped it over. */
export function heatUp(heat: Heat, event: HeatEvent) {
  if (event === 'hurt') { if (heat.boil <= 0) heat.value = Math.max(0, heat.value - HEAT.hurt); return false }
  heat.idle = 0
  if (heat.boil > 0) return false
  heat.value = Math.min(HEAT.full, heat.value + HEAT[event])
  if (heat.value < HEAT.full) return false
  heat.boil = HEAT.boil
  return true
}
export function coolHeat(heat: Heat, dt: number) {
  heat.idle += dt
  if (heat.boil > 0) {
    heat.boil = Math.max(0, heat.boil - dt)
    heat.value = HEAT.full * heat.boil / HEAT.boil
    return
  }
  if (heat.idle > HEAT.hold) heat.value = Math.max(0, heat.value - HEAT.cool * dt)
}
export const heatDamage = (heat: Heat) => heat.boil > 0 ? HEAT.damage : 1
export const heatSpeed = (heat: Heat) => heat.boil > 0 ? HEAT.speed : 1

// ---------------------------------------------------------------- the run: combo, score, grade

export const COMBO = { /** Seconds between kills before the count drops. */ hold: 6, /** Each kill in a run is worth this much more, up to `most` kills. */ step: 0.1, most: 20 } as const
export type Run = { combo: number; best: number; left: number; score: number; kills: number; finishers: number; parries: number; hurt: number; seconds: number }
export const newRun = (): Run => ({ combo: 0, best: 0, left: 0, score: 0, kills: 0, finishers: 0, parries: 0, hurt: 0, seconds: 0 })
/** A kill worth `points` before the run's own multiplier. Returns what it scored. */
export function scoreKill(run: Run, points: number, finisher: boolean) {
  run.combo++; run.left = COMBO.hold; run.best = Math.max(run.best, run.combo); run.kills++
  if (finisher) run.finishers++
  const scored = Math.round(points * (finisher ? 1.5 : 1) * (1 + Math.min(run.combo - 1, COMBO.most) * COMBO.step))
  run.score += scored
  return scored
}
export function stepRun(run: Run, dt: number) {
  run.seconds += dt
  if (run.combo > 0 && (run.left -= dt) <= 0) run.combo = 0
}
export const GRADES = ['S', 'A', 'B', 'C', 'D'] as const
export type Grade = typeof GRADES[number]
/** The mark for a chapter: the score against its par, a letter down for every 150 health lost past the first 100. */
export function grade(run: Run, par: number): Grade {
  const share = run.score / Math.max(1, par)
  const base = share >= 1 ? 0 : share >= 0.75 ? 1 : share >= 0.5 ? 2 : share >= 0.25 ? 3 : 4
  const drop = Math.max(0, Math.floor((run.hurt - 100) / 150))
  return GRADES[Math.min(GRADES.length - 1, base + drop)]
}

// ---------------------------------------------------------------- who you fight

export type GoonKind = 'younger' | 'bat' | 'boss'
export type GoonAttack = { range: number; windup: number; reach: number; swing: number; recover: number; damage: number }
export type GoonSpec = { health: number; speed: number; attack: GoonAttack; /** Its blows break a held guard. */ heavy: boolean; points: number; scale: number }
/**
 * Slower to strike than a zombie and plain to read: the blade comes back before it comes in, and that is the
 * moment to raise the guard. A bat takes twice as long and cannot simply be blocked.
 */
export const GOONS: Record<GoonKind, GoonSpec> = {
  younger: { health: 110, speed: 4.6, heavy: false, points: 100, scale: 1,
    attack: { range: 1.7, windup: 0.5, reach: 2.05, swing: 0.9, recover: 0.8, damage: 20 } },
  bat: { health: 220, speed: 3.3, heavy: true, points: 180, scale: 1.08,
    attack: { range: 2.0, windup: 0.9, reach: 2.4, swing: 1.3, recover: 1.1, damage: 42 } },
  boss: { health: 1500, speed: 4.0, heavy: false, points: 1500, scale: 1.22,
    attack: { range: 2.1, windup: 0.58, reach: 2.5, swing: 1.0, recover: 0.55, damage: 30 } },
}
export const GOON_KINDS: readonly GoonKind[] = ['younger', 'bat', 'boss']
/** Every third blow of a boss is a heavy one: slower, harder, through a held guard. */
export const BOSS_HEAVY = { every: 3, windup: 0.95, swing: 1.35, damage: 48 } as const
/** More of them for more of you, and each a little tougher. */
export const crowd = (count: number, players: number) => Math.round(count * (1 + 0.5 * (Math.max(1, Math.min(4, players)) - 1)))
export const goonHealth = (kind: GoonKind, players: number, difficulty: number) =>
  Math.round(GOONS[kind].health * difficulty * (kind === 'boss' ? 1 + 0.6 * (Math.max(1, Math.min(4, players)) - 1) : 1))

// ---------------------------------------------------------------- the chapters

/** A place in a chapter's block: metres east and south of the block's middle. */
export type Spot = readonly [number, number]
export type Wave = { /** How many of each, for one player. */ younger?: number; bat?: number; boss?: 1; /** Where they come from. */ from: readonly Spot[] }
export type Stage = {
  id: string
  /** What the guide says while you walk there, and while you fight there. */
  go: string; fight: string
  /** Where it is, and how close anyone has to come to start it. */
  at: Spot; radius: number
  waves: readonly Wave[]
  /** Said when the last of them is down (the crew's own words come from callouts). */
  after?: string
}
export type Line = { /** 'crew': one of the players, in turn; 'them': the other side; '': the narrator. */ who: 'crew' | 'them' | ''; name?: string; text: string }
export type Chapter = {
  id: string; number: number; title: string; place: string
  /** The other side, and who leads them here. */
  rivals: string; boss: string
  start: Spot; facing: number
  intro: readonly Line[]; outro: readonly Line[]
  stages: readonly Stage[]
  /** The score a clean run makes with one player. */
  par: number
  /** How far its places may lie from Dead End's middle (left out: inside Dead End itself). */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number }
  /** What the crew needs before this one opens: a name (trade-rules.ts `nameLevel`) and a house tier (`HOUSE`). */
  needs: { name: number; house: number }
}

/**
 * The whole of it, in one line a chapter: the tape was taken, and getting it back takes a name, a house and
 * every one of the Cinders who had a hand in it. What the menu and the Get Back panel say before the first
 * chapter is open.
 */
export const PROLOGUE = [
  'They took the tape. A year of work, and the Cinders filmed themselves taking it.',
  'You have a lock-up on Dead End, two pots and forty quid.',
  'Nobody goes after the Cinders with nothing. Make money, make a name, build your place up.',
  'Then get the get back.',
] as const
/** The goal the game is played for, in a few words. */
/**
 * Old Ray, at the bar of the Lock Keeper: he has been on the High Road longer than anyone and says what he thinks.
 * What he says follows where the crew is: by the id of the next chapter, or 'done' once the get back is got.
 */
export const OLD_RAY: Record<string, readonly string[]> = {
  'dead-end': [
    'Kettle? He was a nobody two summers ago. Now he walks about Dead End like he owns the bins.',
    'You want the estate back, people need to know your name first. Sell. Get seen. Then go and see him.',
    'Lose the lock-up and you lose everything. Do your place up before you start a war.',
    'Half this road needs something doing. Ask around: the caff, the barbers, the snooker hall. They pay, and they talk.',
  ],
  'canal-side': [
    'Twice runs this road from the wharf. Never in the same place two nights running. Hence the name.',
    'Nobody on this road takes a crew serious that lives in a garage. Do the place up.',
    'Keep your heat down, son. The launderette is cheaper than a cell.',
  ],
  'the-get-back': [
    'Auntie. Nobody has seen her in person in years. Everything on these roads goes back to her in the end.',
    'Get yourself a proper set-up and a runner. She does not talk to people who do their own corners.',
    'When you go for her, go the long way: High Road, the bridge, the wharf. She will be watching the short one.',
  ],
  done: [
    'Funny. Whole road is quieter since you got it back. Do not let it go to your head.',
    'Tape is back where it belongs, then. Play it at my wake.',
  ],
}

export const GOAL = 'Make money. Build your house up. Take out the Cinders. Get the get back.'

/**
 * Chapter one. The crew's lock-up was turned over while they were out: the drive with the tape on it is gone,
 * and the Cinders filmed themselves taking it. The one holding the phone was Kettle, and Kettle runs Dead End.
 */
export const CHAPTERS: readonly Chapter[] = [{
  id: 'dead-end', number: 1, title: 'Dead End', place: 'Dead End estate', rivals: 'the Cinders', boss: 'Kettle',
  start: [-37, 0], facing: Math.PI / 2,
  needs: { name: 1, house: 0 },
  intro: [
    { who: '', text: 'People on the estate know your name now. So does Kettle.' },
    { who: 'crew', text: 'He was the one holding the phone when they took the tape. You can hear him laughing on it.' },
    { who: 'crew', text: 'He runs Dead End for the Cinders. He says the corners are his.' },
    { who: 'crew', text: 'Then we go and ask him for it. No noise. Blades.' },
    { who: '', text: 'Dead End, the far side. His people are already out.' },
  ],
  outro: [
    { who: 'them', name: 'Kettle', text: 'It is not here. You think they would leave it with me?' },
    { who: 'crew', text: 'Then whose is it now?' },
    { who: 'them', name: 'Kettle', text: 'Ask Twice. He counts everything that comes in. Canal side.' },
    { who: '', text: 'Kettle’s phone is still unlocked. The video is on it, and so is where it was sent.' },
    { who: '', text: 'Dead End is yours. The tape is not, yet.' },
  ],
  stages: [
    { id: 'shop', go: 'Take the corner shop', fight: 'Clear the corner shop: they are in the aisles', at: [-25, -11], radius: 9,
      // They are inside, between the shelves and behind the till, and one more comes round from the alley.
      waves: [{ younger: 4, from: [[-29, -21], [-19, -19], [-31.5, -16], [-34, -25]] }],
      after: 'First ones down. They know you are here now.' },
    { id: 'garage', go: 'Check the garage', fight: 'Hold the garage', at: [-22, 13], radius: 8,
      waves: [{ younger: 3, bat: 1, from: [[-36, 24], [-12, 24], [-34, 8]] }, { younger: 3, bat: 1, from: [[-8, 8], [-36, 24], [-14, 25]] }],
      after: 'The drive’s case is on the bench. Empty. Somebody moved it tonight.' },
    { id: 'market', go: 'Cut through the market', fight: 'Clear the market', at: [19, 15], radius: 10,
      waves: [{ younger: 5, from: [[34, 24], [8, 24], [35, 9]] }, { younger: 4, bat: 2, from: [[30, 6], [34, 24], [6, 22]] }],
      after: 'That is the last of his runners. He is in the car park.' },
    { id: 'kettle', go: 'Find Kettle in the car park', fight: 'Kettle', at: [22, -15], radius: 11,
      waves: [{ boss: 1, younger: 2, from: [[30, -24], [12, -24], [36, -12]] }] },
  ],
  par: 5200,
}, {
  // Chapter two. Kettle's phone says where the drive went: east down the High Road to the wharf on the canal,
  // where Twice counts everything the Cinders bring in (zombies/canal.ts; places are still metres from Dead End's
  // middle, so they are large).
  id: 'canal-side', number: 2, title: 'Canal Side', place: 'Canal Side', rivals: 'the Cinders', boss: 'Twice',
  start: [49, 0], facing: Math.PI / 2,
  needs: { name: 2, house: 1 },
  bounds: { minX: 43, maxX: 279, minZ: -8, maxZ: 62 },
  intro: [
    { who: '', text: 'Saturday. Dead End is quiet, and it is yours.' },
    { who: '', text: 'Kettle’s phone says the drive went east the same night: down the High Road, to the wharf on the canal.' },
    { who: 'crew', text: 'Twice. He counts every pound the Cinders make, and he never stands anywhere without a crowd.' },
    { who: 'crew', text: 'Then we go through the crowd.' },
    { who: '', text: 'Canal Side. The shops are still open, and half the people outside them are his.' },
  ],
  outro: [
    { who: 'them', name: 'Twice', text: 'All this for a hard drive? I counted it in and I counted it out again.' },
    { who: 'crew', text: 'Out to who?' },
    { who: 'them', name: 'Twice', text: 'Auntie wanted it. Larkspur Tower, top floor. Nobody goes up there without being asked.' },
    { who: '', text: 'His ledger is on the desk in the counting office. Every corner the Cinders hold is written in it.' },
    { who: '', text: 'Canal Side is yours. The tape went up the tower.' },
  ],
  stages: [
    { id: 'parade', go: 'Walk the High Road', fight: 'Hold the parade', at: [105, 0], radius: 11,
      waves: [{ younger: 5, from: [[135, 4], [96, 14], [128, -5]] }, { younger: 4, bat: 2, from: [[140, 0], [96, 14], [75, -5]] }],
      after: 'That was the welcome. The rest are under the railway.' },
    { id: 'arches', go: 'Get under the railway', fight: 'Clear the arches', at: [164, 0], radius: 9,
      waves: [{ younger: 4, bat: 2, from: [[164, 13], [186, -4], [180, 5]] }, { younger: 6, bat: 1, from: [[150, 5], [164, 14], [190, 0]] }],
      after: 'Through. The wharf is across the water: down the alley and along the towpath to the bridge.' },
    { id: 'towpath', go: 'Take the towpath', fight: 'Hold the towpath', at: [213, 14], radius: 8,
      waves: [{ younger: 5, bat: 2, from: [[236, 14], [190, 14], [262, 13]] }, { younger: 4, bat: 3, from: [[258, 14], [180, 14], [236, 5]] }],
      after: 'Nothing left on this side. He is in the warehouse, counting.' },
    { id: 'twice', go: 'Cross the bridge to the wharf', fight: 'Twice', at: [213, 42], radius: 12,
      waves: [{ boss: 1, younger: 3, bat: 1, from: [[203, 52], [245, 48], [258, 40]] }] },
  ],
  par: 7400,
}, {
  // Chapter three, the last. Twice's ledger names Auntie, who has the tape; she brings every Cinder that is left
  // to the crew's own door, and it ends on the wharf. The get back.
  id: 'the-get-back', number: 3, title: 'The Get Back', place: 'Dead End and Canal Side', rivals: 'the Cinders', boss: 'Auntie',
  start: [-24, 5], facing: 0,
  needs: { name: 3, house: 2 },
  bounds: { minX: -41, maxX: 279, minZ: -29, maxZ: 62 },
  intro: [
    { who: '', text: 'Twice’s ledger has one name at the top of every page. Auntie.' },
    { who: 'them', name: 'Auntie', text: 'You have been busy. A house, my corners, my boys in hospital.' },
    { who: 'them', name: 'Auntie', text: 'You want your tape? I will bring it. I will bring everyone.' },
    { who: 'crew', text: 'She is coming here. To the house.' },
    { who: 'crew', text: 'Good. Then we do not have to go looking.' },
  ],
  outro: [
    { who: 'them', name: 'Auntie', text: 'Take it. It was only ever a tape.' },
    { who: 'crew', text: 'It was never about the tape.' },
    { who: '', text: 'The drive is back on the bench where it belongs.' },
    { who: '', text: 'Dead End and Canal Side answer to the crew now. That is the get back.' },
  ],
  stages: [
    { id: 'home', go: 'Back to your place', fight: 'Hold your house', at: [-24, 12], radius: 9,
      waves: [{ younger: 5, bat: 1, from: [[-36, 24], [-8, 8], [-36, 2]] }, { younger: 4, bat: 2, from: [[-34, -25], [-14, -24], [0, 25]] }],
      after: 'They are falling back east. Auntie is waiting where the High Road ends.' },
    { id: 'road', go: 'Take it to the High Road', fight: 'Hold the High Road', at: [150, 0], radius: 11,
      waves: [{ younger: 5, bat: 2, from: [[180, 4], [120, -5], [150, 14]] }, { younger: 5, bat: 2, from: [[190, 0], [128, 5], [164, 13]] }],
      after: 'She is over the canal. The bridge is the only way.' },
    { id: 'bridge', go: 'Take the bridge', fight: 'Hold the bridge', at: [274, 22], radius: 8,
      waves: [{ younger: 5, bat: 2, from: [[274, 36], [262, 13], [245, 14]] }],
      after: 'Auntie is in the yard. This is it.' },
    { id: 'auntie', go: 'Into the yard', fight: 'Auntie', at: [240, 48], radius: 12,
      waves: [{ boss: 1, younger: 4, bat: 2, from: [[258, 40], [247, 57], [203, 52]] }] },
  ],
  par: 9600,
}]

/** Is a chapter open, for a crew this far along? */
export const chapterOpen = (chapter: Chapter, name: number, house: number) => name >= chapter.needs.name && house >= chapter.needs.house

/** How many a stage puts up against `players`, in all. */
export function stageCount(stage: Stage, players: number) {
  return stage.waves.reduce((sum, wave) => sum + crowd(wave.younger ?? 0, players) + crowd(wave.bat ?? 0, players) + (wave.boss ?? 0), 0)
}
/** The goons of one wave, in the order they come. */
export function waveKinds(wave: Wave, players: number): GoonKind[] {
  const kinds: GoonKind[] = []
  if (wave.boss) kinds.push('boss')
  for (let i = 0; i < crowd(wave.bat ?? 0, players); i++) kinds.push('bat')
  for (let i = 0; i < crowd(wave.younger ?? 0, players); i++) kinds.push('younger')
  return kinds
}

// ---------------------------------------------------------------- the crew's own words

export const CREW = { nameMax: 18, lines: 6, lineMax: 44 } as const
export const DEFAULT_CREW = 'The Lock-Up'
/** What a crew says when its players have written nothing of their own. */
export const DEFAULT_CALLOUTS: readonly string[] = ['Say less.', 'Next.', 'That one was for the tape.', 'Stay on your feet.', 'Mind the edge.', 'Who else?']
/** A line somebody typed, made safe to show and to send: one line, no markup, no longer than it may be. */
export function cleanLine(value: unknown, max: number = CREW.lineMax) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}
export function cleanCallouts(value: unknown): string[] {
  return (Array.isArray(value) ? value : []).map(line => cleanLine(line)).filter(Boolean).slice(0, CREW.lines)
}
/** The line to shout now: the player's own in turn, or the stock ones. */
export function pickCallout(own: readonly string[], turn: number) {
  const lines = own.length ? own : DEFAULT_CALLOUTS
  return lines[Math.abs(Math.floor(turn)) % lines.length]
}
