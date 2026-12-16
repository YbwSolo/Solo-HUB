/**
 * An edit of a map, made in the editor (ui/editor.ts; the page opened with ?edit): what was added to it, which of
 * the things it came with were moved, and which were hidden. It is plain data, kept on the maker's computer
 * and passed about as a file; `cleanEdit` reads one from anywhere and lets through only what is allowed.
 *
 * An edit changes nothing that players get. The game reads one only in the editor and when the maker plays
 * from it there: a run, a race, a round of tag, the boards, the pars and the checks know nothing of edits.
 * Putting an edit into a real map is a step of its own, done on purpose (it changes times).
 *
 * Only what stands on a map can be edited: its props, and what is added. The roofs and walls a map is built
 * from are made by code and are not things here. What is added can be a building kit's piece (a block, a ramp,
 * a floor, a wall, a pillar, a plane: any size, turned any way, in a material and a tint of its own, solid or
 * not), a model, a lamp or a diamond.
 *
 * An edit made by an older version reads as it was written: what the newer ones add (a tilt, a material, a
 * tint, solid or not) is only written down when it is not the plain case.
 */
/** The maps that can be edited: the run's ten places, and The Yard. */
export const EDIT_MAPS = ['monolith', 'neon', 'whiteout', 'eye', 'harbour', 'deep', 'ember', 'golden', 'bluehour', 'crossing', 'yard'] as const
/**
 * A map of one's own, from nothing (from 0.53.0): an edit of the blank base, which is a deck to start on and
 * nothing else. It has an id, a name its maker gave it, and a look (its sky, light and weather: one of the
 * places' own, by that place's key). `own` is only on such an edit, so an edit of a place reads as it always did.
 */
export const BLANK_MAP = 'blank'
export const LOOKS = EDIT_MAPS
export type LookKey = typeof LOOKS[number]
/**
 * `from` (from 0.57.0): the map came from Community maps, by its id there; `by` is the name its maker went by.
 * Neither is written down for a map made here, and a map from the community is never posted again as one's own.
 */
export type Own = { id: string; name: string; look: LookKey; from?: string; by?: string }
/** A Community maps id. */
export const COMMUNITY_ID = /^[a-z0-9]{6,16}$/
/** How many maps of one's own are kept, and how long a name may be (in letters). */
export const OWN_MOST = 40, NAME_MOST = 32
const OWN_ID = /^[a-z0-9]{6,12}$/
export const isOwnId = (id: unknown): id is string => typeof id === 'string' && OWN_ID.test(id)
export const ownKey = (id: string) => `runaway-edit-own-${id}`
/**
 * A name from anywhere: one line of plain words, no longer than it may be. It is only ever shown as text; even
 * so nothing that could be read as markup is let through.
 */
