import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-l-"));
const env = { ...process.env, SOLO_USER_DATA: path.join(tmp, "data"), SOLO_GAMES_DIR: path.join(tmp, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" };
const names = (page) => page.evaluate(() => [...document.querySelectorAll("#gamesBody .card h3")].map((n) => n.textContent));
const heads = (page) => page.evaluate(() => [...document.querySelectorAll("#gamesBody h2")].map((n) => n.firstChild.textContent));

let app = await electron.launch({ args: [".", "--no-sandbox"], env });
let page = await app.firstWindow();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message || e)));
try {
  await page.waitForSelector("#firstName");
  await page.keyboard.type("Shay");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.click('#dock [data-view="games"]');
  assert.deepEqual(await heads(page), ["Party games", "Co-op and bigger games"]);
  assert.ok((await names(page)).includes("Zombies 2.0"));

  await page.click("#gameSearch");
  await page.keyboard.type("dead");
  assert.deepEqual(await names(page), ["Dead Ink"]);
  assert.equal(await page.evaluate(() => document.activeElement.id), "gameSearch", "typing keeps the search box focused");
  await page.keyboard.type("zzz");
  assert.match(await page.textContent("#gamesBody"), /No games match/);
  await page.fill("#gameSearch", "");
  await page.click('.chip[data-filter="party"]');
  const party = await names(page);
  assert.ok(party.includes("Tag") && !party.includes("Dead Ink") && !party.includes("Zombies Co-op"));
  await page.click('.chip[data-filter="all"]');
  console.log("search and filters ok");

  await page.click('.card[data-key="builtin:blast-zone"] .btn.primary');
  await page.waitForSelector("#gameLayer:not([hidden])");
  // Play time is counted in whole seconds; pretend this round started over a minute ago.
  await page.waitForTimeout(1500);
  await page.keyboard.press("Escape");
  await page.click("#menuLobby");
  await page.waitForSelector("#gameLayer", { state: "hidden" });
  await page.waitForFunction(() => [...document.querySelectorAll("#gamesBody h2")].some((n) => n.textContent.startsWith("Jump back in")));
  const stats = JSON.parse(fs.readFileSync(path.join(tmp, "data", "stats.json"), "utf8"));
  assert.equal(stats["blast-zone"].plays, 1);
  assert.ok(stats["blast-zone"].seconds >= 1 && stats["blast-zone"].last > 0);
  stats["blast-zone"].seconds = 3 * 3600 + 20 * 60;
  fs.writeFileSync(path.join(tmp, "data", "stats.json"), JSON.stringify(stats));
  const settings = JSON.parse(fs.readFileSync(path.join(tmp, "data", "settings.json"), "utf8"));
  assert.ok(settings.seenVersion, "a fresh install does not get the what's-new note later");
  settings.seenVersion = "1.0.0";
  fs.writeFileSync(path.join(tmp, "data", "settings.json"), JSON.stringify(settings));
  app.process().kill();

  app = await electron.launch({ args: [".", "--no-sandbox"], env });
  page = await app.firstWindow();
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  await page.waitForSelector("#notesOk");
  assert.match(await page.textContent("#modal"), /New in Solo Hub/);
  await page.click("#notesOk");
  await page.click('#dock [data-view="games"]');
  assert.equal((await heads(page))[0], "Jump back in");
  assert.match(await page.textContent('#gamesBody .grid .card[data-key="builtin:blast-zone"] .meta'), /3h 20m played/);
  await page.screenshot({ path: "test/shots/library.png" });
  console.log("recently played, play time and what's new ok");
  assert.deepEqual(errors, []);
  console.log("library ok");
} finally {
  app.process().kill();
}
