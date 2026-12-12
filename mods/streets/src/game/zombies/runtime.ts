import * as THREE from 'three'
import { Capsule } from 'three/addons/math/Capsule.js'
import { BulletTrails } from '../bullet-trails'
import { WEAPON_RULES, fallDamage } from '../balance'
import { PACKED_NAMES, pierceOf, weaponRules } from '../loot'
import type { EnvironmentCamera } from '../../camera'
import type { FirstPersonController } from '../../player/controller'
import type { ActionTarget } from '../../player/actions'
import { setDoorOpen } from '../../world/doors'
import { FirstPersonWeapons } from '../weapons'
import { DeadInkAudio } from './audio'
import { DeadInkMusic } from './music'
import { MissionHUD } from '../hud'
import { MissionBlood } from '../hit-reactions'
import { MissionImpacts } from '../impacts'
import { PlayerHitReactions } from '../player-hit-reactions'
import { ViewFeel } from '../view-feel'
import { ThirdPersonView } from '../third-person'
import { CITY_BOUNDS, DEAD_END, citySpawns, createCityBlock } from './city'
import { InvitePrompt, MultiplayerPanel, hubBridge } from './multiplayer'
import { GamePicker } from './game-picker'
import { FFA_PRIMARIES, GUN_LADDER, MODES, PVP, TEAMS, enemies, isMode, isRoundMode, isTeamMode, pickSpawn as pickPvpSpawn, pvpDamage, pvpHit, pvpLine, pvpWinner, roundSpawns, roundWinner, sideName, sideOf, spreadSpawns, teamOf, pvpRules, setPvpRules, type GameMode, type PvpScore } from './pvp'
import { PlayerDeathSequence } from '../player-death'
import type { MenuCopy } from '../menu'
import type { MissionWorld, Shot, SoundEvent, WeaponItem, WeaponName, WeaponSnapshot } from '../types'
import { HitMarkers } from '../shared/hitmarkers'
import { createPings, type PingTarget, type Pings } from '../shared/pings'
import { DamageIndicator } from '../shared/damage-indicator'
import { Hotbar } from '../shared/hotbar'
import { seeded, weighted, type Random } from '../shared/random'
import { colourWorld } from './colour'
import { BODIES, CHARACTER_PAGE, GLOVES_WORN, TOPS, lookCode, myLook, onLookChange } from './cosmetics/character'
import './story/story.css'
import './story/streets-menu.css'
import { Story, onPlayChange, storyProgress } from './story/story'
import { Trade, savedCrew } from './story/trade'
import { Civilians, Officers } from './story/people'
import { CANAL, CANAL_GAP, CANAL_PLACES, createCanalSide } from './canal'
import { ROOM_AREAS, SERVICE_POINTS, type ServicePoint } from './interiors'
import { rainDataUrl, skylineDataUrl } from './story/skyline'
import { jobFor, loadJobsDone, saveJobsDone, type Job } from './story/jobs'
import { BARS, Bikes } from './story/bikes'
import { Weather } from './story/weather'
import { poseArms } from './story/goons'
import { BIKE } from './story/bike-rules'
import { HOUSE, RAID_FROM, ROB, SHOPS, TRADE_SPOTS, lostThem, nameLevel, nick, raidCount, raidDue, raidReward, robChance, snatch, type TradeAction } from './story/trade-rules'
import { CHAPTERS, GOAL, OLD_RAY } from './story/rules'
import { CREW_PAGE, crewName, nextCallout, onCrewChange } from './story/crew'
import { BLADE, GOON_KINDS, MOVES, armOf, canFinish, cleanLine, guard as meetBlow, heatDamage, heatSpeed, nextCut, type ArmKind, type GoonKind } from './story/rules'
import { equippedCosmetics } from './cosmetics/profile'
import { ZombieDirector, ladderBoxes, type Zombie, type ZombieGait, type ZombieTarget } from './director'
import { bruteDue, roundAlive } from './brute'
import { NavGraph, geometryHash, type NavData } from './navgraph'
import { pickSpawn } from './spawn'
import { findWallSpots, type WallSpot } from './placement'
import { newGame, returnSpawns, stepRounds, type RoundState } from './rounds'
import { AIM_ASSIST, AUTO_SPREAD, BOSS, DIFFICULTY, MAX_ALIVE, PLAYER_HEALTH, POWERUPS, PRICES, STARTING_POINTS, STORM, CRAWL_ROUND, ZOMBIE_DAMAGE_SCALE, crawlPack, isCrawlRound, isStormRound, movementMix, zombieHealth, type Difficulty, type PowerupKind, earlyHitScale } from './rules'
import { BOX_WEIGHTS, WALL_WEAPONS, ZOMBIE_SLOTS, freshWeapon, pointsForHit, rollBox, spareAmmo, startingPistol, wallOffer, RESERVE_MAGAZINES } from './economy'
import { MysteryBox, WallBuy } from './stations'
import { ZombieHud } from './hud'
import { MuzzleSparks, RiseMarks, Shockwaves } from './effects'
import { GRENADE, Grenades } from './grenades'
import { INK_RAY, InkRayBolts } from './wonder'
// The Ink Cannon, the second wonder weapon (ink-cannon.ts).
import { ChargeMeter, INK_CANNON, InkBlobs, InkPools, cannonDamage, type CannonBurst } from './ink-cannon'
// Dead Ink weapons: the Ink Rocket and the Deadline's explosive rounds.
import { InkRockets, ROCKET, rocketLoad, type RocketBurst } from './rockets'
import { DEADLINE_ROUND, roundDamage, selfBlast, type BlastKind } from './blasts'
import { isAkimbo } from '../akimbo'
import { REVIVE, SecondDraftRevive } from './revive'
import { DECOY, DollBuy, animateDoll, inkDoll } from './decoy'
import { THROW_RELEASE } from '../weapons'
import { BENCH_PLACE, BUILDS, BuildSite, PARTS, POWER_PLACE, PartPickup, PowerSwitch, SHIELD, fromBehind, type BuildId, type PartId } from './buildables'
import { ARMORY_PAGE, beginGame, grantXp, installCosmetics, recordBruteKill, recordGameEnd, recordKill, recordCurseLifted, recordQuestComplete, recordRound, recordStormSurvived, setAwards, startingPistolOf, type ChallengeUnlock } from './cosmetics'
import { XP } from './cosmetics/career'
import { awardsFor, sanitizeAwards, type AwardStats } from '../shared/awards'
import { DEAD_INK_GAME_OVER } from './summary'
import { MAP_NAME } from './game-picker'
import { ENDING, HELL, HELL_BOUNDS, PORTAL_PLACE, Portal, SEAL_PLACES, Seal, createHell, devilRise, dressDevil, hellArrivals, hellGap, type Hell } from './hell'
import { Epilogue } from './epilogue'
import { Guide, type GuideItem } from './guide'
import { LowHealthWarning } from './lowhealth'
import { getSettings, lookScale, subscribeSettings, volumeFor } from '../settings'
import { addDressing } from './dressing'
import { Explosion, MushroomCloud, createGrenadeModel } from './vfx'
import { POWERUP_INFO, PowerupDrops, PowerupDropper } from './powerups'
import { SEALED, ZONE_GATES, ZoneGates, type ZoneGate } from './zones'
import { InkTrap, TRAP, TRAP_GATES } from './traps'
import { INKWELL_PLACES, Inkwell, QUEST, SoulStreams, questHint, type QuestStep } from './quest'
import { BLOT, GAS, rollBlot } from './gas'
import { POWER_ICON, WorldMarker } from './markers'
import { REVIVE_ICON, ReviveSyringe } from './last-stand'
import { GameOverFlight } from './game-over'
import { playMythicSting } from './mythic'
import { CoopLink, PLAYER_COLORS, PLAYER_CSS, PartnerAvatar, PartnerTag, toVector, vec, type CoopIncoming, type CoopMessage, type CoopStatus, type PlayerState, type WorldState } from './coop'
import type { Shot as ShotType } from '../types'
import type { Rarity } from '../loot'
import { MACHINE_PLACES, PACK, PERKS, PERK_EFFECT, PERK_LIMIT, PackAPunch, PackedLook, PerkBottle, PerkMachine, type PerkKind } from './perks'
import { Minimap, type MinimapMate } from './minimap'
import { Barriers, WINDOW, type Barrier } from './windows'
// The Ink Storm's flyers (flyers.ts) and what a storm brings (rules.ts).
import { StormPack } from './flyers'
// Buildable guidance: part toasts, the hint that stays until a build is done, the glowing spots (build-guide.ts).
import { BuildGuide, buildGuide, partToast, partsGot, siteWanted, type BuildState } from './build-guide'
import { inkwingHealth, stormNumber } from './rules'

/** A fresh game's numbers for the end-of-game awards. */
const freshStats = () => ({ revives: 0, spent: 0, clutch: 0, dollKills: 0, explosiveKills: 0, wonderKills: 0, planks: 0, boxSpins: 0, downs: 0 })

export type ZombieState = {
  phase: 'active' | 'dead' | 'complete'
  health: number; elapsed: number; kills: number
  points: number; round: number; headshots: number; knifeKills: number
}

/** Where you start: the mess yard, open ground in the connected heart of the compound. */
export const SPAWN_POINT: [number, number, number] = [-30, 0, -25]
/** Call of Duty's knife: 150 damage, which kills outright on the first rounds. */
export const KNIFE = { damage: 150, range: 2.1, cooldown: 0.55 } as const
/** Bodies lie a few seconds before they sink; spare actors let new zombies rise meanwhile. */
export const POOL_SIZE = MAX_ALIVE + 8
type TimedPowerup = 'instaKill' | 'doublePoints' | 'deathMachine'
/** Another player in co-op: what they last told us, their stickman, name tag and revive cross, and their colour. */
type Teammate = { id: number; state: PlayerState | null; avatar: PartnerAvatar; tag: PartnerTag; marker: WorldMarker; css: string }

/**
 * Where else the Mystery Box can turn up once the teddy bear takes it: a point in each of three other
 * zones (the nearest good wall to it). After a few spins at one spot, each spin has this chance of the bear.
 */
/** Pack-a-Punch prices: 5000, then 10000, then 20000 to upgrade the same gun again; null when maxed. */
function packCost(item: WeaponItem) {
  const level = item.packed ? item.packLevel ?? 1 : 0
  // The Ink Ray upgrades once, to the X2, as the Ray Gun does in Call of Duty.
  if (item.special === 'rayGun' || item.special === 'inkCannon') return level ? null : PACK.costs[0]
  return level >= PACK.costs.length ? null : PACK.costs[level]
}
const BOX_PLACES: readonly [number, number, number][] = [[-60, 0, 45], [0, 0, 40], [145, 0, 5]]
const BOX_TEDDY_AFTER = 3, BOX_TEDDY_CHANCE = 0.2
/**
 * An upgraded gun's kills sometimes burst in ink that takes the zombies around with them: more often and
 * wider at each Pack-a-Punch level, so the high rounds have an answer to a packed crowd.
 */
const INK_BURST = [{ chance: 0.15, radius: 3 }, { chance: 0.3, radius: 3.8 }, { chance: 0.45, radius: 4.6 }] as const

/**
 * Wall guns past the start, indoors where there are walls to hang them on (the yards are open ground):
 * the Magnum in the southwest stores, and the LMG, the dearest wall gun, in the east annex, the last zone.
 */
const LATE_WALL_WEAPONS: { name: 'magnum' | 'lmg'; near: [number, number, number] }[] = [
  { name: 'magnum', near: [-57, 0.7, 64] },
  { name: 'lmg', near: [120, 0, 0] },
]
/**
 * The newer wall guns, placed last so every older station keeps its spot: the burst pistol near the start,
 * the PDW in the Warehouse Yard and the lever rifle out in the Rail Yard.
 */
const NEW_WALL_WEAPONS: { name: 'burst' | 'pdw' | 'lever'; near: [number, number, number] }[] = [
  { name: 'burst', near: [-38, 0, -30] },
  { name: 'pdw', near: [10, 0, 5] },
  { name: 'lever', near: [57, 0, -10] },
]

/** The Ink Doll wall is in the warehouse, the first zone past the start worth fighting for. */
const DOLL_PLACE: [number, number, number] = [26, 0.7, -10]

const PACKED_TRACER = 0xd4332a
/** The Ink Ray's bolt, as a teammate sees it go by: its own green. */
const RAY_TRACER = 0x46e05a

/** Co-op: how close and how long a revive takes, how long you can wait on the floor, how often we send. */
const COOP = { reviveReach: 2.2, reviveSeconds: 3, revivePoints: 100, bleedSeconds: 45, sendRate: 15 } as const

/** Where the three Easter-egg skulls hide: up the water tower, inside the southwest stores, in the annex. */
const SKULL_PLACES: readonly [number, number, number][] = [[10.9, 12.6, -30], [-62, 0.7, 62], [140, 0, -45]]

/** A little ink skull, the size of a fist, for the Easter egg. */
function inkSkull() {
  const g = new THREE.Group()
  g.name = 'Easter egg skull'
  g.userData.noCollision = true
  const ink = new THREE.MeshBasicMaterial({ color: 0x111111, toneMapped: false }), paper = new THREE.MeshBasicMaterial({ color: 0xfbfaf5, toneMapped: false })
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), paper)
  head.position.y = 0.11
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.08), paper)
  jaw.position.set(0, 0.04, 0.02)
  const outline = new THREE.Mesh(new THREE.SphereGeometry(0.097, 14, 10), new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide, toneMapped: false }))
  outline.position.y = 0.11
  g.add(head, jaw, outline)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), ink)
    eye.position.set(side * 0.035, 0.12, 0.075)
    g.add(eye)
  }
  return g
}

/** A zombie's body is this wide to a player walking into it (the Brute's scales with it). */
const ZOMBIE_BODY = 0.34, PLAYER_BODY = 0.3
function savedArena(): 'compound' | 'city' {
  try { return localStorage.getItem('dead-ink-arena') === 'city' ? 'city' : 'compound' } catch { return 'compound' }
}

/**
 * Every visit starts on Zombies. A player-against-player mode is picked each time, by the Start button: a mode
 * remembered from last time dropped people into a free-for-all on their own.
 */
function savedMode(): GameMode { return 'story' }

/** The chosen difficulty is remembered in this browser; storage can be missing or blocked. */
const DIFFICULTY_KEY = 'dead-ink-difficulty'
function savedDifficulty(): Difficulty {
  try { const value = localStorage.getItem(DIFFICULTY_KEY); if (value && value in DIFFICULTY) return value as Difficulty } catch { /* storage unavailable */ }
  return 'normal'
}
/** The Death Machine never runs dry: its drum is topped up every frame while it lasts. */
const DEATH_MACHINE_ROUNDS = 999

/** ThaStreetsOfLondon's home page: where the campaign stands, and whose crew it is. */
function streetsHome(slot: HTMLElement) {
  slot.classList.add('streets-record')
  const render = () => {
    const progress = storyProgress(), { chapter, stage } = progress
    const row = (label: string, value: string) => { const div = document.createElement('div'); div.append(Object.assign(document.createElement('span'), { textContent: label }), Object.assign(document.createElement('strong'), { textContent: value })); return div }
    // What it is all for, and how far this crew has got.
    const goal = Object.assign(document.createElement('p'), { className: 'streets-goal', textContent: GOAL })
    const steps = document.createElement('ol')
    steps.className = 'streets-steps'
    CHAPTERS.forEach((c, i) => {
      const li = document.createElement('li')
      li.dataset.state = i < progress.finished ? 'done' : c === chapter && !progress.done ? 'next' : 'later'
      li.append(Object.assign(document.createElement('b'), { textContent: `${c.number}` }), Object.assign(document.createElement('span'), { textContent: c.title }))
      steps.append(li)
    })
    const crew = savedCrew(), card = document.createElement('div')
    card.className = 'streets-crewcard'
    for (const [label, value] of [['Money', `£${crew.cash}`], ['Place', crew.house], ['Name', crew.name ? `Level ${crew.name}` : 'Nobody yet']]) card.append(row(label, value))
    slot.replaceChildren(goal, card, steps, row('Crew', crewName()),
      row('Next', progress.done ? 'The get back is done' : stage === 0 ? `${chapter.title} (${chapter.needs.name ? `name level ${chapter.needs.name}` : 'open'}${chapter.needs.house ? `, ${HOUSE[chapter.needs.house].name}` : ''})` : chapter.stages[stage].go))
  }
  render()
  onCrewChange(render)
  onPlayChange(render)
  // The menu comes back when the mouse is let go: what it says about the campaign may have changed since.
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) setTimeout(render, 60) })
}

/** A camera layer nothing looks through: what the game keeps but never draws. */
const UNDRAWN_LAYER = 31
/** What the pause menu says you are doing: your money, your place, and what is next. Kept up by the game as it runs. */
let streetsStatus = 'Make money, do the place up, get the get back.'
export const DEAD_INK_COPY: MenuCopy = {
  title: 'ThaStreetsOfLondon', titleHtml: '<img class="streets-logo" src="art/logo.png" alt="ThaStreetsOfLondon" draggable="false">', premise: 'Your crew. Your ends. Somebody took what was yours.',
  begin: 'Play', resume: 'Resume', restart: 'Restart',
  deadTitle: 'You got dropped.', completeTitle: 'You got dropped.', completePremise: '',
  objective: () => streetsStatus,
  deadPremise: () => `${streetsStatus}. The stage you reached is saved.`,
  restartWarning: 'This run ends, and you start again from the last place you cleared.',
  missionPage: false,
  controls: [['Strike (keep clicking to chain)', 'Click'], ['Lunge: thrust or haymaker', 'Hold click'], ['Guard (raise it late to parry)', 'Right mouse'], ['Finish someone reeling', 'F'], ['Fists / blade', '1 / 2'], ['Moped: on and off', 'F'], ['Moped: throttle, brake, steer', 'W S A D'], ['Moped: wheelie', 'Hold Shift'], ['Moped: back brake (slide)', 'Space'], ['See yourself from behind', 'H'],
    ['Crouch (at a sprint: slide)', 'C'], ['Lean left / right', 'Q / E'], ['Third person', 'H'], ['Guide on / off', 'J'], ['Skip a cutscene (host)', 'Enter']],
  pages: [CHARACTER_PAGE, CREW_PAGE, ARMORY_PAGE], home: streetsHome, mode: 'zombies', gameOver: DEAD_INK_GAME_OVER,
}

/**
 * Dead Ink: Call of Duty style round-based zombies on the compound. Reuses the game's weapons, audio,
 * blood, impacts, death sequence and HUD; zombies come from ZombieDirector and find you over the baked
 * navigation graph. The hostage mission's runtime is not touched by this file.
 */
export class ZombiesRuntime {
  state: ZombieState = { phase: 'active', health: PLAYER_HEALTH.base, elapsed: 0, kills: 0, points: STARTING_POINTS, round: 0, headshots: 0, knifeKills: 0 }
  readonly weapons: FirstPersonWeapons
  readonly audio = new DeadInkAudio()
  readonly music = new DeadInkMusic(import.meta.env?.BASE_URL ?? '/')
  readonly blood: MissionBlood
  readonly impacts: MissionImpacts
  readonly bulletTrails: BulletTrails
  readonly playerHits = new PlayerHitReactions()
  private viewFeel = new ViewFeel()
  /** The over-the-shoulder view (H), and your own stickman for it: the one your teammates see. */
  private thirdPerson = new ThirdPersonView()
  private selfAvatar: PartnerAvatar | null = null
  /** The game mode: zombies, or player against player (pvp.ts). The host's choice; guests follow it. */
  mode: GameMode = savedMode()
  get pvp() { return this.mode !== 'zombies' && this.mode !== 'story' }
  /** Get Back (story/): the campaign, played together like zombies but with blades and a story to walk through. */
  get storyOn() { return this.mode === 'story' }
  private story!: Story
  /** The blade: seconds the click has been held (-1: not), a cut asked for, the last cut and the seconds since it ended, seconds until the next move may start, the blow about to land, and seconds the guard has been up (-1: down). */
  private bladePress = -1
  private bladeWant = false
  private bladeLast = -1
  private bladeSince = 99
  private bladeWait = 0
  private bladeLand: { in: number; reach: number; arc: number; damage: number; most: number; daze: number } | null = null
  /** What is in the hand (story/rules.ts MOVES), and whether the player has put the blade away for their fists. */
  private arm: ArmKind = 'short'
  private fistsOut = false
  private guardFor = -1
  private calloutWait = 0
  private storyWatched = false
  private stopArms: () => void = () => {}
  /** The Roads (story/trade.ts): the crew's lock-up and its customers; the sale a visit was last due at. */
  private trade!: Trade
  /** The people of the estate (story/people.ts): each screen's own, there to be looked at. */
  /** Canal Side (zombies/canal.ts): the district east of Dead End. */
  private canal!: THREE.Group
  private people!: Civilians
  /** The police, when the crew's heat is high (story/people.ts): the host walks them. */
  private officers!: Officers
  /** Mopeds (story/bikes.ts): every player has one; this screen rides its own. */
  private bikes!: Bikes
  private armColours: [number, number] = [0x18191d, 0xb9825a]
  private ramWait = 0
  private mountedAt = -1e9
  private statusWait = 0
  /** Rain and a moon (story/weather.ts): drawn only. */
  private weather!: Weather
  private lastRaidAt = 0
  private stopPlay: () => void = () => {}
  private modeSelect: HTMLSelectElement | null = null
  /** The map for player against player: the compound's starting yard, or Paper Street (city.ts). The host's choice. */
  arena: 'compound' | 'city' = savedArena()
  private arenaSelect: HTMLSelectElement | null = null
  private cityBuilt = false
  /** The Multiplayer page's public list and custom rules, whether this game is on the list, and when the relay was last told. */
  private multiplayer: MultiplayerPanel | null = null
  private gamePicker: GamePicker | null = null
  /** Which of the host's games this is. On the host it goes up with every game started; a guest goes where it goes. */
  private gameNo = 0
  private overChange: HTMLButtonElement | null = null
  private hostGame = -1
  private publicGame = (() => { try { return localStorage.getItem('dead-ink-public') === '1' } catch { return false } })()
  private lobbyTold = 0
  private farDefault: number | undefined
  /** Playing on Paper Street right now. */
  private get inCity() { return this.pvp && this.arena === 'city' }
  /** The zombies map's edge: the compound's own, and the city east of it. */
  private get mapBounds() { return { ...this.world.bounds, maxX: CANAL.x + CANAL.length + 4 } }
  private pvpBar = document.createElement('div')
  private pvpSpawns: THREE.Vector3[] = []
  /** Seconds until you are back after a death; the gun game's rung; deaths this match; who hit you last. */
  private pvpDead = 0
  private pvpRung = 0
  private pvpDeaths = 0
  private pvpLast: { by: number; w: string; h: 0 | 1 } | null = null
  /** The match is decided: seconds left of the result, and the host's count to the next match. */
  private pvpOver = 0
  /** The mode and map this game was last set up for, to catch a change that arrived while it was not being played. */
  private pvpSetFor = ''
  /** Round modes: the round, each side's wins, who is in it, whether you are out of it, and (the host) how it stands. */
  private pvpRound = 0
  private pvpWins: Record<number, number> = {}
  private pvpIn: number[] = []
  private pvpOut = false
  private pvpPhase: 'wait' | 'live' | 'end' = 'wait'
  private pvpClock = 0
  readonly death = new PlayerDeathSequence()
  readonly hud: MissionHUD
  readonly hits: HitMarkers
  readonly indicator: DamageIndicator
  readonly hotbar: Hotbar
  /** Pings (../shared/pings.ts): middle mouse, N, the pad's D-pad right, or the phone's ping button. */
  readonly pings: Pings
  private unbindPings: () => void
  private buildGuideView: BuildGuide
  readonly zombieHud: ZombieHud
  readonly riseMarks: RiseMarks
  readonly sparks: MuzzleSparks
  readonly shockwaves: Shockwaves
  readonly grenades: Grenades
  readonly bolts: InkRayBolts
  /** The Ink Rocket's rockets in flight (rockets.ts). */
  readonly rockets: InkRockets
  /** The Ink Cannon's blobs in flight, the Ink Deluge's sticky pools, and the charge meter under the crosshair. */
  readonly blobs: InkBlobs
  readonly inkPools: InkPools
  private chargeMeter: ChargeMeter
  /** Frags carried, and seconds before another can be thrown. */
  grenadeCount: number = GRENADE.start
  private grenadeCooldown = 0
  /** The Brute, while it lives; and the seconds until it comes, on a boss round. */
  brute: Zombie | null = null
  private bruteTimer = -1
  readonly powerups: PowerupDrops
  private dropper: PowerupDropper
  /** Timed power-ups running now, and the seconds each has left. */
  timers: Partial<Record<TimedPowerup, number>> = {}
  /** Every point earned this game (spending does not lower it): what power-up drops count. */
  earned = 0
  /** Your own guns, put away while you hold the Death Machine. */
  private heldWeapons: WeaponSnapshot | null = null
  director: ZombieDirector | null = null
  graph: NavGraph | null = null
  rounds: RoundState = newGame()
  ready = false
  readonly initialized: Promise<void>
  deaths = 0
  invincible = false
  wallBuys: WallBuy[] = []
  box: MysteryBox | null = null
  /** Every place the box can stand; it starts at the first. */
  boxSpots: WallSpot[] = []
  zones: ZoneGates | null = null
  difficulty: Difficulty = savedDifficulty()
  perkMachines: PerkMachine[] = []
  pack: PackAPunch | null = null
  readonly perks = new Set<PerkKind>()
  private bottle: PerkBottle
  private packedLook = new PackedLook()
  /** A perk being drunk: it takes effect when the bottle is empty. */
  private pendingPerk: { kind: PerkKind; timer: number } | null = null
  /** Machines you are standing near, and when each last played its jingle. */
  private nearMachines = new Set<PerkMachine>()
  private jingleAt = new Map<PerkMachine, number>()
  /** Seconds of grace after Second Draft gets you back up. */
  private reviveGrace = 0
  private revive = new SecondDraftRevive()
  /** Ink Dolls: thrown, lying there banging their cymbals, and the wall that sells them. */
  private dolls: Grenades
  private dollCount = 0
  private dollCooldown = 0
  private dollClap = 0
  private dollBuy: DollBuy | null = null
  /**
   * Buildables and the power: parts lying about, what you carry, the build sites (Pack-a-Punch, shield
   * bench), the power switch, and the shield on your back.
   */
  power = false
  packBuilt = false
  private powerSwitch: PowerSwitch | null = null
  private sites = new Map<BuildId, BuildSite>()
  private parts: PartPickup[] = []
  private carried = new Set<PartId>()
  private shieldOnBench = false
  private shieldBackRound = 0
  private shield: { health: number } | null = null
  /** Ink traps across two gate openings, and the clocks for their damage and sound. */
  traps: InkTrap[] = []
  private trapTick = 0
  /** The main quest, "The Last Edition": its step, the inkwells, the ink flying into them, the Editor. */
  questStep: QuestStep = 'power'
  wells: Inkwell[] = []
  private soulStreams: SoulStreams | null = null
  private bottles = 0
  editor: Zombie | null = null
  // ---- The second quest, "The Curse" (hell.ts): seals, the portal, Hell, the Devil, and the people after.
  private hell: Hell
  private deadEnd: THREE.Group
  private seals: Seal[] = []
  private portal: Portal | null = null
  curseStep: 'asleep' | 'seals' | 'portal' | 'descent' | 'devil' | 'lifted' = 'asleep'
  private descent = 0
  private devilTimer = -1
  devil: Zombie | null = null
  inHellNow = false
  private hellSky: THREE.Color | THREE.Texture | null = null
  private epilogue!: Epilogue
  private guide!: Guide
  /** Tips already given this game, and the gates opened in it (by anyone). */
  private tipped = new Set<string>()
  private tipTimer = 0
  private gateReach = new Set<string>()
  private won = false
  private editorTimer = -1
  /** 0..1: how deep in a Blot's gas the player is (it drives the screen effect); damage owed, paid in whole points. */
  gasExposure = 0
  private gasDamage = 0
  /**
   * Co-op: the link to the other browser, their stickman and name tag, what they last told us, and the
   * host's last snapshot (on the guest). `down` is this player's own state: 0 up, 1 down, 2 bled out.
   */
  readonly seed: number
  coop: CoopLink
  /** Every other player, by number (the host 0, guests 1 to 3): what they last told us, their stickman, name tag and revive cross. */
  readonly mates = new Map<number, Teammate>()
  private hudRoot: HTMLElement
  /** Where the power switch is, until the power is on. */
  private powerMarker: WorldMarker
  private lastTick: Extract<CoopMessage, { t: 'tick' }> | null = null
  /** Every door in the scene, in the same order on every player's machine (co-op sends them by index). */
  private doors: THREE.Group[] = []
  /** A door this guest just swung, until the host's next few ticks have heard: the tick must not swing it back. */
  private doorHeld = new Map<THREE.Group, number>()
  private sendTimer = 0
  down: 0 | 1 | 2 = 0
  private bleed = 0
  private reviving = 0
  /** Whom you are reviving. */
  private revivingId = -1
  /** The guns you went down with, back in your hands when you are picked up. */
  private downWeapons: WeaponSnapshot | null = null
  private syringe: ReviveSyringe
  /** The game over: ink, then a flight over the map under GAME OVER, then the scores. */
  private gameOverFlight = new GameOverFlight(document.body)
  /** The player who paid for the box's spin: the gun is theirs. */
  private boxOwner = 0
  private coopPanel: HTMLElement | null = null
  private coopStatus: CoopStatus = { kind: 'idle' }
  private partnerKills = 0
  /** Who is in the co-op lobby, as last drawn on the co-op page. */
  private lobbyKey = ''
  /** The guests' Ink Dolls, on the host: where each lies and how long it keeps drawing zombies. */
  private partnerLures: { position: THREE.Vector3; left: number }[] = []
  private partsKey = ''
  /** Accuracy for the game-over page: trigger pulls, and pulls that hit a zombie (a shotgun blast counts once). */
  private shotsFired = 0
  private shotsHit = 0
  /**
   * This game's numbers for the end-of-game awards (../shared/awards.ts): revives, points spent, kills with the
   * back to the wall, by Ink Doll, by explosive, by wonder weapon, planks nailed back, box spins, times down.
   */
  private stats = freshStats()
  /** Co-op, on the host: each guest's numbers, as they last sent them. */
  private mateStats = new Map<number, Record<string, number>>()
  private statsTimer = 0
  /** A knife kill is being counted (it pays extra XP). */
  private knifeKill = false
  private pullHit = false
  /** Ink creeping in from the edges as your health runs low, with a heartbeat. */
  readonly lowHealth = new LowHealthWarning({ onBeat: strength => this.audio.play({ kind: 'heartbeat', intensity: strength }) })
  private stopSettings = () => {}
  /** Throws waiting for the hand to let go, so the grenade leaves the screen as it leaves the hand. */
  private pendingThrows: { timer: number; launch: () => void }[] = []
  private uninstallCosmetics: () => void
  /** Grenade blasts and the Nuke's mushroom cloud; the junk, graffiti and hidden details about the map. */
  readonly explosions: Explosion
  readonly nukeCloud: MushroomCloud
  private undress: (() => void) | null = null
  /** An Ink Storm round is on; the last kill's place, for its Max Ammo. */
  private storm = false
  /** The Crawl: this round is the Skitters' (rules.ts, CRAWL_ROUND). */
  private crawl = false
  private lastKillAt: THREE.Vector3 | null = null
  /** What the storm brings as it comes: groups of Inkwings, a few sprinters. */
  private stormPack = new StormPack()
  private random: Random
  private spawn = new THREE.Vector3(...SPAWN_POINT)
  private abort = new AbortController()
  private active = false
  private aiming = false
  private stepTime = 0
  private interactionTime = 0
  private knifeCooldown = 0
  private lastHurt = -100
  private strandTimer = 0
  /** Rounds in the burst being sprayed, and when the last of them left (the spread of an automatic). */
  private sprayed = 0
  private sprayAt = -10
  private burnTimer = 0
  private safePosition = new THREE.Vector3()
  private hitFlash = 0
  private impactPoint: THREE.Vector3 | null = null
  private lastCaption = ''
  private lastCaptionAt = -100
  private wheelAmount = 0
  private wheelAt = 0
  private disposed = false
  private pushCapsule = new Capsule(new THREE.Vector3(), new THREE.Vector3(), 0.3)
  /** Solid boxes for the things you should not walk through: the Mystery Box and the machines. */
  private solids = new Map<THREE.Object3D, THREE.Mesh>()
  private skulls: { object: THREE.Object3D; found: boolean }[] = []
  /** Mini map (minimap.ts), and the teammates it shows: the co-op partner, one entry reused every frame. */
  private minimap: Minimap | null = null
  private mapMatePool: MinimapMate[] = []
  private mapMates: MinimapMate[] = []
  /**
   * Boarded windows (windows.ts): the mess hall's windows on the road side. The window being rebuilt while
   * F is held, the wait until the next plank, and (on the guest) its rebuild points this round as the host
   * counts them.
   */
  barriers: Barriers | null = null
  private repairing: Barrier | null = null
  private repairWait = 0
  private barrierPaid = 0

  constructor(private scene: THREE.Scene, private camera: EnvironmentCamera, readonly player: FirstPersonController,
    readonly world: MissionWorld, private invalidate: () => void, seed = Math.floor(Math.random() * 2 ** 31)) {
    this.random = seeded(seed)
    this.seed = seed
    this.coop = new CoopLink(seed, message => this.coopMessage(message), status => this.coopStatusChanged(status), (id, joined) => this.coopPeer(id, joined))
    player.missionMode = true
    player.leanKeys = ['KeyQ', 'KeyE']
    player.crouchKey = 'KeyC'
    player.onSlide = () => this.audio.play({ kind: 'slide' })
    player.canPlay = () => this.ready && this.state.phase === 'active'
    if (!camera.perspective.parent) scene.add(camera.perspective)
    // Dead Ink is drawn in pen and then washed with colour (unless the player would rather have the bare page).
    colourWorld(scene)
    // Hell stands in the same world, a long way south, from the first frame: the map's fingerprint takes it in.
    this.hell = createHell()
    scene.add(this.hell.root)
    // And Dead End, the city east of the compound: the same block as Paper Street, with a way in.
    this.deadEnd = createCityBlock(DEAD_END, DEAD_END.gap, 'Dead End', CANAL_GAP)
    scene.add(this.deadEnd)
    colourWorld(scene, this.deadEnd)
    // ThaStreetsOfLondon: Canal Side, the district east of it (zombies/canal.ts).
    this.canal = createCanalSide()
    scene.add(this.canal)
    colourWorld(scene, this.canal)
    this.epilogue = new Epilogue(scene, document.body)
    this.guide = new Guide(document.body)
    document.body.classList.add('streets')
    document.body.style.setProperty('--streets-skyline', skylineDataUrl()); document.body.style.setProperty('--streets-rain', rainDataUrl())
    this.trade = new Trade(scene, { runs: () => !this.isGuest, me: () => this.coop.id, origin: DEAD_END, random: () => Math.random(),
      floor: (x, z) => { const y = this.player.world.floor(new THREE.Vector3(x, 2.2, z), 0.3, 4); return Number.isFinite(y) ? new THREE.Vector3(x, y, z) : null } }, document.body)
    this.people = new Civilians(scene, { graph: () => this.graph, origin: DEAD_END, random: () => Math.random() })
    this.weather = new Weather(scene, this.player.world)
    this.officers = new Officers(scene, { graph: () => this.graph, origin: DEAD_END, random: () => Math.random() })
    this.bikes = new Bikes(scene, { me: () => this.coop.id, origin: DEAD_END, body: this.player.body, camera: () => this.camera.perspective,
      floor: (x, z) => { const y = this.player.world.floor(new THREE.Vector3(x, 2.2, z), 0.3, 4); return Number.isFinite(y) ? new THREE.Vector3(x, y, z) : null },
      place: (at, look) => this.setDown(at, look),
      fell: how => {
        this.player.mount = null
        this.damage(BIKE.crash.hurt, 'zombie', this.player.body.position.clone())
        this.hud.notify(how === 'loop' ? 'Over the back. Let go of Shift sooner.' : how === 'spin' ? 'It spun out from under you.' : 'You came off.', 3)
      },
      say: text => this.hud.notify(text, 3) }, document.body)
    // Your own arms in front of you are your character's: the sleeves of their top, their hands or their gloves.
    const dressArms = () => {
      const look = myLook(), body = BODIES[look.body]?.colour ?? PLAYER_COLORS[this.coop.id] ?? PLAYER_COLORS[0]
      this.armColours = [TOPS[look.top]?.colour ?? 0x2b2d33, GLOVES_WORN[look.gloves]?.colour ?? body]
      this.weapons.setArmColours(...this.armColours)
    }
    this.stopArms = onLookChange(dressArms)
    queueMicrotask(dressArms)
    this.story = new Story({
      runs: () => !this.isGuest,
      players: () => [...(this.down || this.state.phase !== 'active' ? [] : [{ id: this.coop.id, feet: this.player.body.position }]),
        ...this.matesHere().filter(mate => mate.state.dn === 0).map(mate => ({ id: mate.id, feet: mate.avatar.feet }))],
      names: () => { const names: string[] = []; names[this.coop.id] = this.playerName; for (const mate of this.matesHere()) names[mate.id] = mate.state.name || `Player ${mate.id + 1}`; return names.filter(Boolean) },
      origin: DEAD_END,
      floor: (x, z) => { const y = this.player.world.floor(new THREE.Vector3(x, 2.2, z), 0.3, 4); return Number.isFinite(y) ? new THREE.Vector3(x, y, z) : null },
      spawn: (kind, at, health) => {
        const feet = this.playerTargets().filter(target => target.alive).map(target => target.feet).sort((a, b) => a.distanceToSquared(at) - b.distanceToSquared(at))[0] ?? this.player.body.position
        return !!this.director?.spawnGoon(at, kind, health, Math.atan2(feet.x - at.x, feet.z - at.z))
      },
      alive: () => this.director?.aliveCount ?? 0,
      toughness: () => DIFFICULTY[this.difficulty].health,
      announce: (text, seconds) => this.shout(text, seconds),
      setDown: (at, look) => this.setDown(at, look),
      sync: () => {},
      progress: () => ({ name: nameLevel(this.trade.state.sales), house: this.trade.state.house, busy: !!this.job || this.trade.state.raid > 0 || this.trade.state.police > 0 || (this.director?.aliveCount ?? 0) > 0 }),
      clear: () => { const d = this.director; if (d) for (const z of d.zombies) if (z.goon && z.state !== 'idle' && z.state !== 'dead') d.slash(z.position.clone().setY(z.position.y + 1).add(new THREE.Vector3(0, 0, 1)), new THREE.Vector3(0, 0, -1), 3, 120, 99999, 1) },
      sound: kind => {
        if (kind === 'stage') this.sting('roundStart')
        else if (kind === 'boil') this.emit({ kind: 'ink-burst', position: this.player.body.position.clone(), radius: 12 })
        else this.audio.play({ kind: 'bullet-hit', intensity: 1 })
      },
    }, document.body)
    this.weapons = new FirstPersonWeapons({ scene, camera: camera.perspective, world: player.world,
      aimDistance: (origin, direction, maxDistance) => this.director?.aimDistance(origin, direction, maxDistance) ?? maxDistance,
      emit: event => this.emit(event), onShot: shot => this.shot(shot), braced: () => this.player.crouched && !this.player.sliding })
    this.uninstallCosmetics = installCosmetics(this.weapons)
    this.blood = new MissionBlood(scene, player.world, id => {
      const zombie = this.director?.zombies.find(z => z.id === id)
      if (!zombie || zombie.state !== 'dead' || zombie.actor.deathClip !== 'dieShotgun') return null
      return zombie.actor.rig.bones.chest.getWorldPosition(new THREE.Vector3())
    })
    this.impacts = new MissionImpacts(scene, player.world)
    this.riseMarks = new RiseMarks(scene)
    this.sparks = new MuzzleSparks(scene)
    this.shockwaves = new Shockwaves(scene)
    this.explosions = new Explosion(scene, player.world)
    this.nukeCloud = new MushroomCloud(scene)
    this.grenades = new Grenades(scene, player.world, createGrenadeModel)
    this.dolls = new Grenades(scene, player.world, inkDoll, { fuse: DECOY.lure + 1, upright: true })
    this.bolts = new InkRayBolts(scene, player.world, (origin, direction, max) => this.director?.aimDistance(origin, direction, max) ?? Infinity)
    this.rockets = new InkRockets(scene, player.world, (origin, direction, max) => this.director?.aimDistance(origin, direction, max) ?? max)
    this.blobs = new InkBlobs(scene, player.world, (origin, direction, max) => this.director?.aimDistance(origin, direction, max) ?? max)
    this.inkPools = new InkPools(scene)
    this.powerups = new PowerupDrops(scene)
    this.bottle = new PerkBottle(camera.perspective)
    this.syringe = new ReviveSyringe(camera.perspective)
    this.dropper = new PowerupDropper(this.random)
    this.bulletTrails = new BulletTrails(scene, 'Player bullet')
    player.lookSensitivity = () => lookScale(this.weapons.lookSensitivity, this.aiming)
    this.hud = new MissionHUD(world, {
      retry: () => { this.restart(); void this.audio.unlock(); this.player.requestControl() },
      restart: () => { this.restart(); void this.audio.unlock(); this.player.requestControl() },
      volume: () => this.applySettings(),
      mute: () => this.applySettings() }, { ...DEAD_INK_COPY, pages: [...(DEAD_INK_COPY.pages ?? []),
        { id: 'coop', label: 'Multiplayer', title: 'Play with friends', build: body => this.buildCoopPanel(body), show: () => this.renderCoopPanel() }] })
    this.stopSettings = subscribeSettings(() => this.applySettings())
    this.applySettings()
    document.querySelector('#world')?.setAttribute('aria-label', 'Dead Ink, round-based zombies. Mouse to look, WASD move, left click fire, right click aim, mouse wheel switch weapon, V knife, F buy or use, R reload, Escape pause.')
    const hudRoot = document.querySelector<HTMLElement>('#mission-hud')!
    this.hudRoot = hudRoot
    this.zombieHud = new ZombieHud(hudRoot)
    this.hits = new HitMarkers(hudRoot)
    this.powerMarker = new WorldMarker(hudRoot, POWER_ICON, 'The power switch')
    this.indicator = new DamageIndicator(hudRoot)
    this.chargeMeter = new ChargeMeter(hudRoot)
    this.buildGuideView = new BuildGuide(hudRoot)
    this.pings = createPings({ camera: camera.perspective, parent: hudRoot, me: () => this.coop.id,
      colorOf: id => PLAYER_CSS[id] ?? PLAYER_CSS[0], nameOf: id => this.mateName(id),
      pick: (origin, direction) => this.pingTarget(origin, direction),
      resolve: id => { const z = this.director?.zombies.find(zombie => zombie.id === id && zombie.state === 'chase'); return z ? z.position.clone().setY(z.position.y + (z.boss ? BOSS.scale * 1.95 : 1.95)) : null },
      send: message => this.coop.send(message) })
    this.pings.key = 'KeyN'
    this.unbindPings = this.pings.bind(document.querySelector<HTMLElement>('#world')!, () => this.isActive())
    // One more cell than you start with, for Spare Nib's third gun; the hotbar hides cells you do not have.
    this.hotbar = new Hotbar(hudRoot, ZOMBIE_SLOTS + 1)
    this.addDifficultySetting()
    player.onPlayingChange = playing => { this.hud.setPlaying(playing); this.updateMusic() }
    player.actions.extraTargets = () => this.targets()
    player.actions.onAction = target => {
      this.weapons.cancel(); this.aiming = false; this.interactionTime = Math.max(this.interactionTime, 0.25)
      if (target.kind === 'door' || target.kind === 'ladder') this.emit({ kind: target.kind, position: target.point, radius: target.kind === 'door' ? 8 : 5 })
      if (target.kind === 'zipline') this.audio.play({ kind: 'zipline', duration: this.player.actions.rideSeconds })
      if (target.kind === 'door' && this.isGuest) this.pressDoor(target.object as THREE.Group)
    }
    this.bindInput()
    this.initialized = this.initialize()
    // Opened from an invite: join at once and show the co-op page, where the Start button is.
    const invite = new URLSearchParams(location.search).get('join')
    if (invite) {
      this.coop.open(invite)
      void this.initialized.then(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-menu-open="coop"]')?.click()))
    }
  }