export function cleanName(x: unknown, or = 'My map') {
  const s = typeof x === 'string' ? [...x.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029<>&"`]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, NAME_MOST).join('').trim() : ''
  return s || or
}
/** A new map of one's own: the blank base and nothing on it. */
export const newOwn = (id: string, name: unknown, look: unknown): Edit => ({ ...emptyEdit(BLANK_MAP), own: { id, name: cleanName(name), look: (LOOKS as readonly unknown[]).includes(look) ? look as LookKey : 'monolith' } })

/** The models there are to place (CC0, public/props; look/props.ts loads these). */
export const PROP_NAMES = ['exterior_aircon_unit', 'potted_plant_02', 'painted_wooden_bench', 'Barrel_01', 'plastic_crate_01', 'portable_generator', 'cardboard_box_01', 'metal_trash_can',
  'concrete_road_barrier', 'utility_box_01', 'power_box_01', 'propane_tank', 'cement_bag', 'security_camera_01', 'street_lamp_01', 'trashbag', 'old_tyre', 'wooden_crate_02'] as const
/** What can be added: a model, the kit's pieces, a lamp, a diamond, and (from 0.54.0) the things that do something. */
export const KINDS = ['prop', 'box', 'ramp', 'lamp', 'diamond', 'floor', 'wall', 'pillar', 'plane', 'start', 'checkpoint', 'finish', 'portal', 'exit', 'boost', 'bounce', 'words', 'picture'] as const
export type Kind = typeof KINDS[number]
export type Vec = [number, number, number]
/** The building kit: pieces with a size, a material and a tint. A plane is one flat face (its depth is not used). */
export const PIECES = ['box', 'ramp', 'floor', 'wall', 'pillar', 'plane'] as const
export type PieceKind = typeof PIECES[number]
export const isPiece = (kind: unknown): kind is PieceKind => (PIECES as readonly unknown[]).includes(kind)
/**
 * The things that do something when a map is played (game/edit-play.ts has what each does):
 * a start (one to a map: where it is played from); a checkpoint (reached, it is where a fall puts you back);
 * a finish (a gate: through it the run is over); a portal and its exit (through the one you come out at the
 * other, the way it faces, keeping your speed); a booster (a pad that sends you along the way it faces at a
 * speed, and with a lift is a speed jump); a bounce pad (it throws you so many metres up).
 */
export const DOERS = ['start', 'checkpoint', 'finish', 'portal', 'exit', 'boost', 'bounce'] as const
export type DoerKind = typeof DOERS[number]
export const isDoer = (kind: unknown): kind is DoerKind => (DOERS as readonly unknown[]).includes(kind)
/** Those of them that can be made bigger and smaller (a gate, a ring, a pad). */
export const isSized = (kind: unknown) => kind === 'finish' || kind === 'portal' || kind === 'boost' || kind === 'bounce'
/** What each setting may be, and what it is to begin with: a booster's speed (m/s) and lift (m), a bounce pad's height (m), the longest fall a map allows (m). */
export const LIMITS = { speed: [8, 45, 20], lift: [0, 40, 0], bounce: [1, 60, 6], drop: [24, 500, 24], size: [0.5, 5, 1], rate: [0.5, 20, 3], wait: [0, 10, 1], travel: 200, spin: [-360, 360, 45] } as const
export const PORTAL_COLOUR = 0x8fe6ff

/**
 * The things to look at (from 0.55.0): flat pieces, put on a wall or a floor or stood up by themselves, turned
 * any way as the kit's pieces are, and walked through unless made solid. `words` is a line or two of the maker's
 * own, in one of the game's fonts and a colour. `picture` is a small picture kept inside the map itself: one the
 * maker drew in the editor (graffiti) or brought in from a file of their own.
 *
 * Both are somebody's own words and pictures, and one day they will reach other players: so words are cleaned
 * as a name is and only ever drawn, and a picture is let through only when it is exactly what it should be (a
 * PNG, no bigger than `IMAGE_SIDE` each way, no longer than `IMAGE_MOST`), and is only ever used as a picture.
 */
export const FLATS = ['words', 'picture'] as const
export type FlatKind = typeof FLATS[number]
export const isFlat = (kind: unknown): kind is FlatKind => (FLATS as readonly unknown[]).includes(kind)
/** The size each is added at (width and height in metres; a flat piece has no depth to speak of). */
export const FLAT_SIZES: Record<FlatKind, Vec> = { words: [4, 1, 0.2], picture: [2, 2, 0.2] }
/** The fonts words can be in, by plain names (look/edit-flats.ts knows what each is: the game's own, and the computer's). */
export const FONTS = ['runaway', 'condensed', 'plain', 'mono', 'serif'] as const
export type FontKey = typeof FONTS[number]
/** How long words may be (letters), how big a picture may be (pixels each way; characters as it is kept), and how many pictures a map may hold. */
export const TEXT_MOST = 80, IMAGE_SIDE = 256, IMAGE_MOST = 80_000, PICTURES_MOST = 16
export const WORDS_COLOUR = 0xffffff
/** Words from anywhere: one or two lines of plain letters, no longer than they may be, and never nothing. */
export function cleanText(x: unknown, or = 'Words') {
  if (typeof x !== 'string') return or
  const lines = x.replace(/\r/g, '').split('\n').map(l => l.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029<>]/g, ' ').replace(/\s+/g, ' ').trim()).filter(l => l).slice(0, 2)
  const s = [...lines.join('\n')].slice(0, TEXT_MOST).join('').trim()
  return s || or
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const PNG_HEAD = 'data:image/png;base64,'
/** How big a PNG kept as a data string says it is (from its own first lines): null if it is not one. */
export function pngSize(data: unknown): [number, number] | null {
  if (typeof data !== 'string' || !data.startsWith(PNG_HEAD) || data.length < PNG_HEAD.length + 32) return null
  const bytes: number[] = []
  for (let i = 0; i < 32; i += 4) {
    const n = [0, 1, 2, 3].map(k => B64.indexOf(data[PNG_HEAD.length + i + k]))
    if (n.some(v => v < 0)) return null
    bytes.push((n[0] << 2) | (n[1] >> 4), ((n[1] & 15) << 4) | (n[2] >> 2), ((n[2] & 3) << 6) | n[3])
  }
  // Its signature, then the first chunk, which must be the header: thirteen bytes long, named IHDR, width and height first.
  const head = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]
  if (head.some((b, i) => bytes[i] !== b)) return null
  const w = bytes[16] * 2 ** 24 + (bytes[17] << 16) + (bytes[18] << 8) + bytes[19], h = bytes[20] * 2 ** 24 + (bytes[21] << 16) + (bytes[22] << 8) + bytes[23]
  return [w, h]
}
/** A picture from anywhere: the data string itself if it is a small PNG and nothing else, or null. */
export function cleanImage(x: unknown): string | null {
  if (typeof x !== 'string' || x.length > IMAGE_MOST || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(x)) return null
  const size = pngSize(x)
  return size && size[0] >= 1 && size[1] >= 1 && size[0] <= IMAGE_SIDE && size[1] <= IMAGE_SIDE ? x : null
}

