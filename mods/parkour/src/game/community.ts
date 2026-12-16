import { BLANK_MAP, COMMUNITY_ID, IMAGE_MOST, cleanEdit, cleanImage, cleanName, isOwnId, pngSize, writeEdit, type Edit } from './edit'

/**
 * Community maps (from 0.57.0): maps of one's own posted for everyone, and downloaded by others. These are the
 * rules both ends keep: the game, and the relay (relay/maps.mjs runs this very code, bundled into
 * relay/maps-clean.mjs by scripts/relay-clean.mjs), so that what the relay keeps is what the game would.
 *
 * Nothing posted is trusted: a map is cleaned by `cleanEdit` on the way in to the relay and again on the way
 * in to a player's game; its picture by `cleanThumb`; its name and its maker's by `cleanName`.
 *
 * On for everyone from 0.65.0 (Shay's choice: live, players report, he takes down).
 */
/** How big a map may be to post (characters of its JSON), how many one maker may have up, how many are listed at once. */
export const MAP_MOST = 320_000, MAKER_MOST = 20, PAGE = 12
/** A map's picture (taken in the editor from inside the map): a PNG at most this big each way, and this long. */
export const THUMB_W = 192, THUMB_H = 120, THUMB_MOST = 60_000
/** A reason for a report: a line of plain words. */
export const REASON_MOST = 140
/** A maker's key: made once on a player's computer and sent with what they post, so that only they can take it off again. */
export const MAKER_KEY = /^[a-z0-9]{24,40}$/

/** A map's picture from anywhere: a small PNG and nothing else, or null. */
export function cleanThumb(x: unknown): string | null {
  const s = cleanImage(x), size = s ? pngSize(s) : null
  return s && size && size[0] <= THUMB_W && size[1] <= THUMB_H && s.length <= Math.min(THUMB_MOST, IMAGE_MOST) ? s : null
}
export const cleanReason = (x: unknown) => cleanName(x, '').slice(0, REASON_MOST)
/** Search and sort (from 0.67.0): what a player types to find a map (letters and numbers, lower case, at most 32), and the orders there are. */
export const QUERY_MOST = 32, SORTS = ['new', 'top'] as const
export type Sort = typeof SORTS[number]
export const cleanQuery = (x: unknown) => (typeof x === 'string' ? x.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim() : '').slice(0, QUERY_MOST).trim()
export const cleanSort = (x: unknown): Sort => (SORTS as readonly unknown[]).includes(x) ? x as Sort : 'new'
/** Does a listed map match what was typed (its name or its maker's, every word somewhere)? */
export const matches = (m: { name: string; by: string }, q: string) => { if (!q) return true; const t = cleanQuery(`${m.name} ${m.by}`); return q.split(' ').every(w => t.includes(w)) }
/** In the order asked for: newest first, or most downloaded (then newest). */
export const sortMaps = <T extends { at: number; downloads?: number }>(rows: T[], sort: Sort) => rows.slice().sort((a, b) => sort === 'top' ? (b.downloads ?? 0) - (a.downloads ?? 0) || b.at - a.at : b.at - a.at)

export type Posted = { edit: Edit; name: string; pic: string }
/**
 * What a player posts, cleaned: their map (a map of their own, not one from the community), its name, its
 * picture. `id` is the id the map will have there. A string says why it cannot be posted.
 */
export function cleanPost(x: unknown, id: string): Posted | 'not_a_map' | 'from_community' | 'too_big' | 'no_picture' {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  const text = typeof o.edit === 'string' ? o.edit : ''
  if (!text) return 'not_a_map'
  if (text.length > MAP_MOST) return 'too_big'
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return 'not_a_map' }
  const e = cleanEdit(raw, BLANK_MAP)
  if (!e?.own || !isOwnId(id)) return 'not_a_map'
  if (e.own.from) return 'from_community'
  const pic = cleanThumb(o.pic)
  if (!pic) return 'no_picture'
  const name = cleanName(o.name, e.own.name)
  // (Posted, it is nobody's map of their own: its id there is the one given, and it knows nothing of its maker's computer.)
  const edit: Edit = { ...e, own: { id, name, look: e.own.look } }
  return writeEdit(edit).length > MAP_MOST ? 'too_big' : { edit, name, pic }
}

