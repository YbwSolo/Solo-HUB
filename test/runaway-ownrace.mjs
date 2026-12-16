// A race on the host's own map between two hubs through a local relay: the host makes a map and hosts a room on
// it from My maps; the guest types the code on the run's page and is sent round to the editor's page, where the
// map comes through the room and becomes theirs (made by the host); both are counted in, both cross its finish,
// and both see the same standings. Nothing of it is kept as a best.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/runaway-ownrace.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7795";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-ownrace-"));
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT, SOCIAL_FILE: path.join(tmp, "social.json"), RELAY_AUTO_UPDATE: "0" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const apps = [];
let failed = false;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed = true; };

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
const ready = (g) => g.waitForFunction(() => !!window.__parkour && !!window.__course && !!window.__menu?.menu && !!window.__race, null, { timeout: 180000, polling: 500 });
const openGame = async (who) => {
  await who.page.click('#dock [data-view="games"]');
  const [game] = await Promise.all([who.app.waitForEvent("window"), who.page.click('.card[data-key="builtin:runaway"] .btn.primary')]);
  await ready(game);
  await game.waitForTimeout(3000);
  await game.evaluate(() => document.querySelector("#runner-done")?.click());
  await game.waitForTimeout(500);
  game.on("pageerror", (e) => console.log(who.name, "page error:", String(e).slice(0, 300)));
  return game;
};
const go = async (g, search) => { await g.evaluate((s) => { location.search = s; }, search); await g.waitForURL((u) => u.search === (search === "?" ? "" : search), { waitUntil: "commit", timeout: 120000 }); await ready(g); await g.waitForTimeout(2500); };
const shot = (g, name) => process.env.SHOTS ? g.screenshot({ path: `/tmp/pk/ownrace-${name}.png`, timeout: 90000 }).catch(() => {}) : null;
const step = (g, input = null, s = 0.05) => g.evaluate(([input, s]) => { let t = 0; return window.__parkour.advance(() => (t += 1 / 120) < s ? input ?? {} : null, s + 0.1); }, [input, s]);