/** The size each piece is added at (width, height, depth in metres). */
export const SIZES: Record<PieceKind, Vec> = { box: [3, 1, 3], ramp: [3, 1.5, 5], floor: [6, 0.25, 6], wall: [6, 3, 0.3], pillar: [0.8, 4, 0.8], plane: [3, 2, 0.2] }
/**
 * What a piece can be made of, by plain names of our own (world/edit-solids.ts knows which of the game's
 * materials each is). A piece with none is made of what the place it stands in is made of.
 */
export const MATERIALS = ['concrete', 'pale', 'tiles', 'panel', 'asphalt', 'steel', 'plate', 'grate', 'rust', 'wood', 'stone', 'rock', 'snow', 'plaster', 'ribbed-blue', 'ribbed-red', 'ribbed-white', 'red', 'dark', 'glass',
  'glow-warm', 'glow-cool', 'glow-red', 'glow-cyan', 'glow-pink', 'glow-gold'] as const
export type MatName = typeof MATERIALS[number]
/**
 * A thing added. `at` is where its base stands; `turn` is about the vertical (radians); `scale` is a model's
 * size (1 as it comes); `size` is a block's or a ramp's width, height and depth in metres (a ramp rises to
 * its far edge); a lamp has a colour and a power; a diamond may be a rare one.
 *
 * A piece may also be tipped and leant: `tilt` is its turn about its own side-to-side axis and then its own
 * front-to-back axis, after `turn` (radians; the order is Y, X, Z). `mat` is what it is made of and `tint` a
 * colour laid over that (white is none). `solid` says whether it is stood on and stopped by, when that is not
 * what its kind is to begin with (a piece is, but for a plane; a model is not).
 */
