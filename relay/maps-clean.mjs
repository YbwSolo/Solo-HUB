// Made by mods/parkour/scripts/relay-clean.mjs from the game's own rules: do not change by hand.
// src/game/edit.ts
var EDIT_MAPS = ["monolith", "neon", "whiteout", "eye", "harbour", "deep", "ember", "golden", "bluehour", "crossing", "yard"];
var BLANK_MAP = "blank";
var LOOKS = EDIT_MAPS;
var COMMUNITY_ID = /^[a-z0-9]{6,16}$/;
var NAME_MOST = 32;
var OWN_ID = /^[a-z0-9]{6,12}$/;
var isOwnId = (id) => typeof id === "string" && OWN_ID.test(id);
function cleanName(x, or = "My map") {
  const s = typeof x === "string" ? [...x.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029<>&"`]/g, " ").replace(/\s+/g, " ").trim()].slice(0, NAME_MOST).join("").trim() : "";
  return s || or;
}
var newOwn = (id, name, look) => ({ ...emptyEdit(BLANK_MAP), own: { id, name: cleanName(name), look: LOOKS.includes(look) ? look : "monolith" } });
var PROP_NAMES = [
  "exterior_aircon_unit",
  "potted_plant_02",
  "painted_wooden_bench",
  "Barrel_01",
  "plastic_crate_01",
  "portable_generator",
  "cardboard_box_01",
  "metal_trash_can",
  "concrete_road_barrier",
  "utility_box_01",
  "power_box_01",
  "propane_tank",
  "cement_bag",
  "security_camera_01",
  "street_lamp_01",
  "trashbag",
  "old_tyre",
  "wooden_crate_02"
];
var KINDS = ["prop", "box", "ramp", "lamp", "diamond", "floor", "wall", "pillar", "plane", "start", "checkpoint", "finish", "portal", "exit", "boost", "bounce", "words", "picture"];
var PIECES = ["box", "ramp", "floor", "wall", "pillar", "plane"];
var isPiece = (kind) => PIECES.includes(kind);
var isSized = (kind) => kind === "finish" || kind === "portal" || kind === "boost" || kind === "bounce";
var LIMITS = { speed: [8, 45, 20], lift: [0, 40, 0], bounce: [1, 60, 6], drop: [24, 500, 24], size: [0.5, 5, 1], rate: [0.5, 20, 3], wait: [0, 10, 1], travel: 200, spin: [-360, 360, 45] };
var PORTAL_COLOUR = 9430783;
var FLATS = ["words", "picture"];
var isFlat = (kind) => FLATS.includes(kind);
var FLAT_SIZES = { words: [4, 1, 0.2], picture: [2, 2, 0.2] };
var FONTS = ["runaway", "condensed", "plain", "mono", "serif"];
var TEXT_MOST = 80;
var IMAGE_SIDE = 256;
var IMAGE_MOST = 8e4;
var PICTURES_MOST = 16;
var WORDS_COLOUR = 16777215;
function cleanText(x, or = "Words") {
  if (typeof x !== "string") return or;
  const lines = x.replace(/\r/g, "").split("\n").map((l) => l.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029<>]/g, " ").replace(/\s+/g, " ").trim()).filter((l) => l).slice(0, 2);
  const s = [...lines.join("\n")].slice(0, TEXT_MOST).join("").trim();
  return s || or;
}
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var PNG_HEAD = "data:image/png;base64,";
function pngSize(data) {
  if (typeof data !== "string" || !data.startsWith(PNG_HEAD) || data.length < PNG_HEAD.length + 32) return null;
  const bytes = [];
  for (let i = 0; i < 32; i += 4) {
    const n = [0, 1, 2, 3].map((k) => B64.indexOf(data[PNG_HEAD.length + i + k]));
    if (n.some((v) => v < 0)) return null;
    bytes.push(n[0] << 2 | n[1] >> 4, (n[1] & 15) << 4 | n[2] >> 2, (n[2] & 3) << 6 | n[3]);
  }
  const head = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82];
  if (head.some((b, i) => bytes[i] !== b)) return null;
  const w = bytes[16] * 2 ** 24 + (bytes[17] << 16) + (bytes[18] << 8) + bytes[19], h = bytes[20] * 2 ** 24 + (bytes[21] << 16) + (bytes[22] << 8) + bytes[23];
  return [w, h];
}
function cleanImage(x) {
  if (typeof x !== "string" || x.length > IMAGE_MOST || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(x)) return null;
  const size = pngSize(x);
  return size && size[0] >= 1 && size[1] >= 1 && size[0] <= IMAGE_SIDE && size[1] <= IMAGE_SIDE ? x : null;
}
var SIZES = { box: [3, 1, 3], ramp: [3, 1.5, 5], floor: [6, 0.25, 6], wall: [6, 3, 0.3], pillar: [0.8, 4, 0.8], plane: [3, 2, 0.2] };
var MATERIALS = [
  "concrete",
  "pale",
  "tiles",
  "panel",
  "asphalt",
  "steel",
  "plate",
  "grate",
  "rust",
  "wood",
  "stone",
  "rock",
  "snow",
  "plaster",
  "ribbed-blue",
  "ribbed-red",
  "ribbed-white",
  "red",
  "dark",
  "glass",
  "glow-warm",
  "glow-cool",
  "glow-red",
  "glow-cyan",
  "glow-pink",
  "glow-gold"
];
var EDIT_MOST = 2e3;
var isMap = (map) => typeof map === "string" && EDIT_MAPS.includes(map);
var emptyEdit = (map) => ({ map, version: 1, next: 1, added: [], moved: [], hidden: [] });
var num = (v, lo, hi, or) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : or;
};
var vec = (v, lo, hi, or) => Array.isArray(v) && v.length === 3 ? [num(v[0], lo, hi, or[0]), num(v[1], lo, hi, or[1]), num(v[2], lo, hi, or[2])] : [...or];
var GIVEN_ID = /^\d{1,5}:[A-Za-z0-9_]{1,40}$/;
var ADDED_ID = /^a\d{1,6}$/;
var BLOCK = SIZES.box;
var RAMP = SIZES.ramp;
function cleanAdded(x) {
  const o = x && typeof x === "object" ? x : {};
  if (typeof o.id !== "string" || !ADDED_ID.test(o.id) || !KINDS.includes(o.kind)) return null;
  const kind = o.kind;
  if (kind === "prop" && !PROP_NAMES.includes(o.name)) return null;
  const a = { id: o.id, kind, at: vec(o.at, -5e3, 5e3, [0, 0, 0]), turn: num(o.turn, -Math.PI * 4, Math.PI * 4, 0), scale: kind === "prop" ? num(o.scale, 0.1, 20, 1) : isSized(kind) ? num(o.scale, LIMITS.size[0], LIMITS.size[1], 1) : 1 };
  if (kind === "prop") {
    a.name = o.name;
    if (o.solid === true) a.solid = true;
  }
  if (isPiece(kind)) {
    a.size = vec(o.size, 0.2, 80, SIZES[kind]);
    const t = Array.isArray(o.tilt) && o.tilt.length === 2 ? [num(o.tilt[0], -Math.PI, Math.PI, 0), num(o.tilt[1], -Math.PI, Math.PI, 0)] : null;
    if (t && (t[0] !== 0 || t[1] !== 0)) a.tilt = t;
    if (MATERIALS.includes(o.mat)) a.mat = o.mat;
    if (typeof o.tint === "number" && Number.isFinite(o.tint) && Math.round(o.tint) >= 0 && Math.round(o.tint) < 16777215) a.tint = Math.round(o.tint);
    if (typeof o.solid === "boolean" && o.solid !== (kind !== "plane")) a.solid = o.solid;
    if (o.deadly === true) a.deadly = true;
    if (typeof o.spin === "number" && Number.isFinite(o.spin)) {
      const spin = Math.round(num(o.spin, LIMITS.spin[0], LIMITS.spin[1], 0) * 10) / 10;
      if (Math.abs(spin) >= 1) a.spin = spin;
    }
    if (Array.isArray(o.go) && o.go.length === 3) {
      const go = vec(o.go, -LIMITS.travel, LIMITS.travel, [0, 0, 0]).map((v) => Math.round(v * 100) / 100);
      if (Math.hypot(...go) >= 0.25) {
        a.go = go;
        const rate = Math.round(num(o.rate, LIMITS.rate[0], LIMITS.rate[1], LIMITS.rate[2]) * 100) / 100;
        if (rate !== LIMITS.rate[2]) a.rate = rate;
        const wait = Math.round(num(o.wait, LIMITS.wait[0], LIMITS.wait[1], LIMITS.wait[2]) * 100) / 100;
        if (wait !== LIMITS.wait[2]) a.wait = wait;
      }
    }
  }
  if (kind === "lamp") {
    a.colour = Math.round(num(o.colour, 0, 16777215, 16769200));
    a.power = num(o.power, 0, 60, 14);
  }
  if (kind === "diamond") a.rare = o.rare === true;
  if (kind === "checkpoint") {
    const label = cleanName(o.label, "Checkpoint");
    if (label !== "Checkpoint") a.label = label;
  }
  if (kind === "portal") {
    const c = Math.round(num(o.colour, 0, 16777215, PORTAL_COLOUR));
    if (c !== PORTAL_COLOUR) a.colour = c;
  }
  if (kind === "exit") {
    if (typeof o.of !== "string" || !ADDED_ID.test(o.of)) return null;
    a.of = o.of;
  }
  if (kind === "boost") {
    a.speed = num(o.speed, LIMITS.speed[0], LIMITS.speed[1], LIMITS.speed[2]);
    const lift = num(o.lift, LIMITS.lift[0], LIMITS.lift[1], 0);
    if (lift > 0) a.lift = lift;
  }
  if (kind === "bounce") a.lift = num(o.lift, LIMITS.bounce[0], LIMITS.bounce[1], LIMITS.bounce[2]);
  if (isFlat(kind)) {
    a.size = vec(o.size, 0.2, 80, FLAT_SIZES[kind]);
    const t = Array.isArray(o.tilt) && o.tilt.length === 2 ? [num(o.tilt[0], -Math.PI, Math.PI, 0), num(o.tilt[1], -Math.PI, Math.PI, 0)] : null;
    if (t && (t[0] !== 0 || t[1] !== 0)) a.tilt = t;
    if (o.solid === true) a.solid = true;
    if (o.glow === true) a.glow = true;
    if (kind === "words") {
      a.text = cleanText(o.text);
      if (FONTS.includes(o.font) && o.font !== "runaway") a.font = o.font;
      const c = Math.round(num(o.colour, 0, 16777215, WORDS_COLOUR));
      if (c !== WORDS_COLOUR) a.colour = c;
    } else {
      const image = cleanImage(o.image);
      if (!image) return null;
      a.image = image;
    }
  }
  return a;
}
function cleanEdit(x, map) {
  const o = x && typeof x === "object" && !Array.isArray(x) ? x : null;
  const blank = !!o && o.map === BLANK_MAP;
  if (!o || !(isMap(o.map) || blank) || map !== void 0 && o.map !== map || o.version !== 1) return null;
  const w = blank && o.own && typeof o.own === "object" ? o.own : null;
  if (blank && !(w && isOwnId(w.id))) return null;
  const own = w ? newOwn(w.id, w.name, w.look).own : null;
  if (own && w && typeof w.from === "string" && COMMUNITY_ID.test(w.from)) {
    own.from = w.from;
    own.by = cleanName(w.by, "Someone").slice(0, 24);
  }
  const seen = /* @__PURE__ */ new Set(), added = [];
  let all = [];
  for (const raw of Array.isArray(o.added) ? o.added.slice(0, EDIT_MOST) : []) {
    const a = cleanAdded(raw);
    if (a && !seen.has(a.id)) {
      seen.add(a.id);
      all.push(a);
    }
  }
  const start = all.find((a) => a.kind === "start"), portals = new Set(all.filter((a) => a.kind === "portal").map((a) => a.id)), exits = /* @__PURE__ */ new Map();
  for (const a of all) if (a.kind === "exit" && portals.has(a.of) && !exits.has(a.of)) exits.set(a.of, a.id);
  all = all.filter((a) => a.kind === "start" ? a === start : a.kind === "portal" ? exits.has(a.id) : a.kind === "exit" ? exits.get(a.of) === a.id : true);
  let pictures = 0;
  all = all.filter((a) => a.kind !== "picture" || ++pictures <= PICTURES_MOST);
  added.push(...all);
  const moved = [];
  for (const raw of Array.isArray(o.moved) && !blank ? o.moved.slice(0, EDIT_MOST) : []) {
    const m = raw && typeof raw === "object" ? raw : {};
    if (typeof m.id !== "string" || !GIVEN_ID.test(m.id) || seen.has(m.id)) continue;
    seen.add(m.id);
    moved.push({ id: m.id, at: vec(m.at, -5e3, 5e3, [0, 0, 0]), turn: num(m.turn, -Math.PI * 4, Math.PI * 4, 0), scale: num(m.scale, 0.1, 20, 1) });
  }
  const hidden = [...new Set((Array.isArray(o.hidden) && !blank ? o.hidden.slice(0, EDIT_MOST) : []).filter((h) => typeof h === "string" && GIVEN_ID.test(h)))];
  const most = added.reduce((n, a) => Math.max(n, Number(a.id.slice(1))), 0);
  const drop = Math.round(num(o.drop, LIMITS.drop[0], LIMITS.drop[1], LIMITS.drop[2]));
  return { map: o.map, version: 1, next: Math.max(most + 1, Math.round(num(o.next, 1, 999999, 1))), added, moved, hidden, ...own ? { own } : {}, ...drop !== LIMITS.drop[2] ? { drop } : {}, ...o.all === true ? { all: true } : {} };
}
var writeEdit = (edit) => JSON.stringify(edit);

