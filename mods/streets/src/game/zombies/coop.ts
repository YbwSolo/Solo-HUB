import type { TradeAction, TradeState } from './story/trade-rules'
import { CoopLink as SharedCoopLink, type CoopStatus, type PlayerState } from '../shared/coop'
import type { WeaponName } from '../types'
import type { ZombieSnap } from './director'
import type { BlastKind } from './blasts'
import type { PowerupKind } from './rules'
import type { PingMessage } from '../shared/pings'

/**
 * Dead Ink co-op: up to four players, each in their own browser, talking through the relay
 * (server/coop-relay.mjs). Players are numbered: the host 0, guests 1 to 3.
 *
 * The host's game is the world: it runs the zombies, the rounds, the doors, the box and the power-ups, and
 * sends a snapshot fifteen times a second with every player's state. A guest's game draws that world (its
 * zombies are puppets) and owns only its player: where it stands, its guns, points and perks. A guest's
 * shots go to the host, which works out the hits and sends the points back to that guest alone. Each
 * player owns their own health; a zombie's swipe at a guest is sent to that guest.
 *
 * The link, the players' colours, the teammate's stickman and name tag are shared with the hostage rescue's
 * co-op and live in ../shared/coop.ts; this file keeps Dead Ink's own messages and invite link.
 */
export { PLAYER_COLORS, PLAYER_CSS, PartnerAvatar, PartnerTag, toVector, vec } from '../shared/coop'
export type { CoopRole, CoopRoute, CoopStatus, PlayerState } from '../shared/coop'

/** The host's buildables, traps and quest, as the guest needs them (sent with every tick). */
export type WorldState = {
  /** The second quest (hell.ts): its step, which seals are broken (a bit each), and 1 while everyone is in Hell. */
  curse?: [string, number, number]
  /** Parts still lying about: id and where. */
  parts: [string, number, number, number][]
  /** Parts the team carries (shared, as in Black Ops 3). */
  carried: string[]
  /** Parts already fitted at each build site. */
  placed: Record<string, string[]>
  power: 'broken' | 'ready' | 'on'
  shieldOnBench: 0 | 1
  traps: ['idle' | 'active' | 'cooling', number][]
  quest: string
  /** Each inkwell: awake, souls, bottle taken. */
  wells: [0 | 1, number, 0 | 1][]
  bottles: number
  /** Get Back (story/story.ts): the chapter, the stage, the phase, how many are left here, the crew's name. */
  story?: [number, number, number, number, string]
  /** The Roads: the crew's operation, whole (it is small). */
  trade?: TradeState
  /** Boarded windows (windows.ts): planks up at each, and each player's rebuild points this round, by number (it has a cap). */
  win?: number[]
  wp?: number[]
}

