/**
 * An edit of a map, made in the editor (ui/editor.ts; the page opened with ?edit): what was added to it, which of
 * the things it came with were moved, and which were hidden. It is plain data, kept on the maker's computer
 * and passed about as a file; `cleanEdit` reads one from anywhere and lets through only what is allowed.
 *
 * An edit changes nothing that players get. The game reads one only in the editor and when the maker plays
 * from it there: a run, a race, a round of tag, the boards, the pars and the checks know nothing of edits.
 * Putting an edit into a real map is a step of its own, done on purpose (it changes times).
 *
 * In this first version only what stands on a map can be edited: its props, and what is added. The roofs and
 * walls a map is built from are made by code and are not things here.
 */
/** The maps that can be edited: the run's nine places, and The Yard. */
export const EDIT_MAPS = ['monolith', 'neon', 'whiteout', 'eye', 'harbour', 'deep', 'ember', 'golden', 'bluehour', 'yard'] as const
/** The models there are to place (CC0, public/props; look/props.ts loads these). */
export const PROP_NAMES = ['exterior_aircon_unit', 'potted_plant_02', 'painted_wooden_bench', 'Barrel_01', 'plastic_crate_01', 'portable_generator', 'cardboard_box_01', 'metal_trash_can',
  'concrete_road_barrier', 'utility_box_01', 'power_box_01', 'propane_tank', 'cement_bag', 'security_camera_01', 'street_lamp_01', 'trashbag', 'old_tyre', 'wooden_crate_02'] as const
/** What can be added: a model, a block or a ramp to stand on (solid, in the map's own concrete), a lamp, a diamond. */
export const KINDS = ['prop', 'box', 'ramp', 'lamp', 'diamond'] as const
export type Kind = typeof KINDS[number]
export type Vec = [number, number, number]
/**
 * A thing added. `at` is where its base stands; `turn` is about the vertical (radians); `scale` is a model's
 * size (1 as it comes); `size` is a block's or a ramp's width, height and depth in metres (a ramp rises to
 * its far edge); a lamp has a colour and a power; a diamond may be a rare one.
 */
export type Added = { id: string; kind: Kind; name?: string; at: Vec; turn: number; scale: number; size?: Vec; colour?: number; power?: number; rare?: boolean }
/** A thing the map came with, put somewhere else. Its id is its place in the map's list and its name ("12:Barrel_01"). */
export type Moved = { id: string; at: Vec; turn: number; scale: number }
export type Edit = { map: string; version: 1; next: number; added: Added[]; moved: Moved[]; hidden: string[] }
/** What a map comes with, as far as an edit goes: its models. */
export type Given = { name: string; x: number; y: number; z: number; turn: number; scale: number }

export const EDIT_MOST = 2000
export const editKey = (map: string) => `runaway-edit-${map}`
export const isMap = (map: unknown): map is typeof EDIT_MAPS[number] => typeof map === 'string' && (EDIT_MAPS as readonly string[]).includes(map)
export const emptyEdit = (map: string): Edit => ({ map, version: 1, next: 1, added: [], moved: [], hidden: [] })
/** The id of a thing a map came with. */
export const givenId = (index: number, name: string) => `${index}:${name}`