export type Added = {
  id: string; kind: Kind; name?: string; at: Vec; turn: number; scale: number; size?: Vec; colour?: number; power?: number; rare?: boolean; tilt?: [number, number]; mat?: MatName; tint?: number; solid?: boolean
  /** A checkpoint's name; the portal an exit is the way out of (its id); a booster's speed; a booster's or a bounce pad's lift. */
  label?: string; of?: string; speed?: number; lift?: number
  /** A piece that moves (from 0.60.0): to `go` away and back, at `rate` metres a second, waiting `wait` seconds at each end. */
  go?: Vec; rate?: number; wait?: number
  /** A piece that is deadly (from 0.62.0): lava, a laser, a crusher. Touched while a map is played, it puts you back at the checkpoint held. */
  deadly?: boolean
  /** A piece that spins (from 0.63.0): degrees a second about the upright through its foot (+ is anticlockwise seen from above). */
  spin?: number
  /** Words and their font; a picture (a small PNG as a data string); whether either shines by itself (it is lit by the place otherwise). */
  text?: string; font?: FontKey; image?: string; glow?: boolean
}
/** Is a thing stood on and stopped by? */
export const isSolid = (a: { kind: Kind; solid?: boolean }) => a.solid ?? (isPiece(a.kind) && a.kind !== 'plane')
/** A thing the map came with, put somewhere else. Its id is its place in the map's list and its name ("12:Barrel_01"). */
export type Moved = { id: string; at: Vec; turn: number; scale: number }
/** `drop`: the longest fall the map allows before a player is put back where they last stood (metres; the game's own is 24, and is not written down). */
/** `all` (from 0.66.0): the finish lets a player through only with every diamond on the map (written only when set). */
export type Edit = { map: string; version: 1; next: number; added: Added[]; moved: Moved[]; hidden: string[]; own?: Own; drop?: number; all?: true }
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
/** (The size a block and a ramp are added at: `SIZES` has every piece's.) */
export const BLOCK: Vec = SIZES.box, RAMP: Vec = SIZES.ramp
function cleanAdded(x: unknown): Added | null {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  if (typeof o.id !== 'string' || !ADDED_ID.test(o.id) || !(KINDS as readonly unknown[]).includes(o.kind)) return null
  const kind = o.kind as Kind
  if (kind === 'prop' && !(PROP_NAMES as readonly unknown[]).includes(o.name)) return null
  const a: Added = { id: o.id, kind, at: vec(o.at, -5000, 5000, [0, 0, 0]), turn: num(o.turn, -Math.PI * 4, Math.PI * 4, 0), scale: kind === 'prop' ? num(o.scale, 0.1, 20, 1) : isSized(kind) ? num(o.scale, LIMITS.size[0], LIMITS.size[1], 1) : 1 }
  if (kind === 'prop') { a.name = o.name as string; if (o.solid === true) a.solid = true }
  if (isPiece(kind)) {
    a.size = vec(o.size, 0.2, 80, SIZES[kind])
    // (Only what is not the plain case is written down, so that an older edit reads as it was written.)
    const t = Array.isArray(o.tilt) && o.tilt.length === 2 ? [num(o.tilt[0], -Math.PI, Math.PI, 0), num(o.tilt[1], -Math.PI, Math.PI, 0)] as [number, number] : null
    if (t && (t[0] !== 0 || t[1] !== 0)) a.tilt = t
    if ((MATERIALS as readonly unknown[]).includes(o.mat)) a.mat = o.mat as MatName
    if (typeof o.tint === 'number' && Number.isFinite(o.tint) && Math.round(o.tint) >= 0 && Math.round(o.tint) < 0xffffff) a.tint = Math.round(o.tint)
    if (typeof o.solid === 'boolean' && o.solid !== (kind !== 'plane')) a.solid = o.solid
    if (o.deadly === true) a.deadly = true
    if (typeof o.spin === 'number' && Number.isFinite(o.spin)) { const spin = Math.round(num(o.spin, LIMITS.spin[0], LIMITS.spin[1], 0) * 10) / 10; if (Math.abs(spin) >= 1) a.spin = spin }
    // (A piece that moves: only when it goes somewhere; its pace and its wait only when not the plain ones.)
    if (Array.isArray(o.go) && o.go.length === 3) {
      const go = vec(o.go, -LIMITS.travel, LIMITS.travel, [0, 0, 0]).map(v => Math.round(v * 100) / 100) as Vec
      if (Math.hypot(...go) >= 0.25) {
        a.go = go
        const rate = Math.round(num(o.rate, LIMITS.rate[0], LIMITS.rate[1], LIMITS.rate[2]) * 100) / 100; if (rate !== LIMITS.rate[2]) a.rate = rate
        const wait = Math.round(num(o.wait, LIMITS.wait[0], LIMITS.wait[1], LIMITS.wait[2]) * 100) / 100; if (wait !== LIMITS.wait[2]) a.wait = wait
      }
    }
  }
  if (kind === 'lamp') { a.colour = Math.round(num(o.colour, 0, 0xffffff, 0xffe0b0)); a.power = num(o.power, 0, 60, 14) }
  if (kind === 'diamond') a.rare = o.rare === true
  // The things that do something: each with its own settings, within what the game can do.
  if (kind === 'checkpoint') { const label = cleanName(o.label, 'Checkpoint'); if (label !== 'Checkpoint') a.label = label }
  if (kind === 'portal') { const c = Math.round(num(o.colour, 0, 0xffffff, PORTAL_COLOUR)); if (c !== PORTAL_COLOUR) a.colour = c }
  if (kind === 'exit') { if (typeof o.of !== 'string' || !ADDED_ID.test(o.of)) return null; a.of = o.of }
  if (kind === 'boost') { a.speed = num(o.speed, LIMITS.speed[0], LIMITS.speed[1], LIMITS.speed[2]); const lift = num(o.lift, LIMITS.lift[0], LIMITS.lift[1], 0); if (lift > 0) a.lift = lift }
  if (kind === 'bounce') a.lift = num(o.lift, LIMITS.bounce[0], LIMITS.bounce[1], LIMITS.bounce[2])
  // The things to look at: flat, any size, turned any way; walked through unless made solid.
  if (isFlat(kind)) {
    a.size = vec(o.size, 0.2, 80, FLAT_SIZES[kind])
    const t = Array.isArray(o.tilt) && o.tilt.length === 2 ? [num(o.tilt[0], -Math.PI, Math.PI, 0), num(o.tilt[1], -Math.PI, Math.PI, 0)] as [number, number] : null
    if (t && (t[0] !== 0 || t[1] !== 0)) a.tilt = t
    if (o.solid === true) a.solid = true
    if (o.glow === true) a.glow = true
    if (kind === 'words') {
      a.text = cleanText(o.text)
      if ((FONTS as readonly unknown[]).includes(o.font) && o.font !== 'runaway') a.font = o.font as FontKey
      const c = Math.round(num(o.colour, 0, 0xffffff, WORDS_COLOUR)); if (c !== WORDS_COLOUR) a.colour = c
    } else {
      // (A picture that is not exactly a small PNG is no picture, and there is no thing without one.)
      const image = cleanImage(o.image)
      if (!image) return null
      a.image = image
    }
  }
  return a
}
/**
 * An edit from anywhere (the browser's store, a file somebody sent): only what is allowed gets through, and
 * nothing at all if it is not an edit of a map there is (or of `map`, when one is asked for).
 */
