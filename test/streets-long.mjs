// ThaStreetsOfLondon: a long blade is held and swung its own way. The machete is equipped through the saved profile.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/streets-long.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-streets-long-"));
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
  await ink.evaluate(() => { localStorage.setItem("dead-ink-profile", JSON.stringify({ version: 3, equipped: { knife: "machete" } })); location.href = location.href.replace(/\?.*$/, "") + "?mode=zombies&probe=1"; });
  await ink.waitForFunction(() => !!window.__deadInk, null, { timeout: 60000 });
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  await ink.waitForTimeout(2500);
  const until = (test, arg, timeout = 60000) => ink.waitForFunction(test, arg, { timeout }).then(() => true, () => false);
  await ink.click("#walk-start");
  await ink.waitForFunction(() => window.__deadInk.player.playing, null, { timeout: 15000 });
  await until(() => window.__deadInk.mission.story.phase === "roam");
  await ink.keyboard.press("Space");
  // Chapter one opens with a name on the estate (three sales); walking to its start begins it.
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.trade.state.sales = Math.max(3, m.trade.state.sales); });
  await ink.waitForTimeout(1000);
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 37, 0.1, 11)); m.player.world.refresh(); });
  await until(() => window.__deadInk.mission.story.phase === "intro");
  await ink.keyboard.press("Enter");
  check(await until(() => { const m = window.__deadInk.mission; return m.story.phase === "go" && m.arm === "long" && m.weapons.stance === "long" && m.weapons.knifeModel?.name === "Knife: machete" && /Machete/i.test(document.querySelector(".story-arm").textContent); }), "with the machete equipped the hold is the long blade's, and the screen names it");
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.player.body.teleport(new m.player.body.position.constructor(213 - 25, 0, 11 - 6)); m.player.world.refresh(); });
  await until(() => window.__deadInk.mission.story.phase === "fight" && window.__deadInk.mission.director.aliveCount >= 3);
  await ink.evaluate(() => { const m = window.__deadInk.mission; for (const z of m.director.zombies) if (z.state === "chase") z.health = z.maxHealth = 5000; });
  const settle = () => until(() => window.__deadInk.mission.bladeLand === null && window.__deadInk.mission.bladeWait <= 0 && window.__deadInk.mission.weapons.bladeMove === null, null, 20000);
  const bring = () => ink.evaluate(() => { const m = window.__deadInk.mission, d = m.director, p = m.player.body.position; const z = d.zombies.filter((z) => z.state === "chase").sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0]; const f = m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize(); d.relocate(z, p.clone().addScaledVector(f, 2.6)); return z.id; });
  const dealt = [];
  for (let i = 0; i < 3; i++) {
    const id = await bring();
    const before = await ink.evaluate((id) => window.__deadInk.mission.director.zombies.find((z) => z.id === id).health, id);
    await ink.evaluate(() => { window.__deadInk.mission.bladeWant = true; });
    await until(() => window.__deadInk.mission.bladeLand !== null || window.__deadInk.mission.bladeWait > 0, null, 8000);
    await settle();
    dealt.push(await ink.evaluate(([id, before]) => before - window.__deadInk.mission.director.zombies.find((z) => z.id === id).health, [id, before]));
  }
  check(JSON.stringify(dealt) === "[100,80,90]", `a chop, a flat slash and a rising cut, each from 2.6 metres, where a knife would not reach (${JSON.stringify(dealt)})`);
  const id = await bring();
  const before = await ink.evaluate((id) => window.__deadInk.mission.director.zombies.find((z) => z.id === id).health, id);
  await ink.evaluate(() => { window.__deadInk.mission.bladePress = 0.25; });
  check(await until(() => window.__deadInk.mission.weapons.bladeMove === "hold", null, 10000), "held, it goes up over the head");
  await settle();
  const over = await ink.evaluate(([id, before]) => before - window.__deadInk.mission.director.zombies.find((z) => z.id === id).health, [id, before]);
  check(over === 210, `and comes down with everything (${over})`);
  check(errors.length === 0, `no errors on the page (${errors.slice(0, 3).join(" | ") || "none"})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  app.process().kill();
}
console.log(failed ? "streets long FAILED" : "streets long ok");
process.exit(failed ? 1 : 0);