const num = (v: unknown, lo: number, hi: number, or: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : or }
const vec = (v: unknown, lo: number, hi: number, or: Vec): Vec => Array.isArray(v) && v.length === 3 ? [num(v[0], lo, hi, or[0]), num(v[1], lo, hi, or[1]), num(v[2], lo, hi, or[2])] : [...or]
const GIVEN_ID = /^\d{1,5}:[A-Za-z0-9_]{1,40}$/, ADDED_ID = /^a\d{1,6}$/
/** The size a block or a ramp is added at, and the most and least either may be. */
export const BLOCK: Vec = [3, 1, 3], RAMP: Vec = [3, 1.5, 5]
function cleanAdded(x: unknown): Added | null {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  if (typeof o.id !== 'string' || !ADDED_ID.test(o.id) || !(KINDS as readonly unknown[]).includes(o.kind)) return null
  const kind = o.kind as Kind
  if (kind === 'prop' && !(PROP_NAMES as readonly unknown[]).includes(o.name)) return null
  const a: Added = { id: o.id, kind, at: vec(o.at, -5000, 5000, [0, 0, 0]), turn: num(o.turn, -Math.PI * 4, Math.PI * 4, 0), scale: kind === 'prop' ? num(o.scale, 0.1, 20, 1) : 1 }
  if (kind === 'prop') a.name = o.name as string
  if (kind === 'box' || kind === 'ramp') a.size = vec(o.size, 0.2, 80, kind === 'box' ? BLOCK : RAMP)
  if (kind === 'lamp') { a.colour = Math.round(num(o.colour, 0, 0xffffff, 0xffe0b0)); a.power = num(o.power, 0, 60, 14) }
  if (kind === 'diamond') a.rare = o.rare === true
  return a
}
/**
 * An edit from anywhere (the browser's store, a file somebody sent): only what is allowed gets through, and
 * nothing at all if it is not an edit of a map there is (or of `map`, when one is asked for).
 */
export function cleanEdit(x: unknown, map?: string): Edit | null {
  const o = (x && typeof x === 'object' && !Array.isArray(x) ? x : null) as Record<string, unknown> | null
  if (!o || !isMap(o.map) || (map !== undefined && o.map !== map) || o.version !== 1) return null
  const seen = new Set<string>(), added: Added[] = []
  for (const raw of Array.isArray(o.added) ? o.added.slice(0, EDIT_MOST) : []) { const a = cleanAdded(raw); if (a && !seen.has(a.id)) { seen.add(a.id); added.push(a) } }
  const moved: Moved[] = []
  for (const raw of Array.isArray(o.moved) ? o.moved.slice(0, EDIT_MOST) : []) {
    const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    if (typeof m.id !== 'string' || !GIVEN_ID.test(m.id) || seen.has(m.id)) continue
    seen.add(m.id); moved.push({ id: m.id, at: vec(m.at, -5000, 5000, [0, 0, 0]), turn: num(m.turn, -Math.PI * 4, Math.PI * 4, 0), scale: num(m.scale, 0.1, 20, 1) })
  }
  const hidden = [...new Set((Array.isArray(o.hidden) ? o.hidden.slice(0, EDIT_MOST) : []).filter((h): h is string => typeof h === 'string' && GIVEN_ID.test(h)))]
  const most = added.reduce((n, a) => Math.max(n, Number(a.id.slice(1))), 0)
  return { map: o.map, version: 1, next: Math.max(most + 1, Math.round(num(o.next, 1, 999999, 1))), added, moved, hidden }
}
/** An edit as it is kept or sent, and read back. */
export const writeEdit = (edit: Edit) => JSON.stringify(edit)
export function readEdit(text: string | null, map?: string): Edit | null { try { return cleanEdit(JSON.parse(text ?? 'null'), map) } catch { return null } }

/** A thing in a map as edited: one it came with (perhaps moved, perhaps hidden) or one added. */
export type Item = { id: string; given: boolean; kind: Kind; name?: string; at: Vec; turn: number; scale: number; size?: Vec; colour?: number; power?: number; rare?: boolean; hidden: boolean; moved: boolean }
/** Everything in a map as edited, the things it came with first and in their own order. An id that names nothing the map has is passed over. */
export function itemsOf(given: Given[], edit: Edit): Item[] {
  const moved = new Map(edit.moved.map(m => [m.id, m])), hidden = new Set(edit.hidden)
  const out: Item[] = given.map((g, i) => {
    const id = givenId(i, g.name), m = moved.get(id)
    return { id, given: true, kind: 'prop' as Kind, name: g.name, at: m ? [...m.at] as Vec : [g.x, g.y, g.z], turn: m ? m.turn : g.turn, scale: m ? m.scale : g.scale, hidden: hidden.has(id), moved: !!m }
  })
  for (const a of edit.added) out.push({ ...a, at: [...a.at] as Vec, size: a.size ? [...a.size] as Vec : undefined, given: false, hidden: false, moved: false })
  return out
}
/** What an edit adds for a player to stand on: its blocks and ramps. */
export const solidsOf = (edit: Edit) => edit.added.filter(a => a.kind === 'box' || a.kind === 'ramp')