export function cleanEdit(x: unknown, map?: string): Edit | null {
  const o = (x && typeof x === 'object' && !Array.isArray(x) ? x : null) as Record<string, unknown> | null
  const blank = !!o && o.map === BLANK_MAP
  if (!o || !(isMap(o.map) || blank) || (map !== undefined && o.map !== map) || o.version !== 1) return null
  // (A map of one's own must say which it is; its name and its look are cleaned like everything else.)
  const w = (blank && o.own && typeof o.own === 'object' ? o.own : null) as Record<string, unknown> | null
  if (blank && !(w && isOwnId(w.id))) return null
  const own = w ? newOwn(w.id as string, w.name, w.look).own! : null
  if (own && w && typeof w.from === 'string' && COMMUNITY_ID.test(w.from)) { own.from = w.from; own.by = cleanName(w.by, 'Someone').slice(0, 24) }
  const seen = new Set<string>(), added: Added[] = []
  let all: Added[] = []
  for (const raw of Array.isArray(o.added) ? o.added.slice(0, EDIT_MOST) : []) { const a = cleanAdded(raw); if (a && !seen.has(a.id)) { seen.add(a.id); all.push(a) } }
  // One start to a map (the first); a portal and its exit go together, or neither is there.
  const start = all.find(a => a.kind === 'start'), portals = new Set(all.filter(a => a.kind === 'portal').map(a => a.id)), exits = new Map<string, string>()
  for (const a of all) if (a.kind === 'exit' && portals.has(a.of!) && !exits.has(a.of!)) exits.set(a.of!, a.id)
  all = all.filter(a => a.kind === 'start' ? a === start : a.kind === 'portal' ? exits.has(a.id) : a.kind === 'exit' ? exits.get(a.of!) === a.id : true)
  // (And no more pictures than a map may hold: they are what makes a map big.)
  let pictures = 0
  all = all.filter(a => a.kind !== 'picture' || ++pictures <= PICTURES_MOST)
  added.push(...all)
  const moved: Moved[] = []
  // (The blank base comes with nothing, so there is nothing of it to move or hide.)
  for (const raw of Array.isArray(o.moved) && !blank ? o.moved.slice(0, EDIT_MOST) : []) {
    const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    if (typeof m.id !== 'string' || !GIVEN_ID.test(m.id) || seen.has(m.id)) continue
    seen.add(m.id); moved.push({ id: m.id, at: vec(m.at, -5000, 5000, [0, 0, 0]), turn: num(m.turn, -Math.PI * 4, Math.PI * 4, 0), scale: num(m.scale, 0.1, 20, 1) })
  }
  const hidden = [...new Set((Array.isArray(o.hidden) && !blank ? o.hidden.slice(0, EDIT_MOST) : []).filter((h): h is string => typeof h === 'string' && GIVEN_ID.test(h)))]
  const most = added.reduce((n, a) => Math.max(n, Number(a.id.slice(1))), 0)
  const drop = Math.round(num(o.drop, LIMITS.drop[0], LIMITS.drop[1], LIMITS.drop[2]))
  return { map: o.map as string, version: 1, next: Math.max(most + 1, Math.round(num(o.next, 1, 999999, 1))), added, moved, hidden, ...(own ? { own } : {}), ...(drop !== LIMITS.drop[2] ? { drop } : {}), ...(o.all === true ? { all: true as const } : {}) }
}
/** An edit as it is kept or sent, and read back. */
export const writeEdit = (edit: Edit) => JSON.stringify(edit)
export function readEdit(text: string | null, map?: string): Edit | null { try { return cleanEdit(JSON.parse(text ?? 'null'), map) } catch { return null } }

