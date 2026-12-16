// A race in Runaway between two hubs through a local relay: one hosts, the other joins with the code, the
// host starts, both are counted in on one clock, each sees the other, both cross the line and both get the
// same standings. A race never touches the best time.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/runaway-race.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7799";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-race-"));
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
  const a = await launch("Shay"), b = await launch("Jooka");
  const ga = await openGame(a), gb = await openGame(b);
  for (const [n, g] of [['host', ga], ['guest', gb]]) { g.on('pageerror', (e) => console.log(n, 'page error:', String(e).slice(0, 300))); g.on('console', (m) => { if (m.type() === 'error') console.log(n, 'console error:', m.text().slice(0, 300)); }); }
  check(await ga.evaluate(() => !!window.__SOLO_COOP_URL && localStorage.getItem("runaway-name") === "Shay"), "the hub gives the game the relay and the player's name");
  await ga.evaluate(() => { window.__menu.menu.show("race"); document.querySelector('[data-race="host"]').click(); });
  await ga.waitForFunction(() => window.__race.phase === "room" && window.__race.code.length === 5, null, { timeout: 90000, polling: 250 });
  const code = (await state(ga)).code;
  check(/^[A-Z0-9]{5}$/.test(code) && (await ga.textContent(".race-code b", { timeout: 90000 })) === code, `the host has a room and its code is on the page (${code})`);
  await gb.evaluate((code) => { window.__menu.menu.show("race"); document.querySelector("#race-code").value = code.toLowerCase(); document.querySelector('[data-race="join"]').click(); }, code);
  await ga.waitForFunction(() => window.__race.racers.size === 2 && [...window.__race.racers.values()].some((r) => r.name === "Jooka"), null, { timeout: 90000, polling: 250 });
  await gb.waitForFunction(() => window.__race.racers.size === 2 && [...window.__race.racers.values()].some((r) => r.name === "Shay"), null, { timeout: 90000, polling: 250 });
  // The runner each one made travels with them: the guest changes theirs in the room, then the host.
  // (Things a new player has: what is made of chrome is earned now.)
  await gb.evaluate(() => { document.querySelector('#runner-page [data-part="style"]').click(); document.querySelector('#runner-page [data-set="trail:off"]').click(); });
  await ga.waitForFunction(() => [...window.__race.racers.values()].some((r) => r.name === "Jooka" && r.look.trail === "off"), null, { timeout: 90000, polling: 250 });
  await ga.evaluate(() => { document.querySelector('#runner-page [data-part="clothes"]').click(); document.querySelector('#runner-page [data-wear="top:tee"]').click(); document.querySelector('#runner-page [data-dye="top:11538480"]').click(); });
  await gb.waitForFunction(() => [...window.__race.racers.values()].some((r) => r.name === "Shay" && r.look.figure === "ped" && r.look.wear.top === "tee" && r.look.dye.top === 11538480), null, { timeout: 90000, polling: 250 });
  check(true, "each sees the runner the other made");
  check(await gb.evaluate(() => [...window.__race.racers.values()].every((r) => Number.isInteger(r.look.level))), "and each one's level travels with their runner");
  // What a runner made rides with them: a picture for a piece crosses; one for a piece that does not exist, or
  // that is not a picture at all, does not.
  const pic = await gb.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 32; c.getContext("2d").fillRect(0, 0, 16, 16); return c.toDataURL("image/jpeg", 0.7); });
  await gb.evaluate((pic) => { window.__race.myArt = () => ({ "top:hoodie": pic, "top:nope": pic, body: "javascript:alert(1)" }); window.__race.tellArt(); }, pic);
  await ga.waitForFunction((pic) => [...window.__race.racers.values()].some((r) => r.name === "Jooka" && r.art["top:hoodie"] === pic), pic, { timeout: 90000, polling: 250 });
  check(await ga.evaluate(() => Object.keys([...window.__race.racers.values()].find((r) => r.name === "Jooka").art).join()) === "top:hoodie", "a picture of what one made on a piece crosses; an unknown piece and a thing that is not a picture do not");
  check(true, "the guest joined with the code; both pages list both names");
  // (As long a wait as every other here: both hubs draw in software on the test machine, and a page making its
  // shaders behind the menu can be a while answering.)
  check((await gb.textContent(".race-list", { timeout: 90000 })).includes("Shay") && (await gb.textContent("#race-page", { timeout: 90000 })).includes("Waiting for the host"), "the guest waits for the host");
  // The guest keeps what the host is wearing: the pieces and colours under the host's name, and nothing else.
  const kept = await gb.evaluate(() => { const b = document.querySelector('.race-list [data-race="keep"]'); if (!b) return null; b.click(); const o = JSON.parse(localStorage.getItem("runaway-outfits") || "[]")[0]; return { from: o?.from, top: o?.wear?.top, dye: o?.dye?.top, button: document.querySelector(".race-list .keep")?.textContent, keys: Object.keys(o ?? {}).sort().join() }; });
  check(kept && kept.from === "Shay" && kept.top === "tee" && kept.dye === 11538480 && kept.button === "Kept" && kept.keys === "dye,from,wear", `the guest keeps the host's outfit, with the host's name (${JSON.stringify(kept)})`);
  if (process.env.SHOT) await gb.screenshot({ path: process.env.SHOT }).catch(() => {});
  // Two games drawing at once on a test machine without a graphics card: draw them very small.
  for (const g of [ga, gb]) await g.setViewportSize({ width: 320, height: 200 }).catch(() => {});
  // The lobby (0.75.0): the guest readies up from the big button; the host sees it on the pads and on Start.
  await gb.evaluate(() => document.querySelector('[data-race="ready"]').click());
  await ga.waitForFunction(() => window.__race.allReady && window.__race.racers.size === 2 && /2 of 2 ready/.test(document.querySelector('[data-race="start"]')?.textContent ?? "") && /Ready/.test(document.querySelector("#lobby-tags")?.textContent ?? ""), null, { timeout: 90000, polling: 250 });
  check(true, "the guest is ready, and the host sees it");
  const bestBefore = await ga.evaluate(() => localStorage.getItem("parkour-run"));
  // The host picks one place (the first) and starts. Both run it under a script (no mouse here).
  await ga.evaluate(() => { const s = document.querySelector("#race-what"); s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await wait(300);
  await ga.evaluate(() => document.querySelector('[data-race="start"]').click());
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "count" || window.__race.phase === "racing", null, { timeout: 90000, polling: 250 });
  check(true, "the host started it and both are in the count");
  for (const g of [ga, gb]) await g.evaluate(() => window.__parkour.setInput({ forward: 0 }));
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "racing", null, { timeout: 90000, polling: 250 });
  await wait(1500);
  const sa = await state(ga), sb = await state(gb);
  check(sa.racers.find((r) => r.id !== 0)?.heard && sb.racers.find((r) => r.id === 0)?.heard, `each hears where the other is (${JSON.stringify(sa.racers)} / ${JSON.stringify(sb.racers)})`);
  check(await gb.evaluate(() => window.__course && [...document.querySelectorAll("#race-hud div")].length === 2), "the standings are on screen while racing");
  // To the line: the guest first, then the host.
  const cross = (g) => g.evaluate(() => { const f = window.__course.course.finish, m = window.__parkour.mover; m.teleport(m.feet.clone().set((f.x0 + f.x1) / 2, f.y + 0.1, f.z - 1.5)); });
  await cross(gb);
  await gb.waitForFunction(() => window.__race.racers.get(window.__race.id).time !== null, null, { timeout: 90000, polling: 250 });
  await ga.waitForFunction(() => [...window.__race.racers.values()].some((r) => r.id !== 0 && r.time !== null), null, { timeout: 90000, polling: 250 });
  check((await state(ga)).phase === "racing", "the guest is through and the host is told; the race goes on until everyone is");
  // Over the line, the guest's runner does its emote where the host can see it (the key came in its look).
  await ga.waitForFunction(() => [...window.__course.others.values()].some((o) => o.cheered && (o.fig.cheering || o.fig.cheers > 0)), null, { timeout: 60000, polling: 100 }).catch(async (e) => {
    console.log("     (no emote seen:", JSON.stringify(await ga.evaluate(() => ({ index: window.__course.index, phase: window.__race.phase, live: window.__race.live, others: [...window.__course.others.values()].map((o) => ({ cheered: o.cheered ?? null, seen: o.seen, cheering: o.fig.cheering, cheers: o.fig.cheers })), racers: [...window.__race.racers.values()].map((r) => ({ id: r.id, place: r.place, time: r.time, ago: Math.round(performance.now() - r.heard), emote: r.look.emote, figure: r.look.figure })) }))), ")");
    throw e;
  });
  check((await ga.evaluate(() => [...window.__race.racers.values()].find((r) => r.id !== 0).look.emote)) === "armsup", "the guest's runner does its emote over the line, in the host's game");
  await wait(1200);
  await cross(ga);
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "done", null, { timeout: 90000, polling: 250 });
  const ra = await ga.evaluate(() => window.__race.standings().map((r) => [r.name, r.time])), rb = await gb.evaluate(() => window.__race.standings().map((r) => [r.name, r.time]));
  check(JSON.stringify(ra) === JSON.stringify(rb) && ra[0][0] === "Jooka" && ra[1][0] === "Shay" && ra[0][1] < ra[1][1], `both have the same result, the guest first (${JSON.stringify(ra)})`);
  check((await ga.evaluate(() => localStorage.getItem("parkour-run"))) === bestBefore, "the race did not touch the best time");
  // Done together: each one's book of challenges is told that a race was finished with a friend, and only the
  // one who was first that a race was won (today's optional challenge with friends counts one of these, some days).
  const told = [];
  for (const g of [ga, gb]) told.push(await g.evaluate(() => { const b = JSON.parse(localStorage.getItem("runaway-challenges") || "{}"); return { raced: b.friend?.ev?.raced ?? 0, won: b.friend?.ev?.won ?? 0, surf: b.friend?.ev?.surfraced ?? 0, day: b.friend?.id === b.day?.id }; }));
  check(told.every((t) => t.raced === 1 && t.surf === 0 && t.day) && told[0].won === 0 && told[1].won === 1, `both finished a race with a friend, and the guest, who was first, won one (${JSON.stringify(told)})`);
  // Again, then the host leaves: the guest is told.
  await ga.evaluate(() => { window.__parkour.setInput(null); window.__menu.menu.show("race"); document.querySelector('[data-race="again"]').click(); });
  await gb.waitForFunction(() => window.__race.phase === "room" && [...window.__race.racers.values()].every((r) => r.time === null), null, { timeout: 90000, polling: 250 });
  check(true, "race again: both are back in the room");
  // The party moves (0.74.0): the host picks Surf; the host's page moves and takes the room back, and the guest follows
  // to the surf page and into the same room, nobody closing the game or inviting again.
  const roomCode = await ga.evaluate(() => window.__race.code);
  await ga.evaluate(() => { window.__menu.menu.show("race"); document.querySelector('[data-race="modes"]').click(); document.querySelector('[data-pick="surfrace"]').click(); });
  for (const g of [ga, gb]) await g.waitForURL(/mode=surf/, { timeout: 90000, waitUntil: "commit" });
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race?.phase === "room", null, { timeout: 120000, polling: 500 });
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.racers.size === 2, null, { timeout: 60000, polling: 500 });
  const moved = await Promise.all([ga, gb].map((g) => g.evaluate(() => ({ code: window.__race.code, host: window.__race.host, surf: window.__race.surf, n: window.__race.racers.size }))));
  check(moved[0].code === roomCode && moved[1].code === roomCode && moved[0].host && !moved[1].host && moved.every((m) => m.surf && m.n === 2), "the party moved to Surf together, the same room, the same host: " + JSON.stringify(moved));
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
console.log(failed ? "runaway race: FAILED" : "runaway race: ok");
process.exit(failed ? 1 : 0);
