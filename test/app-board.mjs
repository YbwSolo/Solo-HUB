// Leaderboards for a game in its own window, through a real hub and a local relay: Runaway gives a time under
// the player's account, asks for the board and gets everyone's; it cannot use another game's boards.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/app-board.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7798";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-board-"));
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT, SOCIAL_FILE: path.join(tmp, "social.json") }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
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
  await page.click('#dock [data-view="friends"]');
  await page.waitForSelector(".codebox b", { timeout: 15000 });
  return { app, page, name };
}
const openGame = async (who) => {
  await who.page.click('#dock [data-view="games"]');
  const [game] = await Promise.all([who.app.waitForEvent("window"), who.page.click('.card[data-key="builtin:runaway"] .btn.primary')]);
  await game.waitForFunction(() => !!window.__SOLO_HUB, null, { timeout: 90000 });
  return game;
};

try {
  const a = await launch("Shay"), b = await launch("Jooka");
  const ga = await openGame(a), gb = await openGame(b);
  check(await ga.evaluate(() => window.__SOLO_HUB.version >= 2 && typeof window.__SOLO_HUB.score === "function" && typeof window.__SOLO_HUB.board === "function"), "the hub hands the game score and board");
  const B = "runaway:test-1";
  check((await ga.evaluate((B) => window.__SOLO_HUB.score(B, 301.25, "0.23.0"), B)) === true, "Shay's time is taken");
  check((await gb.evaluate((B) => window.__SOLO_HUB.score(B, 288.5, "0.23.0"), B)) === true, "Jooka's time is taken");
  await new Promise((r) => setTimeout(r, 700));
  const board = await ga.evaluate((B) => window.__SOLO_HUB.board(B), B);
  check(board && board.rows.length === 2 && board.rows[0].name === "Jooka" && board.rows[0].v === 288.5 && board.rows[1].name === "Shay" && board.rows[1].you === true && board.you?.rank === 2 && board.accounts === 2, `the board has both, quickest first, Shay marked (${JSON.stringify(board)})`);
  check((await ga.evaluate(() => window.__SOLO_HUB.score("dead-ink:x", 5, ""))) === false, "a game cannot write another game's board");
  check((await ga.evaluate(() => window.__SOLO_HUB.board("dead-ink:x"))) === null, "or read it");
  check((await ga.evaluate((B) => window.__SOLO_HUB.score(B, -4, ""), B)) === false, "a bad time is refused");
  // The game's own page: Runaway's Leaderboard tab shows the whole-run board for the layout it is on.
  const layout = await ga.evaluate(() => { const b = (window.__menu?.menu?.host?.boards?.() ?? []).length; return b; });
  check(layout === 10, `Runaway offers the whole run and its nine places as boards (${layout})`);
  // The whole run's board is named for the layout the game is on: read it from the game's source, not a number kept here
  // (it was 15 here when the game had moved to 16, and this check failed for that alone).
  const whole = `runaway:run-${/const LAYOUT = (\d+)/.exec(fs.readFileSync(new URL("../mods/parkour/src/main.ts", import.meta.url), "utf8"))[1]}`;
  await ga.evaluate((b) => window.__SOLO_HUB.score(b, 301.25, "t"), whole); await gb.evaluate((b) => window.__SOLO_HUB.score(b, 288.5, "t"), whole);
  await new Promise((r) => setTimeout(r, 700));
  await ga.evaluate(() => window.__menu.menu.show("board"));
  const rows = await ga.waitForFunction(() => { const r = [...document.querySelectorAll("#board-rows div")].map((d) => d.textContent.replace(/\s+/g, " ").trim()); return r.length >= 2 ? r : null; }, null, { timeout: 15000 }).then((h) => h.jsonValue(), () => null);
  check(rows && /^01 ?Jooka/.test(rows[0]) && /4:48\.5/.test(rows[0]) && /^02 ?Shay ?you/.test(rows[1]), `the Leaderboard page lists them (${JSON.stringify(rows)})`);
  check(/2 of 2 Solo Hub accounts/.test(await ga.textContent("#board-foot")), "and says how many accounts have a time");
} catch (error) {
  failed = true;
  console.log("FAIL", String(error?.stack ?? error).slice(0, 600));
} finally {
  for (const app of apps) await app.close().catch(() => {});
  relay.kill();
}
console.log(failed ? "app boards: FAILED" : "app boards: ok");
process.exit(failed ? 1 : 0);