  /** Difficulty on the Settings page, under the volume; it applies to every zombie from the next one on. */
  private addDifficultySetting() {
    const settings = document.querySelector('.mission-settings')
    if (!settings) return
    const label = document.createElement('label')
    label.className = 'dead-ink-difficulty'
    label.htmlFor = 'dead-ink-difficulty'
    label.textContent = 'Difficulty '
    const select = document.createElement('select')
    select.id = 'dead-ink-difficulty'
    for (const [value, info] of Object.entries(DIFFICULTY)) {
      const option = document.createElement('option')
      option.value = value; option.textContent = `${info.label}: ${info.blurb}`
      select.append(option)
    }
    select.value = this.difficulty
    select.addEventListener('change', () => {
      this.difficulty = select.value as Difficulty
      try { localStorage.setItem(DIFFICULTY_KEY, this.difficulty) } catch { /* storage unavailable */ }
    }, { signal: this.abort.signal })
    label.append(select)
    settings.append(label)
    this.abort.signal.addEventListener('abort', () => label.remove())
  }

  private async initialize() {
    try {
      // Every door open and unlocked, exactly as the navigation graph was baked, except the sealed exits.
      const doors: THREE.Group[] = []
      this.scene.traverse(object => { if (object.userData.kind === 'door') doors.push(object as THREE.Group) })
      for (const door of doors) { door.userData.missionLocked = false; setDoorOpen(door, true, true) }
      // Fingerprint the map as it was baked, every door open; then shut the sealed exits.
      const hash = geometryHash(this.scene)
      for (const door of doors) if (SEALED.some(seal => seal.door === door.name)) { door.userData.missionLocked = true; setDoorOpen(door, false, true) }
      this.doors = doors
      // The slab that shuts Hell's wall goes in now, after the fingerprint (the bake has it out), and Hell is solid.
      this.hell.root.add(this.hell.plug)
      this.player.world.addObject(this.hell.root)
      this.player.world.addObject(this.deadEnd)
      this.player.world.addObject(this.canal)
      this.player.world.refresh()
      const response = await fetch(`${import.meta.env?.BASE_URL ?? '/'}nav/compound.json`)
      if (!response.ok) throw new Error(`navigation data: HTTP ${response.status}`)
      const graph = NavGraph.fromData(await response.json() as NavData)
      if (this.disposed) return
      if (graph.geometry && graph.geometry !== hash) console.warn(`Dead Ink: navigation graph was baked for geometry ${graph.geometry}, map is ${hash}. Rebake with scripts/build-navgraph.ts.`)
      this.graph = graph
      // Nothing walks into Hell or out of it.
      graph.closeGap(...hellGap())
      // Zombies leave ladders alone: a climb of theirs that passes through one of these is refused.
      const ladders = ladderBoxes(this.player.actions.ladders)
      this.director = new ZombieDirector({ ladders, scene: this.scene, world: this.player.world, doors: doors.filter(door => !door.userData.missionLocked), graph, emit: event => this.emit(event),
        damagePlayer: (id, amount, source, knock, struck) => {
          const n = Math.round(amount * DIFFICULTY[this.difficulty].damage * (this.storyOn ? 1 : earlyHitScale(this.rounds.round)))
          const blow = struck?.goon ? { index: this.director!.zombies.indexOf(struck), heavy: struck.heavy } : undefined
          if (struck?.robber && !struck.robbed && this.storyOn) this.robbed(struck, Number(id.slice(1)) - 1)
          // Targets are p1 for the host, p2 to p4 for guests 1 to 3.
          const player = Number(id.slice(1)) - 1
          if (player === 0) this.damage(n, 'zombie', source, knock, blow)
          else if (player > 0) this.coop.send({ t: 'hurt', n, s: source ? vec(source) : undefined, k: knock ? vec(knock) : undefined, z: blow?.index, hv: blow?.heavy ? 1 : undefined }, { to: player })
        },
        // Whom the Brute's attacks can hurt, even while an Ink Doll has the zombies' attention.
        players: () => this.playerTargets(),
        onHit: hit => { this.impactPoint = hit.point.clone(); this.blood.emitHit(hit); this.audio.confirmHit(hit) },
        onRise: position => { this.riseMarks.emit(position); this.emit({ kind: 'zombie-rise', position, radius: 30 }) },
        onSlam: (position, radius) => { this.shockwaves.emit(position, radius); this.riseMarks.emit(position) } })
      await this.director.init(POOL_SIZE)
      this.applySettings()
      if (this.disposed) return
      // Every zone but the first shut behind its gate, before anything is placed.
      this.zones = new ZoneGates(this.scene, this.player.world, graph)
      this.zones.closeAll()
      // The mess hall's road-side windows boarded up: the only way in from the road (before anything is placed).
      this.barriers = new Barriers(this.scene, this.player.world, graph, event => this.emit(event))
      this.director.windows = this.barriers.list
      this.director.navigation.clear()
      this.player.world.warm()
      const floor = this.player.world.floor(this.spawn.clone().setY(0.6), 1, 1.5, 0.28)
      if (Number.isFinite(floor)) this.spawn.y = floor
      this.placeStations()
      // The second quest's things: three seals on ground a zombie can walk, and the portal by the city's fountain.
      const ground = (x: number, z: number) => { const at = new THREE.Vector3(x, 0, z), spot = graph.nearest(at, 6); return spot >= 0 ? graph.point(spot) : at }
      this.seals = SEAL_PLACES.map(([x, z]) => new Seal(ground(x, z)))
      const door = ground(...PORTAL_PLACE)
      this.portal = new Portal(door, Math.PI / 2)
      this.scene.add(...this.seals.map(seal => seal.root), this.portal.root)
      // Mini map: its plan is built once, here, from the map as it now stands.
      this.minimap = new Minimap(this.zombieHud.root, { scene: this.scene, bounds: this.mapBounds, graph, home: this.spawn, power: this.powerSwitch?.point ?? null })
      // Junk, graffiti and hidden details, kept off every station, the doll wall and the skulls.
      const keepClear = [...this.wallBuys.map(b => b.spot.wall), ...this.boxSpots.map(s => s.wall),
        ...this.perkMachines.map(m => m.spot.wall), ...(this.pack ? [this.pack.spot.wall] : []),
        ...(this.dollBuy ? [this.dollBuy.spot.wall] : []), ...this.skulls.map(s => s.object.position),
        ...(this.powerSwitch ? [this.powerSwitch.spot.wall] : []), ...[...this.sites.values()].map(site => site.spot.wall),
        ...this.traps.flatMap(trap => [trap.centre, trap.point]), ...this.wells.map(well => well.root.position)]
      try { this.undress = addDressing(this.scene, this.player.world, seeded(0xDEAD1), keepClear) }
      catch (error) { console.warn('Dead Ink: dressing failed', error) }
      // Its solid props are not in the baked graph: zombies go round them, not into them.
      const solids = this.scene.getObjectByName('Dead Ink dressing')?.userData.solids
      if (solids) graph.closeSolids(this.player.world, solids)
      this.startGame()
      // The stations are standing now (the box, the wall guns, the perk machines): paint them too.
      colourWorld(this.scene)
      this.ready = true; this.hud.ready(); this.invalidate()
    } catch (error) {
      if (this.disposed) return
      console.error('Dead Ink failed to load', error)
      this.hud.error(`Could not load Dead Ink: ${error instanceof Error ? error.message : String(error)}. Reload this page to retry.`)
      this.invalidate()
    }
  }

