/**
 * The leaderboard: every Solo Hub account's best times, kept by the hub's relay under each player's account.
 * The game only reaches it through the hub (`window.__SOLO_HUB`, hubs from 1.0.13): outside the hub, or in an
 * older one, there is no board and the page says so. A board is one race: the whole run, or one place. Each
 * carries the layout number, so when the places change a fresh board starts and old times do not sit on it.
 * Runs made as Jooka (who is far faster) have a board of their own (`jooka`), so the others stay fair.
 */
export type BoardRow = { rank: number; name: string; v: number; at: number; d: string; you: boolean; friend: boolean }
export type Board = { rows: BoardRow[]; you: { rank: number; v: number } | null; with: number; accounts: number }
type Hub = { version?: number; score?: (board: string, value: number, detail: string) => Promise<boolean>; board?: (board: string) => Promise<(Board & { board: string }) | null> }

const hub = () => (window as unknown as { __SOLO_HUB?: Hub }).__SOLO_HUB
/** Is there a hub here that keeps leaderboards? */
export const boardsHere = () => typeof hub()?.board === 'function' && typeof hub()?.score === 'function'
/** The board for the whole run (`place` undefined) or one place, for a layout. */
/**
 * The layout a place's board is kept under: from 0.84.0 the run is laid out again (layout 17: a tenth place), but
 * the nine places before it are as they were, so their boards (and the times on them) are still layout 16's.
 */
export const placeLayout = (layout: number, place?: number) => layout === 17 && place !== undefined && place < 9 ? 16 : layout
export const boardName = (layout: number, place?: number, jooka = false) => `runaway:${jooka ? 'j' : ''}${place === undefined ? 'run' : `p${place}`}-${placeLayout(layout, place)}`
/** Give a time to a board. The relay keeps only the best, so giving the same one again does no harm. */
export function giveTime(layout: number, place: number | undefined, seconds: number, version: string, jooka = false) {
  if (!boardsHere() || !(seconds >= 1)) return
  void hub()!.score!(boardName(layout, place, jooka), Math.round(seconds * 1000) / 1000, version).catch(() => false)
}
/** Everyone's times on a board (null: no hub, or the relay did not answer). */
export async function readBoard(layout: number, place?: number, jooka = false): Promise<Board | null> {
  if (!boardsHere()) return null
  try { return await hub()!.board!(boardName(layout, place, jooka)) } catch { return null }
}

/** A surf map's board (game/surf.ts): one for each map, for a layout of the maps. */
export const surfBoard = (layout: number, map: number) => `runaway:surf${map}-${layout}`
export function giveSurf(layout: number, map: number, seconds: number, version: string) {
  if (!boardsHere() || !(seconds >= 1)) return
  void hub()!.score!(surfBoard(layout, map), Math.round(seconds * 1000) / 1000, version).catch(() => false)
}
export async function readSurf(layout: number, map: number): Promise<Board | null> {
  if (!boardsHere()) return null
  try { return await hub()!.board!(surfBoard(layout, map)) } catch { return null }
}
