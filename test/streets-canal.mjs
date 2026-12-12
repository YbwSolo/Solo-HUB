// ThaStreetsOfLondon, Canal Side, played from the hub: the chapter picker, chapter two from its cutscene to Twice
// and the result, the way out of Dead End on a moped, the canal that cannot be got into, the people out there,
// and what a sale pays that far from the lock-up.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/streets-canal.mjs
// That every place can be walked to and that the district is closed in is mods/streets/scripts/canal-checks.ts.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-streets-canal-"));
const app = await electron.launch({ args: [root, "--no-sandbox"], env: { ...process.env, SOLO_USER_DATA: path.join(tmp, "data"), SOLO_GAMES_DIR: path.join(tmp, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" } });
let failed = false;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed = true; };
try {
  const page = await app.firstWindow();
  await page.waitForSelector("#firstName");
  await page.keyboard.type("Tester");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.click('#dock [data-view="games"]');
  const [ink] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:tha-streets-of-london"] .btn.primary')]);
  const errors = []; ink.on("pageerror", (e) => errors.push(String(e.message || e)));
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  const load = async () => {
    await ink.evaluate(() => { location.href = location.href.replace(/\?.*$/, "") + "?mode=zombies&probe=1"; });
    await ink.waitForFunction(() => !!window.__deadInk && !!window.__deadInk.mission.ready, null, { timeout: 90000 });
    await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
    await ink.waitForTimeout(2500);
  };
  await load();
  const until = (test, arg, timeout = 60000) => ink.waitForFunction(test, arg, { timeout }).then(() => true, () => false);
  const wait = (ms) => ink.waitForTimeout(ms);
  const toStart = () => ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 + 49, 0.1, 11)); m.player.world.refresh(); });

  // Chapter one done: chapter two is next, and wants a bigger name and the place done up first.
  await ink.evaluate(() => { localStorage.setItem("dead-ink-story", JSON.stringify({ chapter: "canal-side", stage: 0, best: { "dead-end": "B" }, prologue: true })); localStorage.setItem("dead-ink-crew", "Test Crew"); });
  await load();
  const steps = await ink.evaluate(() => [...document.querySelectorAll(".streets-steps li")].map((li) => li.className + ":" + li.textContent).join(" / "));
  check(/Dead End/.test(steps) && /Canal Side/.test(steps), `the menu lists the chapters, chapter one done (${steps})`);
  await ink.click("#walk-start");
  check(await until(() => window.__deadInk.player.playing && window.__deadInk.mission.story.phase === "roam" && window.__deadInk.mission.story.chapter.id === "canal-side"), "Play puts you on the roads, with chapter two next");
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.trade.state.sales = 3; });
  await toStart(); await wait(2500);
  const shut = await ink.evaluate(() => ({ phase: window.__deadInk.mission.story.phase, panel: document.querySelector(".getback").textContent }));
  check(shut.phase === "roam" && /level 2/.test(shut.panel) && /Done Up/.test(shut.panel), `with a small name and the bare lock-up, chapter two stays shut (${JSON.stringify(shut)})`);
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 24, 0.1, 11 + 12)); m.player.world.refresh(); m.trade.state.sales = 12; m.trade.state.cash = 1000; });
  await wait(1000);
  check(await ink.evaluate(() => (window.__deadInk.mission.tradeDo({ a: 'house' }), window.__deadInk.mission.trade.state.house === 1)), "the place is done up");
  await wait(1000);
  await toStart();

  // Chapter two.
  check(await until(() => { const m = window.__deadInk.mission; return m.story.phase === "intro" && m.story.chapter.id === "canal-side" && /Chapter 2/.test(document.querySelector(".story-card").textContent) && /Canal Side/.test(document.querySelector(".story-card").textContent); }), "now walking to its start opens chapter two's cutscene");
  await ink.keyboard.press("Enter");
  check(await until(() => window.__deadInk.mission.story.phase === "go" && !window.__deadInk.mission.player.movementLocked), "Enter skips it");
  const go = await ink.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; m.invincible = true; m.updateGuide(0); return { x: Math.round(p.x - 256), z: Math.round(p.z - 11), guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent).join(" / ") }; });
  check(go.x >= 2 && go.x <= 12 && Math.abs(go.z) <= 5 && /Walk the High Road/.test(go.guide), `you start at the top of the High Road, just out of Dead End (${JSON.stringify(go)})`);

  const bring = () => ink.evaluate(() => { const m = window.__deadInk.mission, d = m.director, p = m.player.body.position; const z = d.zombies.filter((z) => z.state === "chase").sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0]; if (!z) return null; const f = m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize(); d.relocate(z, p.clone().addScaledVector(f, 1.6)); return { id: z.id }; });
  const clear = async (stage, at) => {
    await ink.evaluate(([x, z]) => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 + x, 0, 11 + z)); m.player.world.refresh(); }, at);
    if (!await until((n) => window.__deadInk.mission.story.stage === n && window.__deadInk.mission.story.phase === "fight", stage)) return false;
    for (let i = 0; i < 500; i++) {
      const state = await ink.evaluate((n) => { const m = window.__deadInk.mission, s = m.story; s.heat.boil = 9; for (const z of m.director.zombies) if (z.state === "chase" && z.health > 200) z.health = Math.min(z.health, 150); return { on: s.stage === n && s.phase === "fight", alive: m.director.aliveCount }; }, stage);
      if (!state.on) return true;
      if (state.alive && await bring()) await ink.evaluate(() => { const m = window.__deadInk.mission; if (m.bladeWait <= 0 && !m.bladeLand) m.bladeWant = true; });
      await wait(400);
    }
    return false;
  };
  // The parade: they come up the road and out of the alley by themselves.
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 + 105, 0, 11)); m.player.world.refresh(); });
  check(await until(() => window.__deadInk.mission.story.phase === "fight" && window.__deadInk.mission.director.aliveCount >= 4), "on the parade the fight starts, and they come");
  const far = await ink.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; return m.director.zombies.filter((z) => z.state === "chase").map((z) => ({ id: z.id, d: z.position.distanceTo(p), kind: z.goon })); });
  check(far.length >= 4 && far.every((z) => z.d > 6 && z.kind === "younger") && await until((far) => { const m = window.__deadInk.mission, p = m.player.body.position; return far.some((f) => { const z = m.director.zombies.find((z) => z.id === f.id); return z && z.position.distanceTo(p) < f.d - 2.5; }); }, far, 90000),
    `from the alley and along the road, on their own feet (${far.map((z) => Math.round(z.d)).join(", ")} m away at first)`);
  check(await clear(0, [105, 0]), "the parade is held, both waves");
  check(await clear(1, [164, 0]), "the arches are cleared");
  check(await clear(2, [213, 14]), "the towpath is held");
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 + 213, 0, 11 + 42)); m.player.world.refresh(); });
  check(await until(() => window.__deadInk.mission.director.zombies.some((z) => z.state === "chase" && z.goon === "boss")), "on the wharf, Twice comes out of the warehouse");
  check(/Twice/.test(await ink.evaluate(() => document.body.textContent)), "under his own name");
  check(await clear(3, [213, 42]), "and Twice goes down");
  check(await until(() => window.__deadInk.mission.story.phase === "outro"), "the chapter's last cutscene plays");
  await ink.keyboard.press("Enter");
  check(await until(() => window.__deadInk.mission.story.phase === "done" && /Canal Side belongs to Test Crew/.test(document.querySelector(".story-result").textContent)), "then the result: Canal Side is the crew's");
  const mark = await ink.evaluate(() => ({ mark: document.querySelector(".story-result .mark").textContent, save: JSON.parse(localStorage.getItem("dead-ink-story")) }));
  check(/^[SABCD]$/.test(mark.mark) && mark.save.best["canal-side"] === mark.mark && mark.save.best["dead-end"] === "B" && mark.save.chapter === "the-get-back", `its mark is kept beside chapter one's, and the get back is next (${JSON.stringify(mark)})`);

  // The Roads, out there: after the result, the game goes on.
  await ink.evaluate(() => { window.__deadInk.mission.story.doneFor = 6.9; });
  check(await until(() => window.__deadInk.mission.story.phase === "roam" && window.__deadInk.mission.trade.active && window.__deadInk.mission.bikes.active), "back on the roads");
  await ink.evaluate(() => { window.__deadInk.mission.invincible = true; });
  // Out of Dead End on the moped: through its east side and down the High Road.
  await ink.evaluate(() => { const m = window.__deadInk.mission, b = m.bikes; m.bikeOn(); m.player.body.teleport(new b.at.constructor(213 + 30, 0.1, 11)); b.state.heading = b.state.course = Math.PI / 2; b.state.speed = 12; m.player.pressed.add("KeyW"); });
  check(await until(() => { const b = window.__deadInk.mission.bikes; return b.riding && b.at.x > 256 + 25 && Math.abs(b.at.z - 11) < 4.5; }, null, 120000), "the moped goes out through Dead End's east side and down the High Road");
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.pressed.clear(); m.bikeOff(); });
  // The canal: nobody walks into it, off the towpath or the wharf.
  const wet = await ink.evaluate(async () => {
    const m = window.__deadInk.mission, body = m.player.body, V = body.position.constructor, out = [];
    for (const [x, z, way] of [[100, 17, 1], [100, 27.2, -1], [180, 17, 1]]) {
      body.teleport(new V(256 + x, 0.1, 11 + z)); m.player.world.refresh();
      for (let i = 0; i < 90; i++) body.update(1 / 30, new V(0, 0, way), true);
      out.push(+(body.position.z - 11).toFixed(2));
    }
    return out;
  });
  check(wet[0] < 18.2 && wet[1] > 25.8 && wet[2] < 18.2, `the railings stop anyone at the water's edge, from either bank (${wet.join(", ")})`);
  const jump = await ink.evaluate(() => { const m = window.__deadInk.mission, body = m.player.body, V = body.position.constructor; body.teleport(new V(256 + 60, 0.1, 11 + 17)); m.player.world.refresh(); for (let i = 0; i < 8; i++) body.update(1 / 60, new V(0, 0, 0), false);
    let top = 0; for (let n = 0; n < 4; n++) { body.jump(); for (let i = 0; i < 60; i++) { body.update(1 / 60, new V(0, 0, 1), true); top = Math.max(top, body.position.y); } } return { z: +(body.position.z - 11).toFixed(2), top: +top.toFixed(2) }; });
  check(jump.z < 18.2 && jump.top > 0.6, `and a running jump does not clear them (${JSON.stringify(jump)})`);
  // The people are out here too.
  check(await until(() => window.__deadInk.mission.people.walkers.length === 11, null, 60000), "eleven people are about now");
  const spread = await ink.evaluate(() => window.__deadInk.mission.people.walkers.filter((w) => w.at.x > 256).length);
  check(spread >= 2, `some of them down the High Road (${spread})`);
  // A sale out here pays for the ride.
  const sale = await ink.evaluate(() => { const m = window.__deadInk.mission, s = m.trade.state; s.sales = 0; s.carry[m.coop.id] = { bags: 6, worth: 120 }; s.customers = [{ spot: 10, want: 2, left: 100, look: 77 }]; return true; });
  check(sale && await until(() => { const t = window.__deadInk.mission.trade; return !![...t.people.values()][0]?.avatar.actor; }, null, 60000), "somebody asks outside the shops");
  // Since 0.9.0 a customer may pull a blade instead of paying: here the dice say he pays.
  const paid = await ink.evaluate(() => { const random = Math.random; Math.random = () => 0.99; try { return (() => { const m = window.__deadInk.mission, t = m.trade, p = t.people.get(10), before = t.state.cash; const label = m.player.actions.extraTargets().find((x) => /^Sell/.test(x.label))?.label ?? ""; m.tradeDo({ a: "sell", i: 10 });
    return { label, got: t.state.cash - before, x: Math.round(p.at.x - 213), z: +(p.at.z - 11).toFixed(1) }; })(); } finally { Math.random = random; } });
  check(paid.label === "Sell 2 · £54" && paid.got === 54 && paid.x === 150 && Math.abs(paid.z + 6.5) < 1, `two bags that are £40 by the lock-up are £54 out here (${JSON.stringify(paid)})`);
  check(errors.length === 0, `no errors on the page (${errors.slice(0, 3).join(" | ") || "none"})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  app.process().kill();
}
console.log(failed ? "streets canal FAILED" : "streets canal ok");
process.exit(failed ? 1 : 0);
