// Runaway's Community maps between two hubs through a local relay (maps on, as from 0.65.0): on for everyone
// for a player until it is turned on; one hub posts a map of its own from the editor, the other sees it listed,
// downloads it (a map of its own now, marked as from the community, never posted again), plays it from My maps,
// and reports it. Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/runaway-community.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7796";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-maps-"));
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT, SOCIAL_FILE: path.join(tmp, "social.json"), MAPS_DIR: path.join(tmp, "maps"), RUNAWAY_MAPS: "1", RELAY_AUTO_UPDATE: "0" }, stdio: "ignore" });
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
const ready = (g) => g.waitForFunction(() => !!window.__parkour && !!window.__course && !!window.__menu?.menu, null, { timeout: 180000, polling: 500 });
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
const go = async (g, search) => { await Promise.all([g.waitForNavigation({ timeout: 90000 }), g.evaluate((s) => { location.search = s; }, search)]); await ready(g); await g.waitForTimeout(2500); };
const step = (g) => g.evaluate(() => { window.__parkour.advance(() => null); });

try {
  const a = await launch("Shay");
  const ga = await openGame(a);
  // On for everyone (0.65.0): in the menu with nothing set; a computer set to 0 has no page.
  check(await ga.evaluate(() => !document.querySelector('#menu .rail [data-tab="community"]').hidden && localStorage.getItem("runaway-community") === null), "on for everyone: Community maps is in the menu");
  await ga.evaluate(() => { localStorage.setItem("runaway-community", "0"); });
  await go(ga, "?");
  check(await ga.evaluate(() => document.querySelector('#menu .rail [data-tab="community"]').hidden), "set to 0 on a computer: not in its menu");
  await ga.evaluate(() => { localStorage.removeItem("runaway-community"); });
  await go(ga, "?edit");
  await ga.waitForFunction(() => !!window.__editor?.open, null, { timeout: 90000, polling: 500 });
  await ga.evaluate(() => document.querySelector('[data-ed="new"]').click()); await ga.waitForTimeout(1500); await step(ga);
  await ga.evaluate(() => {
    const e = window.__editor, ed = JSON.parse(JSON.stringify(e.edit));
    ed.own.name = "Sky <b>Lane</b>"; ed.own.look = "golden";
    ed.added = [{ id: "a1", kind: "start", at: [0, 0.05, 6], turn: 0, scale: 1 }, { id: "a2", kind: "finish", at: [0, 0, -5], turn: 0, scale: 1 }, { id: "a3", kind: "box", at: [3, 0, 0], turn: 0, scale: 1, size: [2, 2, 2], mat: "glow-pink" }, { id: "a4", kind: "words", at: [0, 0, -7], turn: 0, scale: 1, size: [4, 1, 0.2], text: "Welcome" }];
    ed.next = 5; e.import(JSON.stringify(ed));
  });
  await ga.waitForTimeout(800); await step(ga);
  check(await ga.evaluate(() => !!document.querySelector('[data-ed="post"]')), "turned on: the editor has Post to Community maps on a map of one's own");
  await ga.evaluate(() => { const e = window.__editor; e.camera.position.set(0, 6, 14); e.yaw = 0; e.pitch = -0.35; document.querySelector('[data-ed="post"]').click(); });
  await ga.waitForFunction(() => !/Posting/.test(document.querySelector(".ed-note")?.textContent ?? "Posting"), null, { timeout: 60000, polling: 300 });
  const said = await ga.evaluate(() => [document.querySelector(".ed-note").textContent, window.__SOLO_COOP_URL]);
  check(/Posted to Community maps/.test(said[0]), "posted from the editor: " + JSON.stringify(said));
  const files = fs.readdirSync(path.join(tmp, "maps")).filter((f) => f !== "index.json" && f.endsWith(".json"));
  const index = JSON.parse(fs.readFileSync(path.join(tmp, "maps/index.json"), "utf8")).maps;
  check(files.length === 1 && index.length === 1 && index[0].name === "Sky b Lane /b" && index[0].by === "Shay" && /^data:image\/png;base64,/.test(index[0].pic), "the relay keeps it, cleaned, with its picture: " + JSON.stringify(index.map((m) => [m.name, m.by, m.size])));
  fs.writeFileSync(path.join(tmp, "picture.png"), Buffer.from(index[0].pic.split(",")[1], "base64"));

  const b = await launch("Jooka");
  const gb = await openGame(b);
  await go(gb, "?");
  await gb.evaluate(() => { window.__menu.menu.show("community"); document.querySelector('#menu .rail [data-tab="community"]').click(); });
  await gb.waitForFunction(() => document.querySelectorAll("#community .cm-list .cm-row").length === 1, null, { timeout: 60000, polling: 300 });
  const row = await gb.evaluate(() => { const r = document.querySelector("#community .cm-list .cm-row"); return { name: r.querySelector("b").textContent, by: r.querySelector("small").textContent, img: r.querySelector("img")?.src.slice(0, 22), html: r.innerHTML.includes("<b>Lane") }; });
  check(row.name === "Sky b Lane /b" && /by Shay/.test(row.by) && row.img === "data:image/png;base64," && !row.html, "listed on the other hub, as plain words, with its picture: " + JSON.stringify(row));
  // Search (0.67.0): a word that is nowhere finds nothing, and says so; its maker's name finds it again.
  const typeFind = (v) => gb.evaluate((v) => { const f = document.querySelector("#cm-find"); f.value = v; f.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  await typeFind("zebra");
  await gb.waitForFunction(() => document.querySelectorAll("#community .cm-list .cm-row").length === 0 && /No map or maker matches "zebra"/.test(document.querySelector("#community .cm-note")?.textContent ?? ""), null, { timeout: 30000, polling: 300 });
  await typeFind("shay");
  await gb.waitForFunction(() => document.querySelectorAll("#community .cm-list .cm-row").length === 1 && document.querySelector("#cm-find").value === "shay", null, { timeout: 30000, polling: 300 });
  check(true, "searched: nothing for a word that is nowhere, the map by its maker's name, and the box keeps what was typed");
  // Its own page (0.72.0): opened from the list, it says what is on the map, and nothing is downloaded by looking.
  await gb.evaluate(() => document.querySelector('#community .cm-list [data-cm="open"]').click());
  await gb.waitForFunction(() => document.querySelectorAll("#community .cm-page .cm-stats li").length >= 3, null, { timeout: 30000, polling: 300 });
  const page = await gb.evaluate(() => ({ name: document.querySelector("#community .cm-page h3").textContent, lines: [...document.querySelectorAll("#community .cm-page .cm-stats li")].map((l) => l.textContent), big: !!document.querySelector("#community .cm-page .cm-big"), html: document.querySelector("#community .cm-page").innerHTML.includes("<b>Lane"), installed: Object.keys(localStorage).filter((k) => k.startsWith("runaway-edit-own-")).length }));
  check(page.name === "Sky b Lane /b" && page.big && !page.html && page.installed === 0 && page.lines.some((l) => /1 piece built/.test(l)) && page.lines.some((l) => /A start and a finish/.test(l)) && page.lines.some((l) => /1 sign/.test(l)), "its own page: the picture, the name as plain words, what is on it, and nothing downloaded: " + JSON.stringify(page));
  await gb.evaluate(() => document.querySelector('#community .cm-page [data-cm="back"]').click());
  await gb.waitForFunction(() => document.querySelectorAll("#community .cm-list .cm-row").length === 1, null, { timeout: 10000, polling: 300 });
  await gb.evaluate(() => document.querySelector('#community .cm-list [data-cm="download"]').click());
  await gb.waitForFunction(() => document.querySelectorAll('#community [data-installed]').length === 1, null, { timeout: 60000, polling: 300 });
  const got = await gb.evaluate(() => { const key = Object.keys(localStorage).find((k) => k.startsWith("runaway-edit-own-")); const e = JSON.parse(localStorage.getItem(key)); return { own: e.own, added: e.added.length, button: document.querySelector('#community .cm-list button').textContent }; });
  check(got.own.from && got.own.by === "Shay" && got.own.name === "Sky b Lane /b" && got.own.look === "golden" && got.added === 4 && got.button === "Play", "downloaded: a map of its own now, marked as from the community: " + JSON.stringify(got));
  await gb.evaluate(() => { const s = document.querySelector('#community [data-cm="report"]'); s.value = "words"; s.dispatchEvent(new Event("change")); });
  await gb.waitForFunction(() => /Reported/.test(document.querySelector("#community .cm-note")?.textContent ?? ""), null, { timeout: 30000, polling: 300 });
  check(JSON.parse(fs.readFileSync(path.join(tmp, "maps/reports.json"), "utf8")).reports[0]?.reason === "words", "reported, and the report is kept for Shay");
  // On My maps, and played from there.
  await gb.evaluate(() => { window.__menu.menu.show("mymaps"); document.querySelector('#menu .rail [data-tab="mymaps"]').click(); });
  check(/Made by Shay/.test(await gb.evaluate(() => document.querySelector("#mymaps .mm-row small").textContent)), "on My maps, by whom it came");
  await Promise.all([gb.waitForNavigation({ timeout: 90000 }), gb.evaluate(() => document.querySelector('#mymaps [data-mm="play"]').click())]);
  await ready(gb);
  await gb.waitForFunction(() => !!window.__editor && !document.querySelector("#myplay")?.hidden, null, { timeout: 90000, polling: 500 });
  check(await gb.evaluate(() => document.querySelector("#myplay b").textContent === "Sky b Lane /b"), "played from My maps");
  // In the editor it cannot be posted again.
  await go(gb, "?edit");
  await gb.waitForFunction(() => !!window.__editor?.open && !!window.__editor.edit.own?.from, null, { timeout: 90000, polling: 500 });
  await step(gb);
  check(await gb.evaluate(() => !document.querySelector('[data-ed="post"]') && /Made by Shay/.test(document.querySelector(".ed-right").textContent)), "and the editor will not post it again as one's own");
  // Its maker takes it off.
  await go(ga, "?");
  await ga.evaluate(() => { window.__menu.menu.show("community"); document.querySelector('#menu .rail [data-tab="community"]').click(); });
  await ga.waitForFunction(() => document.querySelectorAll("#community [data-posted]").length === 1, null, { timeout: 60000, polling: 300 });
  await ga.evaluate(() => document.querySelector('#community [data-cm="takeoff"]').click());
  await ga.waitForFunction(() => /taken off/.test(document.querySelector("#community .cm-note")?.textContent ?? ""), null, { timeout: 30000, polling: 300 });
  check(JSON.parse(fs.readFileSync(path.join(tmp, "maps/index.json"), "utf8")).maps.length === 0, "its maker took it off: it is gone from the relay");
} catch (error) {
  failed = true;
  console.log("FAIL", String(error?.stack ?? error).slice(0, 900));
} finally {
  for (const app of apps) await app.close().catch(() => {});
  relay.kill();
}
console.log(failed ? "runaway community: FAILED" : "runaway community: ok");
process.exit(failed ? 1 : 0);