  /** Wall guns and the Mystery Box on real walls around the spawn, reachable on foot from it. */
  private placeStations() {
    const graph = this.graph!
    graph.flow([this.spawn])
    const spots = findWallSpots(graph, this.player.world, this.random, { count: WALL_WEAPONS.length + 1, near: 6, far: 70, spacing: 9, size: MysteryBox.SIZE })
    // The box sits in the middle of the ring: not the first thing you see, not far away either.
    const boxIndex = Math.min(2, spots.length - 1)
    spots.forEach((spot, i) => {
      if (i === boxIndex) { this.box = new MysteryBox(spot); this.scene.add(this.box.root); return }
      const offer = WALL_WEAPONS[this.wallBuys.length]
      if (!offer) return
      const buy = new WallBuy(spot, offer.name, offer.price)
      this.wallBuys.push(buy)
      this.scene.add(buy.root)
    })
    const taken = spots.map(spot => spot.stand)
    for (const [kind, [x, y, z]] of MACHINE_PLACES) {
      graph.flow([new THREE.Vector3(x, y, z)])
      const [spot] = findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far: 35, spacing: 7, avoid: taken, size: kind === 'pack' ? PackAPunch.SIZE : PerkMachine.SIZE })
      if (!spot) { console.warn(`Dead Ink: no wall for ${kind} near ${x}, ${z}`); continue }
      taken.push(spot.stand)
      if (kind === 'pack') { this.pack = new PackAPunch(spot); this.scene.add(this.pack.root); continue }
      const machine = new PerkMachine(kind, spot)
      this.perkMachines.push(machine)
      this.scene.add(machine.root)
    }
    this.placeSkulls()
    graph.flow([new THREE.Vector3(...DOLL_PLACE)])
    const [dollSpot] = findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far: 30, spacing: 7, avoid: taken })
    if (dollSpot) { this.dollBuy = new DollBuy(dollSpot); taken.push(dollSpot.stand); this.scene.add(this.dollBuy.root) }
    // The better guns are further in: each on a wall inside the zone you pay to reach.
    taken.push(...this.skulls.map(s => s.object.position))
    for (const { name, near } of LATE_WALL_WEAPONS) {
      graph.flow([new THREE.Vector3(...near)])
      const [spot] = findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far: 30, spacing: 7, avoid: taken })
      if (!spot) { console.warn(`Dead Ink: no wall for the ${name} near ${near[0]}, ${near[2]}`); continue }
      taken.push(spot.stand)
      const buy = new WallBuy(spot, name, PRICES.wall[name])
      this.wallBuys.push(buy)
      this.scene.add(buy.root)
    }
    // The power switch in the warehouse, the shield bench by the start, the Pack-a-Punch's build site.
    graph.flow([new THREE.Vector3(...POWER_PLACE)])
    const [powerSpot] = findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far: 30, spacing: 7, avoid: taken, size: PowerSwitch.SIZE })
    if (powerSpot) { taken.push(powerSpot.stand); this.powerSwitch = new PowerSwitch(powerSpot); this.scene.add(this.powerSwitch.root) }
    else console.warn('Dead Ink: no wall for the power switch')
    graph.flow([new THREE.Vector3(...BENCH_PLACE)])
    // Near its place if a wall there fits it, else further out: without a bench the shield cannot be built.
    const [benchSpot] = [30, 60, 120].map(far => findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far, spacing: 7, avoid: taken, size: BuildSite.BENCH })[0]).filter(Boolean)
    if (benchSpot) { taken.push(benchSpot.stand); const bench = new BuildSite('shield', benchSpot, true); this.sites.set('shield', bench); this.scene.add(bench.root) }
    else console.warn('Dead Ink: no wall for the shield bench')
    if (this.pack) { const site = new BuildSite('pack', this.pack.spot, false); this.sites.set('pack', site); this.scene.add(site.root) }
    this.soulStreams = new SoulStreams(this.scene)
    for (const [x, y, z] of INKWELL_PLACES) {
      const at = this.levelGround(new THREE.Vector3(x, y, z), 0.7)
      if (!at) { console.warn(`Dead Ink: nowhere for an inkwell near ${x}, ${z}`); continue }
      const well = new Inkwell(at)
      this.wells.push(well)
      this.scene.add(well.root)
      this.makeSolid(well.root, [1.25, 1.05, 1.25], [0, 0.52, 0])
    }
    for (const { gate, home } of TRAP_GATES) {
      const spec = ZONE_GATES.find(g => g.id === gate)
      if (!spec) continue
      const floor = this.player.world.floor(new THREE.Vector3(spec.centre[0], 1, spec.centre[1]), 1, 2, 0)
      const trap = new InkTrap(spec, home, Number.isFinite(floor) ? floor : 0)
      this.traps.push(trap)
      this.scene.add(trap.root)
    }
    if (this.box) this.boxSpots = [this.box.spot]
    for (const machine of this.perkMachines) this.makeSolid(machine.root, [1.05, 2.05, 0.7], [0, 1.025, 0])
    for (const [x, y, z] of BOX_PLACES) {
      graph.flow([new THREE.Vector3(x, y, z)])
      const [spot] = findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far: 35, spacing: 7, avoid: taken, size: MysteryBox.SIZE })
      if (!spot) continue
      taken.push(spot.stand)
      this.boxSpots.push(spot)
    }
    for (const { name, near } of NEW_WALL_WEAPONS) {
      graph.flow([new THREE.Vector3(...near)])
      const [spot] = [30, 60].map(far => findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far, spacing: 7, avoid: taken })[0]).filter(Boolean)
      if (!spot) { console.warn(`Dead Ink: no wall for the ${name} near ${near[0]}, ${near[2]}`); continue }
      taken.push(spot.stand)
      const buy = new WallBuy(spot, name, PRICES.wall[name])
      this.wallBuys.push(buy)
      this.scene.add(buy.root)
    }
  }

  private startGame() {
    this.state = { phase: 'active', health: PLAYER_HEALTH.base, elapsed: 0, kills: 0, points: STARTING_POINTS, round: 0, headshots: 0, knifeKills: 0 }
    this.rounds = newGame()
    this.director?.clear()
    this.barriers?.reset(); this.repairing = null; this.barrierPaid = 0
    this.zones?.closeAll()
    this.director?.navigation.clear()
    if (this.box && this.boxSpots[0]) { this.box.place(this.boxSpots[0]); this.makeSolid(this.box.root, [1.44, 0.66, 0.64], [0, 0.33, 0]) }
    this.box?.close()
    this.powerups.clear(); this.timers = {}; this.earned = 0; this.heldWeapons = null
    this.perks.clear(); this.pendingPerk = null; this.reviveGrace = 0; this.applyPerks(); this.zombieHud.perks([])
    this.resetBuildables()
    this.revive.reset(); this.player.movementLocked = false
    beginGame(); this.shotsFired = 0; this.shotsHit = 0; this.lowHealth.clear(); this.stats = freshStats(); this.mateStats.clear()
    this.setStorm(false); this.setCrawl(false)
    this.brute = null; this.bruteTimer = -1
    for (const skull of this.skulls) { skull.found = false; skull.object.userData.found = false }
    this.music.stopStings()
    this.grenades.clear(); this.bolts.clear(); this.rockets.clear(); this.blobs.clear(); this.inkPools.clear(); this.grenadeCount = GRENADE.start; this.grenadeCooldown = 0
    this.dolls.clear(); this.dollCount = 0; this.dollCooldown = 0; this.pendingThrows = []
    if (this.pack && this.pack.state !== 'idle') this.pack.take()
    this.dropper = new PowerupDropper(this.random)
    this.weapons.restore({ slots: [startingPistol(startingPistolOf()), null], selected: 0, pickups: [], nextId: 1 })
    this.player.actions.reset()
    // In co-op the guest starts a couple of metres beside the host, not inside them.
    const node = this.isGuest && this.graph ? this.graph.nearest(this.spawn.clone().add(new THREE.Vector3(2, 0, 0)), 2) : -1
    this.player.body.teleport(node >= 0 ? this.graph!.point(node).setY(this.spawn.y) : this.spawn.clone())
    this.player.world.refresh()
    this.player.body.update(1 / 60, new THREE.Vector3(), false)
    this.player.actions.syncCamera(this.camera.perspective)
    const look = this.wallBuys[0]?.point ?? this.spawn.clone().add(new THREE.Vector3(0, 1.7, -5))
    this.camera.perspective.lookAt(look.x, this.spawn.y + 1.7, look.z)
    this.safePosition.copy(this.player.body.position)
    this.lastHurt = -100; this.knifeCooldown = 0; this.strandTimer = 0
    this.down = 0; this.bleed = 0; this.reviving = 0; this.revivingId = -1; this.boxOwner = 0; this.partnerKills = 0
    this.downWeapons = null; this.player.crawling = false; this.player.actions.disabled = false; this.syringe.stop(); this.zombieHud.lastStand(null)
    this.lastTick = null
    this.partnerLures = []
    this.pings.clear()
    this.pvpBegin()
    if (this.coop.role === 'host') { this.gameNo++; this.sendSync(); this.coop.send({ t: 'start' }) }
  }

  /** A new game. `stay`: a player in the middle of one keeps the mouse (a guest following the host into the next). */
  restart(stay = false) {
    this.death.reset(); this.weapons.resetDeath(); this.playerHits.clear(); this.gameOverFlight.end(); delete document.body.dataset.deadInkOver
    if (!stay) this.player.pause()
    this.player.releaseKeys(); this.cancelInput(); this.audio.reset(); this.player.actions.reset()
    this.player.movementLocked = false
    this.blood.restore(undefined)
    this.stepTime = 0; this.interactionTime = 0; this.hitFlash = 0; this.lastCaptionAt = -100; this.wheelAmount = 0
    this.bulletTrails.clear(); this.impacts.clear(); this.riseMarks.clear(); this.sparks.clear(); this.shockwaves.clear(); this.explosions.clear(); this.nukeCloud.clear(); this.powerups.clear(); this.hits.clear(); this.indicator.clear(); this.zombieHud.clear(); this.hud.reset()
    this.startGame()
    this.invalidate()
  }

  retry() { this.restart() }

  // ---------------------------------------------------------------- input

  private bindInput() {
    const options = { signal: this.abort.signal }
    document.querySelector('#walk-start')!.addEventListener('click', () => { void this.audio.unlock() }, options)
    // Music may only start after the first click or key press on the page.
    // Capturing, so a menu button that stops the event still counts as the first interaction.
    for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => this.music.unlock(), { ...options, capture: true })
    document.addEventListener('visibilitychange', () => this.music.setHidden(document.hidden), options)
    window.addEventListener('keydown', this.keyDown, options)
    document.querySelector('#world')!.addEventListener('wheel', event => {
      const wheel = event as WheelEvent
      if (!this.isActive() || wheel.ctrlKey || wheel.metaKey || wheel.altKey) return
      wheel.preventDefault()
      // Scoped with a sniper, the wheel zooms. Otherwise it switches weapons, once per notch.
      if (this.aiming && this.weapons.current?.name === 'sniper') {
        if (this.weapons.adjustScopeZoom(-Math.sign(wheel.deltaY))) this.invalidate()
        return
      }
      if (this.timers.deathMachine) return
      const now = performance.now()
      if (now - this.wheelAt > 400) this.wheelAmount = 0
      this.wheelAmount += wheel.deltaY * (wheel.deltaMode === 1 ? 40 : wheel.deltaMode === 2 ? 400 : 1)
      if (Math.abs(this.wheelAmount) < 50 || now - this.wheelAt < 150) return
      if (this.weapons.cycle(this.wheelAmount > 0 ? 1 : -1) && !this.weapons.canAim) this.aiming = false
      this.wheelAmount = 0; this.wheelAt = now
      this.invalidate()
    }, { ...options, passive: false })
    window.addEventListener('mousedown', event => {
      if (!this.isActive() || event.target !== document.querySelector('#world')) return
      void this.audio.unlock()
      // Get Back: the click is the blade, and the other button the guard.
      if (this.storyOn) { if (event.button === 0) this.bladePress = 0; if (event.button === 2) this.setGuard(true); this.invalidate(); return }
      if (event.button === 0) this.weapons.trigger(true)
      if (event.button === 2) {
        this.aiming = this.weapons.canAim && !this.aiming
        if (this.weapons.current && !this.weapons.canAim) this.hud.notify("You can't aim with this weapon.", 2, true)
      }
      this.invalidate()
    }, options)
    window.addEventListener('mouseup', event => {
      if (this.storyOn) {
        // Let go before the thrust: it is a cut.
        if (event.button === 0 && this.bladePress >= 0) { this.bladeWant = true; this.bladePress = -1 }
        if (event.button === 2) this.setGuard(false)
        return
      }
      if (event.button === 0) this.weapons.trigger(false)
    }, options)
    window.addEventListener('blur', () => this.cancelInput(), options)
    document.addEventListener('pointerlockchange', () => { if (!this.player.playing) this.cancelInput() }, options)
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancelInput() }, options)
  }

  private isActive() { return this.ready && this.state.phase === 'active' && this.player.enabled && this.player.playing && !this.player.immersive }
  /** In a game with the pause menu open. */
  private menuOpenInGame() { return this.ready && this.state.phase === 'active' && this.player.enabled && !this.player.playing && !this.player.immersive }
  /** Co-op pausing pauses everyone, as the host set it (the guests follow the host's setting). */
  private pauseEveryone() {
    // Player against player never stops for one player's menu: the fight goes on, and they can still be hit.
    if (this.pvp) return false
    return this.coop.role === 'host' ? getSettings().coopPause : this.lastTick?.fz !== 0
  }
  /** With pausing for everyone off, the host's pause menu pauses only the host: the world runs on for the others. */
  private hostMenuKeepsWorld() { return this.coop.role === 'host' && this.paired && !this.pauseEveryone() && this.menuOpenInGame() }
  /**
   * A teammate paused: with pausing for everyone on, so does this player, so nobody plays on while time stands
   * still for the zombies. Only the moment they pause counts: resuming always wins (see below).
   */
  private followPause() {
    const pauser = this.paired && this.pauseEveryone() ? this.matesHere().find(mate => mate.state.ps === 1) : undefined
    this.hud.setPausedBy(pauser?.state.name ?? null)
    // Follow a teammate's pause only at the moment they pause. Never pause again after this player resumes: two
    // players who both sit in the menu (at the start of a game) would otherwise pause each other forever.
    const paused = new Set(this.matesHere().filter(mate => mate.state.ps === 1).map(mate => mate.state.name))
    const fresh = [...paused].some(name => !this.matesPaused.has(name))
    this.matesPaused = paused
    if (pauser && fresh && this.isActive()) this.player.pause()
  }
  private matesPaused = new Set<string>()
  private cancelInput() { this.aiming = false; this.weapons.cancel(); this.bladePress = -1; this.bladeWant = false; this.setGuard(false) }

  private keyDown = (event: KeyboardEvent) => {
    // Q and E lean (the controller's keys). A scoped sniper zooms with Z and X.
    const zoomKey = event.code === 'KeyZ' || event.code === 'KeyX'
    if (event.ctrlKey || event.metaKey || event.altKey || (event.repeat && !zoomKey) || !this.player.enabled || this.player.immersive) return
    if (event.target instanceof HTMLElement && event.target.closest('button,input,select,textarea,summary,[contenteditable="true"]')) return
    if (!this.isActive()) return
    // Get Back: Enter skips a cutscene (the host's key), F finishes, V cuts. No guns, so none of their keys.
    if (this.storyOn && event.code !== 'KeyJ' && event.code !== 'KeyH') {
      if (this.story.closeOpening()) { event.preventDefault(); return }
      if (event.code === 'Enter' && this.story.skipScene()) event.preventDefault()
      // (Not the press that just put you on it: that same key press reaches here after the controller has used it.)
      else if (event.code === 'KeyF' && this.bikes.riding) { if (performance.now() - this.mountedAt > 250 && !this.player.actions.findTarget(this.camera.perspective)) this.bikeOff(); event.preventDefault() }
      else if (event.code === 'KeyF' && this.finisher()) event.preventDefault()
      else if (event.code === 'KeyV' && !this.story.watching) { this.bladeWant = true; event.preventDefault() }
      else if (event.code === 'Digit1' || event.code === 'Digit2') { this.fistsOut = event.code === 'Digit1'; event.preventDefault() }
      this.invalidate()
      return
    }
    // G throws a grenade and T an Ink Doll.
    if (event.code === 'KeyT') {
      if (!event.repeat && this.throwDoll()) { event.preventDefault(); this.invalidate() }
      return
    }
    if (event.code === 'KeyG') {
      if (!event.repeat && this.throwGrenade()) { event.preventDefault(); this.invalidate() }
      return
    }
    if (zoomKey) {
      if (!this.aiming || !this.weapons.adjustScopeZoom(event.code === 'KeyX' ? 1 : -1)) return
      event.preventDefault(); this.invalidate(); return
    }
    if (this.timers.deathMachine && ['KeyR', 'Digit1', 'Digit2', 'Digit3'].includes(event.code)) { event.preventDefault(); return }
    switch (event.code) {
      case 'KeyR': if (this.weapons.reload()) this.aiming = false; break
      case 'Digit1': this.weapons.switchSlot(0); break
      case 'Digit2': this.weapons.switchSlot(1); break
      case 'Digit3': this.weapons.switchSlot(2); break
      case 'KeyV': this.knife(); break
      case 'KeyB': if (!this.aiming) this.weapons.inspect(); break
      case 'KeyJ': this.hud.notify(this.guide.toggle() ? 'Guide on' : 'Guide off (J brings it back)', 1.6); break
      case 'KeyH': this.hud.notify(this.thirdPerson.toggle() ? 'Third person' : 'First person', 1.4); break
      default: return
    }
    if (!this.weapons.canAim) this.aiming = false
    event.preventDefault(); this.invalidate()
  }

  // ---------------------------------------------------------------- the High Road's counters

  // ---------------------------------------------------------------- side jobs (story/jobs.ts)

  private jobsDone = loadJobsDone()
  private job: { def: Job; left: number; time: number } | null = null
  private startJob(def: Job) {
    if (this.story.onJob) { this.hud.notify('Finish what you started first.', 2.5); return false }
    if (this.isGuest || this.job || !this.director) return false
    this.job = { def, left: 0, time: def.kind === 'run' ? def.seconds : 0 }
    this.hud.notify(`${def.who}: “${def.ask}”`, 8)
    if (def.kind === 'clear') {
      const feet = this.player.body.position
      def.goons.forEach((kind, i) => {
        // In a line along the street, a step apart: room for each, and none of them in a wall.
        // and if that spot is taken (a bin, a bollard), the next one round it.
        const [x, z] = def.at
        for (let attempt = 0; attempt < 10; attempt++) {
          const spin = attempt * 2.4, reach = attempt * 0.7
          const px = DEAD_END.x + x + (i - (def.goons.length - 1) / 2) * 1.6 + Math.cos(spin) * reach, pz = DEAD_END.z + z + (i % 2 ? 0.5 : -0.5) + Math.sin(spin) * reach
          const y = this.player.world.floor(new THREE.Vector3(px, 2.2, pz), 0.3, 4)
          const at = new THREE.Vector3(px, Number.isFinite(y) ? y : 0, pz)
          const zombie = this.director!.spawnGoon(at, kind, Math.round((kind === 'bat' ? 230 : 130) * DIFFICULTY[this.difficulty].health), Math.atan2(feet.x - at.x, feet.z - at.z))
          if (zombie) { zombie.job = true; this.job!.left++; break }
        }
      })
      if (!this.job.left) { this.job = null; return false }
    }
    this.sting('roundStart')
    return true
  }
  private jobFrame(dt: number) {
    const job = this.job
    if (!job || this.isGuest) return
    if (job.def.kind === 'run') {
      const to = job.def.to
      if (this.placeHere()[0] === to || this.matesHere().some(mate => { const f = mate.avatar.feet; return [...ROOM_AREAS.values()].some(a => a.title === to && f.x > a.minX && f.x < a.maxX && f.z > a.minZ && f.z < a.maxZ) })) this.finishJob()
      else if ((job.time -= dt) <= 0) this.dropJob(`Too slow. ${job.def.who} will not be asking again today.`, true)
    } else if (job.left <= 0) this.finishJob()
  }
  private finishJob() {
    const job = this.job
    if (!job) return
    this.job = null
    const state = this.trade.state
    state.cash += job.def.pay; state.sales += job.def.name
    this.trade.keep()
    this.jobsDone.add(job.def.id); saveJobsDone(this.jobsDone)
    this.hud.notify(`${job.def.who}: “${job.def.thanks}” · £${job.def.pay}`, 6)
    this.sting('roundStart')
  }
  /** The job is off: the crew went down, or was too slow. A run can be asked for again; nothing is paid. */
  private dropJob(say: string, slow = false) {
    if (!this.job) return
    this.job = null
    for (const zombie of this.director?.zombies ?? []) zombie.job = false
    this.hud.notify(say, 4)
    void slow
  }
  /** For the guide: where the job is. */
  private jobGuide(): { text: string; label: string; point: THREE.Vector3 } | null {
    const job = this.job
    if (!job) return null
    if (job.def.kind === 'clear') return { text: `Job for ${job.def.who}: ${job.def.where.toLowerCase()}, ${job.left} left`, label: job.def.where, point: new THREE.Vector3(DEAD_END.x + job.def.at[0], 1.2, DEAD_END.z + job.def.at[1]) }
    const to = job.def.to, area = [...ROOM_AREAS.values()].find(a => a.title === to)
    return area ? { text: `Job for ${job.def.who}: get to ${to.toLowerCase()} · ${Math.ceil(job.time)}s`, label: to, point: new THREE.Vector3((area.minX + area.maxX) / 2, 1.2, (area.minZ + area.maxZ) / 2) } : null
  }

  // ---------------------------------------------------------------- where you are

  private placeBanner: HTMLElement | null = null
  private placeNow = ''
  private placeWait = 0
  /** The name of where you are standing: a room with a name, else the part of the map. */
  private placeHere(): [string, string] {
    const { x, z } = this.player.body.position
    for (const area of ROOM_AREAS.values()) if (x > area.minX && x < area.maxX && z > area.minZ && z < area.maxZ) return [area.title, area.place]
    if (Math.abs(x - (DEAD_END.x - 24)) < 7 && Math.abs(z - (DEAD_END.z + 17)) < 5) return ['THE LOCK-UP', 'Yours']
    if (Math.abs(x - DEAD_END.x) <= DEAD_END.halfWidth + 1 && Math.abs(z - DEAD_END.z) <= DEAD_END.halfDepth + 1) return ['DEAD END', 'The estate']
    if (x > CANAL.x - 1) return z < DEAD_END.z + 11 ? ['HIGH ROAD', 'Canal Side'] : z < DEAD_END.z + 30 ? ['THE TOWPATH', 'Canal Side'] : ['NINE WHARF', 'Canal Side']
    return ['', '']
  }
  private placeFrame(dt: number) {
    if ((this.placeWait -= dt) > 0) return
    this.placeWait = 0.35
    const [title, place] = this.placeHere(), key = `${title}|${place}`
    if (key === this.placeNow) return
    const first = !this.placeNow
    this.placeNow = key
    if (!title || first) return
    const banner = this.placeBanner ??= Object.assign(document.createElement('div'), { className: 'streets-place' })
    if (!banner.isConnected) this.zombieHud.root.append(banner)
    banner.replaceChildren(Object.assign(document.createElement('strong'), { textContent: title }), Object.assign(document.createElement('small'), { textContent: place }))
    banner.classList.remove('is-on'); void banner.offsetWidth; banner.classList.add('is-on')
  }

  private serviceObject = new THREE.Object3D()
  private rayLine = 0
  /** What can be had at the counters of the shops with insides (interiors.ts SERVICE_POINTS), for F. */
  private serviceTargets(): ActionTarget[] {
    const out: ActionTarget[] = [], cash = this.trade.state.cash, feet = this.player.body.position
    for (const point of SERVICE_POINTS.values()) {
      if (Math.abs(point.at[0] - feet.x) > 4 || Math.abs(point.at[2] - feet.z) > 4) continue
      const offer = this.serviceOffer(point)
      if (offer) out.push({ object: this.serviceObject, point: new THREE.Vector3(...point.at), kind: 'mission', descending: false,
        label: offer.cost && cash < offer.cost ? `${offer.label} · need £${offer.cost - cash} more` : offer.label, use: offer.use })
      // Somebody here has work for the crew (the host takes jobs on; the guests help with them).
      const job = this.isGuest || this.job ? null : jobFor(point.title, this.jobsDone)
      if (job) out.push({ object: this.serviceObject, point: new THREE.Vector3(point.at[0] + (offer ? 1.1 : 0), point.at[1], point.at[2]), kind: 'mission', descending: false,
        label: `Ask ${job.who} about work`, use: () => this.startJob(job) })
    }
    return out
  }
  private serviceOffer(point: ServicePoint): { label: string; cost?: number; use: () => boolean } | null {
    const heal = (what: string, cost: number, amount: number) => ({ label: `${what} · £${cost}`, cost, use: () => {
      if (this.state.health >= this.maxHealth()) { this.hud.notify('You are not hungry. Or hurt.', 2.5); return false }
      if (!this.buy(what, cost)) return false
      this.state.health = Math.min(this.maxHealth(), this.state.health + amount)
      this.hud.notify(`${what}. You feel better.`, 2.5); this.invalidate(); return true } })
    switch (point.kind) {
      case 'chicken': return heal('Wings and chips', 4, 999)
      case 'cafe': return /CAFF/.test(point.title) ? heal('A fry-up', 6, 999) : heal('A slice and a can', 3, 60)
      case 'shop': case 'corner': return heal('An energy drink', 2, 25)
      case 'pharmacy': return heal('A first aid kit', 5, 70)
      case 'greengrocer': return heal('Some fruit', 1, 15)
      case 'phones': return this.trade.state.phone ? null : { label: `A burner phone · £${SHOPS.phone}`, cost: SHOPS.phone, use: () => this.tradeDo({ a: 'phone' }) }
      case 'laundry': return { label: `Wash and change · £${SHOPS.wash} · heat down`, cost: SHOPS.wash, use: () => this.tradeDo({ a: 'wash' }) }
      case 'cabs': case 'lobby': {
        const home = point.kind === 'cabs', cost = 8
        return { label: home ? `A cab back to the lock-up · £${cost}` : `Ring a cab to the High Road · £${cost}`, cost, use: () => {
          if (this.story.onJob) { this.hud.notify('Not now. Finish what you started.', 2.5); return false }
          if (!this.buy(home ? 'A cab home' : 'A cab', cost)) return false
          const at = home ? this.story.startPlace(this.coop.id) : { at: new THREE.Vector3(DEAD_END.x + CANAL_PLACES.parade[0], 0.1, DEAD_END.z + CANAL_PLACES.parade[1] + 3), look: new THREE.Vector3(DEAD_END.x + CANAL_PLACES.parade[0] + 10, 1.5, DEAD_END.z + CANAL_PLACES.parade[1]) }
          this.setDown(at.at, at.look)
          this.hud.notify(home ? 'The cab drops you at the lock-up.' : 'The cab drops you on the High Road.', 3); return true } }
      }
      case 'barber': return { label: 'Get a trim (change your look)', use: () => { this.player.pause(); setTimeout(() => this.hud.showPage('character'), 60); return true } }
      case 'pub': {
        const progress = storyProgress(), lines = OLD_RAY[progress.done ? 'done' : progress.chapter.id] ?? OLD_RAY.done
        return { label: 'Talk to Old Ray', use: () => { this.hud.notify(`Old Ray: “${lines[this.rayLine++ % lines.length]}”`, 7); return true } }
      }
      default: return null
    }
  }
  /** Pay at a counter from the crew's money. On a guest the host takes it; the guest can see the cash, so it checks first. */
  private buy(what: string, cost: number) {
    if (this.trade.state.cash < cost) { this.hud.notify(`${what} is £${cost}. You have £${this.trade.state.cash}.`, 2.5); return false }
    return this.tradeDo({ a: 'buy', what, cost })
  }

  // ---------------------------------------------------------------- spending

  private targets(): ActionTarget[] {
    if (!this.isActive()) return []
    const targets: ActionTarget[] = []
    // The Roads: the lock-up's things and the people who are asking.
    // Your moped, on foot; from the saddle only a sale can be made.
    const bike = this.storyOn && !this.down && !this.story.watching && !this.trade.cooking ? this.bikes.target() : null
    if (bike) targets.push({ object: bike.object, point: bike.point, kind: 'mission', descending: false, label: bike.label, use: () => this.bikeOn() })
    if (this.storyOn && this.trade.active && !this.down && !this.story.watching) {
      // At the stove nothing else is in reach: F is the stove's own key until the batch is done.
      if (!this.trade.cooking) for (const target of this.trade.targets()) if (!this.bikes.riding || target.action.a === 'sell') targets.push({ object: target.object, point: target.point, kind: 'mission', descending: false, label: target.label,
        use: () => { if (!target.cook) return this.tradeDo(target.action); const start = this.trade.startCook(); this.hud.notify(start.say, 3); this.invalidate(); return start.ok } })
      if (!this.bikes.riding && !this.trade.cooking) targets.push(...this.serviceTargets())
      return targets
    }
    if (this.dollBuy) {
      const buy = this.dollBuy, full = this.dollCount >= DECOY.carry
      targets.push({ object: buy.root, point: buy.point, kind: 'mission', descending: false,
        label: full ? 'Ink Dolls · full' : `Buy ${DECOY.carry} Ink Dolls · ${DECOY.price}${this.state.points >= DECOY.price ? '' : ` · need ${DECOY.price - this.state.points} more`}`,
        use: () => this.useDollWall(buy) })
    }
    for (const buy of this.wallBuys) {
      const offer = wallOffer(buy.weapon, buy.price, this.weapons.slots)
      targets.push({ object: buy.root, point: buy.point, kind: 'mission', descending: false,
        label: offer.kind === 'full' ? offer.label : this.state.points >= offer.cost ? offer.label : `${offer.label} · need ${offer.cost - this.state.points} more`,
        use: () => this.useWall(buy) })
    }
    const eye = this.camera.perspective.position
    this.barrierTargets(targets, eye)
    for (const gate of this.zones?.gates ?? []) {
      if (gate.state !== 'closed') continue
      const point = this.zones!.nearestPoint(gate, eye), cost = gate.spec.cost
      if (point.distanceTo(eye) > 4) continue
      targets.push({ object: gate.closed, point, kind: 'mission', descending: false,
        label: `Open the gate to ${gate.spec.zone} · ${cost}${this.state.points >= cost ? '' : ` · need ${cost - this.state.points} more`}`,
        use: () => this.useGate(gate) })
    }
    for (const machine of this.perkMachines) {
      const perk = PERKS[machine.kind]
      const blurb = machine.kind === 'secondDraft' && this.paired ? 'Revive your partner twice as fast.' : perk.blurb
      const label = !this.power && !this.soloDraft(machine.kind) ? `${perk.name} · no power` : this.perks.has(machine.kind) ? `${perk.name} · yours`
        : this.perks.size >= PERK_LIMIT ? `${perk.name} · you can hold ${PERK_LIMIT} perks`
        : this.timers.deathMachine ? `${perk.name} · not while you hold the Death Machine`
        : `Drink ${perk.name} · ${perk.cost}${this.state.points >= perk.cost ? '' : ` · need ${perk.cost - this.state.points} more`} · ${blurb}`
      targets.push({ object: machine.root, point: machine.point, kind: 'mission', descending: false, label, use: () => this.buyPerk(machine) })
    }
    const pack = this.pack, held = this.weapons.current
    if (pack && this.packBuilt && this.questStep === 'pour' && pack.state === 'idle') {
      targets.push({ object: pack.root, point: pack.point, kind: 'mission', descending: false, label: 'Pour the three bottles of ink into the Pack-a-Punch', use: () => this.pourInk() })
    } else if (pack && this.packBuilt && pack.state !== 'working') {
      const label = !this.power && pack.state === 'idle' ? 'Pack-a-Punch · no power' : pack.state === 'ready' && pack.held ? `Take the ${pack.held.special === 'rayGun' ? 'Ink Ray X2' : PACKED_NAMES[pack.held.name]}`
        : !held || held.special === 'deathMachine' ? 'Pack-a-Punch · hold a gun to upgrade it'
        : packCost(held) === null ? 'Pack-a-Punch · fully upgraded'
        : `Pack-a-Punch · ${held.packed ? 'upgrade again' : 'upgrade'} your ${this.weapons.label} · ${packCost(held)}${this.state.points >= packCost(held)! ? '' : ` · need ${packCost(held)! - this.state.points} more`}`
      targets.push({ object: pack.root, point: pack.point, kind: 'mission', descending: false, label, use: () => this.usePack(pack) })
    }
    if (this.paired && !this.down) for (const mate of this.mates.values()) {
      if (mate.state?.dn !== 1 || mate.avatar.feet.distanceTo(this.player.body.position) >= COOP.reviveReach) continue
      targets.push({ object: mate.avatar.actor?.root ?? this.scene, point: mate.avatar.feet.clone().setY(mate.avatar.feet.y + 0.6), kind: 'mission', descending: false,
        label: `Hold to revive ${mate.state.name}`, use: () => {
          this.reviving = 0.001; this.revivingId = mate.id; this.player.movementLocked = true; this.cancelInput(); this.syringe.start(); return true } })
    }
    for (const part of this.parts) {
      if (part.point.distanceTo(eye) > 3 || !part.root.visible) continue
      targets.push({ object: part.root, point: part.point, kind: 'mission', descending: false, label: `Pick up the ${PARTS[part.id].label}`, use: () => this.pickPart(part) })
    }
    const power = this.powerSwitch
    if (power && power.state !== 'on') {
      const label = power.state === 'ready' ? 'Turn on the power'
        : this.carried.has('lever') ? 'Put the lever back on the power switch' : 'The power switch has lost its lever'
      targets.push({ object: power.root, point: power.point, kind: 'mission', descending: false, label, use: () => this.usePower(power) })
    }
    if (!this.pvp) {
      for (const seal of this.seals) {
        if (!seal.shown || seal.broken || seal.point.distanceTo(eye) > HELL.seal.reach) continue
        targets.push({ object: seal.root, point: seal.point, kind: 'mission', descending: false, label: `Break the seal (${HELL.seal.cost})`, use: () => this.breakSeal(this.seals.indexOf(seal)) })
      }
      const portal = this.portal
      if (portal?.open && this.curseStep === 'portal' && portal.point.distanceTo(eye) < 3.4)
        targets.push({ object: portal.root, point: portal.point, kind: 'mission', descending: false, label: this.paired ? 'Go down to Hell (everyone goes)' : 'Go down to Hell', use: () => this.usePortal() })
    }
    for (const well of this.wells) {
      if (!well.bottleWaiting || well.point.distanceTo(eye) > 3) continue
      targets.push({ object: well.root, point: well.point, kind: 'mission', descending: false, label: 'Take the bottle of ink', use: () => this.takeBottle(well) })
    }
    for (const trap of this.traps) {
      if (trap.point.distanceTo(eye) > 3) continue
      const gate = this.zones?.gates.find(g => g.spec.id === trap.spec.id)
      const label = !this.power ? 'Ink trap · no power' : gate && gate.state === 'closed' ? 'Ink trap · open the gate first'
        : trap.state === 'active' ? 'Ink trap · running' : trap.state === 'cooling' ? 'Ink trap · recharging'
        : `Ink trap · ${TRAP.cost}${this.state.points >= TRAP.cost ? '' : ` · need ${TRAP.cost - this.state.points} more`}`
      targets.push({ object: trap.root, point: trap.point, kind: 'mission', descending: false, label, use: () => this.useTrap(trap) })
    }
    for (const site of this.sites.values()) {
      if (site.build === 'pack' && this.packBuilt) continue
      const name = BUILDS[site.build].label, have = site.missing().filter(id => this.carried.has(id))
      let label: string
      if (site.complete) {
        if (site.build !== 'shield' || this.shield || !this.shieldOnBench) continue
        label = 'Take the ink shield'
      } else if (have.length) label = `Build the ${name} · add the ${have.map(id => PARTS[id].label).join(', ')}`
      else label = `${name[0].toUpperCase()}${name.slice(1)} · missing the ${site.missing().map(id => PARTS[id].label).join(', ')}`
      targets.push({ object: site.root, point: site.point, kind: 'mission', descending: false, label, use: () => this.useSite(site) })
    }
    for (const skull of this.skulls) {
      if (skull.found || skull.object.position.distanceTo(eye) > 2.6) continue
      targets.push({ object: skull.object, point: skull.object.position.clone().setY(skull.object.position.y + 0.12), kind: 'mission', descending: false, label: '...', use: () => this.touchSkull(skull) })
    }
    const box = this.box
    if (box && box.state !== 'spinning' && box.state !== 'leaving') {
      const label = box.state === 'offering' && box.offer ? box.offer.special ? box.offer.special === 'inkCannon' ? 'Take the Ink Cannon' : 'Take the Ink Ray' : `Take ${box.offer.rarity === 'common' ? '' : `${box.offer.rarity[0].toUpperCase()}${box.offer.rarity.slice(1)} `}${WEAPON_RULES[box.offer.name].label}`
        : this.state.points >= PRICES.box ? `Mystery Box · ${PRICES.box}` : `Mystery Box · ${PRICES.box} · need ${PRICES.box - this.state.points} more`
      targets.push({ object: box.root, point: box.point, kind: 'mission', descending: false, label, use: () => this.useBox(box) })
    }
    return targets
  }

  /** Same reach and line-of-sight rule as the mission's panels. */
  private canReach(point: THREE.Vector3, object: THREE.Object3D) {
    const eye = this.camera.perspective.position
    return eye.distanceTo(point) <= 2.65 && this.player.world.visible(eye, point, object)
  }

  private spend(cost: number) {
    if (this.state.points < cost) { this.hud.notify('Not enough points.', 1.6, true); return false }
    this.state.points -= cost
    this.stats.spent += cost
    this.zombieHud.spend(cost)
    return true
  }

  /** A new game: the power is off, the parts are scattered again, nothing is built. */
  private resetBuildables() {
    this.setPower(false, false)
    this.powerSwitch?.reset()
    for (const site of this.sites.values()) site.reset()
    for (const trap of this.traps) trap.reset()
    this.questStep = 'power'; this.bottles = 0; this.editor = null; this.editorTimer = -1
    this.resetCurse()
    this.tipped.clear(); this.tipTimer = 4
    this.gasExposure = 0; this.gasDamage = 0; document.body.style.removeProperty('--dead-ink-gas')
    for (const well of this.wells) well.reset()
    this.soulStreams?.clear()
    this.packBuilt = false
    if (this.pack) { this.pack.root.visible = false; this.removeSolid(this.pack.root) }
    this.shield = null; this.shieldOnBench = false; this.shieldBackRound = 0
    this.carried.clear()
    for (const part of this.parts) part.dispose()
    this.parts = []
    const graph = this.graph
    // Two parts never share a spot, and none lies in a perk machine, the Pack-a-Punch, a box spot or a wall gun.
    const taken: THREE.Vector3[] = [...this.perkMachines.map(machine => machine.root.position), ...(this.pack ? [this.pack.root.position] : []),
      ...this.boxSpots.map(spot => spot.stand), ...this.wallBuys.map(buy => buy.spot.stand)]
    if (graph) for (const id of Object.keys(PARTS) as PartId[]) {
      const clear = PARTS[id].places.filter(([px, , pz]) => !taken.some(t => Math.hypot(t.x - px, t.z - pz) < 3))
      const places = clear.length ? clear : PARTS[id].places
      const [x, y, z] = places[Math.floor(this.random() * places.length) % places.length]
      // On the real floor at its place (a tower deck's middle, not the grid spot at its edge); the
      // zombies' grid is the fallback.
      const floor = this.player.world.floor(new THREE.Vector3(x, y + 1, z), 0.5, 2.5, 0.25)
      const node = Number.isFinite(floor) && Math.abs(floor - y) < 1.5 ? -1 : graph.nearest(new THREE.Vector3(x, y, z), 4)
      if (node < 0 && !(Number.isFinite(floor) && Math.abs(floor - y) < 1.5)) { console.warn(`Dead Ink: nowhere to put the ${PARTS[id].label}`); continue }
      const part = new PartPickup(id, node >= 0 ? graph.point(node) : new THREE.Vector3(x, floor, z))
      this.parts.push(part)
      taken.push(part.root.position)
      this.scene.add(part.root)
    }
    this.zombieHud.parts([])
    this.zombieHud.shield(null)
  }

  /** The power across the compound: perk machines light up (stuttering on), the Pack-a-Punch runs. */
  setPower(on: boolean, flicker = true) {
    this.power = on
    for (const machine of this.perkMachines) machine.setPowered(on || this.soloDraft(machine.kind), flicker)
  }

  /** Second Draft needs no power when you play alone (Call of Duty's solo Quick Revive). */
  private soloDraft(kind: PerkKind) { return kind === 'secondDraft' && !this.paired }

  private pickPart(part: PartPickup) {
    if (!this.isActive() || part.point.distanceTo(this.camera.perspective.position) > 3) return false
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'part', id: part.id }); return true }
    return this.takePart(part, null)
  }

  /** A part into the team's hands (the host decides; `by` is the guest who picked it up, null the host). */
  private takePart(part: PartPickup, by: number | null) {
    this.carried.add(part.id)
    this.parts.splice(this.parts.indexOf(part), 1)
    part.dispose()
    this.partGained(part.id, by !== null ? `${this.mateName(by)} found the ${PARTS[part.id].label}.` : `You found the ${PARTS[part.id].label}.`)
    this.emit({ kind: 'pickup', position: this.player.body.position.clone(), radius: 3 })
    this.zombieHud.parts([...this.carried].map(id => PARTS[id].label))
    this.invalidate()
    return true
  }

  private usePower(power: PowerSwitch) {
    if (!this.isActive() || !this.canReach(power.point, power.root)) return false
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'power' }); return true }
    return this.workPower(power)
  }

  /** Fit the lever, or pull it: the power comes on for everyone. */
  private workPower(power: PowerSwitch) {
    if (power.state === 'broken') {
      if (!this.carried.has('lever')) { this.hud.notify('The lever is missing. It must be somewhere about the compound.', 3, true); return false }
      this.carried.delete('lever')
      power.repair()
      this.emit({ kind: 'pack-work', position: power.point.clone(), radius: 12 })
      this.zombieHud.parts([...this.carried].map(id => PARTS[id].label))
      this.hud.notify('The lever is back on. Pull it.', 2.5)
      return true
    }
    if (!power.turnOn()) return false
    this.setPower(true)
    this.shout('Power on', 3, 'powerup')
    this.emit({ kind: 'boss-slam', position: power.point.clone(), radius: 200 })
    this.invalidate()
    return true
  }

  /** At a build site: put in every part you carry for it; the last one finishes the build. */
  private useSite(site: BuildSite) {
    if (!this.isActive() || !this.canReach(site.point, site.root)) return false
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'site', build: site.build }); return true }
    return this.buildAt(site, null)
  }

  /** Fit the team's parts at a site, or take the finished shield (`by`: the guest at the site, null the host). */
  private buildAt(site: BuildSite, by: number | null) {
    if (site.complete) {
      if (by !== null) {
        if (site.build !== 'shield' || !this.shieldOnBench) return false
        this.shieldOnBench = false
        this.coop.send({ t: 'shield' }, { to: by })
        return true
      }
      if (site.build !== 'shield' || this.shield || !this.shieldOnBench) return false
      this.shield = { health: SHIELD.health }
      this.shieldOnBench = false
      this.hud.notify('The shield is on your back: it takes hits from behind.', 3)
      this.emit({ kind: 'pickup', position: this.player.body.position.clone(), radius: 3 })
      this.zombieHud.shield(1)
      return true
    }
    let added = 0
    for (const id of [...this.carried]) if (PARTS[id].build === site.build && site.place(id)) { this.carried.delete(id); added++ }
    if (!added) { this.hud.notify(`Still missing the ${site.missing().map(id => PARTS[id].label).join(', ')}.`, 2.5, true); return false }
    this.emit({ kind: 'pack-work', position: site.point.clone(), radius: 14 })
    this.zombieHud.parts([...this.carried].map(id => PARTS[id].label))
    if (site.complete) this.completeBuild(site.build)
    this.invalidate()
    return true
  }

  /** A build finished (also the checks' way to skip the hunt). */
  completeBuild(build: BuildId) {
    const site = this.sites.get(build)
    if (site) for (const id of BUILDS[build].parts) site.place(id)
    if (build === 'pack' && this.pack && !this.packBuilt) {
      this.packBuilt = true
      site?.hideParts()
      this.pack.root.visible = true
      this.makeSolid(this.pack.root, [2.05, 1.1, 1.1], [0, 0.55, 0])
      this.shockwaves.emit(this.pack.root.position.clone(), 3)
      this.shout('Pack-a-Punch built', 3, 'powerup')
      this.emit({ kind: 'pack-ready', position: this.pack.point.clone(), radius: 40 })
    }
    if (build === 'shield') {
      this.shieldOnBench = !this.shield
      this.zombieHud.announce('Ink shield built', 3, 'powerup')
      this.emit({ kind: 'pack-ready', position: (site?.point ?? this.player.body.position).clone(), radius: 20 })
    }
    if (build === 'power' && this.powerSwitch) { this.powerSwitch.repair(); this.powerSwitch.turnOn(); this.setPower(true) }
  }

  private useTrap(trap: InkTrap) {
    if (!this.isActive() || !this.canReach(trap.point, trap.root)) return false
    if (!this.power) { this.hud.notify('No power. Find the power switch.', 2.5, true); return false }
    const gate = this.zones?.gates.find(g => g.spec.id === trap.spec.id)
    if (gate && gate.state === 'closed') return false
    if (trap.state !== 'idle' || !this.spend(TRAP.cost)) return false
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'trap', index: this.traps.indexOf(trap) }); return true }
    trap.start()
    this.emit({ kind: 'pack-work', position: trap.point.clone(), radius: 20 })
    this.invalidate()
    return true
  }

  /**
   * Running traps: zombies in the jets die (no points; the Brute takes a steady beating), the player in
   * them gets hurt, and the ink hisses.
   */
  private updateTraps(dt: number) {
    const director = this.director
    this.trapTick -= dt
    const tick = this.trapTick <= 0
    if (tick) this.trapTick = 0.25
    for (const trap of this.traps) {
      trap.update(dt, this.power)
      if (trap.state !== 'active' || !director) continue
      if (!this.isGuest) for (const zombie of director.zombies) {
        if (zombie.state !== 'chase' || !trap.inside(zombie.position)) continue
        const chest = zombie.position.clone().setY(zombie.position.y + 1.1 * (zombie.boss ? BOSS.scale : 1))
        const damage = zombie.boss ? TRAP.bruteDps * dt : zombie.health + 1
        for (const hit of director.blast(chest, 0.3, damage)) {
          if (hit.lethal) { this.state.kills++; this.killed(hit.zombie.position, hit.zombie) }
        }
      }
      if (tick) {
        if (trap.inside(this.player.body.position)) this.damage(Math.round(TRAP.playerDps * 0.25), 'gas')
        if (Math.random() < 0.5) this.emit({ kind: 'ink-burst', position: trap.centre.clone().setY(trap.centre.y + 0.6), radius: 30 })
      }
    }
  }

  /** The quest moves on by itself as its conditions come true; the inkwells take in their souls. */
  private updateQuest(dt: number) {
    if (this.isGuest) {
      // The host counts the souls; here they are only seen and heard.
      for (const well of this.soulStreams?.update(dt, this.camera.perspective) ?? []) this.emit({ kind: 'soul-in', position: well.point.clone(), radius: 25 })
      for (const well of this.wells) well.update(dt)
      const souls = this.wells.reduce((sum, well) => sum + Math.min(QUEST.souls, well.souls), 0)
      this.zombieHud.quest(this.questLine(souls))
      return
    }
    if (this.questStep === 'power' && this.power) this.questStep = 'pack'
    if (this.questStep === 'pack' && this.packBuilt) {
      this.questStep = 'wells'
      for (const well of this.wells) well.wake()
      this.shout('The inkwells are thirsty', 3.5)
      this.hud.notify('Kill zombies near the inkwells to fill them.', 4)
    }
    for (const well of this.soulStreams?.update(dt, this.camera.perspective) ?? []) {
      this.emit({ kind: 'soul-in', position: well.point.clone(), radius: 25 })
      if (well.addSoul() && well.full) {
        this.emit({ kind: 'pack-ready', position: well.point.clone(), radius: 40 })
        this.hud.notify('An inkwell is full. Take its bottle.', 3)
      }
    }
    for (const well of this.wells) well.update(dt)
    if (this.questStep === 'wells' && this.bottles >= this.wells.length && this.wells.length) {
      this.questStep = 'pour'
      this.hud.notify('Three bottles of ink. The Pack-a-Punch is waiting.', 4)
    }
    if (this.editorTimer > 0 && (this.editorTimer -= dt) <= 0) this.spawnEditor()
    const souls = this.wells.reduce((sum, well) => sum + Math.min(QUEST.souls, well.souls), 0)
    this.zombieHud.quest(this.questLine(souls))
  }

  /** The quest line, spelling out the power step: find the lever, fit it, pull it. */
  private questLine(souls: number, mainOnly = false) {
    // No quest in a fight between players.
    if (this.pvp) return null
    // Once the way down is open, the second quest has the line (the guide lists the two apart, and asks for the first alone).
    if (mainOnly) return this.questStep === 'power' && this.powerSwitch ? this.powerSwitch.state === 'ready' ? 'Pull the power switch' : this.carried.has('lever') ? 'Fit the lever on the power switch' : 'Find the power lever (it glints)' : questHint(this.questStep, { souls, bottles: this.bottles })
    if (this.curseStep === 'portal') return 'A way down has opened in the city'
    if (this.curseStep === 'descent') return 'Going down'
    if (this.curseStep === 'devil') return this.devil || this.liveBoss() ? 'Kill the Devil' : 'Something is coming'
    if (this.curseStep === 'lifted') return null
    if (this.questStep === 'power' && this.powerSwitch) {
      if (this.powerSwitch.state === 'ready') return 'Pull the power switch'
      return this.carried.has('lever') ? 'Fit the lever on the power switch' : 'Find the power lever (it glints)'
    }
    return questHint(this.questStep, { souls, bottles: this.bottles })
  }

  private takeBottle(well: Inkwell) {
    if (!this.isActive() || well.point.distanceTo(this.camera.perspective.position) > 3) return false
    if (this.isGuest) { if (well.bottleWaiting) this.coop.send({ t: 'use', what: 'bottle', index: this.wells.indexOf(well) }); return well.bottleWaiting }
    if (!well.takeBottle()) return false
    this.bottles++
    this.emit({ kind: 'pickup', position: this.player.body.position.clone(), radius: 3 })
    this.hud.notify(`A bottle of ink (${this.bottles} of ${this.wells.length}).`, 2.5)
    return true
  }

  private pourInk(partner = false) {
    const pack = this.pack
    if (!pack || this.questStep !== 'pour') return false
    if (!partner && (!this.isActive() || !this.canReach(pack.point, pack.root))) return false
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'pour' }); return true }
    this.questStep = 'editor'
    this.bottles = 0
    this.editorTimer = QUEST.editorDelay
    this.shockwaves.emit(pack.root.position.clone(), 6)
    this.emit({ kind: 'boss-slam', position: pack.point.clone(), radius: 200 })
    this.shout('The press is running', 3)
    return true
  }

  /** The Editor climbs out near the Pack-a-Punch: the Brute's body, three times its health. */
  private spawnEditor() {
    const director = this.director, graph = this.graph, pack = this.pack
    if (!director || !graph || !pack) return
    graph.flow([this.player.body.position])
    const node = graph.nearest(pack.spot.stand, 4)
    const spot = node >= 0 ? graph.point(node).addScaledVector(pack.spot.normal, 3) : null
    const floorSpot = spot && director.navigation.floor(spot) ? spot : pickSpawn(graph, this.player.world, { near: 10, far: 30, eyes: [] }, this.random)
    const feet = this.player.body.position
    const health = Math.round(BOSS.health(this.rounds.round, 1 + this.matesHere().length) * QUEST.editorHealth * DIFFICULTY[this.difficulty].health)
    const editor = floorSpot && director.spawn(floorSpot, health, 'run', Math.atan2(feet.x - floorSpot.x, feet.z - floorSpot.z), true, true)
    if (!editor) { this.editorTimer = 1; return }
    this.editor = editor
    // The Brute's moves; the name on its health bar (for the guests too).
    if (editor.brute) editor.brute.editor = true
    this.riseMarks.emit(editor.position); this.riseMarks.emit(editor.position.clone().add(new THREE.Vector3(-0.7, 0, 0.5)))
    this.shout('The Editor', 3.5)
    this.emit({ kind: 'boss-roar', position: editor.position.clone().setY(editor.position.y + 3), radius: 250 })
  }

  /** The Editor is dead: the last edition is printed. Every perk, points, a Max Ammo and the song. */
  private finishQuest(position: THREE.Vector3) {
    this.editor = null
    this.questStep = 'done'
    this.award(2500)
    for (const kind of Object.keys(PERKS) as PerkKind[]) if (!this.perks.has(kind)) this.grantPerk(kind)
    const at = position.clone(), floor = this.player.world.floor(at.clone().setY(at.y + 2.2), 0.1, 3)
    if (Number.isFinite(floor)) at.y = floor
    this.dropPowerup('maxAmmo', at)
    if (!this.hud.reducedMotion) this.zombieHud.flash()
    this.shout('The Last Edition is printed', 6, 'powerup')
    this.hud.notify('You finished Dead Ink\'s story. Every perk is yours, and so is The Last Word.', 7)
    this.giveLastWord()
    this.sting('song')
    this.toastUnlocks(recordQuestComplete())
  }

  /**
   * The quest's reward, The Last Word: a machine gun whose every round kills what it hits and goes on through
   * the four behind, in a skin no other gun has. It takes the place of the gun in hand.
   */
  private giveLastWord() {
    if (this.pvp || this.weapons.slots.some(slot => slot?.wonder)) return
    const item = freshWeapon(`last-word-${Math.floor(this.state.elapsed * 1000)}`, 'lmg')
    this.weapons.give({ ...item, wonder: 'lastWord', reserve: 900 })
    this.zombieHud.announce('The Last Word', 4, 'powerup')
  }

  // ---------------------------------------------------------------- the guide: what next, and where

  /** A tip, said once a game and no more than three times ever: the things new players did not find by themselves. */
  private tip(id: string, text: string, seconds = 7) {
    if (this.tipped.has(id)) return
    this.tipped.add(id)
    let told = 0
    try { told = Number(localStorage.getItem(`dead-ink-tip-${id}`)) || 0; localStorage.setItem(`dead-ink-tip-${id}`, String(told + 1)) } catch { /* said anyway */ }
    if (told < 3) this.hud.notify(text, seconds)
  }

  /** What the guide shows now: the main quest's next place, the second quest's, and the nearest gate still shut. */
  private guideItems(): GuideItem[] {
    const items: GuideItem[] = [], feet = this.player.body.position
    if (this.storyOn) {
      const job = this.story.guide(feet.y), story = job ? [{ id: this.story.roaming ? 'job' : 'main', tone: 'red' as const, ...job }] : []
      const side = this.jobGuide(), work = side ? [{ id: 'main', tone: 'red' as const, ...side }] : []
      return this.story.roaming ? [...work, ...this.trade.guide(feet), ...(side ? [] : story)] : story
    }
    const nearest = <T,>(list: readonly T[], at: (item: T) => THREE.Vector3) => list.reduce<T | null>((best, item) => !best || at(item).distanceTo(feet) < at(best).distanceTo(feet) ? item : best, null)
    // The main quest.
    let main: { point: THREE.Vector3 | null; label: string } | null = null
    const power = this.powerSwitch, pack = this.pack, site = this.sites.get('pack')
    if (this.questStep === 'power' && power) {
      const lever = this.parts.find(part => part.id === 'lever')
      main = power.state === 'ready' || this.carried.has('lever') ? { point: power.point, label: 'Power switch' } : lever ? { point: lever.point, label: 'Power lever' } : null
    } else if (this.questStep === 'pack') {
      const wanted = site?.missing().filter(id => !this.carried.has(id)) ?? []
      const part = nearest(this.parts.filter(p => wanted.includes(p.id)), p => p.point)
      main = part ? { point: part.point, label: PARTS[part.id].label } : site ? { point: site.root.position.clone().setY(site.root.position.y + 1), label: 'Build it here' } : null
    } else if (this.questStep === 'wells') {
      const bottle = nearest(this.wells.filter(well => well.bottleWaiting), well => well.point)
      const thirsty = nearest(this.wells.filter(well => well.awake && !well.full), well => well.point)
      main = bottle ? { point: bottle.point, label: 'Take the bottle' } : thirsty ? { point: thirsty.point, label: 'Kill zombies here' } : null
    } else if (this.questStep === 'pour' && pack) main = { point: pack.point, label: 'Pour the ink' }
    else if (this.questStep === 'editor') { const boss = this.liveBoss(); main = boss ? { point: boss.position.clone().setY(boss.position.y + 3), label: 'The Editor' } : null }
    if (main && this.curseStep !== 'devil' && this.curseStep !== 'descent') items.push({ id: 'main', tone: 'ink', text: `Quest: ${this.questLine(this.wells.reduce((sum, well) => sum + Math.min(QUEST.souls, well.souls), 0), true) ?? main.label}`, ...main })
    // The second quest.
    if (this.curseStep === 'seals') {
      const seal = nearest(this.seals.filter(s => s.shown && !s.broken), s => s.point), left = this.seals.filter(s => !s.broken).length
      if (seal) items.push({ id: 'curse', tone: 'red', text: `The Curse: break the seals (${this.seals.length - left}/${this.seals.length}) · ${HELL.seal.cost} each`, point: seal.point, label: 'Seal' })
    } else if (this.curseStep === 'portal' && this.portal) items.push({ id: 'curse', tone: 'red', text: 'The Curse: step into the portal, by the fountain in the city', point: this.portal.point, label: 'Portal' })
    else if (this.curseStep === 'devil') { const devil = this.liveBoss(); items.push({ id: 'curse', tone: 'red', text: 'The Curse: kill the Devil', point: devil ? devil.position.clone().setY(devil.position.y + 3.4) : null, label: 'The Devil' }) }
    // More of the map: the nearest gate still shut, green once you can pay for it.
    if (this.zones && !this.inHellNow) {
      // Of the gates you can walk up to, the cheapest; of those, the nearest.
      const shut = this.zones.gates.filter(gate => gate.state === 'closed'), within = shut.filter(gate => this.gateReach.has(gate.spec.id))
      const pool = within.length ? within : shut, least = Math.min(...pool.map(gate => gate.spec.cost))
      const gate = nearest(pool.filter(g => g.spec.cost === least), g => this.zones!.nearestPoint(g, feet))
      if (gate) {
        const can = this.state.points >= gate.spec.cost
        items.push({ id: 'gate', tone: can ? 'green' : 'dim', text: can ? `Open ${gate.spec.zone}: ${gate.spec.cost} points, press F at the gate` : `More map: ${gate.spec.zone} gate, ${gate.spec.cost} points`,
          point: this.zones.nearestPoint(gate, feet).setY(feet.y + 1.5), label: `${gate.spec.zone} · ${gate.spec.cost}` })
      }
    }
    return items
  }

  private updateGuide(dt: number) {
    const show = !this.pvp && this.ready && this.player.playing && this.state.phase === 'active' && !this.epilogue.active
    const items = show ? this.guideItems() : []
    this.guide.update(this.camera.perspective, items, show)
    const led = show && this.guide.on && items.some(item => item.id === 'main')
    if ((document.body.dataset.deadInkGuide === 'true') !== led) document.body.dataset.deadInkGuide = String(led)
    if (!show || (this.tipTimer -= dt) > 0) return
    this.tipTimer = 1
    if (this.storyOn) {
      if (this.story.roaming) this.tip('roads', 'This is your place, and the start of the get back. Plant, sell, build the house up: the Get Back panel says what the next chapter needs. This is your lock-up. Plant a pot, water it, cut it down when it is ready, pack it at the bench, fill your pockets from the stash, then find whoever is asking round the estate. The board on the wall sells pots and better strains.', 14)
      if (this.story.fighting || this.trade.state.raid > 0) this.tip('blade', 'Click to cut, and keep clicking to chain cuts. Hold the click for a lunging thrust. Hold right mouse to guard: raise it just as a blow comes in to parry it, then press F to finish them.', 13)
      return
    }
    // Which shut gates can be walked up to from here: a step either side of each, over the zombies' own ground.
    if (this.graph && this.zones) {
      const graph = this.graph
      graph.flow([this.player.body.position])
      this.gateReach.clear()
      for (const gate of this.zones.gates) {
        if (gate.state !== 'closed') continue
        const [x, z] = gate.spec.centre, nx = Math.sin(gate.spec.angle), nz = Math.cos(gate.spec.angle)
        if ([-2.2, 2.2].some(step => { const spot = graph.nearest(new THREE.Vector3(x + nx * step, this.player.body.position.y, z + nz * step), 2); return spot >= 0 && Number.isFinite(graph.distance(spot)) })) this.gateReach.add(gate.spec.id)
      }
    }
    // The things new players did not find by themselves, said when they matter.
    if (this.rounds.round <= 1) this.tip('start', 'Kill zombies for points. Spend them on the guns drawn on the walls and on gates. The markers show where to go (J hides them).', 9)
    const shut = this.zones?.gates.filter(gate => gate.state === 'closed') ?? []
    if (this.zones && shut.length === this.zones.gates.length && shut.some(gate => this.state.points >= gate.spec.cost)) this.tip('gate', 'You can afford a gate. Follow the green marker and press F at it to open more of the map.', 8)
    if (this.rounds.round >= 3 && this.weapons.slots.filter(Boolean).length < 2) this.tip('wall', 'A second gun helps: walk up to a gun drawn on a wall and press F to buy it.', 7)
    if (this.rounds.round >= 2 && !this.power) this.tip('power', 'Find the power lever (the black marker), fit it on the switch and turn the power on: perks, traps and the quest need it.', 8)
  }

  // ---------------------------------------------------------------- Get Back: the campaign (story/)

  /**
   * ThaStreetsOfLondon is played in Dead End and Canal Side only: the engine's compound west of them (its buildings,
   * dressing and annex, Hell, and Dead Ink's wall guns, perks, box, traps and fences) cannot be reached past the shut
   * gate, but was still drawn every frame (well over half the ink on screen). Put it on a layer the camera never
   * draws. It keeps its collision; only the drawing goes.
   */
  private leftoversHidden = false
  private hideEngineLeftovers() {
    if (this.leftoversHidden) return
    this.leftoversHidden = true
    const engine = /^(Rail supply compound|Hostage rescue|Hell|Dead Ink zone fence|Dead Ink barriers|Dead Ink dressing|Wall buy|Mystery box|Perk machine|Pack-a-Punch|Easter egg skull|Power switch|Build site|Inkwell|Ink trap|Buildable part|Southwest Stores gate|Warehouse Yard gate|Rail Yard gate|East Annex gate|Rail Entrance gate)/
    for (const child of this.scene.children) if (engine.test(child.name)) child.traverse(node => node.layers.set(UNDRAWN_LAYER))
  }

  /** A game starts (or the mode changes): into the story, blade out; or out of it, blade away. */
  private storyBegin() {
    this.bladePress = -1; this.bladeWant = false; this.bladeLast = -1; this.bladeSince = 99; this.bladeWait = 0; this.bladeLand = null; this.guardFor = -1
    this.calloutWait = 0; this.storyWatched = false
    if (!this.storyOn) {
      if (this.story.active || this.weapons.bladeOut) { this.story.end(); this.weapons.setBlade(false) }
      delete document.body.dataset.deadInkStory
      return
    }
    this.hideEngineLeftovers()
    this.director?.clear()
    this.zombieHud.quest(null)
    if (this.tipped.size) this.hud.notify('', 0)
    this.weapons.restore({ slots: [null, null], selected: 0, pickups: [], nextId: this.weapons.snapshot().nextId })
    this.weapons.setBlade(true)
    this.grenadeCount = 0
    this.story.begin()
    const { at, look } = this.story.startPlace(this.coop.id)
    this.setDown(at, look)
    this.updateGuide(0)
  }

  private setGuard(on: boolean) {
    if (on && (!this.storyOn || !this.isActive() || this.down || this.story.watching)) return
    if (on === this.guardFor >= 0) return
    this.guardFor = on ? 0 : -1
    this.weapons.bladeGuard(on)
    if (on) this.bladeWant = false
  }

  /** Every frame of a story game: the story's own clock, then the blade. */
  private storyFrame(dt: number) {
    const story = this.story
    if (!this.storyOn || !story.active) { if (document.body.dataset.deadInkStory) delete document.body.dataset.deadInkStory; return }
    story.update(dt)
    if (!story.watching) { this.placeFrame(dt); this.jobFrame(dt) }
    // The estate's people are about whenever the game is on; they clear off from anybody with a blade out for someone.
    if (story.active !== this.people.active) { if (story.active) this.people.begin(); else this.people.end() }
    this.people.update(dt, this.director?.zombies.filter(zombie => zombie.goon && zombie.state === 'chase').map(zombie => zombie.position) ?? [], story.watching)
    // The mopeds: there whenever the game is on. Nobody rides through a cutscene, or while they are down.
    if (story.active !== this.bikes.active) { if (story.active) this.bikes.begin(); else { this.bikes.end(); this.player.mount = null } }
    if (this.bikes.riding && (story.watching || story.phase === 'done' || this.down || !this.isActive())) this.bikeOff(false)
    this.bikes.update(dt, this.paired ? this.matesHere().map(mate => ({ id: mate.id, bk: mate.state.bk })) : [], ...this.armColours, !this.thirdPerson.outside)
    this.bikeRam(dt)
    this.weather.update(dt, this.camera.perspective, story.active)
    // The trade is the world the story happens in: on whenever the game is, on every screen. While a chapter is
    // being played nobody new comes to buy and the police stay away.
    if (story.active !== this.trade.active) {
      this.officers.clear()
      if (story.active) this.trade.begin()
      else this.trade.end()
    }
    if (this.trade.active && story.onJob && !this.isGuest) this.trade.state.next = Math.max(this.trade.state.next, 3)
    if (this.trade.active && (this.statusWait -= dt) <= 0) {
      this.statusWait = 1
      const progress = storyProgress(), money = this.trade.state
      streetsStatus = `£${money.cash} · ${HOUSE[money.house]?.name ?? HOUSE[0].name} · ${progress.done ? 'The get back is done' : `Next: ${progress.chapter.title}`}`
    }
    if (this.trade.active) {
      const events = this.trade.update(dt, this.player.useHeld, this.player.body.position)
      // A batch came off the stove on this screen: the host is told how good it was.
      if (this.trade.cooked !== null) { const q = this.trade.cooked; this.trade.cooked = null; this.tradeDo({ a: 'cook', q }) }
      if (events?.runner) this.hud.notify(`Your runner brought in £${events.runner}.`, 2.5)
      this.policeFrame(dt, !!events?.police && story.roaming)
      if (events?.ready) this.hud.notify(events.ready > 1 ? `${events.ready} pots are ready.` : 'A pot is ready.', 3)
      if (events?.came.length) this.hud.notify('Someone is asking.', 2.5)
      // A visit: while any of them stand, nobody comes to buy; seen off, it pays.
      const state = this.trade.state
      if (!this.isGuest && state.raid > 0) {
        const left = this.director?.aliveCount ?? 0
        if (left === 0) {
          const reward = raidReward(state.sales)
          state.raid = 0; state.cash += reward
          this.trade.keep()
          this.shout(`Seen off. £${reward} out of their pockets.`, 3.5)
        } else state.raid = left
      }
    }
    const watching = story.watching || story.phase === 'done'
    const mode = watching ? 'watching' : 'playing'
    if (document.body.dataset.deadInkStory !== mode) document.body.dataset.deadInkStory = mode
    this.player.movementLocked = watching
    if (watching) {
      this.storyWatched = true
      this.bladePress = -1; this.bladeWant = false; this.bladeLand = null; this.setGuard(false); story.setPrompt(null)
      if (this.down === 1) this.getUp()
      return
    }
    if (this.storyWatched) {
      // The cutscene let go of the camera: back behind your own eyes, looking where the story goes next.
      this.storyWatched = false
      const { look } = story.startPlace(this.coop.id)
      this.setDown(this.player.body.position.clone(), look)
    }
    this.calloutWait -= dt
    // What is in the hand: bare fists, or the equipped blade, held the way its length asks for.
    const knife = equippedCosmetics().knife
    const arm: ArmKind = this.fistsOut ? 'fists' : armOf(knife)
    if (arm !== this.arm || this.weapons.stance !== arm) {
      this.arm = arm; this.weapons.setStance(arm)
      this.bladeLast = -1; this.bladeWant = false; this.bladePress = -1
    }
    story.setArm(arm === 'fists' ? 'Fists' : knife.charAt(0).toUpperCase() + knife.slice(1), arm === 'fists' ? '2 · blade' : '1 · fists')
    if (this.isActive() && !this.down && !this.bikes.riding) this.bladeFrame(dt)
    else { story.setPrompt(null); this.bladeWant = false; this.bladePress = -1 }
  }

  /**
   * The police (The Roads). On the host: when the heat is high they set out for where the last sale was, run
   * at whoever is nearest, and give up when nobody has been near them for a while. Everywhere: drawn.
   */
  private policeFrame(dt: number, due: boolean) {
    const state = this.trade.state
    if (this.isGuest) this.officers.follow(state.police > 0 ? state.cops : undefined)
    else {
      if (due) {
        const [x, z] = TRADE_SPOTS[state.lastSpot] ?? TRADE_SPOTS[0]
        if (this.officers.send(2 + (nameLevel(state.sales) >= 4 ? 1 : 0), new THREE.Vector3(DEAD_END.x + x, 0, DEAD_END.z + z))) {
          state.police = this.officers.cops.length
          this.shout('Police', 3.5)
          this.hud.notify('Stash what is on you, or lose them. They cannot catch a moped.', 5)
          this.sting('roundStart')
        } else state.heat = 0
      }
      if (state.police > 0) {
        const suspects = [...(this.down || !this.isActive() ? [] : [{ id: this.coop.id, feet: this.player.body.position, fast: this.bikes.riding && Math.abs(this.bikes.state.speed) > 3 }]),
          ...this.matesHere().filter(mate => mate.state.dn === 0).map(mate => ({ id: mate.id, feet: mate.avatar.feet, fast: mate.state.bk?.[6] === 1 }))]
        const { caught, gaveUp } = this.officers.chase(dt, suspects)
        if (caught !== null) {
          const lost = nick(state, caught)
          const text = lost.bags ? `Nicked. ${lost.bags} bag${lost.bags > 1 ? 's' : ''} gone, and £${lost.fine} with ${lost.bags > 1 ? 'them' : 'it'}.` : 'Nothing on you. They let you walk.'
          this.officers.clear()
          this.trade.keep()
          if (caught === this.coop.id) { this.hud.notify(text, 4); if (lost.bags) this.sentHome() }
          else this.coop.send({ t: 'note', x: text, home: lost.bags ? 1 : undefined }, { to: caught })
        } else if (gaveUp) { lostThem(state); this.officers.clear(); this.shout('You lost them', 3) }
        state.cops = this.officers.out ? this.officers.wire() : undefined
      } else if (state.cops) state.cops = undefined
    }
    this.officers.draw(dt, this.story.watching)
  }
  /**
   * Dropped (alone, or everyone in co-op): you wake at your place, on your feet, without what was on you and some
   * of the crew's cash. A chapter in the middle of its fight waits to be picked up again.
   */
  private wakeAtHome() {
    if (this.down) this.getUp()
    this.state.health = this.maxHealth()
    this.reviveGrace = 3
    this.lowHealth.clear(); this.playerHits.clear()
    this.bikeOff(false)
    this.setGuard(false)
    if (!this.isGuest) this.story.fail()
    this.dropJob('The job is off.')
    this.tradeDo({ a: 'hospital' })
    this.sentHome()
    this.shout('You woke up at your place', 3)
  }

  /** A robber reached a player: he takes a few bags if they have any, and now he only wants to get away with them. */
  private robbed(zombie: Zombie, player: number) {
    zombie.robbed = true
    const took = snatch(this.trade.state, player)
    const text = took.bags ? `He took ${took.bags} bag${took.bags > 1 ? 's' : ''} off you. Get them back: drop him.` : 'Nothing on you to take.'
    if (took.bags) zombie.robbedLoad = took
    if (player === this.coop.id) this.hud.notify(text, 3.5)
    else this.coop.send({ t: 'note', x: text }, { to: player })
  }

  /** On the host: a sale that turns out not to be one. Some of the people who ask pull a blade instead (trade-rules.ts `robChance`). */
  private sellOrRob(player: number, action: TradeAction) {
    if (action.a !== 'sell' || !this.director || !this.story.roaming) return null
    const state = this.trade.state, customer = state.customers.find(c => c.spot === action.i), mine = state.carry[player]
    if (!customer || !mine || mine.bags < customer.want || Math.random() >= robChance(customer.want, customer.spot, state.sales)) return null
    const person = this.trade.people.get(customer.spot), at = person?.at.clone()
    if (!at) return null
    const feet = player === this.coop.id ? this.player.body.position : this.mates.get(player)?.avatar.feet ?? at
    state.customers = state.customers.filter(c => c !== customer)
    state.next = Math.max(state.next, 12)
    this.trade.forget(customer.spot)
    const zombie = this.director.spawnGoon(at, 'younger', Math.round(150 * DIFFICULTY[this.difficulty].health), Math.atan2(feet.x - at.x, feet.z - at.z))
    if (!zombie) return null
    zombie.robber = true
    this.sting('roundStart')
    return { ok: false, say: 'He is not buying. He has a blade out.' }
  }

  /** Caught with it on you: back at the lock-up, on your feet. */
  private sentHome() {
    this.bikeOff(false)
    const { at, look } = this.story.startPlace(this.coop.id)
    this.setDown(at, look)
  }

  /**
   * Into somebody at speed. One of the other side in front of the wheel takes it as a blow (harder the faster you
   * are going) and reels; the moped loses nearly half its speed. Not a way to hurt anyone who is not out for you:
   * the estate's people and the police are not there to be hit.
   */
  private bikeRam(dt: number) {
    this.ramWait -= dt
    const bikes = this.bikes, director = this.director
    if (!bikes.riding || this.ramWait > 0 || bikes.state.speed < 6 || !director || !director.aliveCount) return
    const body = this.player.body, forward = new THREE.Vector3(Math.sin(bikes.state.course), 0, Math.cos(bikes.state.course))
    const inFront = director.zombies.some(zombie => {
      if (!zombie.goon || zombie.state !== 'chase') return false
      const dx = zombie.position.x - body.position.x, dz = zombie.position.z - body.position.z, far = Math.hypot(dx, dz)
      return far < 1.9 && Math.abs(zombie.position.y - body.position.y) < 1.2 && (dx * forward.x + dz * forward.z) / Math.max(0.01, far) > 0.82
    })
    if (!inFront) return
    this.ramWait = 0.7
    const origin = body.position.clone().setY(body.position.y + 1), damage = Math.round(Math.min(260, bikes.state.speed * 16))
    bikes.state.speed *= 0.55
    if (this.isGuest) this.coop.send({ t: 'knife', o: vec(origin), f: vec(forward), range: 1.9, damage, arc: 70, most: 2, dz: 1.6 })
    else {
      const hits = director.slash(origin, forward, 1.9, 70, damage, 2)
      this.bladeHits(hits.map(hit => ({ point: hit.reaction.point, dealt: hit.dealt, id: hit.zombie.id, lethal: hit.lethal, kind: hit.zombie.goon ?? 'younger' as GoonKind })), false)
      for (const hit of hits) { if (hit.lethal) this.killed(hit.zombie.position, hit.zombie); else if (hit.zombie.goon === 'younger') director.stun(hit.zombie, 1.6) }
    }
  }

  /** Onto the moped: the movement keys are its keys now, and the blade is put away. */
  private bikeOn() {
    if (!this.bikes.getOn()) return false
    this.mountedAt = performance.now()
    this.setGuard(false)
    this.player.mountDrop = BIKE.seat
    this.player.mount = (dt, x, z, shift, space) => this.bikes.drive(dt, x, z, shift, space)
    this.tip('bike', 'W goes, S brakes, A and D steer. Hold Shift with the throttle to lift the front wheel, and let go before it goes over. Space is the back brake: at speed the back slides out. Brake and throttle together from a standstill spins the back wheel. H shows you from behind. F gets off.', 16)
    this.invalidate()
    return true
  }
  private bikeOff(step = true) {
    this.player.mount = null
    const off = this.bikes.getOff(step)
    if (off) this.invalidate()
    return off
  }

  /** F at something of the trade's: the host does it; a guest asks the host. */
  private tradeDo(action: TradeAction) {
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'trade', act: action }); return true }
    const result = this.sellOrRob(this.coop.id, action) ?? this.trade.apply(this.coop.id, action)
    this.hud.notify(result.say, 3)
    if (result.ok && action.a === 'sell') this.afterSale()
    this.invalidate()
    return result.ok
  }

  /** On the host, after a sale: every few, the estate's old owners come for their cut. */
  private afterSale() {
    const state = this.trade.state
    if (!this.director || !raidDue(state, this.lastRaidAt)) return
    this.lastRaidAt = state.sales
    const count = raidCount(state.sales, 1 + this.matesHere().length), feet = this.player.body.position
    let came = 0
    for (let i = 0; i < count; i++) {
      const [x, z] = RAID_FROM[i % RAID_FROM.length]
      const y = this.player.world.floor(new THREE.Vector3(DEAD_END.x + x + (Math.random() - 0.5) * 2.4, 2.2, DEAD_END.z + z + (Math.random() - 0.5) * 2.4), 0.3, 4)
      const at = new THREE.Vector3(DEAD_END.x + x + (Math.random() - 0.5) * 2, Number.isFinite(y) ? y : 0, DEAD_END.z + z + (Math.random() - 0.5) * 2)
      if (this.director.spawnGoon(at, i === 0 && count > 4 ? 'bat' : 'younger', Math.round((i === 0 && count > 4 ? 220 : 110) * DIFFICULTY[this.difficulty].health), Math.atan2(feet.x - at.x, feet.z - at.z))) came++
    }
    if (!came) return
    state.raid = came
    this.shout('The Cinders want their cut', 3.5)
    this.sting('roundStart')
  }

  /** The blade: a click is a cut and the next click the next cut of the chain; a held click is a thrust. */
  private bladeFrame(dt: number) {
    const story = this.story, weapons = this.weapons, speed = heatSpeed(story.heat)
    this.bladeSince += dt; this.bladeWait -= dt
    if (this.guardFor >= 0) { this.guardFor += dt; this.bladeWant = false; this.bladePress = -1 }
    const eye = this.camera.perspective.getWorldPosition(new THREE.Vector3())
    const forward = this.camera.perspective.getWorldDirection(new THREE.Vector3())
    const set = MOVES[this.arm]
    if (this.bladePress >= 0 && (this.bladePress += dt) >= set.hold.hold && this.bladeWait <= 0) {
      const thrust = set.hold
      this.bladePress = -1; this.bladeWant = false
      weapons.bladeDo('hold', thrust.time * speed)
      this.bladeLand = { in: thrust.land * speed, reach: thrust.reach, arc: thrust.arc, damage: thrust.damage, most: thrust.most, daze: 0 }
      this.bladeWait = thrust.time * speed; this.bladeLast = -1; this.bladeSince = 99
      // The whole body goes in behind the point.
      if (this.player.body.grounded) this.player.body.velocity.addScaledVector(forward.clone().setY(0).normalize(), thrust.lunge)
      this.emit({ kind: 'drop', position: eye.clone(), radius: 3 })
    }
    // Clicked at a sprint: the running attack, with the run behind it.
    if (this.bladeWant && this.bladeWait <= 0 && this.player.sprinting && this.player.body.grounded && Math.hypot(this.player.body.velocity.x, this.player.body.velocity.z) > 5) {
      const run = set.run
      this.bladeWant = false
      weapons.bladeDo('run', run.time * speed)
      this.bladeLand = { in: run.land * speed, reach: run.reach, arc: run.arc, damage: run.damage, most: run.most, daze: this.arm === 'fists' ? set.daze : 0 }
      this.bladeWait = run.time * speed; this.bladeLast = -1; this.bladeSince = 99
      this.player.body.velocity.addScaledVector(forward.clone().setY(0).normalize(), run.lunge * 0.5)
      this.emit({ kind: 'drop', position: eye.clone(), radius: 3 })
    }
    if (this.bladeWant && this.bladeWait <= 0) {
      this.bladeWant = false
      const index = nextCut(this.bladeLast, this.bladeSince, set.cuts.length), cut = set.cuts[index]
      weapons.bladeDo((['a', 'b', 'c', 'd', 'e'] as const)[index], cut.time * speed)
      this.bladeLand = { in: cut.land * speed, reach: cut.reach, arc: cut.arc, damage: cut.damage, most: cut.most, daze: index === 2 || (this.arm === 'fists' && index === 3) ? set.daze : 0 }
      // The next cut may start a little before this one has come to rest: that is what makes it a chain.
      this.bladeWait = cut.time * speed * 0.8; this.bladeLast = index; this.bladeSince = -cut.time * speed
      this.emit({ kind: 'drop', position: eye.clone(), radius: 3 })
    }
    const land = this.bladeLand
    if (land && (land.in -= dt) <= 0) {
      this.bladeLand = null
      const damage = Math.round(land.damage * heatDamage(story.heat))
      if (this.isGuest) this.coop.send({ t: 'knife', o: vec(eye), f: vec(forward), range: land.reach, damage, arc: land.arc, most: land.most, dz: land.daze || undefined })
      else {
        const hits = this.director?.slash(eye, forward, land.reach, land.arc, damage, land.most) ?? []
        this.bladeHits(hits.map(hit => ({ point: hit.reaction.point, dealt: hit.dealt, id: hit.zombie.id, lethal: hit.lethal, kind: hit.zombie.goon ?? 'younger' as GoonKind })), false)
        for (const hit of hits) { if (hit.lethal) this.killed(hit.zombie.position, hit.zombie); else if (land.daze > 0 && hit.zombie.goon === 'younger') this.director!.stun(hit.zombie, land.daze) }
      }
    }
    story.setPrompt(this.bladeWait <= 0.1 && this.director?.finishable(eye, forward) ? 'F  ·  FINISH' : null)
  }

  /** What this player's blade just did, on their own screen: the marks, the heat, the score, and sometimes a word. */
  private bladeHits(hits: { point: THREE.Vector3; dealt: number; id: string; lethal: boolean; kind: GoonKind }[], finisher: boolean) {
    if (!hits.length) return
    this.hitFlash = 0.15
    this.weapons.jolt(finisher ? 0.03 : 0.008 + 0.004 * hits.length)
    for (const hit of hits) {
      this.hits.hit(hit.point, hit.dealt, hit.id, false, hit.lethal)
      for (let i = 0; i < MOVES[this.arm].heat; i++) this.story.heatEvent('hit')
      if (!hit.lethal) continue
      this.state.kills++; this.state.knifeKills++
      this.award(this.story.kill(hit.kind, finisher))
      if (hit.kind === 'boss') this.story.flash(`${this.story.chapter.boss.toUpperCase()} IS DOWN`)
    }
    if (finisher) {
      this.state.health = Math.min(this.maxHealth(), this.state.health + BLADE.finisher.heal)
      if (hits.some(hit => hit.lethal)) this.story.flash('FINISHED')
    }
    // The crew talks: after a finisher, and now and then after a kill.
    if (hits.some(hit => hit.lethal) && (finisher || this.story.run.kills % 4 === 0) && this.calloutWait <= 0) {
      this.calloutWait = 6
      const text = nextCallout()
      this.story.say(this.playerName, text)
      this.coop.send({ t: 'say', x: text, by: this.coop.id })
    }
  }

  /** F, with someone reeling or nearly done in front of you. */
  private finisher() {
    if (!this.storyOn || !this.director || this.down || this.story.watching || this.bladeWait > 0.1) return false
    const eye = this.camera.perspective.getWorldPosition(new THREE.Vector3())
    const forward = this.camera.perspective.getWorldDirection(new THREE.Vector3())
    const target = this.director.finishable(eye, forward)
    if (!target || !target.goon) return false
    this.weapons.bladeDo('finish', BLADE.finisher.time)
    this.bladeWait = BLADE.finisher.time; this.bladeLast = -1; this.bladeWant = false; this.bladePress = -1
    this.emit({ kind: 'drop', position: eye.clone(), radius: 3 })
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'finish', index: this.director.zombies.indexOf(target), f: vec(forward) }); return true }
    const kind = target.goon, hit = this.director.finish(target, forward)
    this.bladeHits([{ point: hit.reaction.point, dealt: hit.dealt, id: hit.zombie.id, lethal: hit.lethal, kind }], true)
    if (hit.lethal) this.killed(hit.zombie.position, hit.zombie)
    return true
  }

  /** The chapter is done and its result has been seen: the game ends, won, on the scores. */
  // ---------------------------------------------------------------- the second quest: Hell

  private resetCurse() {
    this.curseStep = 'asleep'; this.descent = 0; this.devilTimer = -1; this.devil = null; this.won = false
    for (const seal of this.seals) { seal.mend(); seal.show(false) }
    this.portal?.setOpen(false)
    this.epilogue.end()
    delete document.body.dataset.deadInkEpilogue; delete document.body.dataset.deadInkWon
    const title = document.querySelector('#gameover-page-title')
    if (title?.hasAttribute('data-lost')) { title.textContent = title.getAttribute('data-lost'); title.removeAttribute('data-lost') }
    this.setHell(false)
  }

  /** The red light and black sky of Hell, on or off. */
  private setHell(on: boolean) {
    if (on === this.inHellNow && (on || !document.querySelector('.hell-tint'))) return
    this.inHellNow = on
    if (on) { this.hellSky ??= this.scene.background as THREE.Color | THREE.Texture | null; this.scene.background = new THREE.Color(0x1c0406) }
    else if (this.hellSky) { this.scene.background = this.hellSky; this.hellSky = null }
    const tint = document.querySelector('.hell-tint')
    if (!on) tint?.remove()
    else if (!tint && !this.hud.reducedMotion) document.body.append(Object.assign(document.createElement('div'), { className: 'hell-tint' }))
    this.invalidate()
  }

  /** Put this player down somewhere, facing a point, as a new game puts them at the start. */
  private setDown(at: THREE.Vector3, facing: THREE.Vector3) {
    const floor = this.player.world.floor(at.clone().setY(at.y + 1.2), 0.3, 3)
    const place = at.clone().setY(Number.isFinite(floor) ? floor : at.y)
    this.player.releaseKeys(); this.cancelInput()
    this.player.body.teleport(place)
    this.player.world.refresh()
    this.player.body.update(1 / 60, new THREE.Vector3(), false)
    this.player.actions.syncCamera(this.camera.perspective)
    this.camera.perspective.lookAt(facing.x, place.y + 1.7, facing.z)
    this.safePosition.copy(this.player.body.position)
    this.invalidate()
  }

  private updateCurse(dt: number) {
    for (const seal of this.seals) seal.update(dt)
    this.portal?.update(dt)
    if (this.inHellNow) this.hell.update(dt)
    // The Devil wears the Devil's own, on every screen; a body handed back to the pool takes it off.
    for (const zombie of this.director?.zombies ?? []) dressDevil(zombie.actor, !!zombie.brute?.devil && zombie.state !== 'idle')
    if (this.pvp) return
    // The moat is fire: it burns whoever stands in it (each player their own feet).
    if (this.inHellNow && this.isActive() && !this.epilogue.active) {
      const p = this.player.body.position, out = Math.hypot(p.x - HELL.x, p.z - HELL.z)
      if (out > HELL.floor + 0.5 && out < HELL.moat + 1.5 && p.y < 0.8 && (this.burnTimer -= dt) <= 0) { this.burnTimer = 0.25; this.damage(Math.round(HELL.burn * 0.25), 'gas') }
    }
    if (this.isGuest) return
    if (this.curseStep === 'asleep' && this.power && this.state.phase === 'active') {
      this.curseStep = 'seals'
      for (const seal of this.seals) seal.show(true)
      this.shout('Something under the compound is awake', 4)
      this.hud.notify('Three seals are burning somewhere on the map. Break them.', 5)
    }
    if (this.curseStep === 'descent' && (this.descent -= dt) <= 0) this.enterHell()
    if (this.devilTimer > 0 && (this.devilTimer -= dt) <= 0) this.spawnDevil()
  }

  private breakSeal(index: number, from?: number) {
    const seal = this.seals[index]
    if (!seal || !seal.shown || seal.broken || this.curseStep !== 'seals') return false
    if (from === undefined) {
      if (!this.isActive() || seal.point.distanceTo(this.camera.perspective.position) > HELL.seal.reach + 0.6 || !this.spend(HELL.seal.cost)) return false
      if (this.isGuest) { this.coop.send({ t: 'use', what: 'seal', index }); return true }
    }
    seal.break()
    this.shockwaves.emit(seal.root.position.clone(), 4)
    this.emit({ kind: 'boss-slam', position: seal.point.clone(), radius: 120 })
    const left = this.seals.filter(s => !s.broken).length
    if (left) { this.shout(left === 1 ? 'One seal left' : `${left} seals left`, 3); return true }
    this.curseStep = 'portal'
    this.portal?.setOpen(true)
    this.shout('A way down has opened', 5, 'powerup')
    this.hud.notify('The portal is by the fountain in Dead End, the city through the east gate. Everyone goes together.', 7)
    if (this.portal) this.emit({ kind: 'boss-roar', position: this.portal.point.clone(), radius: 400 })
    return true
  }

  private usePortal(from?: number) {
    if (this.curseStep !== 'portal' || !this.portal?.open) return false
    if (from === undefined) {
      if (!this.isActive() || this.portal.point.distanceTo(this.camera.perspective.position) > 4.2) return false
      if (this.isGuest) { this.coop.send({ t: 'use', what: 'portal' }); return true }
    }
    this.curseStep = 'descent'
    this.descent = HELL.countdown
    this.shout('Going down', HELL.countdown, 'powerup')
    return true
  }

  /** The host takes everyone down: the compound's dead are left behind, and the Devil is on his way. */
  private enterHell() {
    this.descent = 0
    this.curseStep = 'devil'
    this.director?.clear()
    this.devilTimer = HELL.devilDelay
    this.goToHell()
  }

  /** This player, in Hell: set down at their own place on the floor, under the red sky. */
  private goToHell() {
    this.setHell(true)
    const places = hellArrivals()
    // Down but not out: you arrive on your feet.
    if (this.down === 1) this.getUp()
    this.setDown(places[this.coop.id % places.length], devilRise())
    if (!this.hud.reducedMotion) this.zombieHud.flash()
    this.zombieHud.announce('HELL', 4, 'powerup')
    this.hud.notify('Kill the Devil. The fire round the edge burns.', 5)
    this.emit({ kind: 'boss-roar', position: devilRise().setY(3), radius: 400 })
  }

  /** The Devil climbs out of his circle: the Brute's body and moves, four times its health, in his own dress. */
  private spawnDevil() {
    const director = this.director, graph = this.graph
    if (!director || !graph) return
    const node = graph.nearest(devilRise(), 4)
    const spot = node >= 0 ? graph.point(node) : null
    const feet = this.player.body.position
    const health = Math.round(BOSS.health(Math.max(this.rounds.round, 8), 1 + this.matesHere().length) * HELL.devilHealth * DIFFICULTY[this.difficulty].health)
    const devil = spot && director.spawn(spot, health, 'run', Math.atan2(feet.x - spot.x, feet.z - spot.z), true, true)
    if (!devil) { this.devilTimer = 1; return }
    this.devil = devil
    if (devil.brute) { devil.brute.editor = true; devil.brute.devil = true }
    this.riseMarks.emit(devil.position); this.shockwaves.emit(devil.position.clone(), 9)
    this.shout('The Devil', 4)
    this.emit({ kind: 'boss-roar', position: devil.position.clone().setY(devil.position.y + 3), radius: 400 })
  }

  /** The Devil is dead. The host says so; every player watches what follows, and has won. */
  private liftCurse() {
    this.devil = null
    this.devilTimer = -1
    this.curseStep = 'lifted'
    this.director?.clear()
    this.award(5000)
    this.beginEpilogue()
  }

  /** Back in the yard, the light, and the people the dead turn out to have been. */
  private beginEpilogue() {
    if (this.epilogue.active || this.won) return
    this.won = true
    this.setHell(false)
    this.setStorm(false); this.setCrawl(false)
    // In the yard where the game began, looking at them from the gate side.
    const centre = new THREE.Vector3(ENDING.x, 0, ENDING.z), facing = ENDING.facing
    this.epilogue.begin(centre, facing, (x, z) => { const floor = this.player.world.floor(new THREE.Vector3(x, centre.y + 1.5, z), 0.3, 4); return Number.isFinite(floor) ? floor : centre.y })
    this.portal?.setOpen(false)
    if (this.down === 1) this.getUp()
    this.setDown(this.epilogue.seat(this.coop.id), centre)
    this.player.movementLocked = true
    document.body.dataset.deadInkEpilogue = 'true'
    this.sting('song')
    this.toastUnlocks(recordCurseLifted())
  }

  /** The ending has run: the game is over, and it is a win. The scores, as after any game. */
  private winGame() {
    delete document.body.dataset.deadInkEpilogue
    this.player.movementLocked = false
    if (this.state.phase !== 'active') return
    this.state.phase = 'dead'
    this.player.pause(); this.player.actions.reset(); this.cancelInput()
    this.settleGame()
    document.body.dataset.deadInkWon = 'true'
    const title = document.querySelector('#gameover-page-title')
    if (title && !title.hasAttribute('data-lost')) { title.setAttribute('data-lost', title.textContent ?? ''); title.textContent = 'The curse is lifted' }
  }

  /** On a guest: the host's word on the second quest. Seals, the portal, the way down and the way back. */
  private followCurse(curse: [string, number, number]) {
    const [step, broken, down] = curse
    const known = ['asleep', 'seals', 'portal', 'descent', 'devil', 'lifted'] as const
    const next = known.find(name => name === step) ?? 'asleep'
    const shown = next !== 'asleep'
    this.seals.forEach((seal, i) => { if (seal.shown !== shown) seal.show(shown); if (broken & (1 << i)) seal.break(); else if (seal.broken) seal.mend() })
    if (this.portal && this.portal.open !== (next === 'portal' || next === 'descent')) this.portal.setOpen(next === 'portal' || next === 'descent')
    const before = this.curseStep
    this.curseStep = next
    if (!this.player.hasStarted || this.state.phase !== 'active') return
    if (down === 1 && !this.inHellNow && next === 'devil') this.goToHell()
    if (next === 'lifted' && before !== 'lifted') this.beginEpilogue()
  }

  // ---------------------------------------------------------------- co-op

  /** This browser is the guest: its zombies are the host's, its world follows the host's. */
  get isGuest() { return this.coop.role === 'guest' }
  private get paired() { return this.coop.paired }

  /** A player's name, remembered in this browser. */
  private get playerName() {
    const fallback = `Player ${this.coop.id + 1}`
    try { return (localStorage.getItem('dead-ink-name') ?? '').trim().slice(0, 16) || fallback } catch { return fallback }
  }

  /** A teammate by number, made the first time we hear of them: their stickman, name tag and revive cross, in their colour. */
  private mate(id: number): Teammate {
    let mate = this.mates.get(id)
    if (!mate) {
      const color = PLAYER_COLORS[id] ?? PLAYER_COLORS[0], css = PLAYER_CSS[id] ?? PLAYER_CSS[0]
      const avatar = new PartnerAvatar(this.scene, color)
      void avatar.load()
      const marker = new WorldMarker(this.hudRoot, REVIVE_ICON, 'A downed teammate', 0)
      marker.element.classList.add('revive')
      mate = { id, state: null, avatar, tag: new PartnerTag(this.hudRoot, `Player ${id + 1}`, css), marker, css }
      this.mates.set(id, mate)
    }
    return mate
  }

  /** A teammate left: their stickman, tag and cross go. */
  private dropMate(id: number) {
    const mate = this.mates.get(id)
    if (!mate) return
    mate.avatar.dispose(); mate.tag.dispose(); mate.marker.dispose()
    this.mates.delete(id)
    this.partnerLures = []
  }

  private mateName(id: number) { return this.mates.get(id)?.state?.name || `Player ${id + 1}` }

  /** Teammates who have told us where they are. */
  private matesHere() { return [...this.mates.values()].filter((mate): mate is Teammate & { state: PlayerState } => !!mate.state) }

  /** Co-op, the guest: the host owns the doors (zombies push them open, players shut them); match it. */
  private followDoors(states: string) {
    const now = performance.now()
    this.doors.forEach((door, i) => {
      if (i >= states.length || door.userData.missionLocked) return
      const held = this.doorHeld.get(door)
      if (held !== undefined && now < held) return
      this.doorHeld.delete(door)
      const open = states[i] === '1'
      if (!!door.userData.open !== open) setDoorOpen(door, open)
    })
  }

  /** Co-op, the guest swung a door: it moves here at once, and the host moves it for everyone. */
  private pressDoor(door: THREE.Group) {
    const i = this.doors.indexOf(door)
    if (i < 0) return
    this.doorHeld.set(door, performance.now() + 600)
    this.coop.send({ t: 'door', i, o: door.userData.open ? 1 : 0 })
  }

  private myState(): PlayerState {
    const cam = this.camera.perspective
    const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ')
    const body = this.player.body
    return { id: this.coop.id, p: vec(body.position), yaw: Math.round(e.y * 100) / 100, pitch: Math.round(e.x * 100) / 100, w: this.weapons.current?.name ?? null,
      mv: Math.hypot(body.velocity.x, body.velocity.z) > 0.6 && !this.bikes.riding ? 1 : 0, dn: this.pvpDead > 0 || this.pvpOut ? 2 : this.down, pts: this.state.points, kills: this.state.kills, name: this.playerName,
      rv: this.reviving > 0 ? Math.round(this.reviving / this.reviveTime() * 100) / 100 : 0, rt: this.reviving > 0 ? this.revivingId : undefined,
      air: this.player.body.grounded ? undefined : 1,
      sp: this.player.sprinting && body.grounded && !this.player.sliding ? 1 : undefined,
      ch: lookCode(myLook()),
      ac: this.bikes.riding ? undefined : this.storyOn ? ((this.arm === 'fists' ? 8 : 4) + (this.guardFor >= 0 ? 2 : this.weapons.bladeMove === 'hold' || this.weapons.bladeMove === 'finish' ? 3 : this.weapons.bladeBusy ? 1 : 0)) as 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 : this.weapons.knifing ? 2 : this.weapons.throwing ? 3 : this.weapons.reloading ? 1 : undefined,
      cr: this.player.sliding ? 2 : this.player.crouched || this.bikes.riding ? 1 : undefined,
      bk: this.storyOn ? this.bikes.wire() : undefined,
      ln: Math.abs(this.player.lean) > 0.05 ? Math.round(this.player.lean * 10) / 10 : undefined,
      cm: this.weapons.worn?.camo ?? undefined, fit: this.weapons.worn?.fit || undefined,
      ...(this.pvp ? { de: this.pvpDeaths, gg: this.pvpRung } : {}),
      // 1: paused, in the menu mid-game; 0: playing (a guest's lobby shows Join as soon as the host plays). A guest
      // still in the lobby has not joined yet, so it pauses nobody (else the host's first frame followed that
      // 'pause' and the guest, waiting for the host to play, never saw Join).
      ps: this.menuOpenInGame() && this.player.hasStarted ? 1 : this.isActive() ? 0 : undefined }
  }

  /** The host tells a guest (or all of them) how the world stands: open gates, the power, the box's place. */
  private sendSync(to?: number) {
    if (this.coop.role !== 'host' || !this.paired) return
    this.coop.send({ t: 'sync', gates: (this.zones?.gates ?? []).filter(g => g.state !== 'closed').map(g => g.spec.id), power: this.power,
      box: this.box ? this.boxSpots.indexOf(this.box.spot) : 0, seed: this.seed, difficulty: this.difficulty, gm: this.mode, mp: this.arena, g: this.gameNo, cfg: [pvpRules.goal, pvpRules.rounds, pvpRules.respawn] }, to === undefined ? undefined : { to })
  }

  /** In a round: power-ups teammates walk into, bleeding out, reviving, the last stand's bar, and the game's end. */
  private coopFrame(dt: number) {
    if (!this.paired) return
    // Power-ups are the host's: it checks every guest's feet as well as its own.
    if (this.coop.role === 'host') for (const mate of this.matesHere())
      if (mate.state.dn === 0) for (const taken of this.powerups.collect(mate.avatar.feet)) this.grabbed(taken.kind, taken.position, mate.id)
    if (this.down === 1 && (this.bleed -= dt) <= 0) {
      // Bled out: nothing in your hands, flat on the floor until the next round.
      this.down = 2
      this.player.crawling = false
      this.player.movementLocked = true
      this.downWeapons = null
      this.weapons.restore({ slots: [null, null], selected: 0, pickups: [], nextId: this.weapons.snapshot().nextId })
      this.coop.send({ t: 'down', dn: 2 })
      this.hud.notify('You bled out. You will be back next round.', 4, true)
    }
    if (this.reviving > 0) {
      const mate = this.mates.get(this.revivingId)
      const near = !!mate && mate.state?.dn === 1 && mate.avatar.feet.distanceTo(this.player.body.position) < COOP.reviveReach
      // Held the whole way (F, or the pad's X): let go, step away or go down yourself and it stops.
      if (!mate || !near || this.down || !this.player.useHeld) { this.reviving = 0; this.player.movementLocked = this.down === 2; this.syringe.stop() }
      else if ((this.reviving += dt) >= this.reviveTime()) {
        this.reviving = 0
        this.player.movementLocked = false
        this.syringe.stop()
        // The host tells the guest; a guest asks the host to pass it on (or gets the host up itself).
        if (this.coop.role === 'host') this.coop.send({ t: 'revive', by: this.playerName }, { to: mate.id })
        else this.coop.send({ t: 'revive', target: mate.id, by: this.playerName })
        if (mate.state) mate.state.dn = 0
        this.stats.revives++
        this.award(COOP.revivePoints)
        this.hud.notify(`You got ${this.mateName(mate.id)} back up.`, 2.5)
      } else this.interactionTime = Math.max(this.interactionTime, 0.2)
    }
    // One bar under the crosshair: yours to fill, theirs filling for you, or your time running out.
    const helper = this.down === 1 ? this.matesHere().find(mate => mate.state.rv && mate.state.rt === this.coop.id) : undefined
    if (this.reviving > 0) this.zombieHud.lastStand(`Reviving ${this.mateName(this.revivingId)}`, this.reviving / this.reviveTime())
    else if (helper) this.zombieHud.lastStand(`${helper.state.name} is reviving you`, helper.state.rv!)
    else if (this.down === 1) this.zombieHud.lastStand('Bleeding out', this.bleed / COOP.bleedSeconds, 'bleed')
    else this.zombieHud.lastStand(null)
    // Everyone down (or out): the game is over for all.
    if (this.coop.role === 'host' && this.down && this.matesHere().every(mate => mate.state.dn)) {
      this.coop.send({ t: 'gameover' })
      this.gameOver()
    }
  }

  /** Every frame, playing or not: draw the teammates and the scoreboard, keep the lobby current, send our state. */
  private coopIdle(dt: number) {
    const paired = this.paired
    // A guest's numbers for the awards go to the host about once a second (real time, however slow the frames).
    this.statsTimer -= dt
    for (const mate of this.mates.values()) {
      const state = paired ? mate.state : null
      // A reviver kneels facing whoever they are reviving: us, or another teammate.
      mate.avatar.poses.reviveAt = state?.rv && state.rt !== undefined
        ? state.rt === this.coop.id ? this.player.body.position : this.mates.get(state.rt)?.avatar.feet ?? null : null
      mate.avatar.update(dt, state)
      // On a moped: hands out to the bars.
      if (state?.bk?.[6] === 1 && mate.avatar.actor) { mate.avatar.actor.root.updateMatrixWorld(true); poseArms(mate.avatar.actor.rig.bones as Record<string, THREE.Object3D>, state.yaw + Math.PI, BARS, 0) }
      // In a team mode everyone wears their team's colour; and an enemy's name is never shown through a wall.
      mate.avatar.setColor(isTeamMode(this.mode) ? TEAMS[teamOf(mate.id)].color : PLAYER_COLORS[mate.id] ?? PLAYER_COLORS[0], isTeamMode(this.mode))
      if (state) mate.tag.name(state.name)
      mate.tag.update(this.camera.perspective, state && !enemies(this.mode, this.coop.id, mate.id) ? mate.avatar.head() : null, !!state?.dn)
      mate.marker.update(this.camera.perspective, this.player.playing && state?.dn === 1 ? mate.avatar.feet.clone().setY(mate.avatar.feet.y + 0.9) : null)
    }
    this.powerMarker.update(this.camera.perspective, this.player.playing && !this.power && this.powerSwitch ? this.powerSwitch.point : null)
    const pvp = this.pvp
    this.zombieHud.scoreboard(paired ? [{ name: this.playerName, points: pvp ? this.state.kills : this.state.points, me: true, down: !!this.down || this.pvpDead > 0 || this.pvpOut, color: PLAYER_CSS[this.coop.id] },
      ...this.matesHere().sort((a, b) => a.id - b.id).map(mate => ({ name: mate.state.name, points: pvp ? mate.state.kills : mate.state.pts, me: false, down: !!mate.state.dn, color: mate.css }))] : null)
    this.pvpFrame(dt)
    // Keep the relay's public list true to this game: every few seconds, and at once when something changes.
    this.lobbyTold -= dt
    if (this.lobbyTold <= 0) this.tellLobby()
    this.renderLobby()
    if (!paired || (this.sendTimer -= dt) > 0) return
    this.sendTimer = 1 / COOP.sendRate
    if (this.coop.role === 'host') {
      const debris = this.director?.brutes.debris.rows() ?? []
      this.coop.send({ t: 'tick', gm: this.mode, mp: this.arena, g: this.gameNo, fz: getSettings().coopPause ? 1 : 0, dr: this.doors.map(door => door.userData.open ? 1 : 0).join(''), z: this.director?.snapshot() ?? [], r: this.rounds.round, ph: this.rounds.phase, players: [this.myState(), ...this.matesHere().map(mate => mate.state)],
        storm: this.storm, ...(this.crawl ? { cw: 1 as const } : {}), pw: this.power ? 1 : 0, pk: this.packBuilt ? 1 : 0, w: this.worldState(), ...(debris.length ? { bd: debris } : {}) })
    } else {
      this.coop.send({ t: 'me', me: this.myState() })
      if (this.statsTimer <= 0) { this.statsTimer = 1; this.coop.send({ t: 'stats', v: this.awardValues() }) }
    }
  }

  /** A shared announcement: shown here, and on the guest's screen when we are the host. */
  private shout(text: string, seconds = 3, tone?: string) {
    this.zombieHud.announce(text, seconds, tone)
    if (this.coop.role === 'host') this.coop.send({ t: 'announce', text, s: seconds, tone })
  }

  private sting(name: 'roundStart' | 'boxSpin' | 'song') {
    this.music.sting(name)
    if (this.coop.role === 'host') this.coop.send({ t: 'sting', name })
  }

  /** Down in co-op: on the floor until the partner gets you up, or you bleed out. */
  private goDown() {
    this.down = 1
    this.stats.downs++
    this.bleed = COOP.bleedSeconds
    this.state.health = 0
    this.losePerks()
    this.cancelInput()
    this.reviving = 0; this.syringe.stop()
    // The last stand, as Call of Duty: on the floor with a pistol, crawling, still shooting.
    if (this.timers.deathMachine && this.heldWeapons) { this.weapons.restore(this.heldWeapons); this.heldWeapons = null }
    delete this.timers.deathMachine
    // (Not in this game: down is down, with nothing in your hands. No guns, not even now.)
    if (!this.storyOn) this.lastStandPistol()
    this.player.movementLocked = false
    this.player.crawling = true
    this.player.actions.disabled = true
    this.player.body.velocity.set(0, 0, 0)
    this.revive.holdDown()
    this.audio.play({ kind: 'player-fall' })
    this.zombieHud.announce('You are down', 2.5)
    this.hud.notify('Crawl and keep shooting: a teammate can pick you up.', 4, true)
    // The host may end the game the moment it hears of this down: let it have this player's numbers (this down
    // counted) first, or the awards go out with the last second's and call this player a Survivor.
    if (this.isGuest) this.coop.send({ t: 'stats', v: this.awardValues() })
    this.coop.send({ t: 'down', dn: 1 })
  }

  /** Out comes the best pistol you carry (the Ink Ray first, as the Ray Gun in Call of Duty), or a spare one. */
  private lastStandPistol() {
    const snapshot = this.weapons.snapshot()
    this.downWeapons = snapshot
    const rank = (item: WeaponItem | null) => !item ? 0 : item.special === 'rayGun' ? 4 : item.name === 'magnum' ? 3 : item.name === 'pistol' ? 2 : 0
    const best = snapshot.slots.reduce<WeaponItem | null>((a, b) => rank(b) > rank(a) ? b : a, null)
    const pistol = best && best.magazine + best.reserve > 0 ? best : { ...startingPistol(), id: 'last-stand-pistol' }
    this.weapons.restore({ slots: [pistol, null], selected: 0, pickups: [], nextId: snapshot.nextId })
  }

  /** How long a revive takes you: Second Draft halves it. */
  private reviveTime() { return COOP.reviveSeconds * (this.perks.has('secondDraft') ? 0.5 : 1) }

  /** Back up: revived by the partner, or back at the start of a round after bleeding out. */
  private getUp(respawn = false) {
    if (!this.down) return
    this.down = 0
    this.bleed = 0
    this.state.health = PLAYER_HEALTH.base
    this.lastHurt = this.state.elapsed
    this.reviveGrace = 2
    this.revive.release()
    this.player.movementLocked = false
    this.player.crawling = false
    this.player.actions.disabled = false
    if (respawn) {
      this.downWeapons = null
      this.weapons.restore({ slots: [startingPistol(startingPistolOf()), null], selected: 0, pickups: [], nextId: 1 })
      this.revive.reset()
    } else if (this.downWeapons) {
      // Back up with every gun you went down with; the pistol keeps what it has left.
      const back = this.downWeapons, pistol = this.weapons.current
      this.downWeapons = null
      const same = pistol && back.slots.find(item => item?.id === pistol.id)
      if (same && pistol) { same.magazine = pistol.magazine; same.reserve = pistol.reserve }
      this.weapons.restore(back)
    }
    this.coop.send({ t: 'down', dn: 0 })
  }

  /** The host's buildables, traps and quest for the guest (small: sent with every tick). */
  private worldState(): WorldState {
    const placed: Record<string, string[]> = {}
    for (const [build, site] of this.sites) placed[build] = [...site.placed]
    return {
      parts: this.parts.map(p => [p.id, Math.round(p.root.position.x * 100) / 100, Math.round(p.root.position.y * 100) / 100, Math.round(p.root.position.z * 100) / 100]),
      carried: [...this.carried], placed, power: this.powerSwitch?.state ?? 'broken', shieldOnBench: this.shieldOnBench ? 1 : 0,
      traps: this.traps.map(t => [t.state, Math.round(t.timer * 10) / 10]), quest: this.questStep,
      curse: [this.curseStep, this.seals.reduce((bits, seal, i) => bits | (seal.broken ? 1 << i : 0), 0), this.inHellNow ? 1 : 0],
      wells: this.wells.map(w => [w.awake ? 1 : 0, w.souls, w.bottleTaken ? 1 : 0]), bottles: this.bottles,
      story: this.storyOn ? this.story.state() : undefined,
      trade: this.storyOn && this.trade.active ? this.trade.state : undefined,
      win: this.barriers?.counts(), wp: [0, 1, 2, 3].map(id => this.barriers?.ledger.paidBy(`p${id + 1}`, this.rounds.round) ?? 0),
    }
  }

  /** On the guest: make the parts, sites, switch, traps and inkwells look as the host has them. */
  private applyWorld(w: WorldState) {
    // Parts: rebuild the list when it differs (a new game, or one picked up).
    const key = w.parts.map(p => p.join(',')).join('|')
    if (key !== this.partsKey) {
      this.partsKey = key
      for (const part of this.parts) part.dispose()
      this.parts = w.parts.map(([id, x, y, z]) => { const part = new PartPickup(id as PartId, new THREE.Vector3(x, y, z)); this.scene.add(part.root); return part })
    }
    const carried = w.carried.join(',')
    if (carried !== [...this.carried].join(',')) {
      const gained = (w.carried as PartId[]).filter(id => !this.carried.has(id))
      this.carried = new Set(w.carried as PartId[])
      for (const id of gained) this.partGained(id, `The team has the ${PARTS[id].label}.`)
      this.zombieHud.parts([...this.carried].map(id => PARTS[id].label))
    }
    for (const [build, site] of this.sites) for (const id of w.placed[build] ?? []) if (!site.placed.has(id as PartId)) site.place(id as PartId)
    const power = this.powerSwitch
    if (power && power.state !== w.power) { if (w.power !== 'broken') power.repair(); if (w.power === 'on') power.turnOn() }
    this.shieldOnBench = !!w.shieldOnBench
    w.traps.forEach(([state, timer], i) => { const trap = this.traps[i]; if (trap && trap.state !== state) { trap.state = state; trap.timer = timer } })
    // The quest was finished while this player was a guest: the reward is theirs too.
    if (w.quest === 'done' && this.questStep !== 'done' && this.player.hasStarted) this.giveLastWord()
    this.questStep = w.quest as QuestStep
    if (w.curse) this.followCurse(w.curse)
    if (w.story && this.storyOn) this.story.follow(w.story)
    if (w.trade && this.storyOn) this.trade.follow(w.trade)
    w.wells.forEach(([awake, souls, taken], i) => {
      const well = this.wells[i]
      if (!well) return
      if (awake && !well.awake) well.wake()
      while (well.souls < souls) well.addSoul()
      if (taken && !well.bottleTaken) well.takeBottle()
    })
    this.bottles = w.bottles
    if (w.win) this.barriers?.apply(w.win)
    this.barrierPaid = w.wp?.[this.coop.id] ?? 0
  }

  /** Every message from the other browsers (on the host, `from` says which guest). */
  private coopMessage(m: CoopIncoming) {
    const from = m.from ?? 0
    switch (m.t) {
      // ---- on the guest
      case 'sync': {
        // The host's world is the world. Every station (the Mystery Box and its other places, the wall guns, the
        // perk machines, the power switch) is placed from the world's seed, so a guest who came in without the
        // host's seed (by code, from the public list) has them all somewhere else. Open the page again with it:
        // a second or two, once, and then everybody is looking at the same map.
        if (Number.isFinite(m.seed) && m.seed > 0 && m.seed !== this.seed && this.coop.code && !this.abort.signal.aborted) {
          const query = new URLSearchParams(location.search)
          query.set('mode', 'zombies'); query.set('join', this.coop.code); query.set('seed', String(m.seed))
          location.replace(`${location.pathname}?${query}`)
          return
        }
        if (Array.isArray(m.cfg)) { setPvpRules({ goal: m.cfg[0], rounds: m.cfg[1], respawn: m.cfg[2] }); this.multiplayer?.sync() }
        if (m.mp === 'city' || m.mp === 'compound') this.setArena(m.mp, false)
        if (isMode(m.gm)) this.setMode(m.gm, false)
        this.followGame(m.g)
        for (const gate of this.zones?.gates ?? []) if (m.gates.includes(gate.spec.id) && gate.state === 'closed') this.zones!.open(gate)
        if (m.power !== this.power) this.setPower(m.power, false)
        const spot = this.boxSpots[m.box]
        if (this.box && spot && this.box.spot !== spot) { this.box.place(spot); this.makeSolid(this.box.root, [1.44, 0.66, 0.64], [0, 0.33, 0]) }
        break
      }
      case 'tick': {
        // Every tick says which game the host is playing, so a guest that missed the change still ends up in it.
        if ((m.mp === 'city' || m.mp === 'compound') && m.mp !== this.arena) this.setArena(m.mp, false)
        if (isMode(m.gm) && m.gm !== this.mode) this.setMode(m.gm, false)
        this.followGame(m.g)
        const newRound = this.lastTick && m.r > this.lastTick.r
        this.lastTick = m
        if (m.dr) this.followDoors(m.dr)
        // Everyone else, as the host sees them; anyone missing has left.
        for (const player of m.players) if (player.id !== this.coop.id) this.mate(player.id).state = player
        for (const id of [...this.mates.keys()]) if (!m.players.some(player => player.id === id)) this.dropMate(id)
        if (!!m.pw !== this.power) this.setPower(!!m.pw)
        if (m.pk && !this.packBuilt) this.completeBuild('pack')
        if (m.w) this.applyWorld(m.w)
        if (m.bd) this.director?.brutes.debris.sync(m.bd)
        if (newRound) {
          // The guest reaches the round too: its challenges, XP and record times.
          this.toastUnlocks(recordRound(m.r, this.state.elapsed))
          if (this.down === 2) this.getUp(true)
          this.grenadeCount = Math.min(GRENADE.max, this.grenadeCount + GRENADE.perRound)
          if (this.liveBoss(false)) this.bruteCarriesOver()
        }
        break
      }
      case 'award':
        this.state.points += m.n
        this.zombieHud.gain(m.n)
        if (m.k) this.countKills(m.k, m.c)
        if (m.c === 'plank') this.stats.planks++
        if (m.k) { this.state.kills += m.k; this.state.headshots += m.h ?? 0; for (let i = 0; i < m.k; i++) this.toastUnlocks(recordKill({ weapon: this.weapons.current?.special ? null : this.weapons.current?.name ?? null, headshot: i < (m.h ?? 0), packed: !!this.weapons.current?.packed, packLevel: this.weapons.current?.packLevel, round: this.rounds.round, special: !!this.weapons.current?.special })) }
        break
      case 'hit':
        if (this.storyOn && m.g !== undefined) { this.bladeHits([{ point: toVector(m.pt), dealt: m.dealt, id: m.id, lethal: !!m.lethal, kind: GOON_KINDS[m.g] ?? 'younger' }], !!m.fin); break }
        this.hitFlash = 0.15
        this.hits.hit(toVector(m.pt), m.dealt, m.id, !!m.head, !!m.lethal)
        if (!m.pt) break
        this.shotsHit += this.pullHit ? 0 : 1; this.pullHit = true
        break
      case 'hurt': this.damage(m.n, 'zombie', m.s ? toVector(m.s) : undefined, m.k ? toVector(m.k) : undefined, m.z !== undefined ? { index: m.z, heavy: !!m.hv } : undefined); break
      case 'say': {
        // A callout: a guest's goes to the host, who shows it and passes it on; nobody is shown their own twice.
        const by = from ?? m.by ?? 0, text = cleanLine(m.x)
        if (by === this.coop.id || !text) break
        this.story.say(this.mateName(by), text)
        if (this.coop.role === 'host' && from !== undefined) this.coop.send({ t: 'say', x: text, by: from })
        break
      }
      case 'announce': this.zombieHud.announce(m.text, m.s, m.tone); break
      case 'sting': this.music.sting(m.name); break
      case 'gate': {
        const gate = this.zones?.gates.find(g => g.spec.id === m.id)
        if (gate && gate.state === 'closed') { this.zones!.open(gate); this.emit({ kind: 'door', position: this.zones!.nearestPoint(gate, this.camera.perspective.position), radius: 30 }) }
        break
      }
      case 'box': {
        const box = this.box
        if (!box) break
        if (m.a === 'spin' && m.r) { box.spin({ name: m.r.name, rarity: m.r.rarity as Rarity, special: m.r.special }, !!m.teddy); this.boxOwner = m.by ?? 0; this.music.sting('boxSpin') }
        else if (m.a === 'take') box.take()
        else if (m.a === 'close') box.close()
        else if (m.a === 'move' && m.spot !== undefined && this.boxSpots[m.spot]) { box.place(this.boxSpots[m.spot]); this.makeSolid(box.root, [1.44, 0.66, 0.64], [0, 0.33, 0]) }
        break
      }
      case 'drop': this.powerups.spawn(m.k, toVector(m.p)); this.emit({ kind: 'powerup-drop', position: toVector(m.p), radius: 40 }); break
      case 'grab': this.powerups.removeNear(m.k, toVector(m.p)); this.activate(m.k, m.by === this.coop.id ? 'me' : 'partner'); break
      case 'boom': this.blastLook(toVector(m.p), m.r, m.k); break
      case 'gameover': if (this.state.phase === 'active') this.gameOver(); break
      // ---- player against player: the host passes a hit on to whoever it is for, and a death on to everyone else
      case 'pvp-hit':
        if (m.to === this.coop.id) this.pvpHurt(m.by, m.n, m.h, m.w)
        else if (this.coop.role === 'host') this.coop.send({ ...m, by: from }, { to: m.to })
        break
      case 'pvp-kill': {
        const kill = this.coop.role === 'host' ? { ...m, who: from } : m
        if (this.coop.role === 'host') this.coop.send(kill, { skip: from })
        this.pvpKilled(kill.who, kill.by, kill.h, kill.w)
        break
      }
      case 'pvp-over': if (this.coop.role !== 'host') this.pvpEnd(m.win); break
      case 'pvp-round': if (this.coop.role !== 'host') this.pvpRoundStart(m.n, m.gun, m.at, m.wins); break
      case 'pvp-round-end': if (this.coop.role !== 'host') this.pvpRoundEnd(m.win, m.wins); break
      case 'pvp-again': if (this.coop.role !== 'host') this.pvpBegin(); break
      case 'start':
        // The host pressed Start: jump in (the page needs a click of ours to take the mouse).
        this.hud.notify(`${this.mateName(0)} started the game.`, 3)
        this.coopPanel?.classList.add('started')
        break
      // ---- on the host
      case 'me': this.mate(from).state = { ...m.me, id: from }; break
      case 'stats': this.mateStats.set(from, Object.fromEntries(Object.entries(m.v ?? {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)).slice(0, 20))); break
      case 'awards': this.receiveAwards(sanitizeAwards(m.a)); break
      case 'shot': this.partnerShot(m, from); break
      case 'knife': this.partnerKnife(m, from); break
      case 'door': { const door = this.doors[m.i]; if (door && !door.userData.missionLocked) setDoorOpen(door, m.o === 1); break }
      case 'blast': this.partnerBlast(toVector(m.p), m.r, m.dmg, from, m.k); break
      case 'note': this.hud.notify(cleanLine(m.x, 120), 4); if (m.home === 1 && this.storyOn && this.trade.active) this.sentHome(); break
      case 'use':
        if (m.what === 'trade') {
          if (!this.storyOn || !this.trade.active || this.isGuest || from === undefined) break
          const result = this.sellOrRob(from, m.act) ?? this.trade.apply(from, m.act)
          this.coop.send({ t: 'note', x: result.say }, { to: from })
          if (result.ok && m.act.a === 'sell') this.afterSale()
          break
        }
        if (m.what === 'parry' || m.what === 'finish') {
          const goon = this.director?.zombies[m.index]
          if (!this.storyOn || !goon || goon.state !== 'chase' || !goon.goon) break
          if (m.what === 'parry') { this.director!.stun(goon, goon.goon === 'boss' ? BLADE.guard.bossStun : BLADE.guard.stun); break }
          if (!canFinish(goon.stun > 0, goon.health, goon.maxHealth, goon.goon === 'boss')) break
          const kind = goon.goon, hit = this.director!.finish(goon, toVector(m.f))
          this.coop.send({ t: 'hit', pt: vec(hit.reaction.point), dealt: hit.dealt, id: hit.zombie.id, head: 0, lethal: hit.lethal ? 1 : 0, g: GOON_KINDS.indexOf(kind), fin: 1 }, { to: from })
          if (hit.lethal) { this.partnerKills++; this.killed(hit.zombie.position, hit.zombie, null, false, from) }
          break
        }
        if (m.what === 'gate') {
          const gate = this.zones?.gates.find(g => g.spec.id === m.id)
          if (gate && gate.state === 'closed') {
            this.zones!.open(gate)
            this.emit({ kind: 'door', position: this.zones!.nearestPoint(gate, this.player.body.position), radius: 30 })
            this.hud.notify(`${this.mateName(from)} opened ${gate.spec.zone}.`, 2.5)
            this.coop.send({ t: 'gate', id: gate.spec.id })
          }
        } else if (m.what === 'box') this.spinBox(from, m.guns)
        else if (m.what === 'box-take') this.box?.take()
        else if (m.what === 'part') { const part = this.parts.find(p => p.id === m.id); if (part) this.takePart(part, from) }
        else if (m.what === 'site') { const site = this.sites.get(m.build as BuildId); if (site) this.buildAt(site, from) }
        else if (m.what === 'power' && this.powerSwitch) this.workPower(this.powerSwitch)
        else if (m.what === 'trap') { const trap = this.traps[m.index]; if (trap && trap.state === 'idle' && this.power) { trap.start(); this.emit({ kind: 'pack-work', position: trap.point.clone(), radius: 20 }) } }
        else if (m.what === 'bottle') { const well = this.wells[m.index]; if (well?.takeBottle()) { this.bottles++; this.hud.notify(`${this.mateName(from)} took a bottle of ink (${this.bottles} of ${this.wells.length}).`, 2.5) } }
        else if (m.what === 'pour') this.pourInk(true)
        else if (m.what === 'seal') this.breakSeal(m.index, from)
        else if (m.what === 'portal') this.usePortal(from)
        else if (m.what === 'window') this.partnerRebuild(m.index, from)
        break
      case 'lure': this.partnerLures.push({ position: toVector(m.p), left: m.s }); break
      case 'shield':
        this.shield = { health: SHIELD.health }
        this.hud.notify('The shield is on your back: it takes hits from behind.', 3)
        this.zombieHud.shield(1)
        break
      // ---- both
      case 'revive':
        // On the host, a guest's revive of another guest is passed on.
        if (this.coop.role === 'host' && m.target !== undefined && m.target !== 0) {
          this.coop.send({ t: 'revive', by: m.by }, { to: m.target })
          const mate = this.mates.get(m.target)
          if (mate?.state) mate.state.dn = 0
        } else { this.getUp(); this.hud.notify(`${m.by ?? 'A teammate'} got you back up.`, 2.5) }
        break
      case 'fire': {
        // A teammate's shot: its tracer (green for the Ink Ray, red once upgraded) and its report where they stand.
        const o = toVector(m.o), e = toVector(m.e), ray = m.w === 'raygun'
        // Dead Ink weapons: a teammate's Ink Rocket is seen flying, not as a tracer (its burst comes as a blast).
        if (m.w === 'rocket') this.rockets.fire(o, e.clone().sub(o), rocketLoad({ name: 'rocket', packed: !!m.pk }), true)
        // A teammate's Ink Cannon blob flies here too, for the look (its burst comes as a blast).
        else if (m.w === 'cannon') this.blobs.fire(o, e.clone().sub(o), m.c ?? 0, !!m.pk, true)
        else this.bulletTrails.emit(o, e, ray ? 'pistol' : m.w as WeaponName, undefined, undefined, m.pk ? PACKED_TRACER : ray ? RAY_TRACER : undefined)
        this.audio.play({ kind: ray ? 'shot-raygun' : `shot-${m.w}`, position: o, radius: 55, packed: m.pk })
        if (this.coop.role === 'host' && m.from !== undefined) this.coop.send({ t: 'fire', by: m.from, o: m.o, e: m.e, w: m.w, pk: m.pk, c: m.c }, { skip: m.from })
        // Their stickman's gun kicks and flashes.
        this.mates.get(this.coop.role === 'host' ? from : m.by ?? 0)?.avatar.fired()
        break
      }
      case 'soul': {
        const well = this.wells[m.i]
        if (well) { const from = toVector(m.p); this.soulStreams?.emit(from, well); this.emit({ kind: 'soul', position: from, radius: 30 }) }
        break
      }
      case 'down': { const mate = this.mates.get(from); if (mate?.state) mate.state.dn = m.dn; break }
      case 'ping': {
        // A guest's ping reaches the host marked with who sent it; the host passes it on to the other guests.
        const { from: sender, ...ping } = m
        if (this.coop.role === 'host' && sender !== undefined) { ping.by = sender; this.coop.send(ping, { skip: sender }) }
        this.pings.receive(ping)
        break
      }
    }
  }

  private coopStatusChanged(status: CoopStatus) {
    this.coopStatus = status
    // Second Draft's machine is lit without power only when alone.
    this.setPower(this.power, false)
    if (status.kind === 'error' || status.kind === 'waiting' || status.kind === 'alone') {
      for (const id of [...this.mates.keys()]) this.dropMate(id)
      this.zombieHud.lastStand(null)
    }
    this.renderCoopPanel()
  }

  /** Someone joined or left: the host brings a newcomer up to date; whoever left goes. */
  private coopPeer(id: number, joined: boolean) {
    if (joined && this.coop.role === 'host') this.sendSync(id)
    if (!joined) this.dropMate(id)
    this.lobbyKey = ''
  }

  /** The host works out a guest's shot against its zombies, and sends back the points and hit markers. */
  private partnerShot(m: Extract<CoopMessage, { t: 'shot' }>, from: number) {
    const director = this.director
    if (!director) return
    const origin = toVector(m.o), direction = toVector(m.d).normalize()
    const shot: ShotType = { origin, direction, range: m.range, damage: m.damage, weapon: m.weapon, pelletIndex: m.pellet }
    const surface = this.player.world.raySurface(origin, direction, m.range)
    const struck = director.hitAll(shot, surface?.distance ?? m.range, m.scale, !!this.timers.instaKill, m.pierce)
    let points = 0, kills = 0, heads = 0
    for (const each of struck) {
      const head = each.reaction.zone === 'head'
      points += pointsForHit({ lethal: each.lethal, zone: each.reaction.zone })
      this.coop.send({ t: 'hit', pt: vec(each.reaction.point), dealt: each.dealt, id: each.zombie.id, head: head ? 1 : 0, lethal: each.lethal ? 1 : 0 }, { to: from })
      if (each.lethal) { kills++; if (head) heads++; this.partnerKills++; this.killed(each.zombie.position, each.zombie, null, head, from) }
    }
    if (points) this.coop.send({ t: 'award', n: this.timers.doublePoints ? points * 2 : points, k: kills, h: heads }, { to: from })
  }

  private partnerKnife(m: Extract<CoopMessage, { t: 'knife' }>, from: number) {
    if (this.storyOn) {
      // Get Back: a guest's cut or thrust, through everyone it reaches. The guest keeps its own score.
      const hits = this.director?.slash(toVector(m.o), toVector(m.f).normalize(), Math.min(4, m.range), Math.min(90, m.arc ?? 40), Math.min(400, m.damage), Math.min(5, m.most ?? 1)) ?? []
      for (const hit of hits) {
        this.coop.send({ t: 'hit', pt: vec(hit.reaction.point), dealt: hit.dealt, id: hit.zombie.id, head: 0, lethal: hit.lethal ? 1 : 0, g: GOON_KINDS.indexOf(hit.zombie.goon ?? 'younger') }, { to: from })
        if (hit.lethal) { this.partnerKills++; this.killed(hit.zombie.position, hit.zombie, null, false, from) }
        else if (m.dz && hit.zombie.goon === 'younger') this.director!.stun(hit.zombie, Math.min(2, m.dz))
      }
      return
    }
    const hit = this.director?.knife(toVector(m.o), toVector(m.f).normalize(), m.range, m.damage, !!this.timers.instaKill)
    if (!hit) return
    const points = pointsForHit({ lethal: hit.lethal, zone: hit.reaction.zone, knife: true })
    this.coop.send({ t: 'hit', pt: vec(hit.reaction.point), dealt: hit.dealt, id: hit.zombie.id, head: 0, lethal: hit.lethal ? 1 : 0 }, { to: from })
    if (hit.lethal) { this.partnerKills++; this.killed(hit.zombie.position, hit.zombie, null, false, from) }
    this.coop.send({ t: 'award', n: this.timers.doublePoints ? points * 2 : points, k: hit.lethal ? 1 : 0 }, { to: from })
  }

  /** A guest's grenade, doll, Ink Ray bolt, rocket or Deadline round going off: the host does the damage, the guest gets the points. */
  private partnerBlast(at: THREE.Vector3, radius: number, damage: number, from: number, kind?: BlastKind) {
    const director = this.director
    if (!director) return
    let points = 0, kills = 0
    const cannon = kind === 'cannon' || kind === 'deluge'
    for (const hit of director.blast(at, radius, damage)) {
      points += pointsForHit({ lethal: hit.lethal, explosive: true })
      if (hit.lethal && cannon) this.meltBody(hit.zombie)
      if (hit.lethal) { kills++; this.partnerKills++; this.killed(hit.zombie.position, hit.zombie, null, false, from) }
    }
    this.blastLook(at, radius, kind)
    // The other guests see it go off too.
    this.coop.send({ t: 'boom', p: vec(at), r: radius, k: kind }, { skip: from })
    const c = kind === 'doll' ? 'doll' : kind === 'bolt' || cannon ? 'wonder' : 'boom'
    if (points) this.coop.send({ t: 'award', n: this.timers.doublePoints ? points * 2 : points, k: kills, c }, { to: from })
  }

  /** The box spins for a player (the host 0, or a guest); its gun is for whoever paid. */
  private spinBox(by: number, guns: readonly WeaponName[] = []) {
    const box = this.box
    if (!box) return false
    if (box.state !== 'idle') { if (by !== 0) this.coop.send({ t: 'award', n: PRICES.box }, { to: by }); return false }
    const held = by === 0 ? this.weapons.slots : guns.map(name => ({ id: name, name, magazine: 0, reserve: 0 }))
    const teddy = box.uses >= BOX_TEDDY_AFTER && this.boxSpots.length > 1 && this.random() < BOX_TEDDY_CHANCE
    const result = rollBox(this.random, held)
    box.spin(result, teddy)
    this.boxOwner = by
    this.coop.send({ t: 'box', a: 'spin', r: { name: result.name, rarity: result.rarity, special: result.special }, teddy, by })
    this.emit({ kind: 'box-open', position: box.point.clone(), radius: 25 })
    this.sting('boxSpin')
    return true
  }

  /** The co-op part of the Dead Ink home card: invite a friend, or the state of joining one. */
  private buildCoopPanel(slot: HTMLElement) {
    const panel = document.createElement('div')
    panel.className = 'coop-panel'
    slot.append(panel)
    this.coopPanel = panel
    // The game mode, under the invite: the host's to choose, shown to guests as the host set it.
    const label = document.createElement('label')
    label.className = 'dead-ink-mode'
    label.textContent = 'Game '
    const select = document.createElement('select')
    for (const [value, info] of Object.entries(MODES)) {
      const option = document.createElement('option')
      option.value = value; option.textContent = info.label; option.title = info.blurb
      select.append(option)
    }
    select.value = this.mode
    select.addEventListener('change', () => { if (isMode(select.value)) this.setMode(select.value, true) }, { signal: this.abort.signal })
    label.append(select)
    this.modeSelect = select
    // The map, for the player-against-player modes (zombies is played on the compound).
    const mapLabel = document.createElement('label')
    mapLabel.className = 'dead-ink-mode'
    mapLabel.textContent = 'Map '
    const maps = document.createElement('select')
    for (const [value, text] of [['compound', MAP_NAME], ['city', 'Paper Street (player against player)']]) {
      const option = document.createElement('option')
      option.value = value; option.textContent = text
      maps.append(option)
    }
    maps.value = this.arena
    maps.addEventListener('change', () => this.setArena(maps.value === 'city' ? 'city' : 'compound', true), { signal: this.abort.signal })
    mapLabel.append(maps)
    // What Start starts, chosen where Start is pressed: the game, then its map, as Call of Duty asks it.
    const choice = document.createElement('div')
    choice.className = 'dead-ink-game'
    // The two lists stay as what is set (and for a keyboard); the player chooses on a screen of cards.
    this.gamePicker = new GamePicker({
      mode: () => this.mode, arena: () => this.arena, canPick: () => !this.isGuest,
      setMode: mode => { if (mode !== this.mode) this.setMode(mode, true) },
      setArena: arena => { if (arena !== this.arena) this.setArena(arena, true) },
    }, this.abort.signal)
    choice.append(this.gamePicker.button, label, mapLabel)
    // The same choice on the scores after a game, so the next game can be a different one without anyone leaving
    // the room: pick it here, press Play again, and the party is taken along.
    const actions = document.querySelector('.menu-gameover-actions')
    if (actions) {
      const next = document.createElement('button')
      next.type = 'button'; next.className = 'menu-secondary over-change'
      next.addEventListener('click', () => this.gamePicker?.open(), { signal: this.abort.signal })
      actions.prepend(next)
      this.overChange = next
      this.abort.signal.addEventListener('abort', () => next.remove())
    }
    const start = document.querySelector('#walk-start')
    if (start?.parentElement) start.insertAdjacentElement('beforebegin', choice)
    else slot.append(choice)
    this.abort.signal.addEventListener('abort', () => choice.remove())
    this.arenaSelect = maps
    this.syncPickers()
    this.abort.signal.addEventListener('abort', () => { label.remove(); mapLabel.remove() })
    this.multiplayer = new MultiplayerPanel(slot, {
      join: (code, seed) => { location.href = `${location.pathname}?mode=zombies&join=${encodeURIComponent(code)}${seed ? `&seed=${seed}` : ''}` },
      seed: () => this.seed,
      canHost: () => !this.isGuest,
      mode: () => this.mode,
      isPublic: () => this.publicGame,
      setPublic: on => { this.publicGame = on; try { localStorage.setItem('dead-ink-public', on ? '1' : '0') } catch { /* not saved */ } this.tellLobby() },
      rulesChanged: () => this.sendSync(),
      ownCode: () => this.coop.code,
      openGame: () => new Promise<string>(resolve => {
        const room = () => { const now = this.coopStatus; return now.kind === 'waiting' || now.kind === 'paired' || now.kind === 'alone' ? now.code : '' }
        if (room()) { resolve(room()); return }
        if (this.coopStatus.kind === 'idle' || this.coopStatus.kind === 'error') this.coop.open()
        const began = performance.now()
        const timer = setInterval(() => {
          if (!room() && this.coopStatus.kind !== 'error' && performance.now() - began < 9000 && !this.abort.signal.aborted) return
          clearInterval(timer)
          resolve(room())
        }, 150)
      }),
    }, this.abort.signal)
    // A friend's invite from Solo Hub: a pop-up with Join, here on the menu or in the middle of a game.
    const prompt = new InvitePrompt((code, seed) => { location.href = `${location.pathname}?mode=zombies&join=${encodeURIComponent(code)}${seed ? `&seed=${seed}` : ''}` }, this.abort.signal)
    hubBridge()?.onInvite(invite => { if (!this.abort.signal.aborted) prompt.show(invite, this.coop.code) })
    this.renderCoopPanel()
  }

  /** The two pickers by the Start button show what will be played. Zombies has one map so far; a guest follows the host. */
  private syncPickers() {
    this.gamePicker?.sync()
    if (this.overChange) {
      const map = this.pvp && this.arena === 'city' ? 'Paper Street' : MAP_NAME
      this.overChange.textContent = this.isGuest ? `Next: ${MODES[this.mode].label} on ${map} (the host picks)` : `Next: ${MODES[this.mode].label} on ${map} · Change`
    }
    if (this.modeSelect) { this.modeSelect.value = this.mode; this.modeSelect.disabled = this.isGuest }
    if (this.arenaSelect) { this.arenaSelect.value = this.pvp ? this.arena : 'compound'; this.arenaSelect.disabled = this.isGuest || !this.pvp }
  }

  /** Tell the relay what this game is, for the public list (or that it is not on it). Only a host's word counts there. */
  private tellLobby() {
    this.lobbyTold = 8
    this.coop.describe({ public: this.publicGame, name: this.playerName, mode: MODES[this.mode].label,
      map: this.inCity ? 'Paper Street' : MAP_NAME, started: this.player.hasStarted && this.state.phase === 'active' })
  }

  /** Change the PvP map, as the mode is changed: the host's choice, followed by the guests, and a new match if one is on. */
  private setArena(arena: 'compound' | 'city', mine: boolean) {
    if (mine && this.isGuest) { this.syncPickers(); return }
    const changed = arena !== this.arena
    this.arena = arena
    this.syncPickers()
    if (mine) { try { localStorage.setItem('dead-ink-arena', arena) } catch { /* not saved */ } }
    if (!changed) return
    if (mine) this.sendSync()
    // The host's own change sets the whole game up again for it, started or still at the menu (Start then begins
    // the game that was chosen); a guest already playing is moved across.
    if (this.pvp && this.ready && this.state.phase === 'active' && (mine || this.player.hasStarted)) { if (mine) this.restart(); else this.pvpBegin() }
  }

  /**
   * The host started another game: a rematch, or a different game or map. Everyone in the room goes with it, so a
   * party stays a party from one game to the next. Someone playing stays in, set down at the start of the new
   * game; someone looking at the scores or a menu finds the new game waiting behind Resume.
   */
  private followGame(g: unknown) {
    if (!this.isGuest || typeof g !== 'number' || g === this.hostGame) return
    const first = this.hostGame < 0
    this.hostGame = g
    if (first || !this.ready || !this.player.hasStarted) return
    this.restart(this.player.playing)
    this.hud.notify(`${this.mateName(0)} started ${MODES[this.mode].label}.`, 3.5)
  }

  /** Change the mode. The host's change goes to the guests and, mid-game, starts the new mode for everyone. */
  private setMode(mode: GameMode, mine: boolean) {
    if (mine && this.isGuest) { this.syncPickers(); return }
    const changed = mode !== this.mode
    this.mode = mode
    this.syncPickers()
    if (!changed) return
    if (mine) this.sendSync()
    if (this.ready && this.state.phase === 'active' && (mine || this.player.hasStarted)) { if (mine) this.restart(); else this.pvpBegin() }
  }

  private renderCoopPanel() {
    const panel = this.coopPanel
    if (!panel) return
    this.multiplayer?.sync()
    void this.multiplayer?.refresh()
    this.tellLobby()
    const s = this.coopStatus
    const name = `<label class="coop-name">Your name <input maxlength="16" value="${this.playerName.replace(/"/g, '')}" aria-label="Your name"></label>`
    const escapeHtml = (text: string) => text.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)
    let body: string
    // In Solo Hub nobody needs the link: friends are invited from the list below, or told the code. The link stays
    // in the page (the hub reads it to give a party its Join button), out of the way.
    const inHub = !!hubBridge()
    const linkBox = (link: string) => `<div class="coop-link${inHub ? ' tucked' : ''}"><input readonly value="${escapeHtml(link)}" aria-label="Invite link"><button type="button" class="coop-copy">Copy</button></div>`
    const codeLine = (code: string) => `<p class="coop-open"><strong>Your game is open.</strong> Invite friends from the list below, or tell them your code: <b class="coop-code">${escapeHtml(code)}</b></p>`
    if (s.kind === 'idle') body = inHub
      ? `<button type="button" class="coop-invite">Open a game</button><p>Or just press Invite next to a friend below: that opens one for you.</p>`
      : `<button type="button" class="coop-invite">Open a game</button><p>You get a link to send to friends. In Solo Hub your party gets a Join button by itself.</p>`
    else if (s.kind === 'connecting') body = '<p>Connecting…</p>'
    else if (s.kind === 'waiting') body = inHub
      ? `${codeLine(s.code)}${linkBox(s.link)}<p>Waiting for someone to join… <button type="button" class="coop-cancel">Close my game</button></p>`
      : `<p><strong>Send this link to your friend:</strong></p>${linkBox(s.link)}<p>Waiting for them to open it… <button type="button" class="coop-cancel">Cancel</button></p>`
    else if (s.kind === 'paired') body = (s.role === 'host'
      ? `${inHub ? codeLine(s.code) : '<p><strong>Invite link</strong> (send it to your friends):</p>'}${linkBox(s.link)}<div class="coop-players"></div><p class="coop-wait">Everyone here? Only you, the host, can start.</p><button type="button" class="coop-start">Start game</button>`
      : '<div class="coop-players"></div><p class="coop-wait"></p><button type="button" class="coop-start" hidden>Join the game</button>')
    else if (s.kind === 'alone') body = '<p>Joined. Waiting for your friend\'s game…</p>'
    else body = `<p class="coop-error">${escapeHtml(s.reason)}</p><button type="button" class="coop-invite">Try again</button>`
    panel.innerHTML = `<h3>Your game</h3>${name}${body}`
    this.lobbyKey = ''
    this.renderLobby()
    panel.querySelector<HTMLInputElement>('.coop-name input')?.addEventListener('change', event => {
      try { localStorage.setItem('dead-ink-name', (event.target as HTMLInputElement).value.trim().slice(0, 16)) } catch { /* private window */ }
    })
    panel.querySelector('.coop-invite')?.addEventListener('click', () => {
      const join = new URLSearchParams(location.search).get('join')
      this.coop.open(s.kind === 'error' && join ? join : undefined)
    })
    panel.querySelector('.coop-start')?.addEventListener('click', () => document.querySelector<HTMLElement>('#walk-start')?.click())
    panel.querySelector('.coop-cancel')?.addEventListener('click', () => { this.coop.close(); this.coopStatusChanged({ kind: 'idle' }) })
    panel.querySelector('.coop-copy')?.addEventListener('click', event => {
      const input = panel.querySelector<HTMLInputElement>('.coop-link input')!
      void navigator.clipboard?.writeText(input.value).catch(() => { input.select(); document.execCommand('copy') })
      ;(event.target as HTMLButtonElement).textContent = 'Copied'
    })
  }

  /** The co-op lobby: who is here, in their colours, the host first. Cheap when nothing changed. */
  private renderLobby() {
    const list = this.coopPanel?.querySelector<HTMLElement>('.coop-players')
    if (!list) return
    const players = [{ id: this.coop.id, name: this.playerName, me: true }, ...this.matesHere().map(mate => ({ id: mate.id, name: mate.state.name, me: false }))]
      .sort((a, b) => a.id - b.id)
    // A guest can join once the host's game is running (its ticks are arriving); until then it waits for the host.
    const hostMate = this.matesHere().find(mate => mate.id === 0)
    const hostStarted = this.coop.role !== 'host' && !!this.lastTick && ((this.lastTick.r ?? 0) > 0 || hostMate?.state.ps === 0)
    const key = players.map(player => `${player.id}:${player.name}`).join('|') + `|${this.coop.peers.size}|${hostStarted}`
    if (key === this.lobbyKey) return
    this.lobbyKey = key
    const clean = (text: string) => text.replace(/[<>&"]/g, '')
    // Guests who joined but have not said their name yet still count.
    const waiting = this.coop.role === 'host' ? Math.max(0, this.coop.peers.size - (players.length - 1)) : 0
    // A guest hears the host's name only once the game runs; until then the host still has their line.
    const hostMissing = this.coop.role !== 'host' && !players.some(player => player.id === 0)
    const empty = Math.max(0, 4 - players.length - waiting - (hostMissing ? 1 : 0))
    list.innerHTML = `<strong>Players ${players.length + waiting + (hostMissing ? 1 : 0)} of 4</strong><ul>${players.map(player =>
      `<li style="--tag: ${PLAYER_CSS[player.id] ?? PLAYER_CSS[0]}">${clean(player.name)}${player.id === 0 ? ' (host)' : ''}${player.me ? ' · you' : ''}</li>`).join('')}${
      Array.from({ length: waiting }, () => '<li class="joining">Friend connected</li>').join('')}${
      hostMissing ? `<li style="--tag: ${PLAYER_CSS[0]}">The host (host)</li>` : ''}${
      Array.from({ length: empty }, () => '<li class="joining">Waiting for a friend…</li>').join('')}</ul>`
    if (this.coop.role !== 'host') {
      const host = players.find(player => player.id === 0)?.name ?? 'the host'
      const wait = this.coopPanel?.querySelector<HTMLElement>('.coop-wait')
      const join = this.coopPanel?.querySelector<HTMLButtonElement>('.coop-start')
      if (wait) wait.textContent = hostStarted ? `${clean(host)} started. Join them!` : `Waiting for ${clean(host)} to start the game…`
      if (join) join.hidden = !hostStarted
    }
  }

  private removeSolid(owner: THREE.Object3D) {
    const old = this.solids.get(owner)
    if (!old) return
    this.player.world.removeObject(old)
    this.solids.delete(owner)
  }

  /**
   * What a ping points at, along the view: a zombie under the crosshair, else the station, part or power-up
   * the view passes closest to (within a few degrees, and not far behind the first wall), else the spot where
   * the view meets the ground or a wall.
   */
  private pingTarget(origin: THREE.Vector3, direction: THREE.Vector3): PingTarget | null {
    const dir = direction.clone().normalize()
    const wall = this.player.world.raySurface(origin, dir, 120)?.distance ?? 120
    // A zombie: the nearest living body close to the line of sight, in front of the wall.
    let enemy: Zombie | null = null, enemyAlong = Infinity
    for (const zombie of this.director?.zombies ?? []) {
      if (zombie.state !== 'chase') continue
      const chest = zombie.position.clone().setY(zombie.position.y + 1.1 * (zombie.boss ? BOSS.scale : 1))
      const to = chest.clone().sub(origin), along = to.dot(dir)
      if (along <= 0.5 || along > wall + 0.6) continue
      const off = to.addScaledVector(dir, -along).length()
      if (off < (zombie.boss ? 1.6 : 0.85) + along * 0.012 && along < enemyAlong) { enemy = zombie; enemyAlong = along }
    }
    if (enemy) return { kind: 'enemy', id: enemy.id, label: enemy.brute?.devil ? 'The Devil' : enemy.brute?.editor ? 'The Editor' : enemy.boss ? 'The Brute' : 'Zombie',
      position: enemy.position.clone().setY(enemy.position.y + (enemy.boss ? BOSS.scale * 1.95 : 1.95)) }
    // Things you can use or pick up.
    // Each with what a double ping on it says: never danger, only what to do with it.
    const items: { point: THREE.Vector3; label: string; urge: string }[] = []
    for (const buy of this.wallBuys) items.push({ point: buy.point, label: WEAPON_RULES[buy.weapon].label, urge: 'Buy this' })
    if (this.box) items.push({ point: this.box.point, label: 'Mystery Box', urge: 'Hit the box' })
    for (const machine of this.perkMachines) items.push({ point: machine.point, label: PERKS[machine.kind].name, urge: 'Drink this' })
    if (this.pack && this.packBuilt) items.push({ point: this.pack.point, label: 'Pack-a-Punch', urge: 'Upgrade here' })
    for (const site of this.sites.values()) if (!site.complete || (site.build === 'shield' && this.shieldOnBench)) items.push({ point: site.point, label: site.build === 'shield' ? 'Workbench' : 'Pack-a-Punch spot', urge: site.complete ? 'Take the shield' : 'Build here' })
    if (this.dollBuy) items.push({ point: this.dollBuy.point, label: 'Ink Dolls', urge: 'Buy this' })
    if (this.powerSwitch && this.powerSwitch.state !== 'on') items.push({ point: this.powerSwitch.point, label: 'Power switch', urge: 'Turn it on' })
    for (const part of this.parts) if (part.root.visible) items.push({ point: part.point, label: PARTS[part.id].label, urge: 'Pick this up' })
    for (const drop of this.powerups.active) items.push({ point: drop.position.clone().setY(drop.position.y + 0.8), label: POWERUP_INFO[drop.kind].label, urge: 'Grab it' })
    for (const gate of this.zones?.gates ?? []) if (gate.state === 'closed') items.push({ point: this.zones!.nearestPoint(gate, origin).setY(origin.y - 0.4), label: `Door to ${gate.spec.zone}`, urge: 'Open this' })
    let item: { point: THREE.Vector3; label: string; urge: string } | null = null, best = Infinity
    for (const candidate of items) {
      const to = candidate.point.clone().sub(origin), along = to.dot(dir)
      if (along <= 0.3 || along > Math.min(80, wall + 2.5)) continue
      const angle = to.angleTo(dir)
      if (angle < THREE.MathUtils.degToRad(5) + 0.5 / along && angle < best) { best = angle; item = candidate }
    }
    if (item) return { kind: 'item', label: item.label, urge: item.urge, position: item.point.clone() }
    if (wall >= 120) return null
    return { kind: 'spot', position: origin.clone().addScaledVector(dir, wall - 0.05) }
  }

  /**
   * A part found (by anyone; parts are the team's): a toast saying which part of how many and where it goes,
   * and that spot marked in the ping style for a few seconds.
   */
  private partGained(id: PartId, found: string) {
    const build = PARTS[id].build, state = this.buildState()
    this.hud.notify(`${found} ${partToast(id, partsGot(state, build), BUILDS[build].parts.length)}`, 5, true)
    const spot = this.buildSpot(build)
    if (spot) this.pings.show({ kind: 'item', label: build === 'shield' ? 'Workbench' : build === 'pack' ? 'Pack-a-Punch spot' : 'Power switch', position: spot }, 6)
  }

  /** Where a build goes together. */
  private buildSpot(build: BuildId) { return build === 'power' ? this.powerSwitch?.point ?? null : this.sites.get(build)?.point ?? null }

  /** How the buildables stand, for the guidance (build-guide.ts). */
  private buildState(): BuildState {
    const placed: BuildState['placed'] = {}
    for (const [build, site] of this.sites) placed[build] = [...site.placed]
    return { carried: [...this.carried], placed, power: this.powerSwitch?.state ?? 'broken', packBuilt: this.packBuilt, shieldWaiting: this.shieldOnBench && !this.shield }
  }

  /** The mini map's build spots: the shield's workbench (unless you wear the shield and none waits), the Pack-a-Punch's outline until it stands. */
  get buildSpots() {
    const spots: { build: string; point: THREE.Vector3 }[] = []
    const bench = this.sites.get('shield'), pack = this.sites.get('pack')
    if (bench && (!this.shield || this.shieldOnBench)) spots.push({ build: 'shield', point: bench.point })
    if (pack && !this.packBuilt) spots.push({ build: 'pack', point: pack.point })
    return spots
  }

  /** Every frame: the spots glow while the team holds their parts, and the hint shows the way to a build that is ready. */
  private updateBuildGuide() {
    const state = this.buildState()
    for (const site of this.sites.values()) site.setGlow(siteWanted(state, site.build))
    const guide = this.player.playing && this.state.phase === 'active' && !this.down ? buildGuide(state) : null
    this.buildGuideView.update(this.camera.perspective, guide, guide ? this.buildSpot(guide.build) : null)
  }

  /** A challenge done: a short toast with what it unlocked. */
  private toastUnlocks(list: ChallengeUnlock[]) { if (list.length) this.hud.notify(list.map(u => u.title).join(' · '), 4, true) }

  /** Volumes and mute from the settings store: master x music for the songs, master x effects for the rest. */
  private applySettings() {
    const s = getSettings()
    // Blood: red, black ink, or off (the ink gore goes with it when off).
    const blood = (s as { blood?: 'red' | 'ink' | 'off' }).blood ?? 'red'
    this.blood.setMode(blood)
    if (this.director) this.director.gore.root.visible = blood !== 'off'
    this.audio.setMuted(s.muted); this.music.setMuted(s.muted)
    this.audio.setVolume(volumeFor(s, 'effects')); this.music.setVolume(volumeFor(s, 'music'))
  }

  private useDollWall(buy: DollBuy) {
    if (!this.isActive() || !this.canReach(buy.point, buy.root) || this.dollCount >= DECOY.carry || !this.spend(DECOY.price)) return false
    this.dollCount = DECOY.carry
    this.hud.notify('Ink Dolls: throw one with E and every zombie goes for it.', 3)
    this.emit({ kind: 'pickup', position: this.player.body.position.clone(), radius: 2 })
    this.invalidate()
    return true
  }

  /** Throw an Ink Doll: it lands on its feet and bangs its cymbals until it goes off. */
  throwDoll() {
    if (!this.isActive() || this.revive.down || this.dollCount <= 0 || this.dollCooldown > 0) return false
    this.dollCount--
    this.dollCooldown = DECOY.cooldown
    const doll = inkDoll()
    doll.scale.setScalar(0.8)
    this.weapons.throwItem(doll)
    this.throwLater(this.dolls)
    return true
  }

  /** Launch from the camera when the hand lets go, the way you are looking then. */
  private throwLater(into: Grenades) {
    this.pendingThrows.push({ timer: THROW_RELEASE, launch: () => {
      const camera = this.camera.perspective
      const forward = camera.getWorldDirection(new THREE.Vector3())
      const origin = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(forward, 0.45).add(new THREE.Vector3(0, -0.05, 0))
      into.throw(origin, forward, this.player.body.velocity.clone().multiplyScalar(0.5))
      this.emit({ kind: 'grenade-throw', position: origin, radius: 6 })
    } })
  }

  /** The doll goes off among the crowd it drew: three times a zombie's health, so nothing near it lives. */
  private dollBlast(at: THREE.Vector3) {
    const director = this.director
    if (!director) return
    this.coopBlast(at, DECOY.radius, this.blastDamage('dollBlast'), 'doll')
    if (this.isGuest) return
    const damage = zombieHealth(this.rounds.round) * DIFFICULTY[this.difficulty].health * 3
    for (const hit of director.blast(at, DECOY.radius, damage)) {
      this.award(pointsForHit({ lethal: hit.lethal, explosive: true }))
      this.hits.hit(hit.reaction.point, hit.dealt, hit.zombie.id, false, hit.lethal)
      if (hit.lethal) { this.state.kills++; this.stats.dollKills++; this.killed(hit.zombie.position, hit.zombie) }
    }
    this.explosions.emit(at, DECOY.radius)
    this.emit({ kind: 'grenade-blast', position: at.clone(), radius: 120 })
  }

  private useWall(buy: WallBuy) {
    if (!this.isActive() || !this.canReach(buy.point, buy.root)) return false
    if (this.timers.deathMachine) { this.hud.notify('Not while you hold the Death Machine.', 2, true); return false }
    const offer = wallOffer(buy.weapon, buy.price, this.weapons.slots)
    if (offer.kind === 'full' || !this.spend(offer.cost)) return false
    if (offer.kind === 'buy') this.weapons.give(freshWeapon(`wall-${buy.weapon}-${Math.floor(this.state.elapsed * 1000)}`, buy.weapon))
    else {
      const capacity = WEAPON_RULES[buy.weapon].capacity
      this.weapons.refill(buy.weapon, capacity, capacity * RESERVE_MAGAZINES)
      this.hud.notify(`${WEAPON_RULES[buy.weapon].label} ammo refilled.`, 2)
    }
    this.emit({ kind: 'pickup', position: this.player.body.position.clone(), radius: 2 })
    this.invalidate()
    return true
  }

  private maxHealth() { return this.perks.has('thickInk') ? PLAYER_HEALTH.thickInk : PLAYER_HEALTH.base }

  private applyPerks() {
    this.weapons.reloadScale = this.perks.has('quickDip') ? PERK_EFFECT.reloadScale : 1
    this.weapons.fireScale = this.perks.has('doubleLine') ? PERK_EFFECT.fireScale : 1
    // Long Stroke: sprint for as long as you like.
    this.player.unlimitedSprint = this.perks.has('longStroke')
  }

  private buyPerk(machine: PerkMachine) {
    const perk = PERKS[machine.kind]
    if (!this.isActive() || !this.canReach(machine.point, machine.root)) return false
    // Every refusal says why: a machine that ignores F reads as a broken one.
    const refusal = this.timers.deathMachine ? 'Not while you hold the Death Machine.'
      : this.pendingPerk ? 'Finish the one you are drinking first.'
      : !this.power && !this.soloDraft(machine.kind) ? 'No power. Find the power switch.'
      : this.perks.has(machine.kind) ? `You already have ${perk.name}.`
      : this.perks.size >= PERK_LIMIT ? `You can hold ${PERK_LIMIT} perks.` : null
    if (refusal) { this.hud.notify(refusal, 2.5, true); return false }
    if (!this.spend(perk.cost)) return false
    // Drink it: the gun goes down, the bottle comes up, the perk works once it is empty.
    this.weapons.cancel(); this.aiming = false
    this.bottle.drink(machine.kind)
    this.emit({ kind: 'perk-jingle', position: machine.point.clone(), radius: 14, voice: machine.kind })
    this.interactionTime = PerkBottle.SECONDS
    this.pendingPerk = { kind: machine.kind, timer: PerkBottle.SECONDS * 0.8 }
    this.emit({ kind: 'perk-drink', position: this.player.body.position.clone(), radius: 5 })
    this.invalidate()
    return true
  }

  private grantPerk(kind: PerkKind) {
    this.perks.add(kind)
    this.applyPerks()
    if (kind === 'spareNib') {
      const snapshot = this.heldWeapons ?? this.weapons.snapshot()
      if (snapshot.slots.length < 3) snapshot.slots.push(null)
      if (!this.heldWeapons) this.weapons.restore(snapshot)
    }
    this.zombieHud.perks([...this.perks])
    this.zombieHud.announce(PERKS[kind].name, 2, PERKS[kind].css)
  }

  /** Going down costs every perk, and Spare Nib's third gun with it, as in Call of Duty. */
  private losePerks() {
    if (this.perks.has('spareNib')) {
      const snapshot = this.heldWeapons ?? this.weapons.snapshot()
      if (snapshot.slots.length > 2) {
        snapshot.slots.length = 2
        if (snapshot.selected >= 2) snapshot.selected = 0
        if (!this.heldWeapons) this.weapons.restore(snapshot)
      }
    }
    this.perks.clear()
    this.applyPerks()
    this.zombieHud.perks([])
  }

  /** Second Draft: instead of dying, get back up with your perks gone and the zombies around you knocked back. */
  private selfRevive() {
    this.losePerks()
    this.state.health = PLAYER_HEALTH.base
    // Untouchable while down and for a moment after getting up.
    this.reviveGrace = REVIVE.seconds + PERK_EFFECT.reviveGrace
    this.director?.shove(this.player.body.position, PERK_EFFECT.reviveShove, 1.5)
    this.revive.start()
    this.weapons.cancel(); this.cancelInput()
    this.player.movementLocked = true
    this.player.body.velocity.set(0, 0, 0)
    this.audio.play({ kind: 'player-fall' })
    if (!this.hud.reducedMotion) this.zombieHud.revive()
    this.zombieHud.announce('Second Draft!', 2.4, PERKS.secondDraft.css)
  }

  /** Put the gun in hand into the Pack-a-Punch; or take the upgraded one back out. */
  private usePack(pack: PackAPunch) {
    if (!this.isActive() || !this.packBuilt || !this.canReach(pack.point, pack.root)) return false
    if (!this.power && pack.state === 'idle') { this.hud.notify('No power. Find the power switch.', 2.5, true); return false }
    if (pack.state === 'ready') {
      const item = pack.take()
      if (!item) return false
      this.weapons.give(item)
      this.emit({ kind: 'pickup', position: this.player.body.position.clone(), radius: 2 })
      this.invalidate()
      return true
    }
    const current = this.weapons.current
    const cost = current ? packCost(current) : null
    if (pack.state !== 'idle' || !current || current.special === 'deathMachine' || cost === null || this.timers.deathMachine || !this.spend(cost)) return false
    // The gun goes in: your hands move to your other gun, or stay empty, until it comes out.
    const snapshot = this.weapons.snapshot()
    snapshot.slots[snapshot.selected] = null
    const other = snapshot.slots.findIndex(Boolean)
    if (other >= 0) snapshot.selected = other
    this.weapons.restore(snapshot)
    const level = (current.packed ? current.packLevel ?? 1 : 0) + 1
    const upgraded = { ...current, id: `${current.id}-packed${level}`, packed: true, packLevel: level }
    const capacity = weaponRules(upgraded).capacity
    pack.insert({ ...upgraded, magazine: capacity, reserve: current.special === 'rayGun' ? INK_RAY.packedReserve : spareAmmo(upgraded) })
    this.emit({ kind: 'pack-work', position: pack.point.clone(), radius: 30 })
    this.invalidate()
    return true
  }

  /**
   * Zombies are solid to you, as in Call of Duty: walk into one and you stop; get surrounded and you are
   * boxed in. Runs after both have moved; a push never takes you into a wall.
   */
  /**
   * Co-op blasts: the guest's go to the host (which does the damage and pays the guest) and are drawn
   * here; the host's are drawn on the guest's screen too.
   */
  private coopBlast(at: THREE.Vector3, radius: number, damage: number, kind?: BlastKind) {
    if (!this.paired) return
    if (this.isGuest) {
      this.coop.send({ t: 'blast', p: vec(at), r: radius, dmg: damage, k: kind })
      this.blastLook(at, radius, kind)
    } else this.coop.send({ t: 'boom', p: vec(at), r: radius, k: kind })
  }

  /**
   * What each kind of blast deals, the same numbers the host uses for its own. A frag's is fixed, as in Call
   * of Duty (grenades.ts); the Ink Doll's and the Ink Ray's still rise with the round, as their wonder does.
   */
  private blastDamage(kind: string) {
    const health = zombieHealth(this.rounds.round) * DIFFICULTY[this.difficulty].health
    return kind === 'dollBlast' ? health * 3 : kind === 'boltBurst' ? Math.max(1500, health * 1.6) : GRENADE.damage
  }

  /** How a blast shows: a frag's burst (the Ink Doll's and the Ink Ray's too, as before), a rocket's, a Deadline round's pop. */
  private blastLook(at: THREE.Vector3, radius: number, kind: BlastKind = 'grenade') {
    if (kind === 'cannon' || kind === 'deluge') { this.cannonLook(at, radius, kind === 'deluge'); return }
    this.explosions.emit(at, kind === 'round' ? DEADLINE_ROUND.look : radius)
    this.emit({ kind: kind === 'rocket' ? 'rocket-boom' : kind === 'round' ? 'round-burst' : 'grenade-blast', position: at.clone(), radius: kind === 'rocket' ? 160 : 120 })
  }

  private blockByZombies() {
    const body = this.player.body, feet = body.position
    const push = new THREE.Vector3()
    for (const zombie of this.director?.zombies ?? []) {
      if (zombie.state !== 'chase' || zombie.rise > 0 || zombie.climb || this.director?.flyers.owns(zombie)) continue
      if (Math.abs(zombie.position.y - feet.y) > 1.2) continue
      const reach = PLAYER_BODY + ZOMBIE_BODY * (zombie.boss ? BOSS.scale : 1)
      const dx = feet.x - zombie.position.x, dz = feet.z - zombie.position.z, d = Math.hypot(dx, dz)
      if (d >= reach) continue
      if (d < 1e-4) push.x += reach; else { push.x += dx / d * (reach - d); push.z += dz / d * (reach - d) }
    }
    if (push.lengthSq() < 1e-8) return
    const target = feet.clone().add(push)
    this.pushCapsule.start.copy(target).y += 0.3 + 0.05
    this.pushCapsule.end.copy(target).y += 1.74 - 0.3
    if (!this.player.world.fits(this.pushCapsule)) return
    feet.copy(target)
    // Stop pressing on into them.
    const into = push.clone().normalize(), along = body.velocity.x * into.x + body.velocity.z * into.z
    if (along < 0) { body.velocity.x -= into.x * along; body.velocity.z -= into.z * along }
    this.camera.perspective.position.x += push.x
    this.camera.perspective.position.z += push.z
  }

  /** Make something solid to the player: an invisible box around it in the collision world. */
  /**
   * Level ground near `near` for something round standing in the open (an inkwell): the whole base flat,
   * on the ground rather than half on a platform's lip, with room around it. Rings out to 6 m.
   */
  private levelGround(near: THREE.Vector3, radius: number) {
    const world = this.player.world, probe = new THREE.Vector3(), room = new Capsule()
    for (let ring = 0; ring <= 8; ring++) {
      const steps = ring ? ring * 6 : 1
      for (let s = 0; s < steps; s++) {
        const angle = s / steps * Math.PI * 2, x = near.x + Math.cos(angle) * ring * 0.75, z = near.z + Math.sin(angle) * ring * 0.75
        const floor = world.floor(probe.set(x, near.y + 0.6, z), 0.6, 1.5)
        if (!Number.isFinite(floor) || Math.abs(floor - near.y) > 0.3) continue
        let level = true
        for (let i = 0; i < 8 && level; i++) {
          const around = world.floor(probe.set(x + Math.cos(i * Math.PI / 4) * radius, floor + 0.5, z + Math.sin(i * Math.PI / 4) * radius), 0.5, 0.6)
          level = Number.isFinite(around) && Math.abs(around - floor) < 0.04
        }
        room.start.set(x, floor + radius + 0.05, z); room.end.set(x, floor + 1.6, z); room.radius = radius
        if (level && world.fits(room)) return new THREE.Vector3(x, floor, z)
      }
    }
    return null
  }

  private makeSolid(owner: THREE.Object3D, size: [number, number, number], offset: [number, number, number]) {
    const old = this.solids.get(owner)
    if (old) this.player.world.removeObject(old)
    const box = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }))
    box.name = `${owner.name} · solid`
    // Solid to walk into only: bullets, sight lines and the reach test for its own prompt pass through.
    box.userData.blocksSight = false
    box.userData.blocksShots = false
    owner.updateWorldMatrix(true, false)
    box.position.set(...offset).applyMatrix4(owner.matrixWorld)
    box.quaternion.copy(owner.getWorldQuaternion(new THREE.Quaternion()))
    box.updateMatrixWorld(true)
    this.player.world.addObject(box)
    this.solids.set(owner, box)
  }

  /** The menu theme over menus, nothing in a round, the Brute's track while it lives, the requiem after death. */
  private updateMusic() {
    this.music.setMode(this.state.phase === 'dead' ? 'dead' : !this.player.playing ? 'menu' : this.liveBoss() ? 'boss' : 'play')
  }

  /**
   * The living boss whose health bar shows: the Editor before the Brute (`editor` false: the Brute alone). A
   * guest has no Brute of its own: its bosses are the host's, drawn from the snapshot.
   */
  private liveBoss(editor = true): Zombie | null {
    if (!this.isGuest) return editor && this.devil?.state === 'chase' ? this.devil : editor && this.editor?.state === 'chase' ? this.editor : this.bruteHunting ? this.brute : null
    const bosses = this.director?.zombies.filter(z => z.brute && z.state === 'chase') ?? []
    return (editor ? bosses.find(z => z.brute!.editor) : undefined) ?? bosses.find(z => !z.brute!.editor) ?? null
  }

  /**
   * The Easter egg: three little ink skulls hidden about the compound. Touch one and it hums; touch all
   * three in one game and the hidden song plays, as Call of Duty's maps hide theirs.
   */
  private placeSkulls() {
    const graph = this.graph!, taken: THREE.Vector3[] = []
    for (const [x, y, z] of SKULL_PLACES) {
      const node = graph.nearest(new THREE.Vector3(x, y, z), 4)
      if (node < 0) continue
      graph.flow([graph.point(node)])
      const [spot] = findWallSpots(graph, this.player.world, this.random, { count: 1, near: 0, far: 12, spacing: 4, avoid: taken })
      const at = spot ? spot.wall.clone().addScaledVector(spot.normal, 0.18).setY(spot.stand.y) : graph.point(node)
      taken.push(at.clone())
      const skull = inkSkull()
      skull.position.copy(at)
      if (spot) skull.rotation.y = Math.atan2(spot.normal.x, spot.normal.z)
      this.scene.add(skull)
      this.skulls.push({ object: skull, found: false })
    }
  }

  private touchSkull(skull: { object: THREE.Object3D; found: boolean }) {
    if (!this.isActive() || skull.found) return false
    if (this.camera.perspective.position.distanceTo(skull.object.position) > 2.6) return false
    skull.found = true
    skull.object.userData.found = true
    this.emit({ kind: 'box-leave', position: skull.object.position.clone(), radius: 8 })
    if (this.skulls.every(s => s.found)) this.music.sting('song')
    return true
  }

  /** The teddy bear took the box: your 950 back, and the box turns up at another of its places. */
  private moveBox() {
    const box = this.box
    if (!box || this.isGuest) return
    // The teddy bear's refund goes to whoever paid.
    if (this.paired && this.boxOwner !== 0) this.coop.send({ t: 'award', n: PRICES.box }, { to: this.boxOwner })
    else { this.state.points += PRICES.box; this.zombieHud.gain(PRICES.box) }
    const others = this.boxSpots.filter(spot => spot !== box.spot)
    box.place(others[Math.floor(this.random() * others.length)] ?? box.spot)
    this.coop.send({ t: 'box', a: 'move', spot: this.boxSpots.indexOf(box.spot) })
    this.makeSolid(box.root, [1.44, 0.66, 0.64], [0, 0.33, 0])
    this.hud.notify('The Mystery Box has moved. Follow its light.', 3.5)
    this.emit({ kind: 'box-leave', position: this.player.body.position.clone(), radius: 5 })
  }

  /** Pay to open a zone: the gate sinks into the ink and zombies can now come from the other side too. */
  private useGate(gate: ZoneGate) {
    if (!this.isActive() || !this.zones || gate.state !== 'closed') return false
    const point = this.zones.nearestPoint(gate, this.camera.perspective.position)
    if (!this.canReach(point, gate.closed) || !this.spend(gate.spec.cost)) return false
    // The guest asks; the host opens it for both.
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'gate', id: gate.spec.id }); return true }
    this.zones.open(gate)
    this.coop.send({ t: 'gate', id: gate.spec.id })
    this.emit({ kind: 'door', position: point.clone(), radius: 30 })
    this.emit({ kind: 'zombie-rise', position: point.clone().setY(0), radius: 30 })
    this.hud.notify(`${gate.spec.zone} is open.`, 2.5)
    this.invalidate()
    return true
  }

  private useBox(box: MysteryBox) {
    if (!this.isActive() || !this.canReach(box.point, box.root)) return false
    if (this.timers.deathMachine) { this.hud.notify('Not while you hold the Death Machine.', 2, true); return false }
    if (box.state === 'offering') {
      // In co-op the gun is for whoever paid.
      if (this.paired && this.boxOwner !== this.coop.id) return false
      const offer = box.take()
      if (this.paired) this.coop.send(this.isGuest ? { t: 'use', what: 'box-take' } : { t: 'box', a: 'take' })
      if (!offer) return false
      const item = freshWeapon(`box-${offer.name}-${Math.floor(this.state.elapsed * 1000)}`, offer.name, offer.rarity)
      this.weapons.give(offer.special === 'rayGun' ? { ...item, special: offer.special, magazine: INK_RAY.magazine, reserve: INK_RAY.reserve }
        : offer.special ? { ...item, special: offer.special } : item)
      this.invalidate()
      return true
    }
    if (box.state !== 'idle' || !this.spend(PRICES.box)) return false
    this.stats.boxSpins++
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'box', guns: this.weapons.slots.filter(Boolean).map(s => s!.name) }); return true }
    this.spinBox(0)
    this.invalidate()
    return true
  }

  // ---------------------------------------------------------------- boarded windows (windows.ts)

  /** From inside, at a window with planks missing: hold F to nail them back, a plank at a time. */
  private barrierTargets(targets: ActionTarget[], eye: THREE.Vector3) {
    const barriers = this.barriers
    if (!barriers) return
    const left = this.isGuest ? WINDOW.roundCap - this.barrierPaid : barriers.ledger.left('p1', this.rounds.round)
    for (const barrier of barriers.list) {
      if (barrier.boards >= WINDOW.boards || barrier.vaulting || !barrier.inside(eye) || barrier.point.distanceTo(eye) > 2.65) continue
      targets.push({ object: barriers.root, point: barrier.point, kind: 'mission', descending: false,
        label: left > 0 ? 'Hold to rebuild the barrier' : 'Hold to rebuild the barrier · no more points this round',
        use: () => { this.repairing = barrier; return true } })
    }
  }

  /**
   * While F (or the pad's use button) stays down at a window: a plank every WINDOW.repairSeconds, however fast
   * F is tapped, with the gun lowered. The host nails it and pays; the guest asks the host.
   */
  private updateRepair(dt: number) {
    this.repairWait = Math.max(0, this.repairWait - dt)
    const barrier = this.repairing
    if (!barrier) return
    const eye = this.camera.perspective.position
    if (!this.player.useHeld || !this.isActive() || this.down || this.revive.down || barrier.boards >= WINDOW.boards
      || !barrier.inside(eye) || barrier.point.distanceTo(eye) > 2.65) { this.repairing = null; return }
    this.interactionTime = Math.max(this.interactionTime, 0.2)
    if (this.repairWait > 0) return
    this.repairWait = WINDOW.repairSeconds
    if (this.isGuest) { this.coop.send({ t: 'use', what: 'window', index: barrier.index }); return }
    const paid = this.barriers!.rebuild(barrier, 'p1', this.rounds.round, this.timers.doublePoints ? 2 : 1)
    if (paid > 0) { this.state.points += paid; this.earned += paid; this.zombieHud.gain(paid); this.stats.planks++ }
  }

  /** On the host: the guest nailed a plank back; the points go to the guest. */
  private partnerRebuild(index: number, from: number) {
    const barrier = this.barriers?.list[index]
    if (!barrier || !this.mates.get(from) || this.mates.get(from)!.avatar.feet.distanceTo(barrier.point) > 3.5) return
    const paid = this.barriers!.rebuild(barrier, `p${from + 1}`, this.rounds.round, this.timers.doublePoints ? 2 : 1)
    if (paid > 0) this.coop.send({ t: 'award', n: paid, c: 'plank' }, { to: from })
  }

  // ---------------------------------------------------------------- combat

  /** Points in; Double Points doubles every gain while it runs. */
  private award(amount: number) {
    const points = this.timers.doublePoints ? amount * 2 : amount
    this.state.points += points
    this.earned += points
    this.zombieHud.gain(points)
  }

  /**
   * A gun upgraded twice or more sometimes bursts its kill in ink: every zombie close by takes a heavy
   * blow. Area damage for the late rounds, where picking zombies off one by one gets slow.
   */
  private inkBurst(position: THREE.Vector3, level: number) {
    const director = this.director
    const burst = INK_BURST[Math.min(INK_BURST.length, Math.max(1, level)) - 1]
    if (!director || this.random() >= burst.chance) return
    const centre = position.clone().setY(position.y + 0.8)
    // Twice a zombie's health: with the blast's falloff, everything inside the radius dies, at any round.
    const damage = zombieHealth(this.rounds.round) * DIFFICULTY[this.difficulty].health * 2
    for (const hit of director.blast(centre, burst.radius, damage)) {
      this.award(pointsForHit({ lethal: hit.lethal, explosive: true }))
      this.hits.hit(hit.reaction.point, hit.dealt, hit.zombie.id, false, hit.lethal)
      if (hit.lethal) { this.state.kills++; this.killed(hit.zombie.position, hit.zombie) }
    }
    this.shockwaves.emit(position, burst.radius)
    this.riseMarks.emit(position)
    this.emit({ kind: 'ink-burst', position: centre, radius: 40 })
  }

  /** A kill by the player: the Brute pays and always leaves a Max Ammo; others may drop a power-up. */
  private killed(position: THREE.Vector3, zombie?: Zombie, weapon?: WeaponItem | null, headshot = false, byGuest?: number) {
    // Get Back keeps its own score (story.ts), and nothing drops.
    if (this.storyOn) {
      this.lastKillAt = position.clone()
      // One of a job's lot dropped.
      if (zombie?.job && this.job) { zombie.job = false; this.job.left = Math.max(0, this.job.left - 1) }
      // A robber dropped: what he took comes back, and what he had on him is yours.
      if (zombie?.robber && !this.isGuest && this.trade.active) {
        const state = this.trade.state, cash = ROB.reward[0] + Math.floor(Math.random() * (ROB.reward[1] - ROB.reward[0]))
        state.cash += cash
        const load = zombie.robbedLoad
        if (load?.bags) { state.stash.bags += load.bags; state.stash.worth += load.worth }
        zombie.robber = false; zombie.robbedLoad = undefined
        this.trade.keep()
        this.shout(load?.bags ? `Dropped him. £${cash} off him, and your ${load.bags} back in the stash.` : `Dropped him. £${cash} off him.`, 3.5)
      }
      return
    }
    const byPartner = byGuest !== undefined
    const credit = (points: number) => byPartner ? this.coop.send({ t: 'award', n: this.timers.doublePoints ? points * 2 : points }, { to: byGuest }) : this.award(points)
    if (!byPartner) {
      if (this.clutchNow()) this.stats.clutch++
      this.toastUnlocks(recordKill({ weapon: weapon && !weapon.special ? weapon.name : null, headshot, packed: !!weapon?.packed,
        packLevel: weapon?.packLevel, round: this.rounds.round, special: !!weapon?.special, knife: this.knifeKill }))
    }
    this.lastKillAt = position.clone()
    if (this.questStep === 'wells' && zombie && !zombie.boss) {
      // The nearest thirsty inkwell in reach takes this one's ink.
      let best: Inkwell | null = null, bestDistance: number = QUEST.soulRadius
      for (const well of this.wells) {
        const distance = well.root.position.distanceTo(position)
        if (well.awake && !well.full && distance < bestDistance) { best = well; bestDistance = distance }
      }
      if (best) {
        const from = position.clone().setY(position.y + 1.2)
        this.soulStreams?.emit(from, best)
        this.emit({ kind: 'soul', position: from, radius: 30 })
        this.coop.send({ t: 'soul', p: vec(from), i: this.wells.indexOf(best) })
      }
    }
    if (zombie && zombie === this.devil) { this.liftCurse(); return }
    if (zombie && zombie === this.editor) { this.finishQuest(position); return }
    if (weapon?.packed && !weapon.special) this.inkBurst(position, weapon.packLevel ?? 1)
    if (zombie && zombie === this.brute) {
      if (!byPartner) this.toastUnlocks(recordBruteKill())
      this.brute = null
      credit(BOSS.points)
      const at = position.clone(), floor = this.player.world.floor(at.clone().setY(at.y + 2.2), 0.1, 3)
      if (Number.isFinite(floor)) at.y = floor
      this.dropPowerup('maxAmmo', at)
      this.shout('The Brute is down', 3)
      return
    }
    const kind = this.dropper.onKill(this.earned)
    if (!kind) return
    // On the surface, even for one shot while still climbing out of the ground.
    const at = position.clone(), floor = this.player.world.floor(at.clone().setY(at.y + 2.2), 0.1, 3)
    if (Number.isFinite(floor)) at.y = floor
    this.dropPowerup(kind, at)
  }

  /** A power-up appears (on the host): here, with its sound, and on every guest's screen. */
  private dropPowerup(kind: PowerupKind, at: THREE.Vector3) {
    this.powerups.spawn(kind, at)
    this.emit({ kind: 'powerup-drop', position: at.clone(), radius: 40 })
    if (this.coop.role === 'host') this.coop.send({ t: 'drop', k: kind, p: vec(at) })
  }

  /** A power-up was walked into (on the host): its effects here, and the guests hear who took it. */
  private grabbed(kind: PowerupKind, at: THREE.Vector3, by: number) {
    this.activate(kind, by === 0 ? 'me' : 'partner')
    this.coop.send({ t: 'grab', k: kind, p: vec(at), by })
  }

  /**
   * A power-up's effects for this player. Most are for everyone (as in Call of Duty); the Death Machine
   * only for whoever took it. The Nuke's kills happen on the host, which owns the zombies.
   */
  private activate(kind: PowerupKind, who: 'me' | 'partner' = 'me') {
    this.zombieHud.announce(`${POWERUP_INFO[kind].label}!`, 2.4, 'powerup')
    this.emit({ kind: 'powerup-grab', position: this.player.body.position.clone(), radius: 5 })
    switch (kind) {
      case 'nuke': {
        const killed = this.isGuest ? 0 : this.director?.killAll() ?? 0
        this.state.kills += killed
        for (let i = 0; i < killed; i++) recordKill({ round: this.rounds.round })
        this.award(POWERUPS.nukePoints)
        if (!this.hud.reducedMotion) this.zombieHud.flash()
        // The mushroom cloud, far off ahead of you on the horizon.
        const forward = this.camera.perspective.getWorldDirection(new THREE.Vector3()).setY(0)
        if (forward.lengthSq() < 1e-4) forward.set(0, 0, -1)
        this.nukeCloud.trigger(this.player.body.position.clone().addScaledVector(forward.normalize(), 230).setY(0))
        this.emit({ kind: 'nuke', position: this.player.body.position.clone(), radius: 200 })
        break
      }
      case 'maxAmmo':
        this.grenadeCount = GRENADE.max
        if (this.dollCount > 0) this.dollCount = DECOY.carry
        for (const item of [...this.weapons.slots, ...(this.heldWeapons?.slots ?? [])]) {
          if (!item || item.special === 'deathMachine') continue
          item.reserve = Math.max(item.reserve, item.special === 'rayGun' ? item.packed ? INK_RAY.packedReserve : INK_RAY.reserve : spareAmmo(item))
        }
        break
      case 'deathMachine':
        if (who !== 'me') break
        if (!this.timers.deathMachine) {
          this.heldWeapons = this.weapons.snapshot()
          this.weapons.restore({ slots: [{ id: 'death-machine', name: 'ak', special: 'deathMachine', magazine: DEATH_MACHINE_ROUNDS, reserve: 0 }, null],
            selected: 0, pickups: [], nextId: this.heldWeapons.nextId })
          this.aiming = false
        }
        this.timers.deathMachine = POWERUPS.timed
        break
      case 'instaKill': case 'doublePoints':
        this.timers[kind] = POWERUPS.timed
        break
      case 'carpenter':
        this.award(POWERUPS.carpenterPoints)
        break
    }
    this.invalidate()
  }

  /** Count timed power-ups down; the Death Machine hands your own guns back when it runs out. */
  private tickPowerups(dt: number) {
    for (const kind of Object.keys(this.timers) as TimedPowerup[]) {
      const left = (this.timers[kind] ?? 0) - dt
      if (left > 0) { this.timers[kind] = left; continue }
      delete this.timers[kind]
      if (kind === 'deathMachine' && this.heldWeapons) { this.weapons.restore(this.heldWeapons); this.heldWeapons = null; this.aiming = false }
    }
    const current = this.weapons.current
    if (this.timers.deathMachine && current?.special) current.magazine = DEATH_MACHINE_ROUNDS
    const feet = this.state.phase === 'active' && !this.down && !this.isGuest ? this.player.body.position : null
    for (const kind of this.powerups.update(dt, feet)) this.grabbed(kind, this.player.body.position.clone(), 0)
    this.zombieHud.powerups((Object.keys(this.timers) as TimedPowerup[]).map(kind => ({ kind, left: this.timers[kind]! })))
  }

  private shot(shot: Shot) {
    if (!this.isActive() || !this.director) return
    // Against zombies (never players): the spread of a gun that fires by itself, then help with a near miss.
    if (!this.pvp && !this.weapons.current?.special && shot.weapon !== 'rocket') {
      const gun = shot.weapon ?? 'pistol', now = this.state.elapsed
      if (WEAPON_RULES[gun as keyof typeof WEAPON_RULES]?.automatic) {
        this.sprayed = now - this.sprayAt < AUTO_SPREAD.rest ? this.sprayed + 1 : 0
        this.sprayAt = now
        const degrees = this.aiming ? AUTO_SPREAD.aimed : Math.min(AUTO_SPREAD.most, this.sprayed ? AUTO_SPREAD.first + AUTO_SPREAD.each * this.sprayed : 0)
        if (degrees > 0) {
          const angle = Math.random() * Math.PI * 2, off = Math.tan(THREE.MathUtils.degToRad(degrees)) * Math.sqrt(Math.random())
          const right = new THREE.Vector3().crossVectors(shot.direction, new THREE.Vector3(0, 1, 0)).normalize(), upward = new THREE.Vector3().crossVectors(right, shot.direction)
          shot.direction.addScaledVector(right, Math.cos(angle) * off).addScaledVector(upward, Math.sin(angle) * off).normalize()
        }
      }
      const cone = THREE.MathUtils.degToRad((AIM_ASSIST[gun] ?? 2) * DIFFICULTY[this.difficulty].assist * (this.aiming ? 0.5 : 1))
      const bent = this.director.assist(shot.origin, shot.direction, shot.range, cone)
      if (bent) shot.direction.copy(bent)
    }
    // One burst per trigger pull, not one per shotgun pellet.
    if (!shot.pelletIndex) { this.shotsFired++; this.pullHit = false; if (this.thirdPerson.outside) this.selfAvatar?.fired() }
    if (!shot.pelletIndex) this.sparks.emit(shot.origin, shot.direction, this.weapons.current?.special ? 2 : 4)
    const surface = this.player.world.raySurface(shot.origin, shot.direction, shot.range)
    const distance = surface?.distance ?? shot.range
    this.impactPoint = null
    const scale = ZOMBIE_DAMAGE_SCALE * (this.perks.has('doubleLine') ? PERK_EFFECT.damage : 1)
    const held = this.weapons.current
    // Teammates see the tracer and hear the gun (a guest's goes through the host to the others).
    if (this.paired && !shot.pelletIndex) {
      const end = shot.origin.clone().addScaledVector(shot.direction, Math.min(distance, 60))
      this.coop.send({ t: 'fire', by: this.coop.id, o: vec(shot.origin), e: vec(end), w: held?.special === 'rayGun' ? 'raygun' : shot.weapon ?? held?.name ?? 'pistol',
        pk: held?.packed ? held.packLevel ?? 1 : 0, ...(held?.special === 'inkCannon' ? { c: Math.round((shot.charge ?? 0) * 100) / 100 } : {}) })
    }
    // The Ink Cannon: a blob of ink lobbed in an arc; it bursts where it lands (ink-cannon.ts).
    if (held?.special === 'inkCannon') { this.blobs.fire(shot.origin, shot.direction, shot.charge ?? 0, !!held.packed); return }
    if (held?.special === 'rayGun') {
      // A bolt, not a bullet: it flies, and bursts where it lands.
      this.bolts.fire(shot.origin, shot.direction, !!held.packed)
      return
    }
    // The Ink Rocket: a rocket, not a bullet (rockets.ts); it bursts where it lands.
    if (held?.name === 'rocket') { this.rockets.fire(shot.origin, shot.direction, rocketLoad(held)); return }
    // The Deadline's rounds burst where they strike (blasts.ts): in the first body, or on a wall.
    const explosive = held && isAkimbo(held) ? held : null
    if (this.pvp) {
      // Player against player: this game decides the hit, against the players as it draws them.
      const struck = pvpHit(shot.origin, shot.direction, distance, this.pvpTargets())
      if (struck) {
        const n = pvpDamage(shot.weapon ?? held?.name ?? 'pistol', shot.damage, struck.head)
        this.coop.send({ t: 'pvp-hit', to: struck.id, by: this.coop.id, n, h: struck.head ? 1 : 0, w: shot.weapon ?? held?.name ?? 'pistol' }, this.coop.role === 'host' ? { to: struck.id } : undefined)
        if (!this.pullHit) { this.shotsHit++; this.pullHit = true }
        this.hitFlash = 0.15
        this.hits.hit(struck.point, n, `p${struck.id}`, struck.head, false)
        this.audio.play({ kind: 'hit-confirm' })
      }
      const end = struck?.point ?? shot.origin.clone().addScaledVector(shot.direction, distance)
      this.bulletTrails.emit(this.trailStart(shot.origin), end, shot.weapon, undefined, !struck && surface ? () => {
        this.audio.play({ kind: 'impact', position: end, radius: 18 })
        this.impacts.emit(end, shot.direction, surface, shot.weapon)
      } : undefined)
      return
    }
    if (this.isGuest) {
      // The host has the real zombies: it works the shot out and sends back hits and points.
      // A guest's Last Word kills as surely: the host has the zombies, so the shot carries the force for it.
      this.coop.send({ t: 'shot', o: vec(shot.origin), d: vec(shot.direction), range: shot.range, damage: shot.damage * (held?.wonder ? 1000 : 1), weapon: shot.weapon ?? held?.name ?? 'pistol',
        scale, pierce: held ? pierceOf(held) : 1, pellet: shot.pelletIndex })
      if (explosive) {
        const body = this.director.aimDistance(shot.origin, shot.direction, distance)
        if (body < distance || surface) this.roundBurst(shot.origin.clone().addScaledVector(shot.direction, Math.min(body, distance)), shot.direction, explosive)
      }
      return
    }
    const struck = this.director.hitAll(shot, distance, scale, !!this.timers.instaKill || !!held?.wonder, held ? pierceOf(held) : 1)
    if (struck.length && !this.pullHit) { this.shotsHit++; this.pullHit = true }
    const hit = struck[0] ?? null
    for (const each of struck) {
      this.hitFlash = 0.15
      this.award(pointsForHit({ lethal: each.lethal, zone: each.reaction.zone }))
      this.hits.hit(each.reaction.point, each.dealt, each.zombie.id, each.reaction.zone === 'head', each.lethal)
      if (each.lethal) { this.state.kills++; if (each.reaction.zone === 'head') this.state.headshots++; this.killed(each.zombie.position, each.zombie, held, each.reaction.zone === 'head') }
    }
    const end = this.impactPoint ?? shot.origin.clone().addScaledVector(shot.direction, distance)
    const impact = !hit && surface ? () => {
      this.audio.play({ kind: 'impact', position: end, radius: 18 })
      this.impacts.emit(end, shot.direction, surface, shot.weapon)
    } : undefined
    // An upgraded gun's rounds fly red, as Pack-a-Punched rounds glow in Call of Duty.
    this.bulletTrails.emit(this.trailStart(shot.origin), end, shot.weapon, undefined, impact, held?.packed ? PACKED_TRACER : undefined)
    if (explosive && (hit || surface)) this.roundBurst(end, shot.direction, explosive)
  }

  /** Where a shot's trail is drawn from: your eyes, or in third person the gun your body is holding. */
  private trailStart(origin: THREE.Vector3) {
    const actor = this.thirdPerson.outside ? this.selfAvatar?.actor : null
    return actor && actor.gun.visible ? actor.muzzle() : origin
  }

  /** A Deadline round goes off where it struck: a small splash that gibs and cripples, and stings you close up. */
  private roundBurst(point: THREE.Vector3, direction: THREE.Vector3, item: WeaponItem) {
    this.burst(point.clone().addScaledVector(direction, -0.05), DEADLINE_ROUND.radius, roundDamage(item), 'round', DEADLINE_ROUND.selfRadius, DEADLINE_ROUND.selfDamage)
  }

  /** An Ink Rocket bursts: a big blast that clears a pack, gibs and cripples, and hurts you if you are close. */
  private rocketBurst(burst: RocketBurst) {
    this.burst(burst.at, burst.radius, burst.damage, 'rocket', burst.radius * ROCKET.selfRadius, ROCKET.selfDamage)
  }

  /**
   * A rocket or a Deadline round going off. It hurts you if you stood too close, host or guest alike; the
   * host does the damage to the zombies, and a guest's goes to the host, as its grenades do.
   */
  private burst(at: THREE.Vector3, radius: number, damage: number, kind: BlastKind, selfReach: number, selfDamage: number) {
    const hurt = selfBlast(this.player.world, at, this.player.body.position, this.camera.perspective.getWorldPosition(new THREE.Vector3()), selfReach, selfDamage)
    if (hurt >= 1) this.damage(Math.round(hurt), 'zombie', at.clone())
    this.coopBlast(at, radius, damage, kind)
    const director = this.director
    if (this.isGuest || !director) return
    for (const hit of director.blast(at, radius, damage)) {
      this.hitFlash = 0.15
      this.award(pointsForHit({ lethal: hit.lethal, explosive: true }))
      this.hits.hit(hit.reaction.point, hit.dealt, hit.zombie.id, false, hit.lethal)
      if (hit.lethal) { this.state.kills++; this.stats.explosiveKills++; this.killed(hit.zombie.position, hit.zombie) }
    }
    this.blastLook(at, radius, kind)
  }

  /**
   * An Ink Cannon blob bursts: everything ordinary in it melts into a puddle of ink, the Brute takes a heavy
   * blow, you get splashed if you stood too close, and the Ink Deluge leaves a sticky pool. A teammate's blob
   * (`remote`) is only looked at here: its blast reaches the host as theirs.
   */
  private cannonBurst(burst: CannonBurst) {
    if (burst.remote) return
    const director = this.director
    const kind: BlastKind = burst.packed ? 'deluge' : 'cannon'
    const eye = this.camera.perspective.getWorldPosition(new THREE.Vector3())
    const distance = eye.distanceTo(burst.at)
    if (distance < INK_CANNON.selfRadius) this.damage(Math.round(INK_CANNON.selfDamage * (1 - distance / INK_CANNON.selfRadius)), 'zombie', burst.at.clone())
    const damage = cannonDamage(zombieHealth(this.rounds.round) * DIFFICULTY[this.difficulty].health, burst.charge, burst.packed)
    // A guest's blast goes to the host, which does the damage; the host's is drawn on every guest's screen.
    if (this.paired) this.coop.send(this.isGuest ? { t: 'blast', p: vec(burst.at), r: burst.radius, dmg: damage, k: kind } : { t: 'boom', p: vec(burst.at), r: burst.radius, k: kind })
    this.cannonLook(burst.at, burst.radius, burst.packed, false)
    if (this.isGuest || !director) return
    const cannon = [...this.weapons.slots, ...(this.heldWeapons?.slots ?? [])].find(item => item?.special === 'inkCannon') ?? null
    for (const hit of director.blast(burst.at, burst.radius, damage)) {
      this.hitFlash = 0.15
      this.award(pointsForHit({ lethal: hit.lethal, explosive: true }))
      this.hits.hit(hit.reaction.point, hit.dealt, hit.zombie.id, false, hit.lethal)
      if (hit.lethal) { this.meltBody(hit.zombie); this.state.kills++; this.stats.wonderKills++; this.killed(hit.zombie.position, hit.zombie, cannon) }
    }
  }

  /** A body the Ink Cannon killed melts into ink where it stood (the bosses and the Inkwings fall as they do). */
  private meltBody(zombie: Zombie) {
    if (zombie.boss || this.director?.flyers.owns(zombie)) return
    this.director?.melt(zombie)
  }

  /**
   * How an Ink Cannon burst looks and sounds, here and on every other screen: the ink ring and drops, a
   * shock ring, the wet splash; bodies caught in it melt (on a guest, as they come through the snapshot);
   * the Deluge's pool on the floor. `splash`: draw the ring (a local blob already drew its own).
   */
  private cannonLook(at: THREE.Vector3, radius: number, packed: boolean, splash = true) {
    if (splash) this.blobs.splashAt(at, packed, radius)
    this.director?.markMelt(at, radius)
    this.shockwaves.emit(at.clone().setY(at.y - 0.3), radius)
    if (packed) {
      const floor = this.player.world.floor(at.clone().setY(at.y + 0.6), 0.2, 3)
      this.inkPools.add(at, radius * INK_CANNON.pool.share, INK_CANNON.pool.seconds, Number.isFinite(floor) ? floor : at.y)
    }
    this.emit({ kind: 'cannon-burst', position: at.clone(), radius: 90, packed: packed ? 1 : 0 })
  }

  /** Throw a frag the way you are looking, a little up, carrying your own speed with it. */
  throwGrenade() {
    if (!this.isActive() || this.revive.down || this.grenadeCount <= 0 || this.grenadeCooldown > 0) return false
    this.grenadeCount--
    this.grenadeCooldown = GRENADE.cooldown
    // The throw itself keeps the gun down until it is over (an inactive frame would cancel it).
    this.weapons.throwItem(createGrenadeModel())
    this.throwLater(this.grenades)
    return true
  }

  /** An Ink Ray bolt bursts: a splash that kills most things near it, and stings you point-blank. */
  private boltBurst(at: THREE.Vector3, packed = false) {
    const director = this.director
    if (!director) return
    const radius = packed ? INK_RAY.packedRadius : INK_RAY.radius, scale = packed ? INK_RAY.packedDamage : 1
    this.coopBlast(at, radius, this.blastDamage('boltBurst') * scale, 'bolt')
    if (this.isGuest) return
    const damage = Math.max(1500, zombieHealth(this.rounds.round) * DIFFICULTY[this.difficulty].health * 1.6) * scale
    for (const hit of director.blast(at, radius, damage)) {
      this.hitFlash = 0.15
      this.award(pointsForHit({ lethal: hit.lethal, explosive: true }))
      this.hits.hit(hit.reaction.point, hit.dealt, hit.zombie.id, false, hit.lethal)
      if (hit.lethal) { this.state.kills++; this.stats.wonderKills++; this.killed(hit.zombie.position, hit.zombie) }
    }
    const eye = this.camera.perspective.getWorldPosition(new THREE.Vector3())
    const distance = eye.distanceTo(at)
    if (distance < INK_RAY.selfRadius) this.damage(Math.round(INK_RAY.selfDamage * (1 - distance / INK_RAY.selfRadius)), 'zombie', at.clone())
    this.shockwaves.emit(at.clone().setY(at.y - 0.5), radius)
    this.sparks.emit(at, new THREE.Vector3(0, 1, 0), 8)
    this.emit({ kind: 'ink-burst', position: at.clone(), radius: 60 })
  }

  /** A frag goes off: every zombie in reach takes a heavy blow; you too, if you stood too close. */
  private grenadeBlast(at: THREE.Vector3) {
    const director = this.director
    if (!director) return
    this.coopBlast(at, GRENADE.radius, this.blastDamage('grenadeBlast'))
    if (this.isGuest) return
    // A fixed blow, as a frag's is in Call of Duty (grenades.ts): a pack dies early on; from about round 6
    // the ones at the edge live through it, and some of them crawl.
    for (const hit of director.blast(at, GRENADE.radius, GRENADE.damage)) {
      this.award(pointsForHit({ lethal: hit.lethal, explosive: true }))
      this.hits.hit(hit.reaction.point, hit.dealt, hit.zombie.id, false, hit.lethal)
      if (hit.lethal) { this.state.kills++; this.stats.explosiveKills++; this.killed(hit.zombie.position, hit.zombie) }
    }
    const eye = this.camera.perspective.getWorldPosition(new THREE.Vector3())
    const distance = eye.distanceTo(at)
    if (distance < GRENADE.selfRadius && this.player.world.visible(at.clone().setY(at.y + 0.3), eye, new THREE.Object3D()))
      this.damage(Math.round(GRENADE.selfDamage * (1 - distance / GRENADE.selfRadius)), 'zombie', at.clone())
    this.explosions.emit(at, GRENADE.radius)
    this.emit({ kind: 'grenade-blast', position: at.clone(), radius: 120 })
  }

  knife() {
    if (!this.isActive() || !this.director || this.knifeCooldown > 0 || this.revive.down) return false
    this.knifeCooldown = KNIFE.cooldown
    this.weapons.knifeSwing()
    const eye = this.camera.perspective.getWorldPosition(new THREE.Vector3())
    const forward = this.camera.perspective.getWorldDirection(new THREE.Vector3())
    this.emit({ kind: 'drop', position: eye.clone(), radius: 3 })
    if (this.pvp) {
      const struck = pvpHit(eye, forward, PVP.knifeReach, this.pvpTargets())
      if (!struck) return false
      this.coop.send({ t: 'pvp-hit', to: struck.id, by: this.coop.id, n: PVP.knife, h: 0, w: 'knife' }, this.coop.role === 'host' ? { to: struck.id } : undefined)
      this.hitFlash = 0.15
      this.hits.hit(struck.point, PVP.knife, `p${struck.id}`, false, false)
      return true
    }
    if (this.isGuest) { this.coop.send({ t: 'knife', o: vec(eye), f: vec(forward), range: KNIFE.range, damage: KNIFE.damage }); return true }
    const hit = this.director.knife(eye, forward, KNIFE.range, KNIFE.damage, !!this.timers.instaKill)
    if (!hit) return false
    this.hitFlash = 0.15
    this.award(pointsForHit({ lethal: hit.lethal, zone: hit.reaction.zone, knife: true }))
    this.hits.hit(hit.reaction.point, hit.dealt, hit.zombie.id, false, hit.lethal)
    if (hit.lethal) { this.state.kills++; this.state.knifeKills++; this.knifeKill = true; this.killed(hit.zombie.position, hit.zombie); this.knifeKill = false }
    return true
  }

  /** `knock`: a shove added to your speed (the Brute's blows throw you), m/s. */
  damage(amount: number, cause: 'zombie' | 'fall' | 'gas', source?: THREE.Vector3, knock?: THREE.Vector3, blow?: { index: number; heavy: boolean }) {
    if (this.epilogue.active || this.descent > 0) return
    if (this.storyOn) {
      // Nobody is hurt while a cutscene runs or the result is up.
      if (this.story.watching || this.story.phase === 'done') return
      if (cause === 'zombie' && source && amount > 0 && this.isActive() && !this.down) {
        // The guard: a blow from in front is turned, and one met as the guard comes up is beaten aside.
        const yaw = new THREE.Euler().setFromQuaternion(this.camera.perspective.quaternion, 'YXZ').y
        const to = source.clone().sub(this.player.body.position).setY(0).normalize()
        const angle = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-Math.sin(yaw) * to.x - Math.cos(yaw) * to.z, -1, 1)))
        const met = meetBlow(this.guardFor, angle, !!blow?.heavy, MOVES[this.arm].guard)
        if (met.kind !== 'open') {
          const point = this.player.body.position.clone().setY(this.player.body.position.y + 1.35).addScaledVector(to, 0.5)
          this.sparks.emit(point, new THREE.Vector3(0, 1, 0), met.kind === 'parry' ? 12 : 5)
          this.audio.play({ kind: 'bullet-hit', intensity: met.kind === 'parry' ? 1 : 0.6 })
          this.weapons.jolt(met.kind === 'parry' ? 0.012 : 0.022)
        }
        if (met.kind === 'parry') {
          const attacker = (blow ? this.director?.zombies[blow.index] : null) ?? this.director?.near(source) ?? null
          if (attacker) {
            if (this.isGuest) this.coop.send({ t: 'use', what: 'parry', index: this.director!.zombies.indexOf(attacker) })
            else this.director!.stun(attacker, attacker.goon === 'boss' ? BLADE.guard.bossStun : BLADE.guard.stun)
          }
          this.weapons.bladeDo('parry', 0.34)
          this.story.heatEvent('parry')
          this.invalidate()
          return
        }
        if (met.kind === 'broken') this.story.flash('GUARD BROKEN')
        amount = Math.round(amount * met.taken)
        if (!(amount > 0)) return
      }
      if (amount > 0) this.story.hurt(amount)
    }
    if (this.invincible || this.reviveGrace > 0 || this.down || this.pvpDead > 0 || this.pvpOut || this.pvpOver > 0 || !(amount > 0)) return
    // A pause menu is no shelter in a fight with other players.
    if (!this.isActive() && !(this.pvp && this.menuOpenInGame())) return
    // The shield on your back takes what comes from behind, until it breaks.
    if (this.shield && source && cause === 'zombie') {
      const yaw = new THREE.Euler().setFromQuaternion(this.camera.perspective.quaternion, 'YXZ').y
      if (fromBehind(this.player.body.position, yaw, source)) {
        this.shield.health -= amount
        this.audio.play({ kind: 'bullet-hit', intensity: 0.8 })
        this.sparks.emit(source.clone().lerp(this.player.body.position.clone().setY(source.y), 0.7), new THREE.Vector3(0, 1, 0), 6)
        if (this.shield.health <= 0) {
          this.shield = null
          this.shieldBackRound = this.rounds.round + 2
          this.zombieHud.announce('Your shield broke', 2.4)
          this.emit({ kind: 'ink-burst', position: this.player.body.position.clone(), radius: 10 })
        }
        this.zombieHud.shield(this.shield ? this.shield.health / SHIELD.health : null)
        this.invalidate()
        return
      }
    }
    this.state.health = Math.max(0, this.state.health - amount)
    this.lastHurt = this.state.elapsed
    const dead = this.state.health === 0
    // Thrown by the blow: off your feet, so the ground does not stop the shove at once.
    if (knock && !dead && !this.player.actions.traversing) { this.player.body.velocity.add(knock); if (knock.y > 0) this.player.body.grounded = false }
    // Gas and traps burn steadily: no knock-back on every tick, just the hurt.
    if (!dead && !this.hud.reducedMotion && cause !== 'gas') {
      const point = this.player.body.position.clone().add(new THREE.Vector3(0, 1.17, 0))
      this.playerHits.hit({ region: source ? 'torso' : 'leg', side: 0, point,
        direction: source ? point.clone().sub(source) : new THREE.Vector3(0, 1, 0) },
        amount, this.player.body.grounded && !this.player.actions.traversing)
    }
    if (source) this.indicator.hit(source, amount)
    if (!dead) this.lowHealth.hit(amount / this.maxHealth())
    this.hud.hurt(); this.audio.play({ kind: 'damage' })
    if (cause !== 'gas') this.audio.play({ kind: 'bullet-hit', intensity: Math.min(1, amount / 50) })
    if (cause === 'fall') this.hud.notify('You fell.', 2)
    // Alone, Second Draft gets you up. In co-op you always go down into your last stand: a teammate can pick
    // you up, and the game ends only when everyone is down (the host sees to that).
    if (dead && this.pvp) this.pvpDie()
    else if (dead && this.perks.has('secondDraft') && !this.paired) this.selfRevive()
    else if (dead && this.paired && !this.down) this.goDown()
    else if (dead && !this.down) { if (this.coop.role === 'host') this.coop.send({ t: 'gameover' }); this.gameOver(source) }
    this.invalidate()
  }

  // ---------------------------------------------------------------- player against player (pvp.ts)

  private pvpKey() { return this.pvp ? `${this.mode}|${this.arena}` : this.mode }

  /** Who my shots can hit: every standing player on another side. */
  private pvpTargets() {
    return this.matesHere().filter(mate => mate.state.dn === 0 && enemies(this.mode, this.coop.id, mate.id))
      .map(mate => ({ id: mate.id, feet: mate.avatar.feet, stance: (mate.state.cr === 2 ? 2 : mate.state.cr ? 1 : 0) as 0 | 1 | 2, head: mate.avatar.headBone() ?? undefined }))
  }

  /** A new match: the places to come back at, everyone's score to nothing, and into the fight. */
  private pvpBegin() {
    this.pvpSetFor = this.pvpKey()
    this.pvpDead = 0; this.pvpOver = 0; this.pvpRung = 0; this.pvpDeaths = 0; this.pvpLast = null
    this.pvpRound = 0; this.pvpWins = {}; this.pvpIn = []; this.pvpOut = false; this.pvpPhase = 'wait'; this.pvpClock = 1.5
    this.player.movementLocked = false
    this.syncPickers()
    if (!this.pvp) { this.pvpBar.hidden = true; this.storyBegin(); return }
    this.storyBegin()
    // A tip from a zombies game a moment ago has no place in a fight between players.
    if (this.tipped.size) this.hud.notify('', 0)
    this.updateGuide(0)
    this.state.kills = 0; this.state.headshots = 0
    this.director?.clear()
    this.zombieHud.quest(null)
    if (this.arena === 'city') {
      // Paper Street is drawn the first time anyone plays on it, and is solid from then on.
      if (!this.cityBuilt) {
        const city = createCityBlock()
        this.scene.add(city)
        colourWorld(this.scene, city)
        this.player.world.addObject(city)
        this.cityBuilt = true
      }
      this.pvpSpawns = citySpawns()
    } else if (this.graph) {
      // Everywhere you can walk to from the start with the gates shut: the arena. A dozen places spread over it,
      // the same on every player's game, so the host can name a place by its number.
      this.graph.flow([this.spawn])
      const reachable: THREE.Vector3[] = []
      for (let i = 0; i < this.graph.size; i += 7) {
        const far = this.graph.distance(i)
        if (Number.isFinite(far) && far > 6) reachable.push(this.graph.point(i))
      }
      this.pvpSpawns = spreadSpawns(reachable, 14, 0)
    }
    this.zombieHud.announce(MODES[this.mode].label, 3, 'powerup')
    if (isRoundMode(this.mode)) {
      // One life a round: out until the host starts the next one.
      this.pvpOut = true
      this.player.movementLocked = true
      this.weapons.restore({ slots: [null, null], selected: 0, pickups: [], nextId: this.weapons.snapshot().nextId })
    } else this.pvpRespawn()
  }

  /** Back into the fight: full health, this life's guns, somewhere away from the others (or where the round puts you), safe for a moment. */
  private pvpRespawn(place?: THREE.Vector3, roundGun?: WeaponName) {
    this.player.releaseKeys()
    this.pvpDead = 0; this.pvpOut = false
    this.state.health = this.maxHealth()
    this.reviveGrace = PVP.shield
    this.player.movementLocked = false
    this.lowHealth.clear(); this.playerHits.clear()
    const id = this.weapons.snapshot().nextId
    const gun = (name: WeaponName) => freshWeapon(`pvp-${name}-${id}`, name)
    const primary = roundGun ?? FFA_PRIMARIES[Math.floor(Math.random() * FFA_PRIMARIES.length)]
    this.weapons.restore({ selected: 0, pickups: [], nextId: id + 1, slots:
      this.mode === 'gun' ? [gun(GUN_LADDER[Math.min(this.pvpRung, GUN_LADDER.length - 1)]), null]
      : this.mode === 'snipe' ? [gun('sniper'), null]
      : [gun(primary), startingPistol(startingPistolOf())] })
    const spot = place ?? pickPvpSpawn(this.pvpSpawns, this.matesHere().filter(mate => mate.state.dn === 0).map(mate => mate.avatar.feet))
    if (spot) {
      this.player.body.teleport(spot.clone())
      this.player.world.refresh()
      this.player.body.update(1 / 60, new THREE.Vector3(), false)
      this.player.actions.syncCamera(this.camera.perspective)
      this.safePosition.copy(this.player.body.position)
    }
    this.invalidate()
  }

  /** Somebody's shot or knife found you. */
  private pvpHurt(by: number, amount: number, head: 0 | 1, weapon: string) {
    if (!this.pvp || !(amount > 0) || amount > 400 || !enemies(this.mode, by, this.coop.id)) return
    this.pvpLast = { by, w: String(weapon).slice(0, 16), h: head ? 1 : 0 }
    this.damage(Math.round(amount), 'zombie', this.mates.get(by)?.avatar.head())
  }

  /** You are dead: tell everyone who did it, and wait to come back. A fall or the gas is nobody's kill. */
  private pvpDie() {
    this.player.releaseKeys()
    const last = this.pvpLast && this.state.elapsed - this.lastHurt < 0.5 ? this.pvpLast : null
    this.pvpLast = null
    // One life a round in the round modes: out until the next. Otherwise back in a few seconds.
    if (isRoundMode(this.mode)) this.pvpOut = true
    else this.pvpDead = Math.max(0.05, pvpRules.respawn)
    this.pvpDeaths++
    this.player.movementLocked = true
    this.aiming = false
    this.weapons.restore({ slots: [null, null], selected: 0, pickups: [], nextId: this.weapons.snapshot().nextId })
    const kill = { t: 'pvp-kill' as const, who: this.coop.id, by: last?.by ?? -1, h: last?.h ?? 0, w: last?.w ?? '' }
    this.coop.send(kill)
    this.pvpKilled(kill.who, kill.by, kill.h, kill.w)
  }

  /** A kill, as everyone hears of it: the feed line, and for the killer the score and (gun game) the next gun. */
  private pvpKilled(who: number, by: number, head: 0 | 1, weapon: string) {
    if (!this.pvp) return
    const name = (id: number) => id === this.coop.id ? this.playerName : this.mateName(id)
    const how = weapon === 'knife' ? 'knifed' : head ? 'headshot' : 'killed'
    this.hud.notify(by < 0 || by === who ? `${name(who)} died` : `${name(by)} ${how} ${name(who)}`, 3.5, true)
    if (by !== this.coop.id || who === by || this.pvpOver > 0) return
    this.state.kills++
    if (head) this.state.headshots++
    this.award(PVP.killPoints)
    grantXp(XP.kill * 5, 'Player kill')
    // A kill with a gun is a kill for that gun's level and its camo challenges, whoever it was.
    const held = this.weapons.slots.find(slot => slot && !slot.special && slot.name === weapon)
    if (held) this.toastUnlocks(recordKill({ weapon: held.name, headshot: !!head, round: 0 }))
    this.audio.play({ kind: 'hit-confirm' })
    if (this.mode === 'gun') {
      this.pvpRung++
      if (this.pvpRung < GUN_LADDER.length && this.pvpDead <= 0) {
        const id = this.weapons.snapshot().nextId
        this.weapons.restore({ slots: [freshWeapon(`pvp-${GUN_LADDER[this.pvpRung]}-${id}`, GUN_LADDER[this.pvpRung]), null], selected: 0, pickups: [], nextId: id + 1 })
        this.zombieHud.announce(`Gun ${this.pvpRung + 1} of ${GUN_LADDER.length}`, 1.6, 'powerup')
      }
    }
  }

  /** The match is decided: `side` is the winning player, or the winning team in a team mode. */
  private pvpEnd(side: number) {
    if (!this.pvp || this.pvpOver > 0) return
    this.pvpOver = PVP.over
    const mine = sideOf(this.mode, this.coop.id) === side
    const who = sideName(this.mode, side, id => id === this.coop.id ? this.playerName : this.mateName(id))
    this.zombieHud.announce(mine ? (isTeamMode(this.mode) ? 'Your team wins!' : 'You win!') : `${who} wins`, PVP.over - 1, mine ? 'powerup' : 'danger')
    if (mine) grantXp(XP.gameEnd * 3, 'Match won')
  }

  /** A round begins (round modes): everyone named in `at` is back, at their place, with the round's gun. */
  private pvpRoundStart(n: number, gun: string, at: [number, number][], wins: [number, number][]) {
    if (!isRoundMode(this.mode)) return
    this.pvpRound = n; this.pvpWins = Object.fromEntries(wins); this.pvpPhase = 'live'
    this.pvpIn = at.map(([id]) => id)
    const mine = at.find(([id]) => id === this.coop.id)
    if (!mine || !this.player.hasStarted) return
    this.pvpRespawn(this.pvpSpawns[mine[1]] ?? undefined, (FFA_PRIMARIES as readonly string[]).includes(gun) ? gun as WeaponName : 'ak')
    this.zombieHud.announce(`Round ${n}`, 2, 'powerup')
  }

  /** A round is over: `side` took it (-1: nobody). */
  private pvpRoundEnd(side: number, wins: [number, number][]) {
    if (!isRoundMode(this.mode)) return
    this.pvpWins = Object.fromEntries(wins); this.pvpPhase = 'end'
    const mine = sideOf(this.mode, this.coop.id) === side
    const who = side < 0 ? 'Nobody' : sideName(this.mode, side, id => id === this.coop.id ? this.playerName : this.mateName(id))
    this.zombieHud.announce(mine ? 'Round won' : `${who} ${side < 0 ? 'takes' : 'took'} the round`, 2.5, mine ? 'powerup' : 'danger')
  }

  private pvpScores(): PvpScore[] {
    return [{ id: this.coop.id, kills: this.state.kills, rung: this.pvpRung },
      ...this.matesHere().map(mate => ({ id: mate.id, kills: mate.state.kills || 0, rung: mate.state.gg || 0 }))]
  }

  /** The host runs the rounds: start one when two or more are in, call it when one side is left, and count to five. */
  private pvpRounds(dt: number) {
    this.pvpClock -= dt
    if (this.pvpClock > 0) return
    // In the fight: started and not sat in the lobby.
    const here = [this.coop.id, ...this.matesHere().filter(mate => mate.state.ps !== undefined).map(mate => mate.id)].sort((a, b) => a - b)
    const wins = () => Object.entries(this.pvpWins).map(([side, won]) => [Number(side), won] as [number, number])
    const start = () => {
      if (new Set(here.map(id => sideOf(this.mode, id))).size < 2) { this.pvpPhase = 'wait'; this.pvpClock = 0.5; return }
      const gun = FFA_PRIMARIES[Math.floor(Math.random() * FFA_PRIMARIES.length)]
      const at = [...roundSpawns(this.mode, here, this.pvpSpawns)]
      this.pvpClock = PVP.roundGrace
      this.coop.send({ t: 'pvp-round', n: this.pvpRound + 1, gun, at, wins: wins() })
      this.pvpRoundStart(this.pvpRound + 1, gun, at, wins())
    }
    if (this.pvpPhase === 'wait') start()
    else if (this.pvpPhase === 'live') {
      const alive = this.pvpIn.filter(id => id === this.coop.id ? !this.pvpOut : this.mates.get(id)?.state?.dn === 0)
      const side = roundWinner(this.mode, alive)
      if (side === null) return
      if (side >= 0) this.pvpWins[side] = (this.pvpWins[side] ?? 0) + 1
      this.pvpClock = PVP.roundBreak
      this.coop.send({ t: 'pvp-round-end', win: side, wins: wins() })
      this.pvpRoundEnd(side, wins())
    } else {
      const best = Object.entries(this.pvpWins).sort((a, b) => b[1] - a[1])[0]
      if (best && best[1] >= pvpRules.rounds) { this.coop.send({ t: 'pvp-over', win: Number(best[0]) }); this.pvpEnd(Number(best[0])) }
      else start()
    }
  }

  /** Every frame: the wait to come back, the line that says where you stand, and (the host) the winner and the next match. */
  private pvpFrame(dt: number) {
    const bar = this.pvpBar
    // Playing, but set up for another mode or map (it changed while this player was at the menu or in the lobby):
    // put that right before anything else. Nobody plays one mode on one map while their friend plays another.
    if (this.state.phase === 'active' && this.player.hasStarted && this.pvpSetFor !== this.pvpKey()) {
      if (this.pvp || this.isGuest) this.pvpBegin()
      else this.pvpSetFor = this.pvpKey()
    }
    if (!this.pvp || this.state.phase !== 'active' || !this.player.hasStarted) { bar.hidden = true; return }
    if (!bar.isConnected) { bar.className = 'pvp-bar'; this.hudRoot.append(bar) }
    const scores = this.pvpScores(), rounds = isRoundMode(this.mode)
    if (this.pvpDead > 0 && this.pvpOver <= 0) {
      this.pvpDead -= dt
      if (this.pvpDead <= 0) this.pvpRespawn()
    }
    const text = this.pvpOver > 0 ? 'Next match starting…' : this.pvpDead > 0 ? `Back in ${Math.ceil(this.pvpDead)}…`
      : rounds && this.pvpOut ? (this.pvpPhase === 'wait' ? 'Waiting for another player…' : this.pvpPhase === 'live' ? 'Out this round' : 'Next round…')
      : pvpLine(this.mode, scores[0], scores, this.pvpWins, this.pvpRound)
    if (bar.textContent !== text) bar.textContent = text
    bar.hidden = false
    if (this.pvpOver > 0) {
      this.pvpOver -= dt
      // The host starts the next match; alone (nobody to wait for), so does anyone.
      if (this.pvpOver <= 0 && this.coop.role !== 'guest') { this.coop.send({ t: 'pvp-again' }); this.pvpBegin() }
      else if (this.pvpOver <= 0) this.pvpOver = 0.001
      return
    }
    if (this.coop.role === 'guest') return
    if (rounds) { this.pvpRounds(dt); return }
    const winner = pvpWinner(this.mode, scores)
    if (winner !== null) { this.coop.send({ t: 'pvp-over', win: winner }); this.pvpEnd(winner) }
  }

  /** The game has ended, lost or won: the Ink, the awards and the report the scores page shows. */
  private settleGame() {
    // Ink for the Armory (round x 10 + kills + headshots x 2 + challenge rewards), and the game-over page's report.
    const report = recordGameEnd({ round: this.state.round, kills: this.state.kills, headshots: this.state.headshots,
      shotsFired: this.shotsFired, shotsHit: this.shotsHit, elapsed: this.state.elapsed,
      difficulty: this.difficulty, mode: this.paired ? 'coop' : 'solo', map: 'compound',
      stats: this.awardValues(), name: this.playerName, color: PLAYER_CSS[this.coop.id], player: this.coop.id })
    // Awards: alone they are this player's own (in the report); in co-op the host works out everyone's and sends them.
    if (this.coop.role === 'host' && this.paired) {
      const everyone: AwardStats[] = [{ player: 0, name: this.playerName, color: PLAYER_CSS[0], values: this.awardValues() },
        ...this.matesHere().map(mate => ({ player: mate.id, name: mate.state.name, color: mate.css, values: { kills: mate.state.kills, ...(this.mateStats.get(mate.id) ?? {}) } }))]
      const awards = awardsFor(everyone)
      this.coop.send({ t: 'awards', a: awards })
      this.receiveAwards(awards)
    } else if (!this.paired) grantXp(XP.award * (report.awards?.find(a => a.player === this.coop.id)?.awards.filter(a => a.id !== 'standing').length ?? 0), 'Awards')
    this.hud.notify(`+${report.inkTotal} Ink`, 3)
  }

  private gameOver(source?: THREE.Vector3) {
    // This game does not end when you are dropped: you wake up at your place (and lose what was on you).
    if (this.storyOn) { this.wakeAtHome(); return }
    this.state.phase = 'dead'
    this.playerHits.clear(); this.deaths++
    const direction = source ? this.camera.perspective.position.clone().sub(source) : undefined
    this.death.begin(this.camera.perspective, this.player.body.position, this.player.world, this.hud.reducedMotion, direction)
    this.weapons.beginDeath()
    this.player.pause(); this.player.actions.reset(); this.cancelInput()
    this.player.body.velocity.set(0, 0, 0)
    this.audio.beginDeath()
    this.hud.setScoped(false); this.hud.clearThreat(); this.hud.setDeath(this.death)
    this.settleGame()
    this.lowHealth.clear()
    delete document.body.dataset.deadInkOneHit
    // As in Call of Duty: the fall, then ink, then the map from above under GAME OVER while the requiem plays.
    this.gameOverFlight.begin(this.player.body.position.clone(), this.flightStops(), Math.max(1, this.state.round), this.player.world)
  }

  /** This player's numbers for the awards (see `stats`), with the kills, headshots and accuracy. */
  private awardValues(): Record<string, number> {
    return { ...this.stats, kills: this.state.kills, headshots: this.state.headshots, knifeKills: this.state.knifeKills,
      ...(this.shotsFired >= 50 ? { accuracy: Math.round(this.shotsHit / this.shotsFired * 100) } : {}) }
  }

  /** Every player's awards (co-op: from the host): into the summary, and XP for each this player won. */
  private receiveAwards(awards: ReturnType<typeof awardsFor>) {
    setAwards(awards)
    const mine = awards.find(entry => entry.player === this.coop.id)?.awards.filter(award => award.id !== 'standing').length ?? 0
    if (mine) grantXp(XP.award * mine, 'Awards')
  }

  /** A kill with the back to the wall: every teammate down, or this player one or two hits from going down. */
  private clutchNow() {
    const low = this.state.health <= this.maxHealth() * 0.3
    return low || (this.paired && this.matesHere().length > 0 && this.matesHere().every(mate => mate.state.dn !== 0))
  }

  /** Kills the host credited to this guest: counted for the awards by what made them. */
  private countKills(count: number, kind?: 'boom' | 'wonder' | 'doll' | 'plank') {
    if (this.clutchNow()) this.stats.clutch += count
    if (kind === 'boom') this.stats.explosiveKills += count
    else if (kind === 'wonder') this.stats.wonderKills += count
    else if (kind === 'doll') this.stats.dollKills += count
  }

  /** Where the game-over flight passes: the start, the box, the Pack-a-Punch and every perk machine. */
  private flightStops() {
    return [this.spawn, this.box?.root.position, this.pack?.root.position, ...this.perkMachines.map(machine => machine.root.position)]
      .filter((point): point is THREE.Vector3 => !!point).map(point => point.clone())
  }

  /** What the HUD shows of a death here: the fall's blur until the flight, then the scores on the flight's clock. */
  private deathView() {
    const flight = this.gameOverFlight, death = this.death
    return { reducedMotion: death.reducedMotion, menuVisible: flight.menuVisible, menuOpacity: flight.menuOpacity, visionLoss: flight.flying ? 0 : death.visionLoss }
  }

  // ---------------------------------------------------------------- zombies

  private gait(): ZombieGait {
    const mix = movementMix(Math.max(1, this.rounds.round + DIFFICULTY[this.difficulty].sprintShift))
    return weighted(this.random, { walk: mix.walk, run: mix.run, sprint: mix.sprint })
  }

  private eyes() { return [this.camera.perspective.position.clone()] }

  /** On screen and not behind a wall: what the player would see disappear. */
  private seen(point: THREE.Vector3, ignore: THREE.Object3D) {
    const camera = this.camera.perspective
    const screen = point.clone().project(camera)
    if (screen.z < -1 || screen.z > 1 || Math.abs(screen.x) > 1.15 || Math.abs(screen.y) > 1.15) return false
    return this.player.world.visible(camera.position, point, ignore)
  }

  /** Zombies climb out of the ground somewhere they can walk to you from; seeing it happen is the point. */
  private spawnZombie() {
    const director = this.director, graph = this.graph
    if (!director || !graph) return false
    // The Ink Storm: its Inkwings come out of the storm in groups (flyers.ts); its sprinters rise as zombies do, below.
    if (this.storm) {
      const group = this.stormPack.next(this.random, 1 + Math.min(this.rounds.toSpawn, MAX_ALIVE - 1 - director.aliveCount))
      if (group) return this.spawnInkwings(group)
    }
    // The Crawl: nothing but Skitters, up out of the ground close by, wherever they can run at you from.
    if (this.crawl) {
      const spot = pickSpawn(graph, this.player.world, { near: 9, far: 26, eyes: [] }, this.random)
      if (!spot) return false
      const feet = this.player.body.position
      const health = Math.round(zombieHealth(this.rounds.round) * DIFFICULTY[this.difficulty].health * CRAWL_ROUND.health)
      return !!director.spawn(spot, health, 'sprint', Math.atan2(feet.x - spot.x, feet.z - spot.z), true, false, false, true)
    }
    // Some come from the road, clawing up outside a boarded window of the mess hall and tearing their way in.
    const entry = this.barriers?.pickSpawn(this.random) ?? null
    const spot = entry?.rise ?? pickSpawn(graph, this.player.world, { near: 14, far: 42, eyes: [] }, this.random)
    if (!spot) return false
    const feet = this.player.body.position
    // From round 8 a few are Blots: bloated, slower, tougher, and they burst into poison gas.
    const blot = !this.storm && !this.crawl && rollBlot(this.rounds.round, this.random)
    const health = Math.round(zombieHealth(this.rounds.round) * DIFFICULTY[this.difficulty].health * (this.storm ? STORM.health : 1) * (blot ? BLOT.health : 1))
    const zombie = director.spawn(spot, health, this.storm ? 'sprint' : this.gait(), entry ? entry.barrier.facing : Math.atan2(feet.x - spot.x, feet.z - spot.z), true, false, blot)
    if (zombie && entry) director.sendToWindow(zombie, entry.barrier)
    return !!zombie
  }

  /**
   * A group of Inkwings out of the storm round the players (flyers.ts). The round fed in one of them; the rest
   * are taken from its count here, and any that found nowhere to come out go back to it.
   */
  private spawnInkwings(group: number) {
    const director = this.director!, players = 1 + this.matesHere().length
    this.rounds.toSpawn -= group - 1
    const targets: ZombieTarget[] = [{ id: 'p1', feet: this.player.body.position, alive: !this.down },
      ...this.matesHere().filter(mate => mate.state.dn === 0).map(mate => ({ id: `p${mate.id + 1}`, feet: mate.avatar.feet, alive: true }))]
    const health = Math.round(inkwingHealth(this.rounds.round, players) * DIFFICULTY[this.difficulty].health)
    const placed = director.flyers.arrive(group, targets, health, this.random, stormNumber(this.rounds.round))
    if (placed < group) { this.stormPack.back(group - placed); this.rounds.toSpawn += group - placed - (placed ? 0 : 1) }
    return placed > 0
  }

  /** The Ink Storm darkens the page while it lasts. */
  private setStorm(on: boolean) {
    this.storm = on
    this.lastKillAt = null
    if (on && !this.hud.reducedMotion) document.body.dataset.deadInkStorm = 'true'
    else delete document.body.dataset.deadInkStorm
  }

  /** The Crawl turns the page the colour of old blood while it lasts. */
  private setCrawl(on: boolean) {
    this.crawl = on
    if (on) this.lastKillAt = null
    if (on && !this.hud.reducedMotion) document.body.dataset.deadInkCrawl = 'true'
    else delete document.body.dataset.deadInkCrawl
    // The red itself is a sheet laid over the world, under the HUD.
    const tint = document.querySelector('.crawl-tint')
    if (!on) tint?.remove()
    else if (!tint) document.body.append(Object.assign(document.createElement('div'), { className: 'crawl-tint' }))
  }

  /** A special round is cleared: a Max Ammo where the last one fell, and the light comes back. */
  private stormReward() {
    if (this.storm) this.toastUnlocks(recordStormSurvived())
    const at = (this.lastKillAt ?? this.player.body.position).clone()
    const floor = this.player.world.floor(at.clone().setY(at.y + 2.2), 0.1, 3)
    if (Number.isFinite(floor)) at.y = floor
    this.dropPowerup('maxAmmo', at)
    this.setStorm(false); this.setCrawl(false)
  }

  /** The Brute is alive and hunting (it carries over from round to round until it is killed). */
  get bruteHunting() { return !!this.brute && this.brute.boss && this.brute.state === 'chase' }

  /** A round starts with the Brute still about: a short line saying so (on each player's screen). */
  private bruteCarriesOver() { this.hud.notify('The Brute is still hunting you.', 3.5) }

  /** The Brute climbs out of the ground somewhere it can walk to you from, and roars. Never a second one. */
  private spawnBrute() {
    const director = this.director, graph = this.graph
    if (!director || !graph || this.bruteHunting) return
    const spot = pickSpawn(graph, this.player.world, { near: 16, far: 40, eyes: [] }, this.random)
    const feet = this.player.body.position
    const health = Math.round(BOSS.health(this.rounds.round, 1 + this.matesHere().length) * DIFFICULTY[this.difficulty].health)
    const brute = spot && director.spawn(spot, health, 'run', Math.atan2(feet.x - spot.x, feet.z - spot.z), true, true)
    // Nowhere to stand, or every body in use: try again in a moment.
    if (!brute) { this.bruteTimer = 1; return }
    this.brute = brute
    this.riseMarks.emit(brute.position); this.riseMarks.emit(brute.position.clone().add(new THREE.Vector3(0.6, 0, 0.4)))
    this.shout('The Brute', 3)
    this.emit({ kind: 'boss-roar', position: brute.position.clone().setY(brute.position.y + 3), radius: 250 })
  }

  /**
   * Zombies that cannot reach you, or stopped getting closer, come back into play near you, out of
   * sight at both ends: one you are looking at stays put until you look away.
   */
  private relocateStranded(dt: number) {
    this.strandTimer -= dt
    if (this.strandTimer > 0 || !this.director || !this.graph) return
    this.strandTimer = 0.5
    for (const zombie of this.director.zombies) {
      // Never the Brute: it vanishing behind your back and turning up elsewhere reads as a glitch.
      if (zombie.state !== 'chase' || !zombie.stranded || zombie.boss) continue
      if (this.seen(zombie.position.clone().setY(zombie.position.y + 1.2), zombie.actor.root)) continue
      const spot = pickSpawn(this.graph, this.player.world, { near: 12, far: 32, eyes: this.eyes() }, this.random)
      if (spot) this.director.relocate(zombie, spot)
    }
  }

  // ---------------------------------------------------------------- frame

  private emit(event: SoundEvent) {
    // A body the Ink Cannon melted (here, or on a guest through the snapshot) leaves a puddle of its ink.
    if (event.kind === 'ink-melt' && event.position) this.blobs.puddle(event.position.clone().setY(event.position.y - 1))
    if (this.death.active && !['player-death', 'player-fall'].includes(event.kind)) return
    const eye = this.camera.perspective.position
    const distance = event.position ? eye.distanceTo(event.position) : 0
    const inRange = !event.position || distance <= (event.radius ?? 38)
    if (inRange) this.audio.play(event)
    if (event.text && inRange && !event.kind.startsWith('shot-')) {
      if (event.text !== this.lastCaption || this.state.elapsed - this.lastCaptionAt > 3) {
        this.hud.notify(event.text, 3.5); this.lastCaption = event.text; this.lastCaptionAt = this.state.elapsed
      }
    }
  }

  update(dt: number, _elapsed = dt) {
    this.finishFrame()
    const landingSpeed = this.player.body.landingSpeed
    this.player.body.landingSpeed = 0
    const active = this.isActive()
    if (this.player.immersive || !this.player.enabled || this.state.phase !== 'active') {
      this.playerHits.clear(); this.hud.clearThreat()
      if (this.player.immersive || !this.player.enabled || !this.death.active) this.bulletTrails.clear()
    }
    const deathPlaying = this.death.active && this.player.enabled && !this.player.immersive && !this.death.menuVisible && !document.hidden
    if (active !== this.active) { this.cancelInput(); this.active = active }
    this.audio.setActive(active || deathPlaying)
    // A doll on the ground draws every zombie to it, the Brute too, until it goes off.
    const lures = this.dolls.resting()
    const allLures = [...lures.map(doll => doll.position), ...this.partnerLures.map(lure => lure.position)]
    const target = (): readonly ZombieTarget[] => allLures.length ? allLures.map((feet, i) => ({ id: `doll-${i}`, feet, alive: true }))
      : this.playerTargets()
    this.followPause()
    if ((active || this.hostMenuKeepsWorld()) && this.director) {
      this.state.elapsed += dt
      const body = this.player.body
      const b = this.inCity ? CITY_BOUNDS : this.inHellNow ? HELL_BOUNDS : this.mapBounds
      if (body.position.y < -12 || body.position.x < b.minX || body.position.x > b.maxX || body.position.z < b.minZ || body.position.z > b.maxZ) {
        body.teleport(this.safePosition); this.player.actions.syncCamera(this.camera.perspective)
        this.hud.notify('That is the edge of the map.', 3)
      } else if (!this.player.actions.traversing) this.damage(fallDamage(landingSpeed), 'fall')
      if (this.isGuest) this.guestStep(dt)
      else this.hostStep(dt, target)
      this.coopFrame(dt)
      // Health comes back after a few seconds without being hit, as in Call of Duty.
      if (this.state.phase === 'active' && !this.down && this.state.elapsed - this.lastHurt > PLAYER_HEALTH.regenDelay)
        this.state.health = Math.min(this.maxHealth(), this.state.health + PLAYER_HEALTH.regenPerSecond * (this.storyOn ? 0.2 : 1) * dt)
      this.afterStep(dt)
      this.storyFrame(dt)
    } else if (deathPlaying && this.director) {
      // The horde keeps moving while you fall.
      this.state.elapsed += dt
      this.player.world.refresh()
      if (this.isGuest) this.director.puppet(dt, this.lastTick?.z ?? [], this.player.body.position)
      else this.director.update(dt, target())
      this.blood.update(dt); this.impacts.update(dt); this.riseMarks.update(dt)
      this.explosions.update(dt); this.nukeCloud.update(dt)
    }
    this.coopIdle(dt)
    this.updateGuide(dt)
    // The story's own things are on the screen only while it is being played, not behind a menu.
    this.story.root.hidden = !(this.storyOn && this.story.active && this.player.playing && this.state.phase === 'active')
    // Keep frames coming while playing, while the death plays out, and while a partner is connected
    // (their stickman and messages keep moving even with our menu open).
    return this.renderRest(dt, active, deathPlaying) || this.coop.paired
  }

  /**
   * Every player the zombies may go for, the host first. Each says whether they are off the ground (the Brute's
   * slam wave passes under a jump); a teammate's news reaches us late, so their jump gets that long to arrive.
   */
  private playerTargets(): ZombieTarget[] {
    // After the game ends the horde still shambles about, closing in on where you fell (as in Call of Duty).
    return [{ id: 'p1', feet: this.player.body.position, alive: (this.state.phase === 'active' && !this.down) || this.gameOverFlight.active,
      air: !this.player.body.grounded },
      ...(this.coop.role === 'host' && this.paired ? this.matesHere().filter(mate => mate.state.dn === 0)
        .map(mate => ({ id: `p${mate.id + 1}`, feet: mate.avatar.feet, alive: true, air: !!mate.state.air, lag: BOSS.slam.lag })) : [])]
  }

  /** The host (or a solo game): rounds, spawns and the zombies' own thinking. */
  private hostStep(dt: number, target: () => readonly ZombieTarget[]) {
    if (!this.director || this.pvp) return
    // Get Back: no rounds. The story feeds the other side in (story.ts); here they only think.
    if (this.storyOn) { this.director.update(this.story.watching ? 0 : dt, target()); return }
    {
      // Rounds: announce, feed zombies in, and hand back any that found nowhere to stand. A boss does not
      // hold a round open: it carries on into the next ones until it is killed.
      const events = stepRounds(this.rounds, this.epilogue.active || this.descent > 0 ? 0 : dt, roundAlive(this.director.zombies), 1 + this.matesHere().length, DIFFICULTY[this.difficulty].spawnDelay * (this.storm ? STORM.spawnDelay : this.crawl ? CRAWL_ROUND.spawnDelay : 1))
      this.state.round = this.rounds.round
      if (events.roundStarted) {
        this.dropper.newRound(); this.sting('roundStart')
        if (this.down === 2) this.getUp(true)
        this.toastUnlocks(recordRound(events.roundStarted, this.state.elapsed))
        this.setStorm(isStormRound(events.roundStarted))
        if (this.storm) {
          // The storm's own pack, Inkwings and a few sprinters (flyers.ts): this step may already have fed some in.
          this.rounds.toSpawn = Math.max(0, this.stormPack.begin(events.roundStarted, 1 + this.matesHere().length) - events.spawn)
          this.shout(`Round ${events.roundStarted}: Ink Storm`, 3.5)
          this.emit({ kind: 'storm' })
        } else if (isCrawlRound(events.roundStarted)) {
          // The Crawl: the round's count is the Skitters' own; this step may already have fed some in.
          this.setCrawl(true)
          this.rounds.toSpawn = Math.max(0, crawlPack(events.roundStarted, 1 + this.matesHere().length) - events.spawn)
          this.shout(`Round ${events.roundStarted}: The Crawl`, 3.5)
          this.hud.notify('Something is coming up out of the ground. Watch your feet.', 4)
          this.emit({ kind: 'crawl-round' })
        } else this.shout(`Round ${events.roundStarted}`)
        // One Brute at a time: one still hunting you carries over, and no other comes.
        if (bruteDue(events.roundStarted, this.bruteHunting)) this.bruteTimer = BOSS.delay
        else if (this.bruteHunting) this.bruteCarriesOver()
        if (events.roundStarted > 1) this.grenadeCount = Math.min(GRENADE.max, this.grenadeCount + GRENADE.perRound)
        if (this.shieldBackRound && events.roundStarted >= this.shieldBackRound) {
          this.shieldBackRound = 0; this.shieldOnBench = true
          this.hud.notify('A new ink shield is waiting on the bench.', 3)
        }
      }
      if (this.bruteTimer > 0 && (this.bruteTimer -= dt) <= 0) this.spawnBrute()
      let failed = 0
      for (let i = 0; i < events.spawn; i++) if (!this.spawnZombie()) failed++
      returnSpawns(this.rounds, failed)
      if (events.roundEnded) {
        this.shout(this.storm ? 'The storm passes' : this.crawl ? 'The crawling stops' : `Round ${events.roundEnded} survived`, 3.5); this.emit({ kind: 'round-end' })
        if (this.storm || this.crawl) this.stormReward()
      }
      this.director.update(dt, target())
      // The last zombie of a round always comes at a sprint, as in every Call of Duty map.
      if (this.rounds.phase === 'active' && this.rounds.toSpawn === 0 && roundAlive(this.director.zombies) === 1) {
        const last = this.director.zombies.find(z => z.state === 'chase' && !z.boss)
        if (last && last.gait !== 'sprint') last.gait = 'sprint'
      }
      this.relocateStranded(dt)
    }
  }

  /**
   * The guest: no rounds or thinking of its own. The zombies are the host's, drawn from its last
   * snapshot; the round, its phase and the Ink Storm come from it too.
   */
  private guestStep(dt: number) {
    const tick = this.lastTick
    if (tick) {
      this.rounds.round = tick.r; this.state.round = tick.r; this.rounds.phase = tick.ph
      if (tick.storm !== this.storm) this.setStorm(tick.storm)
      if (!!tick.cw !== this.crawl) this.setCrawl(!!tick.cw)
    }
    this.director!.puppet(dt, tick?.z ?? [], this.player.body.position)
  }

  /** Everything after the zombies move, the same for host, guest and solo. */
  private afterStep(dt: number) {
    const body = this.player.body, lures = this.dolls.resting()
    if (!this.director) return
    {
      // A Blot's gas: damage while you are in it, deeper in hurts more; the screen darkens with it.
      this.gasExposure = this.director!.gas.exposure(this.camera.perspective.position)
      if (this.gasExposure > 0 && !this.down) {
        this.gasDamage += GAS.damagePerSecond * this.gasExposure * DIFFICULTY[this.difficulty].damage * dt
        if (this.gasDamage >= 5) { const amount = Math.floor(this.gasDamage); this.gasDamage -= amount; this.damage(amount, 'gas') }
      } else this.gasDamage = 0
      document.body.style.setProperty('--dead-ink-gas', this.gasExposure.toFixed(3))
      this.blockByZombies()
      // One swipe from going down, the whole screen goes red, as in Call of Duty; otherwise the ink creeps
      // in with the health you have left.
      const oneHit = this.state.phase === 'active' && this.state.health > 0 && this.state.health <= PLAYER_HEALTH.zombieHit * DIFFICULTY[this.difficulty].damage * earlyHitScale(this.rounds.round)
      this.lowHealth.update(this.player.playing ? dt : 0, this.state.phase !== 'active' ? 1 : oneHit ? Math.min(0.06, this.state.health / this.maxHealth()) : this.state.health / this.maxHealth())
      if (oneHit !== (document.body.dataset.deadInkOneHit === 'true')) {
        if (oneHit) document.body.dataset.deadInkOneHit = 'true'; else delete document.body.dataset.deadInkOneHit
      }
      // A fitted sight with magnification narrows the view as you aim in.
      const sight = this.weapons.sightZoom
      // A slide opens the view out a little, for the rush of it.
      const wide = getSettings().fov * (1 + this.viewFeel.slideAmount * 0.07)
      const fov = sight > 1.001 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(wide) / 2) / sight)) : wide
      const cam = this.camera.perspective
      // On Paper Street nothing is further than the far end of the block. Drawing no further keeps the compound,
      // half a kilometre west, from being drawn every time you look that way.
      this.farDefault ??= cam.far
      const far = this.inCity ? 190 : this.farDefault
      if (cam.far !== far) { cam.far = far; cam.updateProjectionMatrix() }
      if (this.player.playing && !this.weapons.scoped && cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix() }
      this.reviveGrace = Math.max(0, this.reviveGrace - dt)
      if (this.revive.active) {
        const wasDown = this.revive.down
        this.revive.update(dt)
        // Back on your feet: shove the nearest ones again and let you move.
        if (wasDown && !this.revive.down) {
          this.player.movementLocked = false
          this.director.shove(body.position, PERK_EFFECT.reviveShove, 1.5)
          this.emit({ kind: 'powerup-grab', position: body.position.clone(), radius: 5 })
        }
      }
      if (this.pendingPerk && (this.pendingPerk.timer -= dt) <= 0) { this.grantPerk(this.pendingPerk.kind); this.pendingPerk = null }
      for (const part of this.parts) part.update(dt)
      for (const site of this.sites.values()) site.update(dt)
      this.powerSwitch?.update(dt)
      this.updateTraps(dt)
      this.updateQuest(dt)
      this.updateCurse(dt)
      for (const machine of this.perkMachines) {
        machine.update(dt)
        // Walk up to a machine and it plays its jingle (not again for a while).
        const near = machine.point.distanceTo(body.position) < 7
        if (near && !this.nearMachines.has(machine) && this.state.elapsed - (this.jingleAt.get(machine) ?? -100) > 20) {
          this.emit({ kind: 'perk-jingle', position: machine.point.clone(), radius: 14, voice: machine.kind })
          this.jingleAt.set(machine, this.state.elapsed)
        }
        if (near) this.nearMachines.add(machine); else this.nearMachines.delete(machine)
      }
      const packed = this.pack?.update(dt)
      if (packed === 'done') { this.emit({ kind: 'pack-ready', position: this.pack!.point.clone(), radius: 30 }); this.hud.notify('Your upgraded gun is ready.', 2.5) }
      if (packed === 'expired') this.hud.notify('The Pack-a-Punch kept your gun.', 3, true)
      this.knifeCooldown = Math.max(0, this.knifeCooldown - dt)
      const boxEvent = this.box?.update(dt, Object.keys(BOX_WEIGHTS) as WeaponName[])
      if (boxEvent === 'expired') this.hud.notify('The box closed.', 2)
      if (boxEvent === 'landed' && this.box) {
        this.emit({ kind: 'box-offer', position: this.box.point.clone(), radius: 25 })
        if (this.box.offer?.rarity === 'mythic') playMythicSting()
      }
      if (boxEvent === 'moved' && !this.isGuest) this.moveBox()
      if (boxEvent === 'expired' && this.coop.role === 'host') this.coop.send({ t: 'box', a: 'close' })
      this.blood.update(dt); this.impacts.update(dt); this.riseMarks.update(dt); this.sparks.update(dt); this.shockwaves.update(dt)
      this.explosions.update(dt); this.nukeCloud.update(dt)
      this.zones?.update(dt)
      this.barriers?.update(dt); this.updateRepair(dt)
      this.grenadeCooldown = Math.max(0, this.grenadeCooldown - dt)
      for (const pending of [...this.pendingThrows]) if ((pending.timer -= dt) <= 0) { this.pendingThrows.splice(this.pendingThrows.indexOf(pending), 1); pending.launch() }
      for (const at of this.grenades.update(dt)) this.grenadeBlast(at)
      this.dollCooldown = Math.max(0, this.dollCooldown - dt)
      for (const doll of lures) animateDoll(doll.object, doll.age)
      // The guest's doll draws the host's zombies: tell the host once, when it lands.
      if (this.isGuest) for (const doll of lures) if (!doll.object.userData.lureSent) {
        doll.object.userData.lureSent = true
        this.coop.send({ t: 'lure', p: vec(doll.position), s: DECOY.lure + 1 - doll.age })
      }
      for (const lure of [...this.partnerLures]) if ((lure.left -= dt) <= 0) this.partnerLures.splice(this.partnerLures.indexOf(lure), 1)
      if (lures.length && (this.dollClap -= dt) <= 0) { this.dollClap = 0.32; this.emit({ kind: 'doll-clap', position: lures[0].position.clone(), radius: 25 }) }
      for (const at of this.dolls.update(dt)) this.dollBlast(at)
      for (const burst of this.bolts.update(dt)) this.boltBurst(burst.at, burst.packed)
      for (const burst of this.rockets.update(dt)) this.rocketBurst(burst)
      for (const burst of this.blobs.update(dt)) this.cannonBurst(burst)
      this.inkPools.update(dt)
      // The Ink Deluge's pools hold zombies to a crawl (the host moves the zombies).
      if (!this.isGuest) for (const zombie of this.director.zombies) if (zombie.state === 'chase') zombie.slow = this.inkPools.slowAt(zombie.position)
      this.tickPowerups(dt)
      const speed = Math.hypot(body.velocity.x, body.velocity.z)
      if (speed > 0.5 && body.grounded || this.player.actions.climbing) {
        this.stepTime += dt
        if (this.stepTime > (this.player.actions.climbing ? 0.5 : speed > 5 ? 0.3 : 0.48)) {
          this.stepTime = 0; this.emit({ kind: this.player.actions.climbing ? 'ladder' : 'footstep', position: body.position.clone(), radius: speed > 5 ? 15 : 6 })
        }
      } else this.stepTime = 0
      this.safePosition.copy(body.position)
      this.interactionTime = Math.max(0, this.interactionTime - dt)
    }
  }

  /** The view, the gun in your hands and the HUD, every frame. */
  private renderRest(dt: number, active: boolean, deathPlaying: boolean) {
    let deathVisible: boolean
    const reactionActive = this.isActive()
    const yaw = new THREE.Euler().setFromQuaternion(this.camera.perspective.quaternion, 'YXZ').y
    const hitPose = this.playerHits.update(reactionActive ? dt : 0, yaw, this.hud.reducedMotion)
    if (reactionActive) {
      const velocity = this.player.body.velocity
      const sin = Math.sin(yaw), cos = Math.cos(yaw)
      this.viewFeel.update(dt, {
        lean: this.player.lean, strafe: velocity.x * cos - velocity.z * sin, forward: -velocity.x * sin - velocity.z * cos, vertical: velocity.y,
        grounded: this.player.body.grounded, sprinting: this.player.sprinting, aiming: this.aiming, reducedMotion: this.hud.reducedMotion,
        sliding: this.player.sliding,
      }, this.playerHits.feel)
      const zoom = this.aiming && this.weapons.current?.name === 'sniper' && !this.weapons.reloading ? this.weapons.scopeMagnification : 1
      this.playerHits.applyCamera(this.camera.perspective, this.player.world, 1 / zoom)
      this.revive.crawl = this.down === 1 ? Math.hypot(this.player.body.velocity.x, this.player.body.velocity.z) : 0
      this.revive.applyCamera(this.camera.perspective, this.hud.reducedMotion)
    }
    // The ending has the camera while it runs; when it is over, so is the game.
    if (this.epilogue.active) {
      const running = this.epilogue.update(document.hidden ? 0 : dt, this.camera.perspective, this.hud.reducedMotion)
      if (!this.isGuest && this.director?.zombies.some(z => z.state === 'chase')) this.director.clear()
      this.invalidate()
      if (!running) this.winGame()
    }
    // Get Back's cutscenes have the camera while they run.
    if (this.storyOn && this.story.camera(this.camera.perspective, this.hud.reducedMotion)) this.invalidate()
    deathVisible = this.death.active && this.player.enabled && !this.player.immersive
    if (deathVisible) {
      // The fall until the screen has gone to ink; then the flight has the camera. The fall's clock stops
      // there, so the horde keeps moving and frames keep coming for as long as the flight runs.
      const flying = this.gameOverFlight.flying
      if (!flying && this.death.update(document.hidden ? 0 : dt, this.camera.perspective, this.player.world)) this.audio.play({ kind: 'player-fall' })
      this.gameOverFlight.update(document.hidden ? 0 : dt, this.camera.perspective, this.hud.reducedMotion)
      if (flying) document.body.dataset.deadInkOver = 'flying'
      this.weapons.updateDeath(this.death.elapsed, this.death.reducedMotion, this.death.hitKick, this.death.hitSide)
      this.hud.setDeath(this.deathView())
    } else {
      if (this.death.active) { this.death.reset(); this.weapons.resetDeath(); this.hud.clearDeath() }
      if (this.gameOverFlight.active) { this.gameOverFlight.end(); delete document.body.dataset.deadInkOver }
      this.weapons.update(dt, { active: reactionActive && this.interactionTime === 0 && (!this.revive.down || this.revive.settled), climbing: this.player.actions.traversing,
        moving: this.player.body.velocity.length(), aiming: this.aiming, reducedMotion: this.hud.reducedMotion, feet: this.player.body.position, hitPose,
        sprinting: this.player.sprinting && this.player.body.grounded, sliding: this.player.sliding,
        airborne: !this.player.body.grounded && !this.player.actions.traversing, vertical: this.player.body.velocity.y, crouched: this.player.crouched, lively: true })
    }
    // Third person, after the gun has fired from your own eyes: the camera steps out over your shoulder for the frame.
    const out = this.thirdPerson
    if (out.on || out.moving) {
      const hold = this.aiming || this.down !== 0 || deathVisible || !reactionActive
      out.apply(dt, this.camera.perspective, this.player.world, hold, (origin, direction) =>
        // What the shot would reach: a wall, a zombie, or a player (a generous one, so the crosshair settles on
        // them before it is exactly on them; without this it stayed on the wall behind and the shot went wide).
        Math.min(this.player.world.rayDistance(origin, direction, 90), this.director?.aimDistance(origin, direction, 90) ?? 90,
          this.pvp ? pvpHit(origin, direction, 90, this.pvpTargets(), 1.8)?.distance ?? 90 : 90))
      if (out.outside && !this.selfAvatar) {
        this.selfAvatar = new PartnerAvatar(this.scene, PLAYER_COLORS[this.coop.id] ?? PLAYER_COLORS[0])
        this.selfAvatar.local = true
        void this.selfAvatar.load()
      }
    }
    this.selfAvatar?.setColor(isTeamMode(this.mode) ? TEAMS[teamOf(this.coop.id)].color : PLAYER_COLORS[this.coop.id] ?? PLAYER_COLORS[0], isTeamMode(this.mode))
    this.selfAvatar?.update(dt, out.outside ? this.myState() : null)
    if (out.outside && this.bikes?.riding && this.selfAvatar?.actor) { const me = this.myState(); this.selfAvatar.actor.root.updateMatrixWorld(true); poseArms(this.selfAvatar.actor.rig.bones as Record<string, THREE.Object3D>, me.yaw + Math.PI, BARS, 0) }
    // No gun in the picture while the ending runs.
    this.weapons.setHidden(out.outside || this.epilogue.active || (this.storyOn && (this.story.watching || this.story.phase === 'done' || this.bikes.riding)))
    this.bottle.update(dt)
    this.syringe.update(dt, this.reviving > 0 ? this.reviving / this.reviveTime() : 1)
    const held = this.weapons.current
    this.packedLook.update(dt, this.weapons.heldModel, held?.packed ? held.packLevel ?? 1 : 0)
    this.audio.update(this.camera.perspective)
    this.hud.setScoped(this.weapons.scoped, this.weapons.scopeMagnification)
    const running = active || deathPlaying ? dt : 0
    if (running) { this.bulletTrails.update(dt); this.hitFlash -= dt }
    document.querySelector<HTMLElement>('.crosshair')?.classList.toggle('confirmed-hit', this.hitFlash > 0)
    this.hits.update(running, this.camera.perspective, window.innerWidth, window.innerHeight)
    this.indicator.update(running, this.camera.perspective.position, yaw)
    this.hotbar.update(this.weapons.slots, this.weapons.selectedSlot)
    this.pings.update(dt)
    this.updateBuildGuide()
    this.chargeMeter.update(this.player.playing && held?.special === 'inkCannon' ? this.weapons.chargeLevel : null, !!held?.packed)
    this.zombieHud.update(running, this.state.round, this.state.points)
    const boss = this.liveBoss()
    this.zombieHud.boss(boss ? boss.health / boss.maxHealth : null, boss?.brute?.devil ? 'THE DEVIL' : boss?.brute?.editor ? 'THE EDITOR' : 'THE BRUTE', !!boss?.brute?.enraged)
    this.zombieHud.grenades(this.grenadeCount, this.dollCount)
    // Mini map: you, the stations (this runtime's perk machines, box, Pack-a-Punch, power, gates), parts, teammates.
    // The mini map is the compound's: no use on Paper Street.
    if (this.minimap) this.minimap.off = this.inCity || this.inHellNow
    this.minimap?.update(dt, this.player.body.position, yaw, this, this.parts, this.minimapMates(), this.player.playing)
    this.updateMusic()
    // The heart shows health as a share of your maximum, which Thick Ink raises.
    this.hud.update(dt, { ...this.state, health: this.state.health / this.maxHealth() * 100 }, { playing: this.player.playing, enabled: this.player.enabled && !this.player.immersive,
      weapon: this.weapons.current, reloading: this.weapons.reloading, position: this.player.body.position,
      yaw, deaths: this.deaths, ready: this.ready })
    return active || this.death.running
  }

  /** Mini map teammates: every other player while connected, in their colour. */
  private minimapMates() {
    this.mapMates.length = 0
    if (!this.paired) return this.mapMates
    for (const mate of this.matesHere()) {
      if (enemies(this.mode, this.coop.id, mate.id)) continue
      const dot = this.mapMatePool[this.mapMates.length] ??= { position: new THREE.Vector3(), yaw: 0, color: mate.css }
      dot.position.copy(mate.avatar.feet); dot.yaw = mate.state.yaw; dot.color = mate.css
      this.mapMates.push(dot)
    }
    return this.mapMates
  }

  finishFrame() { this.thirdPerson.remove(this.camera.perspective); this.revive.removeCamera(); this.playerHits.removeCamera() }

  dispose() {
    this.playerHits.clear(); this.disposed = true; this.abort.abort()
    for (const buy of this.wallBuys) buy.dispose()
    this.box?.dispose()
    this.zones?.dispose()
    for (const box of this.solids.values()) { this.player.world.removeObject(box); box.geometry.dispose() }
    for (const machine of this.perkMachines) machine.dispose()
    this.pack?.dispose(); this.bottle.dispose(); this.packedLook.dispose()
    this.director?.dispose()
    this.selfAvatar?.dispose(); this.selfAvatar = null
    this.hits.dispose(); this.indicator.dispose(); this.hotbar.dispose(); this.unbindPings(); this.pings.dispose(); this.buildGuideView.dispose(); this.zombieHud.dispose()
    this.minimap?.dispose()
    this.uninstallCosmetics(); this.lowHealth.dispose(); this.stopSettings(); this.bulletTrails.dispose(); this.weapons.dispose(); this.blood.dispose(); this.impacts.dispose(); this.riseMarks.dispose(); this.sparks.dispose(); this.shockwaves.dispose(); this.explosions.dispose(); this.nukeCloud.dispose(); this.undress?.(); this.grenades.dispose(); this.dolls.dispose(); this.dollBuy?.dispose(); this.bolts.dispose(); this.rockets.dispose(); this.blobs.dispose(); this.inkPools.dispose(); this.chargeMeter.dispose(); this.powerups.dispose()
    for (const skull of this.skulls) skull.object.removeFromParent()
    delete document.body.dataset.deadInkStorm
    delete document.body.dataset.deadInkOneHit
    this.coop.close(); for (const id of [...this.mates.keys()]) this.dropMate(id); this.powerMarker.dispose(); this.syringe.dispose(); this.gameOverFlight.dispose(); this.epilogue.dispose(); this.story.dispose(); this.trade.dispose(); this.people.dispose(); this.weather.dispose(); this.officers.clear(); this.bikes.dispose(); this.stopArms(); this.stopPlay(); this.guide.dispose(); delete document.body.dataset.deadInkGuide; this.setHell(false); delete document.body.dataset.deadInkEpilogue; delete document.body.dataset.deadInkWon; delete document.body.dataset.deadInkOver
    for (const part of this.parts) part.dispose()
    for (const site of this.sites.values()) site.dispose()
    this.powerSwitch?.dispose()
    for (const trap of this.traps) trap.dispose()
    for (const well of this.wells) well.dispose()
    this.soulStreams?.dispose()
    this.barriers?.dispose()
    document.body.style.removeProperty('--dead-ink-gas')
    this.audio.dispose(); this.music.dispose(); this.hud.dispose()
    this.player.movementLocked = false; this.player.onPlayingChange = () => {}; this.player.lookSensitivity = () => 1
    this.player.actions.extraTargets = () => []; this.player.actions.onAction = () => {}
  }
}
