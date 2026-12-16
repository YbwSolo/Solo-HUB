// A race on a surf map between two hubs through a local relay. The host opens Surf and hosts a room there; the
// guest is on the run's page and joins with the code, and is brought round to the surf maps into the same room.
// The host picks a map and starts, both are counted in on its deck side by side, the guest reaches the way out
// first and then the host, and both have the same standings. Nothing of it is kept as a ride or a best.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/runaway-surf-race.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7797";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-surfrace-"));
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT, SOCIAL_FILE: path.join(tmp, "social.json") }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const apps = [];
let failed = false;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed = true; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(name) {
  const app = await electron.launch({ args: [root, "--no-sandbox"], env: { ...process.env, SOLO_USER_DATA: path.join(tmp, name, "data"), SOLO_GAMES_DIR: path.join(tmp, name, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" } });
  apps.push(app);
  const page = await app.firstWindow();
  await page.waitForSelector("#firstName");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.evaluate((port) => window.hub.settings.set({ relay: "127.0.0.1:" + port }), PORT);
  await page.reload();
  await page.waitForSelector("#dock");
  return { app, page, name };
}
const openGame = async (who) => {
  await who.page.click('#dock [data-view="games"]');
  const [game] = await Promise.all([who.app.waitForEvent("window"), who.page.click('.card[data-key="builtin:runaway"] .btn.primary')]);
  await game.waitForFunction(() => !!window.__race && !!window.__course && !!window.__menu?.menu, null, { timeout: 180000, polling: 250 }); // two hubs loading at once on the slow test machine have twice run past 90 s
  await game.waitForTimeout(3000);
  // A new player makes their runner first: Done, as it comes.
  await game.evaluate(() => document.querySelector("#runner-done")?.click());
  await game.waitForTimeout(500);
  return game;
};
const state = (game) => game.evaluate(() => { const r = window.__race; return { phase: r.phase, host: r.host, code: r.code, racers: [...r.racers.values()].map((x) => ({ id: x.id, name: x.name, time: x.time, heard: x.heard > 0, place: x.place })) }; });

try {
  // (One game at a time is opened and brought to where it will wait, drawn small and light: two of them making
  // their pictures in software while one is opened anew lost the test machine its graphics once.)
  const ready = (g) => g.waitForFunction(() => !!window.__race && !!window.__course && !!window.__menu?.menu, null, { timeout: 180000, polling: 250 });
  const light = async (g) => { await g.setViewportSize({ width: 320, height: 200 }).catch(() => {}); await g.evaluate(() => document.querySelector('#graphics [data-q="low"]').click()); };
  const a = await launch("Shay");
  const ga = await openGame(a);
  ga.on("pageerror", (e) => console.log("host page error:", String(e).slice(0, 300))); ga.on("console", (m) => { if (m.type() === "error") console.log("host console error:", m.text().slice(0, 300)); });
  await light(ga);
  // The host goes to Surf, and there the door to a race is open.
  await Promise.all([ga.waitForNavigation({ timeout: 90000 }), ga.evaluate(() => { window.__menu.menu.show("modes"); document.querySelector('#modes [data-mode="surf"]').click(); })]);
  await ready(ga);
  check(await ga.evaluate(() => document.body.classList.contains("surf") && !!document.querySelector('#menu .rail [data-tab="race"]')?.offsetParent && window.__race.surf === true), "on the surf page there is a race to host");
  await ga.evaluate(() => { window.__menu.menu.show("race"); document.querySelector('[data-race="host"]').click(); });
  await ga.waitForFunction(() => window.__race.phase === "room" && window.__race.code.length === 5, null, { timeout: 90000, polling: 250 });
  const code = (await state(ga)).code;
  const b = await launch("Jooka");
  const gb = await openGame(b);
  gb.on("pageerror", (e) => console.log("guest page error:", String(e).slice(0, 300))); gb.on("console", (m) => { if (m.type() === "error") console.log("guest console error:", m.text().slice(0, 300)); });
  await light(gb);
  check(await ga.evaluate((code) => window.__race.link === `index.html?mode=surf&join=${code}` && !document.querySelector("#race-game") && document.querySelectorAll("#race-what option").length === window.__course.places.length && !document.querySelector('#race-what option[value="run"]'), code), "its link opens Surf, and what is raced is one of the maps (no whole run, no tag)");
  // The guest, on the run's page, joins with the code: the game brings them round to Surf and into the room.
  check(await gb.evaluate(() => !document.body.classList.contains("surf")), "the guest is on the run");
  await Promise.all([gb.waitForNavigation({ timeout: 120000 }), gb.evaluate((code) => { window.__menu.menu.show("race"); document.querySelector("#race-code").value = code; document.querySelector('[data-race="join"]').click(); }, code)]);
  await ready(gb);
  check(/[?&]mode=surf/.test(gb.url()) && new RegExp(`[?&]join=${code}`).test(gb.url()), `the guest is brought round to Surf, to the same room (${gb.url().split("/").pop()})`);
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "room" && window.__race.racers.size === 2, null, { timeout: 120000, polling: 250 });
  check((await state(gb)).code === code && await gb.evaluate(() => document.body.classList.contains("surf") && window.__race.rules.surf === true), "and both are in it");
  const before = await Promise.all([ga, gb].map((g) => g.evaluate(() => [localStorage.getItem("runaway-surf"), localStorage.getItem("parkour-run"), localStorage.getItem("runaway-challenges")].map((x, i) => (x ? JSON.stringify(i === 2 ? [JSON.parse(x).day?.done ?? [], JSON.parse(x).week?.done ?? []] : JSON.parse(x).legs ?? JSON.parse(x).points ?? null) : null)))));
  // The host picks the second map and starts.
  await ga.evaluate(() => { const s = document.querySelector("#race-what"); s.value = "1"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await gb.waitForFunction(() => window.__race.rules.place === 1 && /Afterburn/.test(document.querySelector("#race-page").textContent), null, { timeout: 90000, polling: 250 });
  await ga.evaluate(() => document.querySelector('[data-race="start"]').click());
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "count" || window.__race.phase === "racing", null, { timeout: 90000, polling: 250 });
  for (const g of [ga, gb]) await g.evaluate(() => window.__parkour.setInput({ forward: 0 }));
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "racing", null, { timeout: 90000, polling: 250 });
  const where = await Promise.all([ga, gb].map((g) => g.evaluate(() => ({ map: window.__course.index, surfing: !!window.__parkour.mover.surfing, x: window.__parkour.mover.feet.x, deck: window.__course.places[window.__course.index].course.checkpoints[0].at.y, y: window.__parkour.mover.feet.y }))));
  check(where.every((w) => w.map === 1 && w.surfing && Math.abs(w.y - w.deck) < 1.5) && Math.abs(where[0].x - where[1].x) > 1.5, `both are on the second map's deck, side by side (${where.map((w) => w.x.toFixed(1)).join(" and ")})`);
  await wait(1500);
  const sa = await state(ga), sb = await state(gb);
  check(sa.racers.find((r) => r.id !== 0)?.heard && sb.racers.find((r) => r.id === 0)?.heard, "each hears where the other is");
  check(await gb.evaluate(() => [...document.querySelectorAll("#race-hud div")].length === 2 && /%/.test(document.querySelector("#race-hud").textContent)), "the standings are on screen, by how far down the map each is");
  // To the way out: the guest first, then the host.
  const cross = (g) => g.evaluate(() => { const f = window.__course.places[window.__course.index].course.finish, m = window.__parkour.mover; m.teleport(m.feet.clone().set((f.x0 + f.x1) / 2, f.y + 0.1, f.z - 1.5)); });
  await cross(gb);
  await gb.waitForFunction(() => window.__race.racers.get(window.__race.id).time !== null, null, { timeout: 90000, polling: 250 });
  await ga.waitForFunction(() => [...window.__race.racers.values()].some((r) => r.id !== 0 && r.time !== null), null, { timeout: 90000, polling: 250 });
  check((await state(ga)).phase === "racing", "the guest is through and the host is told; the race goes on until everyone is");
  await wait(1200);
  await cross(ga);
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "done", null, { timeout: 90000, polling: 250 });
  const ra = await ga.evaluate(() => window.__race.standings().map((r) => [r.name, r.time])), rb = await gb.evaluate(() => window.__race.standings().map((r) => [r.name, r.time]));
  check(JSON.stringify(ra) === JSON.stringify(rb) && ra[0][0] === "Jooka" && ra[1][0] === "Shay" && ra[0][1] < ra[1][1], `both have the same result, the guest first (${JSON.stringify(ra)})`);
  const after = await Promise.all([ga, gb].map((g) => g.evaluate(() => [localStorage.getItem("runaway-surf"), localStorage.getItem("parkour-run"), localStorage.getItem("runaway-challenges")].map((x, i) => (x ? JSON.stringify(i === 2 ? [JSON.parse(x).day?.done ?? [], JSON.parse(x).week?.done ?? []] : JSON.parse(x).legs ?? JSON.parse(x).points ?? null) : null)))));
  check(JSON.stringify(before) === JSON.stringify(after), `the race is nobody's ride, best or challenge of the day or week; the friends' one may count (${JSON.stringify(after)})`);
  check(!(await gb.evaluate(() => document.querySelector("#tab-results")?.classList.contains("on"))), "and no ride's result page comes up over it");
  // Again, then the host leaves: the guest is told.
  await ga.evaluate(() => { window.__parkour.setInput(null); window.__menu.menu.show("race"); document.querySelector('[data-race="again"]').click(); });
  await gb.waitForFunction(() => window.__race.phase === "room" && [...window.__race.racers.values()].every((r) => r.time === null), null, { timeout: 90000, polling: 250 });
  check(true, "race again: both are back in the room");
  await ga.evaluate(() => document.querySelector('[data-race="leave"]').click());
  await gb.waitForFunction(() => window.__race.phase === "off" && /host left/i.test(window.__race.note), null, { timeout: 90000, polling: 250 });
  check(true, "the host left and the guest is told");
} catch (error) {
  failed = true;
  console.log("FAIL", String(error?.stack ?? error).slice(0, 700));
} finally {
  for (const app of apps) await app.close().catch(() => {});
  relay.kill();
}
console.log(failed ? "runaway surf race: FAILED" : "runaway surf race: ok");
process.exit(failed ? 1 : 0);
