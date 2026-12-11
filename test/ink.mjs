// Dead Ink, played from the hub: crouch, slide, lean, the third-person view and what co-op teammates are told.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/ink.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-ink-"));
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
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  // A PC with Windows' "Animation effects" turned off tells every page it wants reduced motion. The game must
  // not take that as its own setting (it dropped the sprint carry, the weapon swap and the knife swing).
  await ink.emulateMedia({ reducedMotion: "reduce" });
  // The same page with the probe on, and a pistol dressed with parts.
  await ink.evaluate(() => {
    localStorage.setItem("dead-ink-attachments", JSON.stringify({ pistol: { "red-dot": 0.4, suppressor: 0, laser: 0 } }));
    localStorage.setItem("dead-ink-third-person", "0");
    location.href = location.href.replace(/\?.*$/, "") + "?mode=zombies&probe=1";
  });
  await ink.waitForFunction(() => !!window.__deadInk, null, { timeout: 60000 });
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  await ink.waitForTimeout(2500);
  // Choosing the game: one button by Start, and a screen of cards behind it.
  const pick = (selector) => ink.evaluate((selector) => document.querySelector(selector).click(), selector);
  const picker = () => ink.evaluate(() => ({
    button: document.querySelector(".game-pick")?.innerText.replace(/\s+/g, " ").trim(), byStart: document.querySelector(".game-pick")?.closest(".dead-ink-game")?.nextElementSibling?.id,
    open: !document.querySelector(".game-pick-screen").hidden, games: document.querySelectorAll(".game-card[data-mode]").length, maps: document.querySelectorAll(".game-card[data-map]").length,
    picked: [...document.querySelectorAll(".game-card.picked")].map((card) => card.dataset.mode || card.dataset.map).join("+"), cityOff: document.querySelector('.game-card[data-map="city"]').disabled,
    mode: window.__deadInk.mission.mode, arena: window.__deadInk.mission.arena,
  }));
  const motion = await ink.evaluate(() => ({ system: matchMedia("(prefers-reduced-motion: reduce)").matches, game: window.__deadInk.mission.hud.reducedMotion, box: document.querySelector("#mission-motion").checked, body: document.body.dataset.reducedMotion }));
  check(motion.system && motion.game === false && motion.box === false && motion.body === "false", `Windows asking for reduced motion does not switch the game's animations off; only the box in Options does (${JSON.stringify(motion)})`);
  let chosen = await picker();
  check(/^Game Zombies StuckInHell Change$/i.test(chosen.button) && chosen.byStart === "walk-start" && !chosen.open, `by Start, one button says what is set (${chosen.button})`);
  await pick(".game-pick");
  chosen = await picker();
  check(chosen.open && chosen.games === 8 && chosen.maps === 2 && chosen.picked === "zombies+compound" && chosen.cityOff, `it opens a screen with a card for each game and map; Zombies has The Compound only (${JSON.stringify(chosen)})`);
  await pick('.game-card[data-mode="tdm"]');
  await pick('.game-card[data-map="city"]');
  await ink.waitForTimeout(1500);
  chosen = await picker();
  check(chosen.mode === "tdm" && chosen.arena === "city" && chosen.picked === "tdm+city" && /Team deathmatch Paper Street/i.test(chosen.button), `picking cards sets the game and the map (${chosen.button})`);
  await pick('.game-card[data-mode="zombies"]');
  await ink.waitForTimeout(1500);
  await ink.keyboard.press("Escape");
  chosen = await picker();
  check(chosen.mode === "zombies" && !chosen.open && /Zombies StuckInHell/i.test(chosen.button), "back to Zombies, and Escape closes the screen");
  const friendsCard = await ink.evaluate(() => ({ bridge: typeof window.__SOLO_HUB?.invite, note: document.querySelector(".mp-friends .mp-hint")?.textContent ?? "" }));
  check(friendsCard.bridge === "function" && /No friends yet/.test(friendsCard.note), `the Multiplayer page has the hub's friends list (here: ${friendsCard.note})`);
  await ink.click("#walk-start");
  await ink.waitForFunction(() => window.__deadInk.player.playing, null, { timeout: 15000 });
  await ink.click("#world").catch(() => {});

  const read = () => ink.evaluate(() => {
    const d = window.__deadInk, p = d.player, b = p.body;
    return { crouch: p.crouch, crouched: p.crouched, sliding: p.sliding, sprinting: p.sprinting, lean: p.lean, speed: Math.hypot(b.velocity.x, b.velocity.z), state: d.mission.myState() };
  });
  const until = (test, timeout = 15000) => ink.waitForFunction(test, null, { timeout }).then(() => true, () => false);

  // The guide: what to do next and where, from the first seconds; J puts it away and brings it back.
  await ink.waitForTimeout(2500);
  const guided = await ink.evaluate(() => ({ lines: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent), marks: [...document.querySelectorAll(".guide-marker")].filter((m) => !m.hidden).map((m) => m.textContent), old: getComputedStyle(document.querySelector(".dead-ink-quest")).display, gate: window.__deadInk.mission.zones.gates.filter((g) => g.state === "closed").map((g) => g.spec.cost).sort((a, b) => a - b)[0] }));
  check(guided.lines.length >= 2 && /^Quest: /.test(guided.lines[0]) && guided.lines.some((line) => /gate/i.test(line) && line.includes(String(guided.gate))) && guided.marks.length >= 2 && guided.marks.every((m) => / m$/.test(m)) && guided.old === "none", `the guide says what next and where, and points at the cheapest gate (${JSON.stringify(guided)})`);
  await ink.keyboard.press("KeyJ");
  await ink.waitForTimeout(700);
  const unguided = await ink.evaluate(() => ({ list: document.querySelector(".guide-list").hidden, marks: [...document.querySelectorAll(".guide-marker")].filter((m) => !m.hidden).length, old: getComputedStyle(document.querySelector(".dead-ink-quest")).display }));
  check(unguided.list && unguided.marks === 0 && unguided.old !== "none", `J puts the guide away and the plain quest line is back (${JSON.stringify(unguided)})`);
  await ink.keyboard.press("KeyJ");
  await ink.waitForTimeout(700);
  check(await ink.evaluate(() => !document.querySelector(".guide-list").hidden && localStorage.getItem("dead-ink-guide") === "1"), "and J again brings it back");
  // Help with a near miss, and the spray of an automatic: on Normal a burst fired a little off a zombie lands.
  const helped = await ink.evaluate(() => { const d = window.__deadInk, m = d.mission; const shots = []; const real = m.director.assist.bind(m.director); let asked = 0, cone = 0; m.director.assist = (o, dir, range, c) => { asked++; cone = c; return real(o, dir, range, c); };
    const o = d.camera.perspective.position.clone(), dir = new o.constructor(0, 0, -1).applyQuaternion(d.camera.perspective.quaternion);
    for (let i = 0; i < 6; i++) { const shot = { origin: o.clone(), direction: dir.clone(), range: 100, damage: 0, weapon: "smg" }; m.state.elapsed += 0.08; m.shot(shot); shots.push(shot.direction.angleTo(dir) * 180 / Math.PI); }
    m.director.assist = real; return { asked, cone: cone * 180 / Math.PI, first: shots[0], most: Math.max(...shots), difficulty: m.difficulty }; });
  check(helped.asked === 6 && Math.abs(helped.cone - 3) < 0.01 && helped.first < 0.01 && helped.most > 0.2 && helped.most <= 1.51, `an SMG's burst spreads after the first round, inside its aim help (${JSON.stringify(helped)})`);
  let now = await read();
  check(now.crouch === 0 && !now.crouched && !now.state.cr && !now.state.ln, "standing: no crouch, no lean, nothing sent about either");
  const rules = await ink.evaluate(() => {
    const d = window.__deadInk.mission.director, c = d.context;
    return { ladders: c.ladders?.length ?? 0, onMap: window.__deadInk.player.actions.ladders.length, gate: typeof d.navigation.doorGate, doors: c.doors.length };
  });
  check(rules.ladders >= 2 && rules.ladders === rules.onMap, `the zombies are told where the map's ladders are, to leave them alone (${rules.ladders} of ${rules.onMap})`);
  check(rules.gate === "function" && rules.doors > 10, `and shut doors hold against them (${rules.doors} doors)`);
  // The frightening look every zombie has, and the Skitter of the Crawl round.
  const crawl = await ink.evaluate(async () => {
    const d = window.__deadInk, m = d.mission, dir = m.director, b = d.player.body.position;
    const parts = dir.zombies.map((z) => (z.actor.root.userData.horror || []).map((p) => p.name));
    const feet = b.clone(); feet.x += 6;
    const z = dir.spawn(feet, 99999, "sprint", 0, false, false, false, true);
    if (!z) return { spawned: false };
    await new Promise((r) => setTimeout(r, 2500));
    const head = z.actor.rig.bones.head.getWorldPosition(b.clone()).y - z.position.y;
    const row = dir.snapshot().find((r) => r[0] === dir.zombies.indexOf(z));
    m.setCrawl(true);
    const on = { tint: !!document.querySelector(".crawl-tint"), flag: document.body.dataset.deadInkCrawl };
    m.setCrawl(false);
    const out = { spawned: true, skitter: z.skitter, head: +head.toFixed(2), flag: !!(row[9] & 256), bodies: parts.length, dressed: parts.filter((p) => p.includes("Zombie teeth") && p.filter((n) => n === "Zombie claws").length === 2).length,
      on, off: { tint: !!document.querySelector(".crawl-tint"), flag: document.body.dataset.deadInkCrawl ?? null } };
    dir.kill(z);
    return out;
  });
  check(crawl.bodies >= 24 && crawl.dressed === crawl.bodies, `every zombie has its teeth and claws (${crawl.dressed} of ${crawl.bodies})`);
  check(crawl.spawned && crawl.skitter && crawl.head < 1 && crawl.flag, `a Skitter runs down on all fours and is sent to guests as one (${JSON.stringify(crawl)})`);
  check(crawl.on?.tint && crawl.on?.flag === "true" && !crawl.off?.tint && crawl.off?.flag === null, "the Crawl turns the page red, and it comes back after");
  // What the others are told you are doing, and the gun's weight in a jump.
  const acts = await ink.evaluate(async () => {
    const m = window.__deadInk.mission, w = m.weapons, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const idle = m.myState();
    w.current.magazine = Math.max(1, w.current.magazine - 3); w.reload();
    const reloading = m.myState().ac;
    w.cancel?.(); await wait(300);
    const frame = { ...w.frame, active: true, climbing: false, moving: 0, aiming: false, reducedMotion: false, sprinting: false, sliding: false, crouched: false, lively: true };
    for (let i = 0; i < 12; i++) w.update(1 / 60, { ...frame, airborne: true, vertical: 6 });
    const rising = w.hop;
    for (let i = 0; i < 12; i++) w.update(1 / 60, { ...frame, airborne: true, vertical: -9 });
    const falling = w.hop;
    w.update(1 / 60, { ...frame, airborne: false, vertical: 0 }); w.update(1 / 60, { ...frame, airborne: false, vertical: 0 });
    const landed = w.hop;
    for (let i = 0; i < 180; i++) w.update(1 / 60, { ...frame, airborne: false, vertical: 0 });
    return { idleAc: idle.ac ?? 0, idleSp: idle.sp ?? 0, reloading, rising: +rising.toFixed(4), falling: +falling.toFixed(4), landed: +landed.toFixed(4), settled: +w.hop.toFixed(5), walk: typeof w.walk };
  });
  const hands = await ink.evaluate(async () => {
    const m = window.__deadInk.mission, w = m.weapons;
    await new Promise((r) => setTimeout(r, 800));
    const grip = w.mount.localToWorld(w.mount.position.clone().set(0, 0, 0)), left = w.leftHand.getWorldPosition(grip.clone());
    return { weapon: w.current?.name, cls: w.model?.userData.cls, visible: w.leftHand.visible, apart: +left.distanceTo(grip).toFixed(3) };
  });
  check(hands.cls === "pistol" && hands.visible && hands.apart < 0.12, `a pistol is held in both hands (${JSON.stringify(hands)})`);
  check(acts.idleAc === 0 && acts.idleSp === 0 && acts.reloading === 1, `the others are told when you reload (${JSON.stringify(acts)})`);
  check(acts.rising < -0.005 && acts.falling > 0.005 && acts.landed < acts.falling && acts.settled === 0, "the gun hangs back in a jump, floats in a fall, drops on the landing and settles");
  check(now.state.fit === "red-dot:0.4", `teammates are told the pistol's parts, and only the ones its level has opened (${now.state.fit})`);

  await ink.keyboard.down("KeyC");
  check(await until(() => window.__deadInk.player.crouch > 0.9), "C crouches: the eye comes down");
  now = await read();
  check(now.state.cr === 1, "a crouch is sent to teammates");
  await ink.keyboard.down("KeyW");
  await ink.waitForTimeout(1500);
  now = await read();
  check(now.speed > 1 && now.speed < 3, `crouched walking is slow (${now.speed.toFixed(1)} m/s)`);
  await ink.keyboard.up("KeyC");
  check(await until(() => window.__deadInk.player.crouch < 0.05), "letting go stands back up");

  await ink.keyboard.down("ShiftLeft");
  check(await until(() => window.__deadInk.player.sprinting && Math.hypot(window.__deadInk.player.body.velocity.x, window.__deadInk.player.body.velocity.z) > 5), "sprinting");
  check(await until(() => window.__deadInk.mission.weapons.run > 0.8), "at a sprint the gun is carried across the body");
  await ink.keyboard.down("KeyC");
  check(await until(() => window.__deadInk.player.sliding, 4000), "C at a sprint starts a slide");
  check(await until(() => window.__deadInk.mission.weapons.tuck > 0.5 && window.__deadInk.mission.weapons.run < 0.5, 4000), "and in the slide it is tucked in");
  const peak = await ink.evaluate(() => new Promise((resolve) => {
    let best = 0, sent = 0; const p = window.__deadInk.player, started = performance.now();
    const tick = () => { best = Math.max(best, Math.hypot(p.body.velocity.x, p.body.velocity.z)); if (p.sliding) sent = window.__deadInk.mission.myState().cr; if (p.sliding && performance.now() - started < 30000) requestAnimationFrame(tick); else resolve({ best, sent, ended: !p.sliding }); };
    tick();
  }));
  check(peak.best > 7.6, `a slide is faster than a sprint (${peak.best.toFixed(1)} m/s)`);
  check(peak.sent === 2, "a slide is sent to teammates");
  check(peak.ended, "the slide ends by itself");
  // Slide hopping: jump out of a slide holding crouch, and the next slide starts as you land, faster than the first.
  for (const key of ["KeyC"]) await ink.keyboard.up(key);
  await until(() => window.__deadInk.player.sprinting && !window.__deadInk.player.sliding && window.__deadInk.player.crouch < 0.2, 20000);
  await ink.evaluate(() => { window.__deadInk.player.slideWait = 0; });
  await ink.keyboard.down("KeyC");
  const hopping = await until(() => window.__deadInk.player.sliding, 6000);
  await ink.waitForTimeout(400);
  await ink.keyboard.press("Space");
  const carried = await until(() => window.__deadInk.player.hopSpeed > 0, 8000);
  const again = await until(() => window.__deadInk.player.sliding && window.__deadInk.player.nextSlide > 10, 30000);
  check(hopping && carried && again, `a jump out of a slide carries its speed, and the slide you land in is faster (${await ink.evaluate(() => window.__deadInk.player.nextSlide.toFixed(1))} m/s)`);
  for (const key of ["KeyC", "ShiftLeft", "KeyW"]) await ink.keyboard.up(key);
  await until(() => window.__deadInk.player.crouch < 0.05 && Math.hypot(window.__deadInk.player.body.velocity.x, window.__deadInk.player.body.velocity.z) < 0.3);

  await ink.keyboard.down("KeyE");
  check(await until(() => window.__deadInk.player.lean > 0.8), "E leans right");
  now = await read();
  check(now.state.ln > 0.7, `the lean is sent to teammates (${now.state.ln})`);
  await ink.keyboard.up("KeyE");
  await ink.keyboard.down("KeyQ");
  check(await until(() => window.__deadInk.player.lean < -0.8), "Q leans left");
  await ink.keyboard.up("KeyQ");
  check(await ink.evaluate(() => window.__deadInk.mission.grenadeCount) === await (async () => { await ink.keyboard.press("KeyQ"); await ink.waitForTimeout(300); return ink.evaluate(() => window.__deadInk.mission.grenadeCount); })(), "Q no longer throws a grenade");
  await until(() => Math.abs(window.__deadInk.player.lean) < 0.05);
  // A lean is never left where it was. It used to be: held while you were killed or a round ended (you cannot
  // move then, so the lean was not being run and stayed, the view tilted the whole time), or held as the game was
  // paused or ended.
  await ink.keyboard.down("KeyQ");
  await until(() => window.__deadInk.player.lean < -0.8);
  await ink.evaluate(() => { window.__deadInk.player.movementLocked = true; });
  check(await until(() => window.__deadInk.player.lean === 0), "held while you cannot move (killed, between rounds), the lean straightens");
  await ink.evaluate(() => { window.__deadInk.player.movementLocked = false; });
  await until(() => window.__deadInk.player.lean < -0.8);
  // What being killed and coming back in do (`releaseKeys`): the key is forgotten, so you stand straight even
  // though the finger never left it.
  await ink.evaluate(() => window.__deadInk.player.releaseKeys());
  await ink.waitForTimeout(1500);
  check(await ink.evaluate(() => Math.abs(window.__deadInk.player.lean) < 0.05), "and after being killed or coming back the key is forgotten: you stand straight");
  await ink.keyboard.up("KeyQ");

  // Third person: the camera is out behind you while a frame is drawn, and back at your eye in between.
  await ink.keyboard.press("KeyH");
  check(await until(() => window.__deadInk.mission.thirdPerson.outside && !!window.__deadInk.mission.selfAvatar?.actor?.root.visible), "H steps out to third person and draws your own body");
  const view = await ink.evaluate(() => {
    const d = window.__deadInk, m = d.mission, cam = d.camera.perspective, eye = cam.position.clone();
    const forward = eye.clone(); cam.getWorldDirection(forward);
    m.update(1 / 60, performance.now() / 1000);
    const out = cam.position.clone().sub(eye);
    const behind = -out.dot(forward), hiddenArms = !m.weapons.root.visible;
    m.finishFrame();
    return { behind, back: cam.position.distanceTo(eye), hiddenArms };
  });
  check(view.behind > 0.2, `the drawn view is behind you (${view.behind.toFixed(2)} m)`);
  check(view.back < 1e-6, "and the camera is back at your eye afterwards, so aiming is unchanged");
  check(view.hiddenArms, "the first-person arms are put away");
  await ink.keyboard.press("KeyH");
  check(await until(() => !window.__deadInk.mission.thirdPerson.outside && window.__deadInk.mission.weapons.root.visible), "H again returns to first person");

  // The quest's reward: The Last Word takes the gun in hand, wears its own skin, and a sight lets a pistol aim.
  const word = await ink.evaluate(() => {
    const m = window.__deadInk.mission;
    const before = m.weapons.canAim;
    m.giveLastWord(); m.giveLastWord();
    return { pistolAims: before, wonders: m.weapons.slots.filter((s) => s?.wonder).length, worn: m.weapons.worn?.camo, name: [...document.querySelectorAll("*")].some((n) => n.children.length === 0 && n.textContent === "The Last Word") };
  });
  check(word.pistolAims, "a pistol with a red dot fitted can be aimed");
  check(word.wonders === 1 && word.worn === "last-word", "finishing the quest hands over The Last Word, once");
  check(word.name, "and the hotbar names it");

  // Gun game, alone: each kill hands you the next gun on the ladder, and the last one wins the match.
  const ladder = await ink.evaluate(() => {
    const m = window.__deadInk.mission, seen = [];
    m.mode = "gun"; m.pvpBegin();
    seen.push(m.weapons.slots[0]?.name);
    for (let i = 0; i < 9; i++) { m.pvpKilled(1, m.coop.id, 0, "pistol"); seen.push(m.weapons.slots[0]?.name); }
    m.pvpKilled(1, m.coop.id, 0, "sniper");
    m.pvpFrame(0.016);
    const out = { seen, rung: m.pvpRung, over: m.pvpOver > 0, bar: document.querySelector(".pvp-bar")?.textContent };
    m.mode = "zombies"; m.pvpBegin();
    return out;
  });
  check(ladder.seen.join() === "pistol,burst,smg,pdw,shotgun,ak,lever,lmg,magnum,sniper", `gun game walks the ladder (${ladder.seen.join(" > ")})`);
  check(ladder.rung === 10 && ladder.over, "the kill with the last gun wins the match");

  // The mode and map changed while this player was not being set up for it (at the menu, say): the next frame
  // of play puts them in the same game as everyone else, with that game's gun.
  const healed = await ink.evaluate(() => {
    const d = window.__deadInk, m = d.mission;
    m.mode = "snipe"; m.arena = "city";
    m.pvpFrame(0.016);
    const out = { gun: m.weapons.slots[0]?.name, other: m.weapons.slots[1], inCity: Math.abs(d.player.body.position.x - 600) < 41, setFor: m.pvpSetFor };
    m.arena = "compound"; m.mode = "zombies"; m.pvpBegin();
    return out;
  });
  check(healed.gun === "sniper" && healed.other === null && healed.inCity, `a game set up for the wrong mode corrects itself (${JSON.stringify(healed)})`);
  check(await ink.evaluate(() => !!document.querySelector(".mp-join input") && document.querySelector(".mp-code")?.hidden === true), "the Multiplayer page has Join a friend by code");

  // Paper Street, the second map: free-for-all there puts you in the block, on the ground, at a clear place.
  const city = await ink.evaluate(() => {
    const d = window.__deadInk, m = d.mission;
    m.arena = "city"; m.mode = "ffa"; m.pvpBegin();
    const at = d.player.body.position, clear = m.pvpSpawns.map((spawn) => d.player.world.floor(spawn.clone().setY(2), 0.3, 3));
    const out = { built: m.cityBuilt, spawns: m.pvpSpawns.length, inside: Math.abs(at.x - 600) < 41 && Math.abs(at.z) < 29, y: at.y, blocked: clear.filter((y) => !(Math.abs(y) < 0.3)).length, hint: document.body.innerText.includes("power lever") };
    m.arena = "compound"; m.mode = "zombies"; m.pvpBegin();
    return out;
  });
  check(city.built && city.spawns === 14 && city.inside && Math.abs(city.y) < 0.3, `Paper Street: you start in the block, on the ground (${JSON.stringify(city)})`);
  check(city.blocked === 0, "every place to come back at is clear ground");
  check(!city.hint, "no quest hint during a fight between players");
  // Colour on the page, and the player's own character.
  const colour = await ink.evaluate(() => {
    const d = window.__deadInk, hex = (c) => "#" + c.getHexString(); let walls = new Set(), painted = 0, plain = 0;
    d.scene.traverse((o) => { if (o.isMesh && /: paper surfaces$/.test(o.name)) { if (/exterior walls/.test(o.name)) walls.add(hex(o.material.color)); if (hex(o.material.color) === "#ffffff") plain++; else painted++; } });
    return { sky: hex(d.scene.background), walls: walls.size, painted, plain };
  });
  check(colour.sky !== "#ffffff" && colour.walls >= 4 && colour.painted > 150, `the map is washed with colour: a sky, and buildings in different colours (${JSON.stringify(colour)})`);
  const character = await ink.evaluate(async () => {
    const m = window.__deadInk.mission, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const before = m.myState().ch;
    [...document.querySelectorAll("button, a, [role=tab]")].find((n) => n.textContent.trim() === "Character").click();
    await wait(400);
    for (const [part, choice] of [["body", 5], ["top", 6], ["legs", 1], ["hat", 3], ["face", 1], ["back", 2], ["shoes", 1], ["gloves", 3], ["topStyle", 3], ["legStyle", 1], ["neck", 1]]) document.querySelector(`[data-part="${part}"][data-choice="${choice}"]`).click();
    await wait(200);
    return { before, after: m.myState().ch, stored: localStorage.getItem("dead-ink-character"), pressed: document.querySelectorAll('.character [aria-pressed="true"]').length, doll: !!document.querySelector(".char-doll svg"), live: !!document.querySelector(".char-stage .char-preview canvas") };
  });
  check(character.before === "0.0.0.0.0.0.0.0.0.0.0" && character.after === "5.6.1.3.1.2.1.3.3.1.1" && character.stored === "5.6.1.3.1.2.1.3.3.1.1" && character.pressed === 11 && character.doll && character.live, `the Character page dresses you, keeps it, and tells the lobby (${JSON.stringify(character)})`);
  // The gunsmith: a box for each place a part goes, the gun's numbers as bars, the parts for the chosen place.
  const smith = await ink.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    [...document.querySelectorAll("button, a, [role=tab]")].find((n) => n.textContent.trim() === "Armory").click();
    await wait(500);
    document.querySelector('[data-kind="attachments"]').click();
    document.querySelector('[data-gun="ak"]').click();
    await wait(300);
    const first = { slots: document.querySelectorAll(".gs-slot").length, stats: document.querySelectorAll(".gs-stat").length, title: document.querySelector(".gs-title h3")?.textContent, picked: document.querySelector('.gs-slot[aria-pressed="true"]')?.dataset.slot };
    document.querySelector('.gs-slot[data-slot="grip"]').click();
    await wait(200);
    return { ...first, after: document.querySelector('.gs-slot[aria-pressed="true"]')?.dataset.slot, heading: document.querySelector(".gs-options h4")?.textContent, parts: document.querySelectorAll(".gs-options .armory-fitting").length, pips: document.querySelector(".gs-pips em")?.textContent };
  });
  check(smith.slots === 5 && smith.stats === 6 && smith.title === "AK rifle" && smith.after === "grip" && smith.heading === "Grip" && smith.parts >= 2 && /^Fitted \d \/ 5$/.test(smith.pips ?? ""), `the Armory's attachments are a gunsmith: five places on the AK, six bars, parts by place (${JSON.stringify(smith)})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  app.process().kill();
}
console.log(failed ? "ink FAILED" : "ink ok");
process.exit(failed ? 1 : 0);