/** A map as the list shows it. */
export type Listed = { id: string; name: string; by: string; pic: string | null; size: number; at: number; downloads: number; mine: boolean }
/** The list from the relay, cleaned: anything that is not as it should be is left out. */
export function cleanListing(x: unknown): Listed[] {
  const out: Listed[] = []
  if (!Array.isArray(x)) return out
  for (const v of x.slice(0, 100)) {
    if (!v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    if (typeof o.id !== 'string' || !COMMUNITY_ID.test(o.id)) continue
    const n = (k: string) => { const q = Number(o[k]); return Number.isFinite(q) && q >= 0 ? Math.round(q) : 0 }
    out.push({ id: o.id, name: cleanName(o.name, 'A map'), by: cleanName(o.by, 'Someone').slice(0, 24), pic: cleanThumb(o.pic), size: n('size'), at: n('at'), downloads: n('downloads'), mine: o.mine === true })
  }
  return out
}

/**
 * A map downloaded, made a map of one's own on this computer (`localId`), marked as from the community. Null if
 * what came is not a map.
 */
export function installed(x: unknown, from: string, by: unknown, localId: string): Edit | null {
  if (!COMMUNITY_ID.test(from) || !isOwnId(localId)) return null
  let raw = x
  if (typeof x === 'string') { if (x.length > MAP_MOST) return null; try { raw = JSON.parse(x) } catch { return null } }
  const e = cleanEdit(raw, BLANK_MAP)
  if (!e?.own) return null
  return cleanEdit(JSON.parse(writeEdit({ ...e, own: { id: localId, name: e.own.name, look: e.own.look, from, by: cleanName(by, 'Someone').slice(0, 24) } })), BLANK_MAP)
}
/**
 * A map's own page (from 0.72.0): what is on it, counted, so a player can see before downloading what
 * kind of map it is. Counted from the map as the relay keeps it (already cleaned), and cleaned again by the game.
 */
export type Stats = { things: number; pieces: number; moving: number; spinning: number; deadly: number; checkpoints: number; diamonds: number; portals: number; boosts: number; bounces: number; words: number; pictures: number; finish: boolean; start: boolean; all: boolean; look: string }
export const STAT_KEYS = ['things', 'pieces', 'moving', 'spinning', 'deadly', 'checkpoints', 'diamonds', 'portals', 'boosts', 'bounces', 'words', 'pictures'] as const
export function mapStats(e: Edit): Stats {
  const a = e.added, n = (f: (x: Edit['added'][number]) => boolean) => a.filter(f).length
  const piece = (k: string) => ['box', 'ramp', 'floor', 'wall', 'pillar', 'plane'].includes(k)
  return {
    things: a.length, pieces: n(x => piece(x.kind)), moving: n(x => !!x.go), spinning: n(x => !!x.spin), deadly: n(x => !!x.deadly),
    checkpoints: n(x => x.kind === 'checkpoint'), diamonds: n(x => x.kind === 'diamond'), portals: n(x => x.kind === 'portal'), boosts: n(x => x.kind === 'boost'),
    bounces: n(x => x.kind === 'bounce'), words: n(x => x.kind === 'words'), pictures: n(x => x.kind === 'picture'),
    finish: a.some(x => x.kind === 'finish'), start: a.some(x => x.kind === 'start'), all: e.all === true, look: e.own?.look ?? '',
  }
}
/** What came back from the relay, cleaned: numbers as numbers (0 to 2000), yes and no as such, a look only as a known name's letters. */
export function cleanStats(x: unknown): Stats | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>, out = {} as Stats
  for (const k of STAT_KEYS) { const v = Number(o[k]); out[k] = Number.isFinite(v) ? Math.max(0, Math.min(2000, Math.round(v))) : 0 }
  out.finish = o.finish === true; out.start = o.start === true; out.all = o.all === true
  out.look = typeof o.look === 'string' && /^[a-z]{2,16}$/.test(o.look) ? o.look : ''
  return out
}
/** (The relay cleans a maker's name as the game cleans a map's.) */
export { cleanName }
