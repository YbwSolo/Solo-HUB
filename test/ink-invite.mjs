// Inviting a friend from inside Dead Ink, between two hubs through a local relay: the friends list is on the
// game's Multiplayer page, Invite opens a room and sends it, the friend gets a Join pop-up in the hub (which
// opens the game in that room) and, with the game already open, inside the game (F2 joins).
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/ink-invite.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7796";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-invite-"));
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
  return { app, page, name, code: (await page.textContent(".codebox b")).trim() };
}
const openInk = async (who) => {
  await who.page.click('#dock [data-view="games"]');
  const [ink] = await Promise.all([who.app.waitForEvent("window"), who.page.click('.card[data-key="builtin:dead-ink"] .btn.primary')]);
  await ink.waitForSelector(".mp-friends", { state: "attached", timeout: 90000 });
  return ink;
};

try {
  const a = await launch("Shay"), b = await launch("David");
  await b.page.click("#addFriend");
  await b.page.keyboard.type(a.code.toLowerCase());
  await b.page.keyboard.press("Enter");
  await a.page.click('[data-act="accept"]');
  for (const c of [a, b]) await c.page.waitForSelector(".friend[data-act=chatwith] .dot:not(.off)");
  check(true, "two hubs, friends, both online");

  // 1. The friend is only in the hub. Shay opens Dead Ink, sees David on the Multiplayer page and invites him.
  const host = await openInk(a);
  check(await host.evaluate(() => typeof window.__SOLO_HUB?.friends === "function" && typeof window.__SOLO_HUB?.invite === "function"), "the hub hands the game its friends");
  const row = await host.waitForFunction(() => {
    const person = document.querySelector(".mp-person.online");
    return person ? { name: person.querySelector("strong").textContent, button: person.querySelector("button").textContent, disabled: person.querySelector("button").disabled } : null;
  }, null, { timeout: 20000 }).then((h) => h.jsonValue(), () => null);
  check(row?.name === "David" && row.button === "Invite" && !row.disabled, `David is on the game's friends list, online, with an Invite button (${JSON.stringify(row)})`);
  await host.evaluate(() => document.querySelector(".mp-person.online button").click());
  const invited = await host.waitForFunction(() => /^Your game code: [A-Z0-9]{4,8}$/.test(document.querySelector(".mp-code")?.textContent ?? "") && document.querySelector(".mp-person.online button").textContent === "Invited", null, { timeout: 20000 }).then(() => true, () => false);
  const code = (await host.evaluate(() => document.querySelector(".mp-code")?.textContent ?? "")).replace(/^.*: /, "");
  check(invited && /^[A-Z0-9]{4,8}$/.test(code), `Invite opens a game by itself and the button says Invited (room ${code})`);
  const toast = await b.page.waitForFunction(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).find((t) => /invited you to their Dead Ink/.test(t)), null, { timeout: 15000 }).then((h) => h.jsonValue(), () => "");
  check(/^Shay invited you to their Dead Ink/.test(toast), `David's hub says so, with a Join button (${toast})`);
  const [guest] = await Promise.all([b.app.waitForEvent("window"), b.page.evaluate(() => [...document.querySelectorAll(".toast")].find((t) => /invited you to their Dead Ink/.test(t.textContent)).querySelector("button").click())]);
  await guest.waitForSelector(".mp-friends", { state: "attached", timeout: 90000 });
  check(new RegExp(`[?&]join=${code}(&|$)`).test(await guest.evaluate(() => location.search)), "Join opens Dead Ink in Shay's room");
  const hostSeed = new URL(await host.evaluate(() => document.querySelector(".coop-link input").value)).searchParams.get("seed");
  check(/^\d+$/.test(hostSeed ?? "") && (await guest.evaluate(() => new URLSearchParams(location.search).get("seed"))) === hostSeed, `and in Shay's world: the invite carries the map's seed, so the box and the wall guns are in the same places (${hostSeed})`);
  const together = (ink, n) => ink.waitForFunction((n) => document.querySelectorAll(".coop-players > *").length >= n, n, { timeout: 30000 }).then(() => true, () => false);
  check((await together(host, 2)) && (await together(guest, 2)), "both are in the same lobby");

  // 2. The friend already has the game open, on their own: the invite pops up inside the game, and F2 joins.
  await guest.evaluate(() => { location.href = location.pathname + "?mode=zombies"; });
  await guest.waitForSelector(".mp-friends", { state: "attached", timeout: 90000 });
  await host.waitForFunction(() => document.querySelectorAll(".coop-players > *").length < 2, null, { timeout: 30000 }).catch(() => {});
  await host.evaluate(() => window.__SOLO_HUB.invite([...document.querySelectorAll(".mp-person.online button")][0].dataset.invite, "index.html?mode=zombies&join=" + document.querySelector(".mp-code").textContent.replace(/^.*: /, "")));
  const popup = await guest.waitForFunction(() => { const box = document.querySelector(".hub-invite"); return box && !box.hidden ? box.textContent : ""; }, null, { timeout: 15000 }).then((h) => h.jsonValue(), () => "");
  check(/^Shay invited you to their game/.test(popup) && /F2/.test(popup), `with the game open the invite pops up inside it (${popup})`);
  await Promise.all([guest.waitForNavigation({ timeout: 30000 }).catch(() => {}), guest.keyboard.press("F2")]);
  await guest.waitForSelector(".mp-friends", { state: "attached", timeout: 90000 });
  check(new RegExp(`[?&]join=${code}(&|$)`).test(await guest.evaluate(() => location.search)) && (await together(host, 2)), "F2 joins: back in Shay's lobby");

  // 3. What must not get through: a page outside the game, and an invite to somebody who is not a friend.
  const bad = await host.evaluate(async () => [await window.__SOLO_HUB.invite(document.querySelector(".mp-person.online button").dataset.invite, "https://example.com/x"), await window.__SOLO_HUB.invite("ZZZZ-ZZZZ", "index.html?mode=zombies&join=ABCDE")]);
  check(bad[0] === false && bad[1] === false, "the hub refuses an invite to an outside page, or to someone who is not a friend");
} catch (error) {
  failed = true;
  console.log("FAIL", String(error?.stack || error).slice(0, 1200));
} finally {
  for (const app of apps) await app.close().catch(() => {});
  relay.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? "ink invite FAILED" : "ink invite ok");
process.exit(failed ? 1 : 0);
