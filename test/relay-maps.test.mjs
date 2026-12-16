// The relay's Community maps (Runaway): on unless RUNAWAY_MAPS=0 (from 0.65.0); on, a map is posted, cleaned with the game's own
// rules, listed newest first, downloaded, reported, taken off by its maker only, taken down by takedown.txt, and
// hidden by itself when three addresses report it, until "keep <id>" there.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "solo-maps-"));
const start = (port, env) => spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT: port, SOCIAL_FILE: path.join(dir, "social.json"), MAPS_DIR: path.join(dir, "maps"), RELAY_AUTO_UPDATE: "0", ...env }, stdio: "ignore" });
const off = start("7798", { RUNAWAY_MAPS: "0" }), on = start("7799", {});
await new Promise((r) => setTimeout(r, 2000));
const open = (port) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/maps`, { maxPayload: 2e6 });
  const got = [];
  ws.on("message", (data) => got.push(JSON.parse(data.toString())));
  ws.on("open", () => resolve({ ws, got, send: (m) => ws.send(JSON.stringify(m)), last: (t) => got.filter((m) => m.t === t || (t === "error" && m.t === "error")).pop() }));
  ws.on("error", reject);
});
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
// A real PNG, made here.
const crcTable = Array.from({ length: 256 }, (_x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, sum]); };
const png = (w, h) => { const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6; return "data:image/png;base64," + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.alloc((w * 4 + 1) * h))), chunk("IEND", Buffer.alloc(0))]).toString("base64"); };
const pic = png(192, 120);
const map = (name, extra = {}) => JSON.stringify({ map: "blank", version: 1, next: 3, added: [{ id: "a1", kind: "start", at: [0, 0.05, 6], turn: 0, scale: 1 }, { id: "a2", kind: "words", at: [0, 0, 0], turn: 0, scale: 1, text: "Hi <script>", evil: "x" }], moved: [], hidden: [], own: { id: "mine1234", name, look: "neon", ...extra }, sneaky: true });
const KEY_A = "a".repeat(30), KEY_B = "b".repeat(30);
try {
  // Off: nothing is kept, nothing is listed.
  const shut = await open("7798"); await wait();
  assert.deepEqual(shut.got, [{ t: "off" }], "off when the relay is told so");

  const a = await open("7799"), b = await open("7799");
  a.send({ t: "post", edit: map("Rooftop <b>Dash</b>"), name: "Rooftop <b>Dash</b>", pic, key: KEY_A, by: "Shay<img>" }); await wait();
  const first = a.last("posted");
  assert.ok(first && /^[a-z0-9]{10}$/.test(first.id), "posted: " + JSON.stringify(a.got));
  for (const [what, code] of [[{ edit: map("x"), pic, key: "short" }, "no_key"], [{ edit: map("x"), key: KEY_A }, "no_picture"], [{ edit: map("x"), pic: png(400, 300), key: KEY_A }, "no_picture"], [{ edit: map("x", { from: "abcdef1234", by: "Them" }), pic, key: KEY_A }, "from_community"], [{ edit: "not json", pic, key: KEY_A }, "not_a_map"], [{ edit: JSON.stringify({ map: "neon", version: 1, added: [] }), pic, key: KEY_A }, "not_a_map"], [{ edit: map("x").replace('"added":[', `"added":[{"id":"a9","kind":"words","at":[0,0,0],"text":"${"x".repeat(330000)}"},`), pic, key: KEY_A }, "too_big"]]) {
    b.got.length = 0; b.send({ t: "post", ...what }); await wait(300);
    assert.equal(b.last("error")?.code, code, "refused: " + code + " " + JSON.stringify(b.got).slice(0, 200));
  }
  // Listed: names cleaned, no key or address, newest first.
  a.send({ t: "post", edit: map("Second"), name: "Second", pic, key: KEY_A, by: "Shay" }); await wait();
  b.send({ t: "list", key: KEY_B }); await wait();
  const list = b.last("maps");
  assert.deepEqual(list.maps.map((x) => [x.name, x.by, x.mine, x.downloads]), [["Second", "Shay", false, 0], ["Rooftop b Dash /b", "Shay img", false, 0]], "newest first, cleaned: " + JSON.stringify(list.maps.map((x) => x.name)));
  const text = JSON.stringify(list);
  assert.ok(!text.includes(KEY_A) && !text.includes("maker") && !text.includes("127.0.0.1"), "no key, maker or address in the list");
  assert.equal(list.maps[0].pic, pic);
  // Downloaded: the map as the game's own rules keep it.
  b.send({ t: "get", id: first.id }); await wait();
  const got = b.last("map"), edit = JSON.parse(got.edit);
  assert.deepEqual([edit.own, edit.sneaky, edit.added[1].text, edit.added[1].evil], [{ id: first.id, name: "Rooftop b Dash /b", look: "neon" }, undefined, "Hi script", undefined], "cleaned on the way in: " + got.edit);
  b.send({ t: "list" }); await wait();
  assert.equal(b.last("maps").maps.find((x) => x.id === first.id).downloads, 1, "a download is counted");
  // A map's own page (0.72.0): what is on it, counted, and asking is not a download.
  b.send({ t: "info", id: first.id }); await wait();
  const info = b.last("info");
  assert.ok(info && info.id === first.id && info.stats.things === 2 && info.stats.start === true && info.stats.words === 1 && info.stats.finish === false && info.downloads === 1 && !JSON.stringify(info).includes(KEY_A), "a map's page: " + JSON.stringify(info));
  b.send({ t: "list" }); await wait();
  assert.equal(b.last("maps").maps.find((x) => x.id === first.id).downloads, 1, "and looking at it is not a download");
  b.send({ t: "info", id: "nosuchmap1" }); await wait();
  assert.equal(b.last("error").code, "not_found", "a map there is not has no page");
  // Searched and sorted (0.67.0): every word in the name or the maker; most downloaded first.
  b.send({ t: "list", q: "ROOFTOP <b>" }); await wait();
  assert.deepEqual([b.last("maps").q, b.last("maps").maps.map((x) => x.id)], ["rooftop b", [first.id]], "found by its name, what was typed cleaned");
  b.send({ t: "list", q: "second shay" }); await wait();
  assert.deepEqual(b.last("maps").maps.map((x) => x.name), ["Second"], "by its name and its maker's");
  b.send({ t: "list", q: "nothing like it" }); await wait();
  assert.deepEqual(b.last("maps").maps, [], "nothing matches");
  b.send({ t: "list", sort: "top" }); await wait();
  assert.deepEqual(b.last("maps").maps.map((x) => x.id)[0], first.id, "most downloaded first");
  b.send({ t: "list", sort: "nonsense" }); await wait();
  assert.equal(b.last("maps").sort, "new", "an order there is not is the newest");
  // Reported: kept for Shay, once from an address.
  b.send({ t: "report", id: first.id, reason: "rude <words>" }); b.send({ t: "report", id: first.id, reason: "again" }); await wait();
  const reports = JSON.parse(fs.readFileSync(path.join(dir, "maps/reports.json"), "utf8")).reports;
  assert.deepEqual(reports.map((r) => [r.id, r.reason]), [[first.id, "rude words"]], "a report is kept once");
  // Taken off: only by its maker.
  b.send({ t: "remove", id: first.id, key: KEY_B }); await wait();
  assert.equal(b.last("error").code, "not_yours");
  // Taken down by Shay: a line in takedown.txt, at once; "maker <id>" takes down all of a maker's.
  fs.writeFileSync(path.join(dir, "maps/takedown.txt"), `${first.id}\n`);
  b.send({ t: "list" }); b.send({ t: "get", id: first.id }); await wait();
  assert.deepEqual(b.last("maps").maps.map((x) => x.name), ["Second"], "taken down: not listed");
  assert.equal(b.last("error").code, "not_found", "and not downloaded");
  fs.writeFileSync(path.join(dir, "maps/takedown.txt"), `maker ${reports[0].maker}\n`);
  b.send({ t: "list" }); await wait();
  assert.deepEqual(b.last("maps").maps, [], "all of a maker's");
  a.send({ t: "list", mine: true, key: KEY_A }); await wait();
  assert.deepEqual(a.last("maps").maps.map((x) => [x.mine, x.down]), [[true, true], [true, true]], "the maker sees theirs were taken down");
  fs.writeFileSync(path.join(dir, "maps/takedown.txt"), "");
  a.send({ t: "remove", id: first.id, key: KEY_A }); await wait();
  assert.equal(a.last("removed").id, first.id, "the maker can take it off");
  assert.ok(!fs.existsSync(path.join(dir, `maps/${first.id}.json`)));
  // Twenty to a maker.
  for (let i = 0; i < 22; i++) a.send({ t: "post", edit: map(`M${i}`), name: `M${i}`, pic, key: KEY_A });
  await wait(1200);
  assert.ok(a.got.some((m) => m.code === "slow_down" || m.code === "too_many"), "no more than ten a day from one address, twenty from one maker");
  // Reported by three different addresses: hidden by itself until Shay keeps it (createMaps directly, for the addresses).
  {
    const { createMaps } = await import(path.join(root, "relay/maps.mjs"));
    const rules = await import(path.join(root, "relay/maps-clean.mjs"));
    const mdir = fs.mkdtempSync(path.join(os.tmpdir(), "solo-maps-hide-"));
    const maps = createMaps(mdir, rules, { on: () => true });
    const { EventEmitter } = await import("node:events");
    const sock = (address) => { const s = new EventEmitter(), got = []; s.readyState = 1; s.send = (t) => got.push(JSON.parse(t)); s.close = () => {}; maps.connect(s, {}, address); return { got, send: (m) => s.emit("message", Buffer.from(JSON.stringify(m)), false), last: (t) => got.filter((m) => m.t === t).pop() }; };
    const maker = sock("10.0.0.1");
    maker.send({ t: "post", edit: map("Reported"), name: "Reported", pic, key: KEY_A, by: "Shay" });
    const id = maker.last("posted").id, listed = () => { const s = sock("10.0.0.9"); s.send({ t: "list" }); return s.last("maps").maps.map((x) => x.id); };
    sock("10.0.0.2").send({ t: "report", id, reason: "rude" }); sock("10.0.0.2").send({ t: "report", id, reason: "rude" }); sock("10.0.0.3").send({ t: "report", id, reason: "rude" });
    assert.deepEqual(listed(), [id], "two addresses (one twice): still listed");
    sock("10.0.0.4").send({ t: "report", id, reason: "rude" });
    assert.deepEqual(listed(), [], "a third address: hidden by itself");
    const getter = sock("10.0.0.9"); getter.send({ t: "get", id });
    assert.equal(getter.last("error")?.code, "not_found", "and not downloaded");
    maker.send({ t: "list", mine: true, key: KEY_A });
    assert.deepEqual(maker.last("maps").maps.map((x) => x.down), [true], "its maker sees it is down");
    fs.writeFileSync(path.join(mdir, "takedown.txt"), `keep ${id}\n`);
    assert.deepEqual(listed(), [id], "\"keep\" in takedown.txt brings it back");
  }
  console.log("relay maps: ok");
} finally {
  off.kill(); on.kill();
}