export type CoopMessage =
  // host -> guest
  | { t: 'sync'; gates: string[]; power: boolean; box: number; seed: number; difficulty: string; /** Which of the host's games this is: it goes up with every game the host starts. */ g?: number; /** The host's game mode (pvp.ts); zombies when missing. */ gm?: string; /** The PvP map: 'compound' or 'city'. */ mp?: string; /** A custom game's rules: kills to win (0: the mode's own), rounds to win, respawn seconds. */ cfg?: number[] }
  // `bd`: the Brute's chunks in flight, [id, origin x y z, launch velocity x y z, age] (brute.ts).
  | { t: 'tick'; /** The host's game mode and PvP map, said every tick. */ gm?: string; mp?: string; g?: number; z: ZombieSnap[]; r: number; ph: 'break' | 'active'; players: PlayerState[]; storm: boolean; /** 1 while the round is the Crawl (the Skitters' round). */ cw?: 1; /** The host's co-op pause setting: 1 a pause stops everyone. */ fz?: 0 | 1; /** Every door, open (1) or shut (0), in the scene's order: the host's doors are the doors. */ dr?: string; pw: 0 | 1; pk: 0 | 1; w?: WorldState; bd?: number[][] }
  | { t: 'shield' }
  // `c`: what made the kills, for the end-of-game awards (an explosive, a wonder weapon, an Ink Doll, a plank nailed back).
  | { t: 'award'; n: number; k?: number; h?: number; c?: 'boom' | 'wonder' | 'doll' | 'plank' }
  // The end-of-game awards for every player, worked out by the host (../shared/awards.ts).
  | { t: 'awards'; a: import('../shared/awards').PlayerAwards[] }
  | { t: 'hit'; pt: [number, number, number]; dealt: number; id: string; head: 0 | 1; lethal: 0 | 1; /** Get Back: which kind it was (its place in GOON_KINDS), and whether this was a finisher. */ g?: number; fin?: 1 }
  // `k`: a shove to add to their speed (the Brute's blows throw a player), m/s.
  | { t: 'hurt'; n: number; s?: [number, number, number]; k?: [number, number, number]; /** Get Back: which of the other side struck (its place in the pool), and whether the blow breaks a guard. */ z?: number; hv?: 1 }
  /** Get Back: a player's callout, for everyone to read. `by`: whose it is (the host fills it in when passing a guest's on). */
  | { t: 'say'; x: string; by?: number }
  /** A line for one player's screen (what their own action came to). */
  | { t: 'note'; x: string; /** And you are put back at the lock-up (nicked). */ home?: 1 }
  | { t: 'announce'; text: string; s: number; tone?: string }
  | { t: 'sting'; name: 'roundStart' | 'boxSpin' | 'song' }
  | { t: 'gate'; id: string }
  | { t: 'box'; a: 'spin' | 'take' | 'close' | 'move'; r?: { name: WeaponName; rarity: string; special?: 'rayGun' | 'inkCannon' }; teddy?: boolean; by?: number; spot?: number }
  | { t: 'drop'; k: PowerupKind; p: [number, number, number] }
  | { t: 'grab'; k: PowerupKind; p: [number, number, number]; by: number }
  // `k`: how it looks and sounds (a rocket's, a Deadline round's); a frag's when missing.
  | { t: 'boom'; p: [number, number, number]; r: number; k?: BlastKind }
  | { t: 'soul'; p: [number, number, number]; i: number }
  /** A teammate fired: the tracer from `o` to `e`, the gun (`raygun` for the Ink Ray) and its Pack-a-Punch level, to see and hear. */
  | { t: 'fire'; /** Who fired (the host fills it in when passing a guest's shot on). */ by?: number; o: [number, number, number]; e: [number, number, number]; w: string; pk?: number; /** The Ink Cannon's charge, 0 to 1. */ c?: number }
  | { t: 'gameover' }
  | { t: 'start' }
  // Player against player (pvp.ts). A hit goes from the shooter to the one hit (through the host); a death is
  // told to everyone by the one who died; the host calls the winner and, a little later, the next match.
  | { t: 'pvp-hit'; to: number; by: number; n: number; h: 0 | 1; w: string }
  | { t: 'pvp-kill'; who: number; by: number; h: 0 | 1; w: string }
  | { t: 'pvp-over'; win: number }
  // Round modes: the host starts a round (who is in it and at which place, the round's gun, each side's wins) and calls it.
  | { t: 'pvp-round'; n: number; gun: string; at: [number, number][]; wins: [number, number][] }
  | { t: 'pvp-round-end'; win: number; wins: [number, number][] }
  | { t: 'pvp-again' }
  // guest -> host
  | { t: 'me'; me: PlayerState }
  // A guest's numbers for the end-of-game awards, sent every second.
  | { t: 'stats'; v: Record<string, number> }
  | { t: 'shot'; o: [number, number, number]; d: [number, number, number]; range: number; damage: number; weapon: WeaponName; scale: number; pierce: number; pellet?: number }
  | { t: 'door'; i: number; o: 0 | 1 }
  | { t: 'knife'; o: [number, number, number]; f: [number, number, number]; range: number; damage: number; /** Get Back: a cut's half-angle in degrees, and how many it can go through. */ arc?: number; most?: number; /** A blow that puts a younger on his heels for this long (a hook). */ dz?: number }
  | { t: 'blast'; p: [number, number, number]; r: number; dmg: number; k?: BlastKind }
  | { t: 'use'; what: 'gate'; id: string }
  | { t: 'use'; what: 'box'; guns: WeaponName[] }
  | { t: 'use'; what: 'box-take' }
  | { t: 'use'; what: 'part'; id: string }
  | { t: 'use'; what: 'site'; build: string }
  | { t: 'use'; what: 'power' }
  | { t: 'use'; what: 'trap'; index: number }
  | { t: 'use'; what: 'bottle'; index: number }
  | { t: 'use'; what: 'pour' }
  | { t: 'use'; what: 'seal'; index: number }
  | { t: 'use'; what: 'portal' }
  // Get Back: a guest parried the blow of, or finished, the one at this place in the pool.
  // The Roads (story/trade-rules.ts): a guest does something at the lock-up or with a customer; the host answers with a line for their screen.
  | { t: 'use'; what: 'trade'; act: TradeAction }
  | { t: 'use'; what: 'parry'; index: number }
  | { t: 'use'; what: 'finish'; index: number; f: [number, number, number] }
  | { t: 'use'; what: 'window'; index: number }
  | { t: 'lure'; p: [number, number, number]; s: number }
  // either way (a guest reviving another guest goes through the host: `target`)
  | { t: 'revive'; target?: number; by?: string }
  | { t: 'down'; dn: 0 | 1 | 2 }
  // Pings (../shared/pings.ts): a guest's go to the host, which passes them on to the other guests.
  | PingMessage

/** A message as it arrives: the relay marks a guest's messages to the host with who sent them. */
export type CoopIncoming = CoopMessage & { from?: number }

/** The invite link for a room: this page, in Dead Ink, joining that room, with the host's world seed. */
export function inviteLink(code: string, seed: number) {
  const url = new URL(location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('mode', 'zombies')
  url.searchParams.set('join', code)
  url.searchParams.set('seed', String(seed))
  return url.toString()
}

/** Dead Ink's link to the relay: its invite joins Dead Ink, with the host's world seed. */
export class CoopLink extends SharedCoopLink<CoopMessage, CoopIncoming> {
  constructor(seed: number, onMessage: (message: CoopIncoming) => void, onStatus: (status: CoopStatus) => void,
    onPeer?: (id: number, joined: boolean) => void) {
    super(code => inviteLink(code, seed), onMessage, onStatus, onPeer)
  }
}