try {
  const a = await launch("Shay");
  const ga = await openGame(a);
  await go(ga, "?edit");
  await ga.waitForFunction(() => !!window.__editor?.open, null, { timeout: 90000, polling: 500 });
  await ga.evaluate(() => document.querySelector('[data-ed="new"]').click()); await ga.waitForTimeout(1500); await step(ga);
  const id = await ga.evaluate(() => {
    const e = window.__editor, ed = JSON.parse(JSON.stringify(e.edit));
    ed.own.name = "Sky <b>Lane</b>"; ed.own.look = "golden";
    ed.added = [{ id: "a1", kind: "start", at: [0, 0.05, 6], turn: 0, scale: 1 }, { id: "a2", kind: "finish", at: [0, 0, -5], turn: 0, scale: 1 }, { id: "a3", kind: "words", at: [0, 0, -8], turn: 0, scale: 1, size: [4, 1, 0.2], text: "Race me" }];
    ed.next = 4; e.import(JSON.stringify(ed)); return e.edit.own.id;
  });
  await go(ga, `?edit&play=${id}`);
  await ga.waitForFunction(() => !!window.__playCard && !document.querySelector("#myplay").hidden, null, { timeout: 90000, polling: 500 });
  check(await ga.evaluate(() => !!document.querySelector('#myplay [data-mp="host"]')), "the map's card offers Race it with friends");
  await ga.evaluate(() => document.querySelector('#myplay [data-mp="host"]').click());
  await ga.waitForFunction(() => window.__race.phase === "room" && window.__race.code.length === 5, null, { timeout: 90000, polling: 300 });
  const code = await ga.evaluate(() => window.__race.code);
  const link = await ga.evaluate(() => window.__race.link);
  check(/^index\.html\?edit&join=[A-Z0-9]{5}$/.test(link), "a room on it, with a link to the editor's page: " + link);

  const b = await launch("Jooka");
  const gb = await openGame(b);
  // The guest types the code on the run's page: the room is on someone's own map, so the game goes round.
  await gb.evaluate((code) => { window.__menu.menu.show("race"); document.querySelector("#race-code").value = code; document.querySelector('[data-race="join"]').click(); }, code);
  await gb.waitForURL(/\?edit&join=/, { waitUntil: "commit", timeout: 120000 });
  await ready(gb);
  check(new RegExp(`\\?edit&join=${code}$`).test(gb.url()), "the guest is sent round to the editor's page: " + gb.url());
  await gb.waitForFunction(() => !!window.__playCard?.map && window.__editor?.edit?.own?.from, null, { timeout: 120000, polling: 500 });
  const got = await gb.evaluate(() => { const e = window.__editor.edit; return { own: e.own, added: e.added.length, card: document.querySelector("#myplay b").textContent, made: document.querySelector("#myplay").textContent.includes("Made by Shay"), racers: [...window.__race.racers.values()].map((r) => r.name).sort() }; });
  check(got.own.from === id && got.own.by === "Shay" && got.own.name === "Sky b Lane /b" && got.added === 3 && got.card === "Sky b Lane /b" && got.made, "the host's map came through the room, cleaned, and is the guest's own now, made by the host: " + JSON.stringify(got));
  check(JSON.stringify(got.racers) === JSON.stringify(["Jooka", "Shay"]), "both are in the room");
  await ga.waitForFunction(() => window.__race.racers.size === 2, null, { timeout: 60000, polling: 300 });
  await shot(ga, "room"); await shot(gb, "guest-room");

  // The race.
  await ga.evaluate(() => document.querySelector('#myplay [data-mp="start"]').click());
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "count" || window.__race.phase === "racing", null, { timeout: 60000, polling: 200 });
  for (const g of [ga, gb]) await step(g);
  const held = await gb.evaluate(() => ({ feet: window.__parkour.mover.feet.toArray().map((n) => Math.round(n * 10) / 10), hidden: document.querySelector("#myplay").hidden }));
  await shot(gb, "count");
  check(Math.abs(held.feet[2] - 6) < 0.3 && held.hidden, "counted in at the map's start: " + JSON.stringify(held));
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "racing", null, { timeout: 60000, polling: 200 });
  for (const g of [ga, gb]) await step(g, {}, 0.2);
  // Each runs it: the host first.
  for (const g of [ga, gb]) {
    await g.evaluate(() => { const p = window.__parkour; p.mover.teleport(p.mover.feet.clone().set(0, 0.05, -3)); p.mover.vel.set(0, 0, 0); p.view.yaw = 0; });
    await step(g, { forward: 1 }, 1.2);
    await g.waitForTimeout(400);
  }
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "done", null, { timeout: 60000, polling: 300 });
  const order = async (g) => g.evaluate(() => window.__race.standings().map((r) => [r.name, r.time]));
  const oa = await order(ga), ob = await order(gb);
  check(oa.length === 2 && oa.every((r) => r[1] > 0) && JSON.stringify(oa) === JSON.stringify(ob) && oa.map((r) => r[0]).sort().join() === "Jooka,Shay", "both through, the same standings for both: " + JSON.stringify([oa, ob]));
  check(await gb.evaluate(() => !localStorage.getItem("runaway-edit-times")), "a race keeps no best on the map");
  await gb.evaluate(() => window.__editor.back());
  await shot(gb, "standings");
  check(await gb.evaluate(() => !document.querySelector("#myplay").hidden && /1\. (Shay|Jooka)/.test(document.querySelector("#myplay").textContent) && /2\. (Shay|Jooka)/.test(document.querySelector("#myplay").textContent)), "Esc: the card, with the standings");
  // Tag on the same map (0.61.0): the host picks Tag; the one who is it catches the other; it passes; the host ends it.
  await ga.evaluate(() => { const s = document.querySelector("#mp-game"); s.value = "tag"; s.dispatchEvent(new Event("change")); });
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.rules.tag === true && window.__race.phase === "room", null, { timeout: 60000, polling: 300 });
  check(await gb.evaluate(() => /Tag · 2 minutes/.test(document.querySelector("#myplay").textContent)), "the guest's card says it is tag now");
  await ga.evaluate(() => document.querySelector('#myplay [data-mp="start"]').click());
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "count" || window.__race.phase === "racing", null, { timeout: 60000, polling: 200 });
  for (const g of [ga, gb]) await step(g);
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "racing" && window.__race.clock > 4.6, null, { timeout: 60000, polling: 200 });
  const it0 = await ga.evaluate(() => window.__race.tag.it);
  check((await gb.evaluate(() => window.__race.tag?.it)) === it0, "both agree who is it: " + it0);
  const [gIt, gOther] = it0 === 0 ? [ga, gb] : [gb, ga];
  const put = (g, x, z) => g.evaluate(([x, z]) => { const p = window.__parkour; p.mover.teleport(p.mover.feet.clone().set(x, 0.05, z)); p.mover.vel.set(0, 0, 0); }, [x, z]);
  let passed = false;
  for (let i = 0; i < 30 && !passed; i++) {
    await put(gOther, 0, 0); await step(gOther, {}, 0.15);
    await put(gIt, 0.9, 0); await step(gIt, {}, 0.15);
    await ga.waitForTimeout(300);
    passed = (await ga.evaluate(() => window.__race.tag?.it)) !== it0;
  }
  await gb.waitForFunction((it0) => window.__race.tag && window.__race.tag.it !== it0, it0, { timeout: 30000, polling: 200 }).catch(() => {});
  const nowIt = [await ga.evaluate(() => window.__race.tag?.it), await gb.evaluate(() => window.__race.tag?.it)];
  check(passed && nowIt[0] !== it0 && nowIt[0] === nowIt[1], "a touch passed it, and both see who is it now: " + JSON.stringify([it0, nowIt]));
  await shot(gb, "tag");
  await ga.evaluate(() => document.querySelector('#myplay [data-mp="end"]').click());
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "done", null, { timeout: 60000, polling: 300 });
  const tagged = async (g) => g.evaluate(() => window.__race.standings().map((r) => [r.name, r.time]));
  const ta = await tagged(ga), tb = await tagged(gb);
  check(ta.length === 2 && ta.every((r) => typeof r[1] === "number" && r[1] > 0) && JSON.stringify(ta) === JSON.stringify(tb), "the round over: both have the same result, each by time as it: " + JSON.stringify([ta, tb]));
  await gb.evaluate(() => window.__editor.back());
  check(await gb.evaluate(() => /s as it/.test(document.querySelector("#myplay").textContent)), "and the card shows it");
  await shot(gb, "tag-result");
  // The guest keeps the map afterwards, as a map of their own made by the host (My maps lists these: test/runaway-community.mjs).
  await gb.evaluate(() => document.querySelector('#myplay [data-mp="leave"]').click());
  const kept = await gb.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("runaway-edit-own-")).map((k) => JSON.parse(localStorage.getItem(k)).own));
  check(kept.length === 1 && kept[0].by === "Shay" && kept[0].from === id, "and keeps it, made by the host: " + JSON.stringify(kept));
} catch (error) {
  failed = true;
  console.log("FAIL", String(error?.stack ?? error).slice(0, 900));
} finally {
  for (const app of apps) await app.close().catch(() => {});
  relay.kill();
}
console.log(failed ? "runaway own race: FAILED" : "runaway own race: ok");
process.exit(failed ? 1 : 0);
