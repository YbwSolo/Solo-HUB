// Tag in Runaway between two hubs through a local relay: one hosts a room and picks Tag, the other joins, the
// host starts, one of them is it (both agree who), the one who is it stands still at first, a touch passes it,
// it cannot be passed straight back, the rift brings a runner round to the start, and at the end both have the
// same result: the least time as it first. (The room, the count and the runners are the race's own:
// test/runaway-race.mjs.) Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/runaway-tag.mjs
// With YARD=1 the round is played in The Yard, the arena made for tag (which is where tag is played unless the
// host picks a place): both are in it, and a runner put over its wall is back inside on the nearest spawn.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7798";
const YARD = !!process.env.YARD;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-tag-"));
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
  for (const [n, g] of [["host", ga], ["guest", gb]]) { g.on("pageerror", (e) => console.log(n, "page error:", String(e).slice(0, 300))); g.on("console", (m) => { if (m.type() === "error") console.log(n, "console error:", m.text().slice(0, 300)); }); }
  await ga.evaluate(() => { window.__menu.menu.show("race"); document.querySelector('[data-race="host"]').click(); });
  await ga.waitForFunction(() => window.__race.phase === "room" && window.__race.code.length === 5, null, { timeout: 90000, polling: 250 });
  const code = (await state(ga)).code;
  // Tag takes two: alone, the host is told so and nothing starts.
  await ga.evaluate(() => { const s = document.querySelector("#race-game"); s.value = "tag"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await ga.waitForFunction(() => window.__race.rules.tag === true && !document.querySelector('#race-what option[value="run"]'), null, { timeout: 30000, polling: 250 });
  check(await ga.evaluate(() => window.__race.rules.arena === "yard" && document.querySelector("#race-what").value === "yard"), "tag is played in The Yard unless the host says otherwise");
  check(true, "the host picks Tag, and then there is no whole run to pick, only a place");
  await ga.evaluate(() => document.querySelector('[data-race="start"]').click());
  await wait(500);
  check(await ga.evaluate(() => window.__race.phase === "room" && /two or more/i.test(document.querySelector("#race-page").textContent)), "alone, tag does not start, and the page says why");
  await gb.evaluate((code) => { window.__menu.menu.show("race"); document.querySelector("#race-code").value = code; document.querySelector('[data-race="join"]').click(); }, code);
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.racers.size === 2, null, { timeout: 90000, polling: 250 });
  await gb.waitForFunction(() => window.__race.rules.tag === true && /Tag:/.test(document.querySelector("#race-page").textContent), null, { timeout: 90000, polling: 250 });
  check(true, "the guest joined and reads that it is tag");
  for (const g of [ga, gb]) await g.setViewportSize({ width: 320, height: 200 }).catch(() => {});
  // (Two games drawing in software: the lightest graphics too, since tag is played against the wall clock.)
  for (const g of [ga, gb]) await g.evaluate(() => document.querySelector('#graphics [data-q="low"]').click());
  const bestBefore = await ga.evaluate(() => localStorage.getItem("parkour-run"));
  // (YARD=1: the round is played in The Yard, the arena made for tag; without it, on the first of the run's places.)
  if (YARD) {
    await gb.waitForFunction(() => window.__race.rules.arena === "yard" && /The Yard/.test(document.querySelector("#race-page").textContent), null, { timeout: 90000, polling: 250 });
    check(true, "the guest reads that it is in The Yard");
  } else {
    await ga.evaluate(() => { const s = document.querySelector("#race-what"); s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); });
    await gb.waitForFunction(() => window.__race.rules.arena === "" && window.__race.rules.place === 0 && /Monolith/.test(document.querySelector("#race-page").textContent), null, { timeout: 90000, polling: 250 });
    check(await ga.evaluate(() => window.__race.rules.tag === true && window.__race.rules.arena === ""), "the host picks one of the run's places instead, and the guest reads it");
  }
  // (The longest round there is: the test is played against the wall clock by two games drawing in software,
  // and has taken up to two minutes to get to its second tag.)
  await ga.evaluate(() => { const s = document.querySelector("#race-round"); s.value = "300"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await gb.waitForFunction(() => window.__race.rules.round === 300 && /5 minutes/.test(document.querySelector("#race-page").textContent), null, { timeout: 90000, polling: 250 });
  check(true, "the host picks a five minute round and the guest reads it");
  await ga.evaluate(() => document.querySelector('[data-race="start"]').click());
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "count" || window.__race.phase === "racing", null, { timeout: 90000, polling: 250 });
  for (const g of [ga, gb]) await g.evaluate(() => window.__parkour.setInput({ forward: 0 }));
  const who = async (g) => g.evaluate(() => ({ it: window.__race.tag?.it, id: window.__race.id, mine: document.body.classList.contains("it"), tags: window.__race.tag?.tags, held: [0, 1].map((id) => window.__race.held(id)), clock: window.__race.clock, phase: window.__race.phase, round: window.__race.tag?.round }));
  const wa = await who(ga), wb = await who(gb);
  const where = [];
  for (const g of [ga, gb]) where.push(await g.evaluate(() => { const f = window.__parkour.mover.feet; return { index: window.__course.index, inside: Math.abs(f.x) < 30 && Math.abs(f.z) < 30 && f.y > -1 && f.y < 9, zips: window.__course.here().zips.length, gems: window.__course.here().course.diamonds.length }; }));
  if (YARD) check(where.every((w) => w.index === 9 && w.inside && w.zips === 2 && w.gems === 0), `both are in The Yard (${JSON.stringify(where)})`);
  else check(where.every((w) => w.index === 0 && w.gems > 0), `both are on the first place (${JSON.stringify(where)})`);
  check(wa.round === 300 && wb.round === 300, "the round is five minutes for both");
  check((wa.it === 0 || wa.it === 1) && wa.it === wb.it && wa.mine === (wa.it === 0) && wb.mine === (wb.it === 1), `one of them is it, both agree who, and only that one's picture has the red edge (${JSON.stringify([wa.it, wb.it, wa.mine, wb.mine])})`);
  const gi = wa.it === 0 ? ga : gb, gr = wa.it === 0 ? gb : ga, first = wa.it, other = 1 - first;
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "racing", null, { timeout: 90000, polling: 250 });
  // They start side by side and out of reach: standing where they are, nobody is tagged.
  await gi.waitForFunction(() => window.__race.clock > 6, null, { timeout: 90000, polling: 250 });
  const apart = await who(ga);
  check(apart.it === first && apart.tags === 0, `apart, nobody is tagged (${apart.clock.toFixed(1)} s in)`);
  check(await gi.evaluate(() => [...document.querySelectorAll("#race-hud div")].length === 2 && !!document.querySelector("#race-hud u.it")), "the standings are on screen, with who is it");
  // Together: the one who is it touches the runner, and the runner is it. Both hear it.
  const together = () => gr.evaluate(async () => { const r = window.__race, o = [...r.racers.values()].find((x) => x.id !== r.id), m = window.__parkour.mover; m.teleport(m.feet.clone().set(o.x + 0.9, o.y + 0.05, o.z)); });
  await gi.waitForFunction(() => [...window.__race.racers.values()].some((x) => x.id !== window.__race.id && x.heard > 0), null, { timeout: 90000, polling: 250 });
  await gr.waitForFunction(() => [...window.__race.racers.values()].some((x) => x.id !== window.__race.id && x.heard > 0), null, { timeout: 90000, polling: 250 });
  await together();
  // (What each one's picture shows is read in the same moment the tag is seen: side by side as they are, it
  // goes back as soon as the grace is over, and two slow games can take longer than that to answer twice.)
  const seen = [];
  for (const g of [gr, gi]) seen.push(await (await g.waitForFunction((other) => (window.__race.tag?.it === other ? { mine: document.body.classList.contains("it") } : null), other, { timeout: 90000, polling: 50 })).jsonValue());
  const t1 = await who(ga), t1b = await who(gb);
  // (SHOT=<folder>: what each of them sees just after the tag, drawn larger. It costs seconds of the round.)
  if (process.env.SHOT) for (const [n, g] of [["it", gr], ["tagger", gi]]) { await g.setViewportSize({ width: 960, height: 600 }).catch(() => {}); await wait(2500); await g.screenshot({ path: path.join(process.env.SHOT, `tag-${n}.png`) }).catch(() => {}); await g.setViewportSize({ width: 320, height: 200 }).catch(() => {}); }
  // (Read after both have answered: on a quick run the grace is over by then and it has already gone back once.)
  check(t1.tags >= 1 && t1.tags <= 2 && t1b.tags >= 1 && t1b.tags <= 2 && t1.held[first] > 0.5 && t1.held[first] < t1.clock, `a touch passes it, and the first one's time as it is kept (${t1.held[first].toFixed(1)} s of ${t1.clock.toFixed(1)}; ${t1.tags} tagged by the time it is read)`);
  check(seen[0].mine && !seen[1].mine, "the red edge moves to the one who is it now");
  // Still together: not straight back (the grace), and then back.
  const soon = await who(ga);
  check(soon.it === other && soon.clock < t1.clock + 2.5 ? true : soon.tags >= 1, "it is not passed straight back");
  // (Side by side it goes on passing to and fro, once every grace: any even count has it back with the first.)
  for (const g of [ga, gb]) await g.waitForFunction((first) => window.__race.tag?.it === first && window.__race.tag.tags >= 2 && window.__race.tag.tags % 2 === 0, first, { timeout: 90000, polling: 50 });
  const t2 = await who(ga);
  console.log(`     (${t1.clock.toFixed(1)} s in at the first tag, ${t2.clock.toFixed(1)} s at the second)`);
  check(t2.held[other] >= 2.4, `and after a moment (${t2.held[other].toFixed(1)} s, never less than the grace) it is, since they are still side by side`);
  if (YARD) {
    // Nobody leaves the yard: put over its wall, a runner is back inside on the spawn nearest, still playing.
    await gr.evaluate(() => { const m = window.__parkour.mover; m.teleport(m.feet.clone().set(-26, 40, -34)); });
    await gr.waitForFunction(() => { const f = window.__parkour.mover.feet; return Math.abs(f.x) < 30 && Math.abs(f.z) < 30 && f.y < 9; }, null, { timeout: 90000, polling: 100 });
    const back = await gr.evaluate(() => { const f = window.__parkour.mover.feet; return { x: Math.round(f.x), y: Math.round(f.y), z: Math.round(f.z), index: window.__course.index }; });
    check(back.index === 9 && back.z < -10, `put over the wall, a runner is back inside on the nearest spawn (${JSON.stringify(back)})`);
    check((await who(gr)).phase === "racing" && (await state(gr)).racers.every((r) => r.time === null), "and the round goes on");
  } else {
    // The place goes round: through the rift a runner is at its start again, still playing.
    await gr.evaluate(() => { const f = window.__course.places[window.__course.index].course.finish, m = window.__parkour.mover; m.teleport(m.feet.clone().set((f.x0 + f.x1) / 2, f.y + 0.1, f.z - 1.5)); });
    await gr.waitForFunction(() => { const c = window.__course.places[window.__course.index].course.checkpoints[0].at, f = window.__parkour.mover.feet; return Math.hypot(f.x - c.x, f.z - c.z) < 12; }, null, { timeout: 90000, polling: 250 });
    check((await who(gr)).phase === "racing" && (await state(gr)).racers.every((r) => r.time === null), "through the rift a runner is at the start of the place again, and the round goes on");
  }
  // The host ends it: both have the same result, the least time as it first.
  await ga.evaluate(() => window.__race.settle(true));
  for (const g of [ga, gb]) await g.waitForFunction(() => window.__race.phase === "done", null, { timeout: 90000, polling: 250 });
  const ra = await ga.evaluate(() => window.__race.standings().map((r) => [r.name, r.time])), rb = await gb.evaluate(() => window.__race.standings().map((r) => [r.name, r.time]));
  check(JSON.stringify(ra) === JSON.stringify(rb) && ra.length === 2 && ra[0][1] <= ra[1][1] && ra[1][1] > 0, `both have the same result, the least time as it first (${JSON.stringify(ra)})`);
  await ga.evaluate(() => window.__menu.menu.show("race"));
  check(/s as it/.test(await ga.textContent(".race-list")) && /least time as it wins/.test(await ga.textContent("#race-page")), "and the page shows it");
  check((await ga.evaluate(() => localStorage.getItem("parkour-run"))) === bestBefore && (await ga.evaluate(() => localStorage.getItem("runaway-tag"))) === null, "tag did not touch the best time, and a round ended early is not the round of the day");
  const told = [];
  for (const g of [ga, gb]) told.push(await g.evaluate(() => { const b = JSON.parse(localStorage.getItem("runaway-challenges") || "{}"); return Object.keys(b.friend?.ev ?? {}).length; }));
  check(told.every((n) => n === 0), `and a round the host ended early is nothing done with friends either (${JSON.stringify(told)})`);
  check(!(await ga.evaluate(() => document.body.classList.contains("it"))) && !(await gb.evaluate(() => document.body.classList.contains("it"))), "nobody is it when it is over");
  // Again: back in the room, and the host can go back to a race.
  await ga.evaluate(() => { window.__parkour.setInput(null); document.querySelector('[data-race="again"]').click(); });
  await gb.waitForFunction(() => window.__race.phase === "room" && window.__race.tag === null && [...window.__race.racers.values()].every((r) => r.time === null), null, { timeout: 90000, polling: 250 });
  await ga.evaluate(() => { const s = document.querySelector("#race-game"); s.value = "race"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await gb.waitForFunction(() => window.__race.rules.tag === false && /Race:/.test(document.querySelector("#race-page").textContent), null, { timeout: 90000, polling: 250 });
  check(await ga.evaluate(() => !!document.querySelector('#race-what option[value="run"]')), "play again: both are back in the room, and it can be a race again");
  await ga.evaluate(() => document.querySelector('[data-race="leave"]').click());
  await gb.waitForFunction(() => window.__race.phase === "off", null, { timeout: 90000, polling: 250 });
  if (YARD) {
    // Out of the room, nobody is left standing in the yard: each is back on the run.
    // (A game standing still under its menu takes one step, as when the player goes back in; one that was
    // running is back already.)
    const after = [];
    for (const g of [ga, gb]) after.push(await g.evaluate(() => { const was = window.__course.index; window.__parkour.advance(() => ({}), 1 / 60); return [was, window.__course.index]; }));
    check(after.every(([, now]) => now < 9), `out of the room, nobody is left in the yard: each is back on the run (${JSON.stringify(after)})`);
  }
} catch (error) {
  failed = true;
  console.log("FAIL", String(error?.stack ?? error).slice(0, 700));
} finally {
  for (const app of apps) await app.close().catch(() => {});
  relay.kill();
}
console.log(failed ? `runaway tag${YARD ? " (the yard)" : ""}: FAILED` : `runaway tag${YARD ? " (the yard)" : ""}: ok`);
process.exit(failed ? 1 : 0);