// ---- Changing an edit. Each gives a new edit and leaves the old one as it was (so that undoing is keeping the old one).
const copy = (e: Edit): Edit => ({ ...e, added: e.added.map(a => ({ ...a, at: [...a.at] as Vec, size: a.size ? [...a.size] as Vec : undefined })), moved: e.moved.map(m => ({ ...m, at: [...m.at] as Vec })), hidden: [...e.hidden] })
/** Add a thing: returns the edit and the thing's id. Null if there is no room or it is not a thing that can be added. */
export function add(edit: Edit, what: Omit<Added, 'id'>): { edit: Edit; id: string } | null {
  if (edit.added.length >= EDIT_MOST) return null
  const a = cleanAdded({ ...what, id: `a${edit.next}` })
  if (!a) return null
  const e = copy(edit)
  e.added.push(a); e.next = edit.next + 1
  return { edit: e, id: a.id }
}
/** Put a thing somewhere else, turned and sized (a thing the map came with is then one that was moved). */
export function place(edit: Edit, id: string, to: { at: Vec; turn: number; scale: number; size?: Vec }): Edit {
  const e = copy(edit), a = e.added.find(q => q.id === id)
  if (a) {
    const next = cleanAdded({ ...a, at: to.at, turn: to.turn, scale: to.scale, size: to.size ?? a.size })
    if (next) e.added[e.added.indexOf(a)] = next
    return e
  }
  if (!GIVEN_ID.test(id)) return e
  const m: Moved = { id, at: vec(to.at, -5000, 5000, [0, 0, 0]), turn: num(to.turn, -Math.PI * 4, Math.PI * 4, 0), scale: num(to.scale, 0.1, 20, 1) }
  const at = e.moved.findIndex(q => q.id === id)
  if (at >= 0) e.moved[at] = m; else if (e.moved.length < EDIT_MOST) e.moved.push(m)
  return e
}
/** Change what an added thing is like (a lamp's colour and power, a diamond's kind). */
export function tune(edit: Edit, id: string, to: { colour?: number; power?: number; rare?: boolean }): Edit {
  const e = copy(edit), a = e.added.find(q => q.id === id)
  if (a) { const next = cleanAdded({ ...a, ...to }); if (next) e.added[e.added.indexOf(a)] = next }
  return e
}
/** Take a thing away: one that was added is gone; one the map came with is hidden (and can be brought back). */
export function remove(edit: Edit, id: string): Edit {
  const e = copy(edit)
  if (e.added.some(a => a.id === id)) e.added = e.added.filter(a => a.id !== id)
  else if (GIVEN_ID.test(id) && !e.hidden.includes(id) && e.hidden.length < EDIT_MOST) e.hidden.push(id)
  return e
}
/** Bring back a thing the map came with: shown again, and where it was to begin with. */
export function restore(edit: Edit, id: string): Edit {
  const e = copy(edit)
  e.hidden = e.hidden.filter(h => h !== id); e.moved = e.moved.filter(m => m.id !== id)
  return e
}
/** Is anything changed? */
export const changed = (edit: Edit) => edit.added.length + edit.moved.length + edit.hidden.length > 0

/** The edits made, so that the last can be undone and done again. */
export class History {
  private past: Edit[] = []
  private ahead: Edit[] = []
  constructor(public now: Edit, private most = 100) {}
  /** A change was made: `edit` is how things are now. */
  did(edit: Edit) { this.past.push(this.now); if (this.past.length > this.most) this.past.shift(); this.now = edit; this.ahead = [] }
  get canUndo() { return this.past.length > 0 }
  get canRedo() { return this.ahead.length > 0 }
  undo() { const e = this.past.pop(); if (!e) return false; this.ahead.push(this.now); this.now = e; return true }
  redo() { const e = this.ahead.pop(); if (!e) return false; this.past.push(this.now); this.now = e; return true }
}