/** A thing in a map as edited: one it came with (perhaps moved, perhaps hidden) or one added. */
export type Item = Omit<Added, 'id'> & { id: string; given: boolean; hidden: boolean; moved: boolean }
/** Everything in a map as edited, the things it came with first and in their own order. An id that names nothing the map has is passed over. */
export function itemsOf(given: Given[], edit: Edit): Item[] {
  const moved = new Map(edit.moved.map(m => [m.id, m])), hidden = new Set(edit.hidden)
  const out: Item[] = given.map((g, i) => {
    const id = givenId(i, g.name), m = moved.get(id)
    return { id, given: true, kind: 'prop' as Kind, name: g.name, at: m ? [...m.at] as Vec : [g.x, g.y, g.z], turn: m ? m.turn : g.turn, scale: m ? m.scale : g.scale, hidden: hidden.has(id), moved: !!m }
  })
  for (const a of edit.added) out.push({ ...a, at: [...a.at] as Vec, size: a.size ? [...a.size] as Vec : undefined, tilt: a.tilt ? [...a.tilt] as [number, number] : undefined, given: false, hidden: false, moved: false })
  return out
}
/** What an edit adds for a player to stand on and be stopped by: its solid pieces, and any model made solid. */
export const solidsOf = (edit: Edit) => edit.added.filter(a => (isPiece(a.kind) || isFlat(a.kind) || a.kind === 'prop') && isSolid(a) && !a.go && !a.spin)
/** The pieces that move and are stood on (from 0.60.0): each is stood on where it is at the moment (game/edit-play.ts `moverAt`). */
export const moversOf = (edit: Edit) => edit.added.filter(a => isPiece(a.kind) && (!!a.go || !!a.spin) && isSolid(a))

