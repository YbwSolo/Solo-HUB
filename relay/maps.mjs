import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// Runaway's Community maps: maps of one's own posted for everyone, listed and downloaded. On unless the relay is
// started with RUNAWAY_MAPS=0 (then it answers { t: "off" } and keeps nothing): Shay chose on 16 December 2026 to
// have it live, with players reporting and him taking maps down.
//
// Everything posted is cleaned with the game's own rules (maps-clean.mjs, made from the game's source), and
// nothing a player sends is passed on as it came. Nobody's key or address is ever sent to anyone.
//
// On disk, in `dir`: index.json (the maps listed), <id>.json (each map), reports.json (what players reported),
// and takedown.txt, which Shay edits: one map id per line, or "maker <id>" to take down everything that maker
// posted. It is read again on every request, so a line added there takes effect at once. A map reported by
// HIDE_AT different addresses is hidden by itself until Shay looks: "keep <id>" in takedown.txt brings it back.
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const hash = (text) => crypto.createHash("sha256").update(`runaway-maps:${text}`).digest("hex").slice(0, 24);
const DAY = 24 * 60 * 60 * 1000;
// How many maps one address may post in a day, and how many reports of one map one address may make (one).
const POSTS_A_DAY = 10;
const HIDE_AT = 3;

export function createMaps(dir, rules, { on = () => process.env.RUNAWAY_MAPS !== "0", now = () => Date.now() } = {}) {
  const read = (file, or) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    } catch {
      return or;
    }
  };
  let index = read("index.json", { maps: [] }).maps ?? [];
  let reports = read("reports.json", { reports: [] }).reports ?? [];
  const posted = new Map();
  const write = (file, value) => {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${file}.tmp`), typeof value === "string" ? value : JSON.stringify(value));
      fs.renameSync(path.join(dir, `${file}.tmp`), path.join(dir, file));
    } catch {}
  };
  const keep = () => write("index.json", { maps: index });
  const takenDown = () => {
    let text = "";
    try {
      text = fs.readFileSync(path.join(dir, "takedown.txt"), "utf8");
    } catch {}
    const ids = new Set(), makers = new Set(), kept = new Set();
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim().toLowerCase();
      if (/^maker [a-z0-9]{6,16}$/.test(t)) makers.add(t.slice(6));
      else if (/^keep [a-z0-9]{6,16}$/.test(t)) kept.add(t.slice(5));
      else if (/^[a-z0-9]{6,16}$/.test(t)) ids.add(t);
    }
    // (How many different addresses reported each map.)
    const many = new Map();
    for (const r of reports) many.set(r.id, (many.get(r.id) ?? 0) + 1);
    return (m) => ids.has(m.id) || makers.has(m.makerId) || ((many.get(m.id) ?? 0) >= HIDE_AT && !kept.has(m.id));
  };
  const newId = () => {
    for (;;) {
      const id = Array.from(crypto.randomBytes(10), (b) => ALPHABET[b & 31]).join("");
      if (!index.some((m) => m.id === id)) return id;
    }
  };

  function connect(socket, query, address = "") {
    const say = (message) => socket.readyState === 1 && socket.send(JSON.stringify(message));
    if (!on()) {
      say({ t: "off" });
      return socket.close();
    }
    const from = hash(`ip:${address}`);
    socket.on("message", (data, binary) => {
      if (binary) return;
      let m;
      try {
        m = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!m || typeof m !== "object") return;
      const key = typeof m.key === "string" && rules.MAKER_KEY.test(m.key) ? m.key : "";
      const maker = key ? hash(`maker:${key}`) : "";
      const down = takenDown();
      const live = index.filter((x) => !down(x));
      if (m.t === "list") {
        // Newest first, a page at a time; for each, what the list shows. Never a key, an address or a maker's id.
        const page = Math.max(0, Math.floor(Number(m.page) || 0));
        const mine = m.mine === true && maker;
        // (From 0.67.0: what was typed, and the order asked for; one's own are always all of them, newest first.)
        const q = !mine && rules.cleanQuery ? rules.cleanQuery(m.q) : "", sort = !mine && rules.cleanSort ? rules.cleanSort(m.sort) : "new";
        const found = (mine ? index.filter((x) => x.maker === maker) : live).filter((x) => !q || rules.matches(x, q));
        const rows = rules.sortMaps ? rules.sortMaps(found, sort) : found.slice().sort((a, b) => b.at - a.at);
        const shown = rows.slice(page * rules.PAGE, page * rules.PAGE + rules.PAGE);
        say({ t: "maps", page, mine: !!mine, q, sort, total: rows.length, more: rows.length > (page + 1) * rules.PAGE, maps: shown.map((x) => ({ id: x.id, name: x.name, by: x.by, pic: x.pic, size: x.size, at: x.at, downloads: x.downloads, mine: !!maker && x.maker === maker, down: down(x) })) });
      } else if (m.t === "get") {
        const x = live.find((q) => q.id === m.id);
        if (!x) return say({ t: "error", code: "not_found", id: String(m.id ?? "").replace(/[^a-z0-9]/g, "").slice(0, 16) });
        let edit = null;
        try {
          edit = fs.readFileSync(path.join(dir, `${x.id}.json`), "utf8");
        } catch {}
        if (!edit) return say({ t: "error", code: "not_found", id: x.id });
        x.downloads = (x.downloads ?? 0) + 1;
        keep();
        say({ t: "map", id: x.id, name: x.name, by: x.by, edit });
      } else if (m.t === "info") {
        // (From 0.72.0: a map's own page. What is on it, counted; not a download.)
        const x = live.find((q) => q.id === m.id);
        if (!x || !rules.mapStats) return say({ t: "error", code: "not_found", id: String(m.id ?? "").replace(/[^a-z0-9]/g, "").slice(0, 16) });
        let stats = null;
        try {
          stats = rules.mapStats(JSON.parse(fs.readFileSync(path.join(dir, `${x.id}.json`), "utf8")));
        } catch {}
        if (!stats) return say({ t: "error", code: "not_found", id: x.id });
        say({ t: "info", id: x.id, name: x.name, by: x.by, pic: x.pic, size: x.size, at: x.at, downloads: x.downloads ?? 0, stats });
      } else if (m.t === "post") {
        if (!maker) return say({ t: "error", code: "no_key" });
        const id = newId();
        const got = rules.cleanPost(m, id);
        if (typeof got === "string") return say({ t: "error", code: got });
        if (index.filter((x) => x.maker === maker).length >= rules.MAKER_MOST) return say({ t: "error", code: "too_many" });
        const day = (posted.get(from) ?? []).filter((t) => t > now() - DAY);
        if (day.length >= POSTS_A_DAY) return say({ t: "error", code: "slow_down" });
        posted.set(from, [...day, now()]);
        const text = JSON.stringify(got.edit);
        write(`${id}.json`, text);
        index.push({ id, name: got.name, by: rules.cleanName(m.by, "Someone").slice(0, 24), pic: got.pic, size: text.length, at: now(), downloads: 0, maker, makerId: maker.slice(0, 10) });
        keep();
        say({ t: "posted", id });
      } else if (m.t === "remove") {
        const x = index.find((q) => q.id === m.id);
        if (!x || !maker || x.maker !== maker) return say({ t: "error", code: "not_yours" });
        index = index.filter((q) => q !== x);
        try {
          fs.unlinkSync(path.join(dir, `${x.id}.json`));
        } catch {}
        keep();
        say({ t: "removed", id: x.id });
      } else if (m.t === "report") {
        const x = index.find((q) => q.id === m.id);
        if (!x) return say({ t: "error", code: "not_found" });
        if (!reports.some((r) => r.id === x.id && r.from === from)) {
          // Kept for Shay to read, with which maker it was (by a short id he can put in takedown.txt).
          reports.push({ id: x.id, name: x.name, by: x.by, maker: x.makerId, reason: rules.cleanReason(m.reason), at: now(), from });
          if (reports.length > 5000) reports = reports.slice(-5000);
          write("reports.json", JSON.stringify({ reports }, null, 1));
        }
        say({ t: "reported", id: x.id });
      }
    });
  }
  return { connect };
}
