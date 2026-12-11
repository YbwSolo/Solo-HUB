// Dead Ink's second quest, played from the hub: the seals, the portal, Hell, the Devil, and the ending.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/ink-hell.mjs
// The waits the game makes the player sit through are cut short here (the test machine draws two frames a second).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-hell-"));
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
  const [ink] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:dead-ink"] .btn.primary')]);
  const errors = []; ink.on("pageerror", (e) => errors.push(String(e.message || e)));
  ink.on("console", (m) => { if (/navigation graph was baked for geometry|Shader Error|program not valid/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  await ink.evaluate(() => { location.href = location.href.replace(/\?.*$/, "") + "?mode=zombies&probe=1"; });
  await ink.waitForFunction(() => !!window.__deadInk, null, { timeout: 60000 });
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  await ink.waitForTimeout(2500);
  const until = (test, arg, timeout = 60000) => ink.waitForFunction(test, arg, { timeout }).then(() => true, () => false);
  check(await ink.evaluate(() => /StuckInHell/.test(document.querySelector(".game-pick")?.textContent ?? "")), "the map is called StuckInHell");
  await ink.click("#walk-start");
  await ink.waitForFunction(() => window.__deadInk.player.playing, null, { timeout: 15000 });
  const start = await ink.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; return { step: m.curseStep, seals: m.seals.length, shown: m.seals.filter((s) => s.shown).length, portal: !!m.portal && !m.portal.open, hell: m.inHellNow }; });
  check(start.step === "asleep" && start.seals === 3 && start.shown === 0 && start.portal && !start.hell, `at the start nothing shows: no seals, no portal (${JSON.stringify(start)})`);
  const city = await ink.evaluate(() => { const m = window.__deadInk.mission, gate = m.zones.gates.find((g) => g.spec.id === "city"), p = m.portal.root.position, V = p.constructor; return { gate: gate?.state, cost: gate?.spec.cost, zone: gate?.spec.zone, portal: [Math.round(p.x), Math.round(p.z)], inCity: Math.abs(p.x - 213) < 41 && Math.abs(p.z - 11) < 29, ground: m.graph.nearest(new V(240, 0, 30), 3) >= 0, floor: +m.player.world.floor(new V(213, 1.2, 30), 0.3, 3).toFixed(2), wall: m.player.world.rayDistance(new V(213, 1.2, 11), new V(0, 0, -1), 60) < 31, edge: m.mapBounds.maxX }; });
  check(city.gate === "closed" && city.cost === 2000 && city.zone === "Dead End" && city.inCity && city.ground && Math.abs(city.floor) < 0.2 && city.wall && city.edge > 255, `the city is there behind its gate, solid, in the walking graph, and the portal's place is in it (${JSON.stringify(city)})`);
  check(errors.length === 0, `the map is the map the walking graph was baked for, Hell included (${errors.join(" | ") || "no complaints"})`);

  // Power on: the seals wake.
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.state.points = 2000; m.setPower(true, true); });
  check(await until(() => window.__deadInk.mission.curseStep === "seals" && window.__deadInk.mission.seals.every((s) => s.shown && !s.broken)), "with the power on, three seals are burning");
  // A seal out of reach, or one you cannot pay for, stays whole.
  check(await ink.evaluate(() => window.__deadInk.mission.breakSeal(0)) === false, "a seal across the map cannot be broken from here");
  const near = (what) => ink.evaluate((what) => { const d = window.__deadInk, m = d.mission, t = what === "portal" ? m.portal.root.position : m.seals[what].root.position; m.setDown(t.clone().add(new t.constructor(1.8, 0, 0.4)), t); }, what);
  await near(0);
  await ink.evaluate(() => { window.__deadInk.mission.state.points = 100; });
  check(await ink.evaluate(() => window.__deadInk.mission.breakSeal(0)) === false && await ink.evaluate(() => !window.__deadInk.mission.seals[0].broken), "nor without the points for it");
  await ink.evaluate(() => { window.__deadInk.mission.state.points = 2300; });
  for (const i of [0, 1, 2]) { await near(i); await ink.waitForTimeout(400); await ink.evaluate((i) => window.__deadInk.mission.breakSeal(i), i); }
  const broken = await ink.evaluate(() => { const m = window.__deadInk.mission; return { step: m.curseStep, broken: m.seals.filter((s) => s.broken).length, points: m.state.points, open: m.portal.open, line: m.questLine(0) }; });
  check(broken.step === "portal" && broken.broken === 3 && broken.points === 50 && broken.open && /way down/.test(broken.line ?? ""), `three seals broken and paid for, and the portal opens (${JSON.stringify(broken)})`);

  // Through the portal: a short wait, then Hell.
  await near("portal");
  await ink.waitForTimeout(400);
  check(await ink.evaluate(() => window.__deadInk.mission.usePortal()) === true && await ink.evaluate(() => window.__deadInk.mission.curseStep === "descent"), "stepping in starts the way down");
  await ink.evaluate(() => { window.__deadInk.mission.descent = 0.05; });
  check(await until(() => window.__deadInk.mission.inHellNow && window.__deadInk.mission.curseStep === "devil"), "and you are in Hell");
  const down = await ink.evaluate(() => { const d = window.__deadInk, m = d.mission, p = d.player.body.position; return { from: Math.hypot(p.x - 40, p.z + 150), y: p.y, tint: !!document.querySelector(".hell-tint") || document.body.dataset.reducedMotion === "true", sky: m.scene.background?.getHexString?.(), map: m.minimap?.off, zombies: m.director.zombies.filter((z) => z.state === "chase").length, health: m.state.health }; });
  check(down.from < 20 && Math.abs(down.y) < 0.4 && down.tint && down.sky === "1c0406" && down.map === true && down.zombies === 0, `set down on Hell's floor under a red sky, the compound's dead left behind (${JSON.stringify(down)})`);
  // The fire round the edge burns (the test's player cannot be hurt, so look at what would have been done).
  const burnt = await ink.evaluate(async () => { const d = window.__deadInk, m = d.mission, V = d.player.body.position.constructor; let hurt = 0; const real = m.damage; m.damage = (n, cause) => { if (cause === "gas") hurt += n; }; m.setDown(new V(40, 0, -150 + 25.5), new V(40, 0, -150)); await new Promise((r) => setTimeout(r, 2500)); const inFire = hurt; hurt = 0; m.setDown(new V(40, 0, -150 + 12), new V(40, 0, -150)); await new Promise((r) => setTimeout(r, 2000)); m.damage = real; return { inFire, onFloor: hurt }; });
  check(burnt.inFire > 0 && burnt.onFloor === 0, `the moat of fire burns and the floor does not (${JSON.stringify(burnt)})`);

  // The Devil.
  await ink.evaluate(() => { window.__deadInk.mission.devilTimer = 0.05; });
  check(await until(() => !!window.__deadInk.mission.devil, null, 90000), "the Devil climbs out");
  await ink.waitForTimeout(3000);
  const devil = await ink.evaluate(() => { const m = window.__deadInk.mission, z = m.devil; return { boss: z.boss, devil: z.brute?.devil, editor: z.brute?.editor, health: z.health, from: Math.hypot(z.position.x - 40, z.position.z + 150), horns: !!z.actor.rig.bones.head.getObjectByName("Devil wear"), wings: !!z.actor.rig.bones.chest.getObjectByName("Devil wear"), bar: m.liveBoss() === z, line: m.questLine(0), row: m.director.brutes.columns(z)[1] }; });
  check(devil.boss && devil.devil && devil.editor && devil.health > 3000 && devil.from < 24 && devil.horns && devil.wings && devil.bar && devil.line === "Kill the Devil" && devil.row === 2, `he is the boss, in Hell, in his horns and wings, and guests are told it is him (${JSON.stringify(devil)})`);
  // He hunts across the floor: the walking graph has Hell in it.
  const hunted = await ink.evaluate(async () => { const m = window.__deadInk.mission, z = m.devil, at = z.position.clone(); await new Promise((r) => setTimeout(r, 9000)); return { moved: z.position.distanceTo(at), from: Math.hypot(z.position.x - 40, z.position.z + 150) }; });
  check(hunted.moved > 0.5 && hunted.from < 26, `and he comes for you without leaving it (${JSON.stringify(hunted)})`);

  // Kill him: the curse is lifted, and the ending runs.
  await ink.evaluate(() => { const m = window.__deadInk.mission, z = m.devil; m.director.kill(z); m.killed(z.position.clone(), z); });
  check(await until(() => window.__deadInk.mission.curseStep === "lifted" && window.__deadInk.mission.epilogue.active), "the Devil dead, the ending starts");
  await ink.waitForTimeout(5000);
  const ending = await ink.evaluate(() => { const d = window.__deadInk, m = d.mission, p = d.player.body.position; return { hell: m.inHellNow, tint: !!document.querySelector(".hell-tint"), locked: d.player.movementLocked, hud: document.body.dataset.deadInkEpilogue, people: m.epilogue.people.length, loaded: m.epilogue.people.filter((x) => x.avatar.actor).length, gun: m.weapons.root.visible, at: [Math.round(p.x), Math.round(p.z)], zombies: m.director.zombies.filter((z) => z.state === "chase").length, round: m.rounds.round }; });
  check(!ending.hell && !ending.tint && ending.locked && ending.hud === "true" && ending.people === 8 && ending.loaded === 8 && !ending.gun && ending.zombies === 0, `back under the sky: eight people in the picture, no gun, no HUD, nothing to fight (${JSON.stringify(ending)})`);
  // The people start dark and bent, and wake one at a time into their own clothes.
  await ink.evaluate(() => { window.__deadInk.mission.epilogue.elapsed = 9; });
  await ink.waitForTimeout(3000);
  const people = await ink.evaluate(() => { const m = window.__deadInk.mission; return { dressed: m.epilogue.people.filter((x) => x.state.ch && x.avatar.actor.rig.mesh.geometry.getAttribute("color")).length, looks: new Set(m.epilogue.people.map((x) => x.look)).size, caption: document.querySelector(".epilogue-caption")?.textContent, round: m.rounds.round }; });
  check(people.dressed === 8 && people.looks >= 6 && people.caption.length > 5 && people.round === ending.round, `all eight are people again, each in their own clothes, and the rounds stand still (${JSON.stringify(people)})`);
  await ink.evaluate(() => { window.__deadInk.mission.epilogue.elapsed = 17.9; });
  check(await until(() => window.__deadInk.mission.state.phase === "dead" && !window.__deadInk.mission.epilogue.active), "when it has run, the game is over");
  await ink.waitForTimeout(1500);
  const won = await ink.evaluate(() => { const d = window.__deadInk, profile = JSON.parse(localStorage.getItem("dead-ink-profile") || "{}"); return { title: document.querySelector("#gameover-page-title")?.textContent, won: document.body.dataset.deadInkWon, camo: profile.owned?.includes("camo:redeemed"), done: profile.challenges?.done?.includes("account:curse-lifted"), curses: profile.challenges?.account?.curses, locked: d.player.movementLocked, hud: document.body.dataset.deadInkEpilogue }; });
  check(won.title === "The curse is lifted" && won.won === "true" && won.camo && won.done && won.curses === 1 && !won.locked && !won.hud, `and it is a win: the scores say so, and Curse Breaker pays its camo (${JSON.stringify(won)})`);

  // Play again: the quest is asleep again, and losing the next game says so.
  await ink.evaluate(() => document.querySelector("#menu-play-again").click());
  await ink.waitForFunction(() => window.__deadInk.mission.state.phase === "active", null, { timeout: 20000 });
  const again = await ink.evaluate(() => { const m = window.__deadInk.mission; return { step: m.curseStep, shown: m.seals.filter((s) => s.shown || s.broken).length, open: m.portal.open, hell: m.inHellNow, title: document.querySelector("#gameover-page-title")?.textContent, won: document.body.dataset.deadInkWon }; });
  check(again.step === "asleep" && again.shown === 0 && !again.open && !again.hell && again.title !== "The curse is lifted" && !again.won, `a new game starts with the curse back on (${JSON.stringify(again)})`);
  check(errors.length === 0, `no errors on the page (${errors.slice(0, 3).join(" | ") || "none"})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  app.process().kill();
}
console.log(failed ? "ink hell FAILED" : "ink hell ok");
process.exit(failed ? 1 : 0);