// ---- Changing an edit. Each gives a new edit and leaves the old one as it was (so that undoing is keeping the old one).
const copy = (e: Edit): Edit => ({ ...e, added: e.added.map(a => { const c: Added = { ...a, at: [...a.at] as Vec }; if (a.size) c.size = [...a.size] as Vec; if (a.tilt) c.tilt = [...a.tilt] as [number, number]; if (a.go) c.go = [...a.go] as Vec; return c }), moved: e.moved.map(m => ({ ...m, at: [...m.at] as Vec })), hidden: [...e.hidden] })
/**
 * Add a thing: returns the edit and the thing's id. Null if there is no room or it is not a thing that can be
 * added (a second start; an exit by itself: `addPortal` adds a portal and its exit together).
 */
export function add(edit: Edit, what: Omit<Added, 'id'>): { edit: Edit; id: string } | null {
  if (edit.added.length >= EDIT_MOST) return null
  if (what.kind === 'picture' && edit.added.filter(a => a.kind === 'picture').length >= PICTURES_MOST) return null
  if (what.kind === 'exit' || what.kind === 'portal' || (what.kind === 'start' && edit.added.some(a => a.kind === 'start'))) return null
  const a = cleanAdded({ ...what, id: `a${edit.next}` })
  if (!a) return null
  const e = copy(edit)
  e.added.push(a); e.next = edit.next + 1
  return { edit: e, id: a.id }
}
/** Repeat (from 0.68.0): at most this many copies at once, each step at most this far (metres) and this much of a turn (degrees). */
export const REPEAT = { most: 50, step: 50, turn: 180 } as const
/**
 * A thing added, repeated: `n` copies, each `step` further on than the one before and turned `turnDeg` more (stairs,
 * a row of platforms, a fan of walls). As many as there is room for (`EDIT_MOST`, `PICTURES_MOST`); not a start, a
 * portal or an exit, nor a thing the map came with. Returns the edit and the copies' ids, or null if none was made.
 */