// src/game/community.ts
var MAP_MOST = 32e4;
var MAKER_MOST = 20;
var PAGE = 12;
var THUMB_W = 192;
var THUMB_H = 120;
var THUMB_MOST = 6e4;
var REASON_MOST = 140;
var MAKER_KEY = /^[a-z0-9]{24,40}$/;
function cleanThumb(x) {
  const s = cleanImage(x), size = s ? pngSize(s) : null;
  return s && size && size[0] <= THUMB_W && size[1] <= THUMB_H && s.length <= Math.min(THUMB_MOST, IMAGE_MOST) ? s : null;
}
var cleanReason = (x) => cleanName(x, "").slice(0, REASON_MOST);
var QUERY_MOST = 32;
var SORTS = ["new", "top"];
var cleanQuery = (x) => (typeof x === "string" ? x.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim() : "").slice(0, QUERY_MOST).trim();
var cleanSort = (x) => SORTS.includes(x) ? x : "new";
var matches = (m, q) => {
  if (!q) return true;
  const t = cleanQuery(`${m.name} ${m.by}`);
  return q.split(" ").every((w) => t.includes(w));
};
var sortMaps = (rows, sort) => rows.slice().sort((a, b) => sort === "top" ? (b.downloads ?? 0) - (a.downloads ?? 0) || b.at - a.at : b.at - a.at);
function cleanPost(x, id) {
  const o = x && typeof x === "object" ? x : {};
  const text = typeof o.edit === "string" ? o.edit : "";
  if (!text) return "not_a_map";
  if (text.length > MAP_MOST) return "too_big";
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return "not_a_map";
  }
  const e = cleanEdit(raw, BLANK_MAP);
  if (!e?.own || !isOwnId(id)) return "not_a_map";
  if (e.own.from) return "from_community";
  const pic = cleanThumb(o.pic);
  if (!pic) return "no_picture";
  const name = cleanName(o.name, e.own.name);
  const edit = { ...e, own: { id, name, look: e.own.look } };
  return writeEdit(edit).length > MAP_MOST ? "too_big" : { edit, name, pic };
}
function cleanListing(x) {
  const out = [];
  if (!Array.isArray(x)) return out;
  for (const v of x.slice(0, 100)) {
    if (!v || typeof v !== "object") continue;
    const o = v;
    if (typeof o.id !== "string" || !COMMUNITY_ID.test(o.id)) continue;
    const n = (k) => {
      const q = Number(o[k]);
      return Number.isFinite(q) && q >= 0 ? Math.round(q) : 0;
    };
    out.push({ id: o.id, name: cleanName(o.name, "A map"), by: cleanName(o.by, "Someone").slice(0, 24), pic: cleanThumb(o.pic), size: n("size"), at: n("at"), downloads: n("downloads"), mine: o.mine === true });
  }
  return out;
}
function installed(x, from, by, localId) {
  if (!COMMUNITY_ID.test(from) || !isOwnId(localId)) return null;
  let raw = x;
  if (typeof x === "string") {
    if (x.length > MAP_MOST) return null;
    try {
      raw = JSON.parse(x);
    } catch {
      return null;
    }
  }
  const e = cleanEdit(raw, BLANK_MAP);
  if (!e?.own) return null;
  return cleanEdit(JSON.parse(writeEdit({ ...e, own: { id: localId, name: e.own.name, look: e.own.look, from, by: cleanName(by, "Someone").slice(0, 24) } })), BLANK_MAP);
}
var STAT_KEYS = ["things", "pieces", "moving", "spinning", "deadly", "checkpoints", "diamonds", "portals", "boosts", "bounces", "words", "pictures"];
function mapStats(e) {
  const a = e.added, n = (f) => a.filter(f).length;
  const piece = (k) => ["box", "ramp", "floor", "wall", "pillar", "plane"].includes(k);
  return {
    things: a.length,
    pieces: n((x) => piece(x.kind)),
    moving: n((x) => !!x.go),
    spinning: n((x) => !!x.spin),
    deadly: n((x) => !!x.deadly),
    checkpoints: n((x) => x.kind === "checkpoint"),
    diamonds: n((x) => x.kind === "diamond"),
    portals: n((x) => x.kind === "portal"),
    boosts: n((x) => x.kind === "boost"),
    bounces: n((x) => x.kind === "bounce"),
    words: n((x) => x.kind === "words"),
    pictures: n((x) => x.kind === "picture"),
    finish: a.some((x) => x.kind === "finish"),
    start: a.some((x) => x.kind === "start"),
    all: e.all === true,
    look: e.own?.look ?? ""
  };
}
function cleanStats(x) {
  if (!x || typeof x !== "object") return null;
  const o = x, out = {};
  for (const k of STAT_KEYS) {
    const v = Number(o[k]);
    out[k] = Number.isFinite(v) ? Math.max(0, Math.min(2e3, Math.round(v))) : 0;
  }
  out.finish = o.finish === true;
  out.start = o.start === true;
  out.all = o.all === true;
  out.look = typeof o.look === "string" && /^[a-z]{2,16}$/.test(o.look) ? o.look : "";
  return out;
}
export {
  MAKER_KEY,
  MAKER_MOST,
  MAP_MOST,
  PAGE,
  QUERY_MOST,
  REASON_MOST,
  SORTS,
  STAT_KEYS,
  THUMB_H,
  THUMB_MOST,
  THUMB_W,
  cleanListing,
  cleanName,
  cleanPost,
  cleanQuery,
  cleanReason,
  cleanSort,
  cleanStats,
  cleanThumb,
  installed,
  mapStats,
  matches,
  sortMaps
};
