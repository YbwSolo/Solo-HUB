import { cleanName, isOwnId } from './edit'

/**
 * Racing a map of one's own with friends (from 0.58.0): the rules for the map that a room races, and for sending
 * it through the room in pieces (game/race.ts does the sending; main.ts and ui/ownroom.ts the rest).
 *
 * The room is on the editor's page (`?edit`), where maps of one's own are played, with the editor put away. The
 * host's map goes to each guest that asks for it, a piece at a time (a message through the relay is at most
 * 400 KB), and is cleaned there by `installed` (game/community.ts), as a download is: it becomes a map of the
 * guest's own, marked as made by the host, never posted again as theirs.
 */
/** The map a room races: the host's map's id, its name, its fingerprint (game/mytimes.ts), and how long it is. */
export type OwnRace = { id: string; name: string; print: string; size: number }
/** How long a piece is (characters), and the most a map sent through a room may be. */
export const PIECE = 200_000, ROOM_MAP_MOST = 2_000_000
const PRINT = /^[0-9a-z]{1,8}:[0-9a-z]{1,8}$/
export function cleanOwnRace(x: unknown): OwnRace | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>, size = Number(o.size)
  if (!isOwnId(o.id) || typeof o.print !== 'string' || !PRINT.test(o.print) || !(size > 0 && size <= ROOM_MAP_MOST)) return null
  return { id: o.id, name: cleanName(o.name, 'A map'), print: o.print, size: Math.round(size) }
}
/** A map's text in pieces. */
export const piecesOf = (text: string) => Array.from({ length: Math.max(1, Math.ceil(text.length / PIECE)) }, (_x, i) => text.slice(i * PIECE, (i + 1) * PIECE))
/** Pieces coming in, for one map: put together when all are there (null until then, or if they cannot be). */
export class Pieces {
  private got: string[] = []
  private n = 0
  constructor(readonly want: OwnRace) {}
  /** A piece: `i` of `n`. Returns the whole text once every piece is in and it is as long as it should be. */
  add(i: unknown, n: unknown, s: unknown): string | null {
    const k = Number(i), of = Number(n)
    if (!Number.isInteger(k) || !Number.isInteger(of) || of < 1 || of > Math.ceil(ROOM_MAP_MOST / PIECE) || k < 0 || k >= of || typeof s !== 'string' || s.length > PIECE) return null
    if (this.n && this.n !== of) { this.got = []; }
    this.n = of; this.got[k] = s
    for (let j = 0; j < of; j++) if (typeof this.got[j] !== 'string') return null
    const text = this.got.join('')
    return text.length === this.want.size ? text : null
  }
}
