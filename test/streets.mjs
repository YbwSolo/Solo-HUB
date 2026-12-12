// ThaStreetsOfLondon, played from the hub: its own card and menu, the Crew page, the intro, what is in the hand
// (a knife, a long blade, fists: each its own moves), the guard, parry and finisher, chapter one's stages through
// to its boss, and the result.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/streets.mjs
// The waits the game makes the player sit through are cut short here (the test machine draws two frames a second).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-streets-"));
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
  const cards = await page.evaluate(() => ({ streets: document.querySelector('.card[data-key="builtin:tha-streets-of-london"]')?.textContent ?? "", ink: !!document.querySelector('.card[data-key="builtin:dead-ink"]') }));
  check(/ThaStreetsOfLondon/.test(cards.streets) && cards.ink, "the hub has ThaStreetsOfLondon as a game of its own, beside Dead Ink");
  const [ink] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:tha-streets-of-london"] .btn.primary')]);
  const errors = []; ink.on("pageerror", (e) => errors.push(String(e.message || e)));
  ink.on("console", (m) => { if (/Shader Error|program not valid/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  await ink.evaluate(() => { location.href = location.href.replace(/\?.*$/, "") + "?mode=zombies&probe=1"; });
  await ink.waitForFunction(() => !!window.__deadInk, null, { timeout: 60000 });
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  await ink.waitForTimeout(2500);
  const until = (test, arg, timeout = 60000) => ink.waitForFunction(test, arg, { timeout }).then(() => true, () => false);
  const wait = (ms) => ink.waitForTimeout(ms);

  // Its own menu: the name, one game (nothing to pick), and no way from here into Dead Ink's games.
  const menu = await ink.evaluate(() => { const visible = (n) => !!n && getComputedStyle(n).display !== "none" && n.offsetParent !== null; return { title: document.title, heading: document.querySelector("#mission-menu-title .streets-logo")?.alt ?? "", logo: document.querySelector("#mission-menu-title .streets-logo")?.naturalWidth ?? 0, picker: visible(document.querySelector(".game-pick")), other: visible(document.querySelector(".menu-mode.is-other")), mode: window.__deadInk.mission.mode, bars: [...document.querySelectorAll(".mission-menu-links button")].filter(visible).map((b) => b.textContent.trim()), play: document.querySelector("#walk-start").textContent.trim(), dark: getComputedStyle(document.querySelector("#mission-menu-title")).color }; });
  check(menu.title === "ThaStreetsOfLondon" && menu.heading === "ThaStreetsOfLondon" && menu.logo > 500 && !menu.picker && !menu.other && menu.mode === "story" && menu.play === "Play" && menu.bars.join() === "Character,Crew,Blades,Multiplayer,Controls,Settings",
    `the menu is its own: the logo, Play, and a stack of bars; no game picker and no other game (${JSON.stringify(menu)})`);
  // The crew's own words are typed on the Crew page.
  const crew = await ink.evaluate(async () => {
    [...document.querySelectorAll("button, a, [role=tab]")].find((n) => n.textContent.trim() === "Crew").click();
    await new Promise((r) => setTimeout(r, 300));
    const type = (input, value) => { input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); };
    type(document.querySelector("#crew-name"), "Test <b>Crew</b>");
    type(document.querySelector('[data-callout="0"]'), "  mine,   said my way ");
    const out = { name: localStorage.getItem("dead-ink-crew"), lines: localStorage.getItem("dead-ink-callouts"), fields: document.querySelectorAll("[data-callout]").length };
    [...document.querySelectorAll("[data-menu-back]")].find((b) => b.offsetParent)?.click();
    return out;
  });
  check(crew.name === "Test b Crew /b" && crew.lines === '["mine, said my way"]' && crew.fields === 6, `the Crew page keeps a crew name and six callouts, cleaned up (${JSON.stringify(crew)})`);

  // Into the story.
  await ink.click("#walk-start");
  await ink.waitForFunction(() => window.__deadInk.player.playing, null, { timeout: 15000 });
  // One game: Play puts you on the roads, with the story waiting for you to earn it.
  check(await until(() => { const m = window.__deadInk.mission; return m.story.phase === "roam" && m.trade.active && !!document.querySelector(".story-opening:not([hidden])"); }), "Play opens on the roads, with the opening words over the top the first time");
  const goal = await ink.evaluate(() => document.querySelector(".story-opening").textContent);
  check(/get back/i.test(goal), `the opening says what the game is for (${goal.slice(0, 120)})`);
  await ink.keyboard.press("Space");
  check(await until(() => !document.querySelector(".story-opening:not([hidden])")), "a key puts them away");
  const locked = await ink.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.player.body.teleport(new m.player.body.position.constructor(213 - 37, 0.1, 11)); m.player.world.refresh(); return document.querySelector(".getback")?.textContent ?? ""; });
  await wait(2500);
  check(await ink.evaluate(() => window.__deadInk.mission.story.phase === "roam") && /name on the estate/i.test(locked), `chapter one waits until the crew has a name: walking to its start does nothing yet (${locked.slice(0, 160)})`);
  // Three sales give the crew a name, and chapter one opens.
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 24, 0.1, 11 + 12)); m.player.world.refresh(); m.trade.state.sales = 3; });
  await wait(1500);
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 37, 0.1, 11)); m.player.world.refresh(); });
  check(await until(() => window.__deadInk.mission.story.phase === "intro" && document.body.dataset.deadInkStory === "watching"), "with a name, walking to the chapter's start opens its cutscene");
  const intro = await ink.evaluate(() => { const m = window.__deadInk.mission, before = m.state.health; m.damage(40, "zombie", m.player.body.position.clone()); return { locked: m.player.movementLocked, hurt: before - m.state.health, blade: m.weapons.bladeOut, gun: m.weapons.current?.name ?? null, card: document.querySelector(".story-card").textContent, zombies: m.director.aliveCount, round: m.state.round }; });
  check(intro.locked && intro.hurt === 0 && intro.blade && intro.gun === null && /Chapter 1/.test(intro.card) && /Dead End/.test(intro.card) && /Test b Crew/.test(intro.card) && intro.zombies === 0 && intro.round === 0,
    `while it runs nobody moves or is hurt; the blade is out and there is no gun, no round and no zombie (${JSON.stringify(intro)})`);
  check(await until(() => /Kettle/.test(document.querySelector(".story-caption").textContent)), "the cutscene tells the story in captions");
  await ink.keyboard.press("Enter");
  check(await until(() => window.__deadInk.mission.story.phase === "go" && !window.__deadInk.mission.player.movementLocked), "Enter skips it, and you can move");
  const go = await ink.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; m.updateGuide(0); return { x: Math.round(p.x), z: Math.round(p.z), guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent), mark: [...document.querySelectorAll(".guide-marker")].filter((n) => !n.hidden).length, gate: m.zones.gates.find((g) => g.spec.id === "city")?.state }; });
  check(go.x > 172 && go.x < 185 && /Take the corner shop/.test(go.guide.join()) && go.mark >= 1 && go.gate === "closed", `you start inside Dead End with the first place to go marked (${JSON.stringify(go)})`);

  // The first fight.
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.player.body.teleport(new m.player.body.position.constructor(213 - 25, 0, 11 - 6)); m.player.world.refresh(); });
  check(await until(() => window.__deadInk.mission.story.phase === "fight" && window.__deadInk.mission.director.aliveCount >= 3), "walking up to the shop starts the fight, and they come");
  const them = await ink.evaluate(() => { const m = window.__deadInk.mission, d = m.director; const out = d.zombies.filter((z) => z.state === "chase"); return { kinds: [...new Set(out.map((z) => z.goon))], dressed: out.every((z) => /^younger:/.test(z.actor.root.userData.goonLook) && !!z.actor.rig.bones["hand.R"].getObjectByName("Goon blade")), eyes: out.some((z) => { let seen = false; z.actor.rig.bones.head.traverse((n) => { if (n.name === "Zombie eye" && n.visible) seen = true; }); return seen; }), left: m.story.left }; });
  check(them.kinds.join() === "younger" && them.dressed && !them.eyes && them.left === 4, `they are people of the other side, dressed and armed, not zombies (${JSON.stringify(them)})`);
  // Bring the nearest one up in front, so the rest of this is about the blade and not about walking.
  const bring = () => ink.evaluate(() => { const m = window.__deadInk.mission, d = m.director, p = m.player.body.position; const z = d.zombies.filter((z) => z.state === "chase").sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0]; if (!z) return null; const f = m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize(); d.relocate(z, p.clone().addScaledVector(f, 1.6)); return { id: z.id, goon: z.goon, health: z.health }; });
  await bring();
  const parry = await ink.evaluate(() => { const m = window.__deadInk.mission, d = m.director, p = m.player.body.position; const z = d.zombies.filter((z) => z.state === "chase").sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0];
    m.invincible = false; m.setGuard(true); const before = m.state.health;
    m.damage(20, "zombie", z.position.clone().setY(z.position.y + 1.3), undefined, { index: d.zombies.indexOf(z), heavy: false });
    const out = { hurt: before - m.state.health, stun: z.stun, parries: m.story.run.parries, heat: m.story.heat.value, move: m.weapons.bladeMove, ac: m.myState().ac, arm: m.arm, stance: m.weapons.stance }; m.setGuard(false); m.invincible = true; return out; });
  check(parry.hurt === 0 && parry.stun > 2 && parry.parries === 1 && parry.heat > 0 && parry.move === "parry" && parry.ac === 6 && parry.arm === "short" && parry.stance === "short", `a blow met as the guard comes up is parried: no hurt, and the attacker reels (${JSON.stringify(parry)})`);
  check(await until(() => /FINISH/.test(document.querySelector(".story-prompt").textContent)), "someone reeling in front of you can be finished, and the screen says so");
  const finish = await ink.evaluate(() => { const m = window.__deadInk.mission; m.state.health = 50; const did = m.finisher(); return { did, kills: m.state.kills, finishers: m.story.run.finishers, score: m.story.run.score, health: m.state.health, said: [...document.querySelectorAll(".story-says li")].map((li) => li.textContent), move: m.weapons.bladeMove }; });
  check(finish.did && finish.kills === 1 && finish.finishers === 1 && finish.score === 150 && finish.health === 80 && finish.move === "finish", `F finishes them: a kill worth half as much again, and some health back (${JSON.stringify(finish)})`);
  check(finish.said.length === 1 && /Tester/.test(finish.said[0]) && /mine, said my way/.test(finish.said[0]), `and the player says their own line, by name (${finish.said.join(" | ")})`);

  // Cuts chain; a held click is a thrust.
  await until(() => window.__deadInk.mission.bladeLand === null && window.__deadInk.mission.bladeWait <= 0 && window.__deadInk.mission.weapons.bladeMove === null, null, 20000);
  const cuts = [];
  await ink.evaluate(() => { const m = window.__deadInk.mission; for (const z of m.director.zombies) if (z.state === "chase") z.health = z.maxHealth = 5000; });
  for (let i = 0; i < 3; i++) {
    await bring();
    await ink.evaluate(() => { window.__deadInk.mission.bladeWant = true; });
    await until(() => window.__deadInk.mission.bladeLand !== null || window.__deadInk.mission.bladeWait > 0, null, 8000);
    cuts.push(await ink.evaluate(() => { const m = window.__deadInk.mission; return [m.bladeLast, m.weapons.bladeMove]; }));
    await until(() => window.__deadInk.mission.bladeLand === null && window.__deadInk.mission.bladeWait <= 0, null, 15000);
  }
  check(JSON.stringify(cuts) === '[[0,"a"],[1,"b"],[2,"c"]]', `three clicks are the three cuts of the chain, in turn (${JSON.stringify(cuts)})`);
  const dealt = await ink.evaluate(() => { const m = window.__deadInk.mission; const z = m.director.zombies.filter((z) => z.state === "chase").sort((a, b) => a.health - b.health)[0]; return 5000 - z.health; });
  check(dealt === 55 + 55 + 90, `and each lands what it should on whoever is in front (${dealt})`);
  await bring();
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.bladePress = 0.2; });
  check(await until(() => window.__deadInk.mission.weapons.bladeMove === "hold", null, 10000), "a click held down is a thrust");
  await until(() => window.__deadInk.mission.bladeLand === null && window.__deadInk.mission.bladeWait <= 0, null, 15000);
  const guards = await ink.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; m.invincible = false; const src = p.clone().add(m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize().multiplyScalar(1.5)).setY(p.y + 1.3), behind = p.clone().sub(m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize().multiplyScalar(1.5)).setY(p.y + 1.3); const out = [];
    const hit = (guard, from, heavy) => { m.state.health = 100; m.guardFor = guard; m.damage(40, "zombie", from, undefined, { index: -1, heavy }); out.push(100 - m.state.health); };
    hit(1, src, false); hit(1, src, true); hit(-1, src, false); hit(1, behind, false); m.guardFor = -1; m.invincible = true; m.state.health = 100; return out; });
  check(JSON.stringify(guards) === "[10,26,40,40]", `a held guard turns most of a blow, a bat breaks it, and it is no use against one from behind (${JSON.stringify(guards)})`);

  // Fists: 1 puts the blade away. Faster, lighter, twice the heat, and a hook that lands leaves a younger open.
  const settle = () => until(() => window.__deadInk.mission.bladeLand === null && window.__deadInk.mission.bladeWait <= 0 && window.__deadInk.mission.weapons.bladeMove === null, null, 20000);
  await settle();
  await ink.keyboard.press("Digit1");
  check(await until(() => { const m = window.__deadInk.mission; return m.arm === "fists" && m.weapons.stance === "fists" && m.weapons.knifeModel?.visible === false && /Fists/i.test(document.querySelector(".story-arm").textContent) && m.myState().ac === 8; }, null, 15000), "1 puts the blade away: bare fists, and the screen says so");
  await ink.evaluate(() => { const m = window.__deadInk.mission; for (const z of m.director.zombies) if (z.state === "chase") { z.health = z.maxHealth = 5000; z.stun = 0; } m.story.heat.value = 0; m.story.heat.boil = 0; });
  const punches = [];
  for (let i = 0; i < 3; i++) {
    const target = await bring();
    const before = await ink.evaluate((id) => window.__deadInk.mission.director.zombies.find((z) => z.id === id).health, target.id);
    await ink.evaluate(() => { window.__deadInk.mission.bladeWant = true; });
    await until(() => window.__deadInk.mission.bladeLand !== null || window.__deadInk.mission.bladeWait > 0, null, 8000);
    await settle();
    punches.push(await ink.evaluate(([id, before]) => { const z = window.__deadInk.mission.director.zombies.find((g) => g.id === id); return [before - z.health, z.stun > 0]; }, [target.id, before]));
  }
  const heat = await ink.evaluate(() => window.__deadInk.mission.story.heat.value);
  check(JSON.stringify(punches) === "[[22,false],[30,false],[42,true]]" && heat >= 17, `a jab, a cross and a hook: light, but the hook leaves him reeling, and they heat you up twice as fast (${JSON.stringify(punches)}, heat ${heat})`);
  const forearms = await ink.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; m.invincible = false; const src = p.clone().add(m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize().multiplyScalar(1.5)).setY(p.y + 1.3); m.state.health = 100; m.guardFor = 1; m.damage(40, "zombie", src, undefined, { index: -1, heavy: false }); const out = 100 - m.state.health; m.guardFor = -1; m.invincible = true; m.state.health = 100; return out; });
  check(forearms === 16, `bare forearms turn less of a blow than a blade does (${forearms})`);
  await ink.keyboard.press("Digit2");
  check(await until(() => { const m = window.__deadInk.mission; return m.arm === "short" && m.weapons.stance === "short" && m.weapons.knifeModel?.visible === true; }, null, 15000), "2 brings the blade back");

  // Clear the chapter: boiling over, one cut drops a younger.
  const clear = async (stage, at) => {
    await ink.evaluate(([x, z]) => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 + x, 0, 11 + z)); m.player.world.refresh(); }, at);
    if (!await until((n) => window.__deadInk.mission.story.stage === n && window.__deadInk.mission.story.phase === "fight", stage)) return false;
    for (let i = 0; i < 400; i++) {
      const state = await ink.evaluate((n) => { const m = window.__deadInk.mission, s = m.story; s.heat.boil = 9; for (const z of m.director.zombies) if (z.state === "chase" && z.health > 200) z.health = Math.min(z.health, 150); return { on: s.stage === n && s.phase === "fight", alive: m.director.aliveCount }; }, stage);
      if (!state.on) return true;
      if (state.alive && await bring()) await ink.evaluate(() => { const m = window.__deadInk.mission; if (m.bladeWait <= 0 && !m.bladeLand) m.bladeWant = true; });
      await wait(400);
    }
    return false;
  };
  check(await clear(0, [-25, -6]), "the shop is cleared");
  const saved = await ink.evaluate(() => { const m = window.__deadInk.mission; m.updateGuide(0); return { save: JSON.parse(localStorage.getItem("dead-ink-story")), stage: m.story.stage, phase: m.story.phase, guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent).join() }; });
  check(saved.save.stage === 1 && saved.stage === 1 && saved.phase === "go" && /garage/.test(saved.guide), `which is saved, and the guide points at the garage (${JSON.stringify(saved)})`);
  // A new game picks up there, without the intro.
  await ink.evaluate(() => { window.__deadInk.mission.restart(true); });
  check(await until(() => window.__deadInk.mission.story.phase === "roam"), "a new game is back on the roads");
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.trade.state.sales = Math.max(3, m.trade.state.sales); });
  await wait(2500);
  check(await ink.evaluate(() => window.__deadInk.mission.story.phase === "roam"), "waking up at the lock-up, where the garage fight was, does not throw you straight back in");
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 37, 0.1, 11)); m.player.world.refresh(); });
  await wait(1000);
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 22, 0.1, 11 + 13)); m.player.world.refresh(); });
  check(await until(() => window.__deadInk.mission.story.phase !== "roam"), "going back to the garage picks the chapter up where it was left, without the cutscene");
  const resumed = await ink.evaluate(() => { const m = window.__deadInk.mission; return { stage: m.story.stage, phase: m.story.phase, kills: m.story.run.kills, blade: m.weapons.bladeOut }; });
  check(resumed.stage === 1 && /go|fight/.test(resumed.phase) && resumed.kills === 0 && resumed.blade, `at the garage (${JSON.stringify(resumed)})`);
  check(await clear(1, [-22, 13]), "the garage is held, both waves, bats and all");
  check(await clear(2, [19, 15]), "the market is cleared");
  await ink.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 + 22, 0, 11 - 12)); m.player.world.refresh(); });
  check(await until(() => window.__deadInk.mission.director.zombies.some((z) => z.state === "chase" && z.goon === "boss")), "in the car park, Kettle comes out");
  const boss = await ink.evaluate(() => { const m = window.__deadInk.mission, z = m.director.zombies.find((z) => z.state === "chase" && z.goon === "boss"); return { health: z.maxHealth, scale: z.actor.root.scale.x, look: z.actor.root.userData.goonLook, canFinish: !!m.director.finishable(new z.position.constructor(z.position.x, z.position.y + 1.6, z.position.z + 1.5), new z.position.constructor(0, 0, -1)) }; });
  check(boss.health > 1000 && boss.scale > 1.1 && /^boss:/.test(boss.look) && !boss.canFinish, `he is bigger and far tougher, and cannot simply be finished (${JSON.stringify(boss)})`);
  check(await clear(3, [22, -12]), "and Kettle goes down");
  check(await until(() => window.__deadInk.mission.story.phase === "outro" && window.__deadInk.mission.player.movementLocked), "the chapter's last cutscene plays");
  await ink.keyboard.press("Enter");
  check(await until(() => window.__deadInk.mission.story.phase === "done" && /Dead End estate belongs to Test b Crew/.test(document.querySelector(".story-result").textContent)), "then the result: a mark, and the estate is the crew's");
  const mark = await ink.evaluate(() => { const m = window.__deadInk.mission; const out = { mark: document.querySelector(".story-result .mark").textContent, save: JSON.parse(localStorage.getItem("dead-ink-story")) }; m.story.doneFor = 6.9; return out; });
  check(/^[SABCD]$/.test(mark.mark) && mark.save.stage === 0 && mark.save.best["dead-end"] === mark.mark && mark.save.chapter === "canal-side", `the mark is kept, and the next game is chapter two, from its start (${JSON.stringify(mark)})`);
  check(await until(() => window.__deadInk.mission.story.phase === "roam" && window.__deadInk.mission.state.phase === "active"), "and the game goes on: back on the roads");
  const next = await ink.evaluate(() => { const m = window.__deadInk.mission; m.updateGuide(0); return { panel: document.querySelector(".getback")?.textContent ?? "", guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent).join() }; });
  check(/1 of 3/.test(next.panel) && /Canal Side/.test(next.panel), `with chapter two next, and what it needs (${JSON.stringify(next)})`);

  check(errors.length === 0, `no errors on the page (${errors.slice(0, 3).join(" | ") || "none"})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  app.process().kill();
}
console.log(failed ? "streets FAILED" : "streets ok");
process.exit(failed ? 1 : 0);