export function repeat(edit: Edit, id: string, n: unknown, step: unknown, turnDeg: unknown): { edit: Edit; ids: string[] } | null {
  const it = edit.added.find(a => a.id === id)
  if (!it || it.kind === 'start' || it.kind === 'portal' || it.kind === 'exit') return null
  const count = Math.round(num(n, 0, REPEAT.most, 0)), d = vec(step, -REPEAT.step, REPEAT.step, [0, 0, 0]), t = num(turnDeg, -REPEAT.turn, REPEAT.turn, 0) * Math.PI / 180
  let e = edit
  const ids: string[] = []
  for (let i = 1; i <= count; i++) {
    const r = (v: number) => Math.round(v * 100) / 100
    const { id: _id, ...rest } = it
    const got = add(e, { ...rest, at: [r(it.at[0] + d[0] * i), r(it.at[1] + d[1] * i), r(it.at[2] + d[2] * i)], turn: Math.atan2(Math.sin(it.turn + t * i), Math.cos(it.turn + t * i)) })
    if (!got) break
    e = got.edit; ids.push(got.id)
  }
  return ids.length ? { edit: e, ids } : null
}
/** Add a portal and, at `out`, its exit: returns the edit and both ids. */
export function addPortal(edit: Edit, portal: Omit<Added, 'id' | 'kind'>, out: { at: Vec; turn: number }): { edit: Edit; id: string; exit: string } | null {
  if (edit.added.length + 2 > EDIT_MOST) return null
  const a = cleanAdded({ ...portal, kind: 'portal', id: `a${edit.next}` }), b = cleanAdded({ kind: 'exit', id: `a${edit.next + 1}`, at: out.at, turn: out.turn, of: `a${edit.next}` })
  if (!a || !b) return null
  const e = copy(edit)
  e.added.push(a, b); e.next = edit.next + 2
  return { edit: e, id: a.id, exit: b.id }
}
/** The other of a portal and its exit: its id, or null. */
export function pairOf(edit: Edit, id: string): string | null {
  const a = edit.added.find(q => q.id === id)
  if (a?.kind === 'exit') return a.of ?? null
  if (a?.kind === 'portal') return edit.added.find(q => q.kind === 'exit' && q.of === id)?.id ?? null
  return null
}
/** Put a thing somewhere else, turned and sized (a thing the map came with is then one that was moved). */
export function place(edit: Edit, id: string, to: { at: Vec; turn: number; scale: number; size?: Vec; tilt?: [number, number] }): Edit {
  const e = copy(edit), a = e.added.find(q => q.id === id)
  if (a) {
    const next = cleanAdded({ ...a, at: to.at, turn: to.turn, scale: to.scale, size: to.size ?? a.size, tilt: to.tilt ?? a.tilt })
    if (next) e.added[e.added.indexOf(a)] = next
    return e
  }
  if (!GIVEN_ID.test(id)) return e
  const m: Moved = { id, at: vec(to.at, -5000, 5000, [0, 0, 0]), turn: num(to.turn, -Math.PI * 4, Math.PI * 4, 0), scale: num(to.scale, 0.1, 20, 1) }
  const at = e.moved.findIndex(q => q.id === id)
  if (at >= 0) e.moved[at] = m; else if (e.moved.length < EDIT_MOST) e.moved.push(m)
  return e
}
/**
 * Change what an added thing is like: a lamp's colour and power, a diamond's kind, what a piece is made of
 * (`mat: null` is the place's own again), its tint (`tint: null` is none), whether it is solid.
 */
export function tune(edit: Edit, id: string, to: { colour?: number; power?: number; rare?: boolean; mat?: MatName | null; tint?: number | null; solid?: boolean; label?: string; speed?: number; lift?: number; text?: string; font?: FontKey; image?: string; glow?: boolean; go?: Vec | null; rate?: number; wait?: number; deadly?: boolean; spin?: number | null }): Edit {
  const e = copy(edit), a = e.added.find(q => q.id === id)
  if (a) { const next = cleanAdded({ ...a, ...to }); if (next) e.added[e.added.indexOf(a)] = next }
  return e
}
/** Take a thing away: one that was added is gone; one the map came with is hidden (and can be brought back). */
export function remove(edit: Edit, id: string): Edit {
  const e = copy(edit)
  // (A portal and its exit go together.)
  const other = pairOf(edit, id)
  if (e.added.some(a => a.id === id)) e.added = e.added.filter(a => a.id !== id && a.id !== other)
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
/** A map of one's own, given another name or another look. (An edit of a place has neither: it is given back as it was.) */
export function rename(edit: Edit, name: unknown): Edit { const e = copy(edit); if (e.own) e.own = { ...e.own, name: cleanName(name, e.own.name) }; return e }
/** The longest fall the map allows (metres): the game's own, 24, is the least. */
/** Every diamond before the finish, or not. */
export function setAll(edit: Edit, on: boolean): Edit { const e = copy(edit); if (on) e.all = true; else delete e.all; return e }
export function setDrop(edit: Edit, metres: unknown): Edit { const e = copy(edit), d = Math.round(num(metres, LIMITS.drop[0], LIMITS.drop[1], LIMITS.drop[2])); if (d === LIMITS.drop[2]) delete e.drop; else e.drop = d; return e }
export function relook(edit: Edit, look: unknown): Edit { const e = copy(edit); if (e.own && (LOOKS as readonly unknown[]).includes(look)) e.own = { ...e.own, look: look as LookKey }; return e }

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
