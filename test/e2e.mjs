import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-"));
const repo = path.join(tmp, "repo");
fs.mkdirSync(path.join(repo, "games"), { recursive: true });
fs.cpSync("games/tag", path.join(repo, "games", "snail-dash"), { recursive: true });
const meta = JSON.parse(fs.readFileSync(path.join(repo, "games/snail-dash/game.json"), "utf8"));
Object.assign(meta, { name: "Snail Dash", template: false, order: 5 });
fs.writeFileSync(path.join(repo, "games/snail-dash/game.json"), JSON.stringify(meta));
fs.cpSync("games/blast-zone", path.join(repo, "games", "blast-zone"), { recursive: true });
fs.writeFileSync(path.join(repo, "hub.json"), JSON.stringify({ relay: "", news: "" }));
execFileSync("node", ["scripts/build-index.mjs", repo]);
const web = http.createServer((req, res) => {
  const file = path.join(repo, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200).end(fs.readFileSync(file));
});
await new Promise((r) => web.listen(7955, "127.0.0.1", r));
const { LanRelay } = await import("../main/lan-relay.js");
const relay = new LanRelay();
await relay.start(7790);

async function launch(name) {
  const dir = path.join(tmp, name);
  const app = await electron.launch({
    args: [".", "--no-sandbox"],
    env: { ...process.env, SOLO_USER_DATA: path.join(dir, "data"), SOLO_GAMES_DIR: path.join(dir, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:7955/" },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.waitForSelector("#firstName");
  await page.fill("#firstName", name);
  await page.click("#firstSave");
  await page.click("#btnSettings");
  await page.fill("#setRelay", "127.0.0.1:7790");
  await page.click("#setRelayTest");
  await page.waitForSelector("#relayStatus.ok");
  await page.click("#setSave");
  return { app, page, errors, name };
}
const shot = (c, file) => c.page.screenshot({ path: `test/shots/${file}.png` });
fs.mkdirSync("test/shots", { recursive: true });

const a = await launch("Shay");
const b = await launch("David");
await a.page.waitForTimeout(2500);
await shot(a, "hub-home");

await a.page.click('#dock [data-view="games"]');
await a.page.waitForSelector(".card");
const names = await a.page.$$eval(".card h3", (els) => els.map((e) => e.textContent));
assert.ok(names.includes("Snail Dash"), `catalogue game arrived: ${names}`);
assert.equal(names.filter((n) => n === "Blast Zone").length, 1);
await shot(a, "hub-games");

await a.page.click('#dock [data-view="create"]');
await a.page.fill("#newName", "Shay Test Game");
await a.page.click('[data-act="newgame"]');
await a.page.waitForSelector(".mygame");
assert.ok(fs.existsSync(path.join(tmp, "Shay/games/shay-test-game/SOLO_SDK.md")));
await shot(a, "hub-create");

await a.page.click('#dock [data-view="party"]');
await a.page.click('[data-act="create"]');
await a.page.waitForSelector(".codebox b");
const invite = await a.page.$eval(".codebox small", (el) => el.textContent);
assert.match(invite, /^[A-Z2-9]{5}@127\.0\.0\.1:7790$/);
const local = invite.split("@")[0];
await b.page.click('#dock [data-view="party"]');
await b.page.fill("#joinInput", local);
await b.page.click('[data-act="join"]');
await b.page.waitForSelector(".codebox b");
await a.page.waitForFunction(() => document.querySelectorAll(".player:not(.empty)").length === 2);
await b.page.fill("#chatInput", "yo");
await b.page.press("#chatInput", "Enter");
await a.page.waitForFunction(() => document.querySelector("#chatLog").textContent.includes("yo"));

await a.page.click('.pick [data-key="builtin:turbo-ball"]');
await a.page.waitForTimeout(500);
await shot(a, "hub-party");
await a.page.click('[data-act="start"]');
for (const c of [a, b]) {
  await c.page.waitForFunction(() => !document.querySelector("#gameLayer").hidden);
  const frame = await (await c.page.waitForSelector("#gameFrame")).contentFrame();
  await frame.waitForFunction(() => window.Solo && Solo.players.length === 2, null, { timeout: 15000 });
  c.frame = frame;
}
for (const c of [a, b]) await c.frame.waitForFunction(() => phase === "play", null, { timeout: 12000 });
await a.frame.evaluate(() => Object.assign(ball, { x: Rt - 30, y: MY, vx: 900, vy: 0 }));
await a.page.waitForTimeout(800);
assert.deepEqual(await Promise.all([a, b].map((c) => c.frame.evaluate(() => score.join("-")))), ["1-0", "1-0"]);
await shot(b, "hub-ingame");
console.log("built-in game synced");

await a.page.keyboard.press("Escape");
await a.page.waitForSelector("#gameMenu:not([hidden])").catch(async () => {
  await a.page.click("#gameMenuBtn");
});
await shot(a, "hub-menu");
console.log("menu open");
await a.page.click('#gameMenu [data-act="lobby"]');
for (const c of [a, b]) await c.page.waitForFunction(() => document.querySelector("#gameLayer").hidden);

await a.page.click('.pick [data-key="mine:shay-test-game"]');
await b.page.waitForFunction(() => window.hub.games.list().then((list) => list.some((g) => g.source === "shared" && g.id === "shay-test-game")), null, { timeout: 15000, polling: 500 });
await a.page.waitForFunction(() => !document.querySelector('[data-act="start"]').disabled, null, { timeout: 10000 });
await a.page.click('[data-act="start"]');
for (const c of [a, b]) {
  await c.page.waitForFunction(() => !document.querySelector("#gameLayer").hidden);
  const frame = await (await c.page.waitForSelector("#gameFrame")).contentFrame();
  await frame.waitForFunction(() => window.Solo && Solo.players.length === 2 && Solo.game.name === "Shay Test Game", null, { timeout: 15000 });
}
console.log("custom game reached the guest and started");

await a.page.click("#gameMenuBtn");
await a.page.click('#gameMenu [data-act="lobby"]');
await a.page.click('.pick [data-key="online:snail-dash"]');
await a.page.waitForTimeout(600);
await a.page.click('[data-act="start"]');
for (const c of [a, b]) {
  const frame = await (await c.page.waitForSelector("#gameFrame")).contentFrame();
  await frame.waitForFunction(() => window.Solo && Solo.players.length === 2 && Solo.game.name === "Snail Dash", null, { timeout: 15000 });
}
console.log("catalogue game started for both");

const exited = new Promise((resolve) => a.app.process().once("exit", resolve));
await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
await Promise.race([exited, new Promise((_, reject) => setTimeout(() => reject(new Error("app did not quit when its window closed")), 8000))]);
console.log("host app quit cleanly");
await b.page.waitForFunction(() => document.querySelector("#gameLayer").hidden, null, { timeout: 15000 });
await b.page.waitForFunction(() => document.querySelectorAll(".player:not(.empty)").length === 1 && document.querySelector(".player .badge")?.textContent === "Host");
console.log("host left: guest became host and returned to the lobby");
await b.page.click("#btnSettings");
await b.page.waitForSelector("#setName");
await shot(b, "hub-settings");
console.log("settings shot");
b.app.process().kill();
web.close();
relay.stop();
const errs = [...a.errors, ...b.errors];
console.log("renderer errors:", errs.length);
for (const e of [...new Set(errs)].slice(0, 8)) console.log("  ", e.slice(0, 300));
process.exit(errs.length ? 1 : 0);
