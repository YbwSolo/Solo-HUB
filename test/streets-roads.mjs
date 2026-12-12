// ThaStreetsOfLondon, The Roads, played from the hub: the menu's choice, the lock-up (plant, water, cut, pack,
// stash), the people who are asking, a sale, the visit after a few sales and what seeing it off pays, what is
// kept between games, and a guest doing the same through the host.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/streets-roads.mjs
// The waits the game makes the player sit through are cut short here (the test machine draws two frames a second).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7797";
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-streets-roads-"));
const apps = [];
let failed = false;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed = true; };

async function player(name) {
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
  await page.click('#dock [data-view="games"]');
  const [ink] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:tha-streets-of-london"] .btn.primary')]);
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  return ink;
}
const probe = async (ink, url) => {
  await ink.evaluate((url) => { location.href = url; }, url);
  await ink.waitForFunction(() => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, { timeout: 60000 });
  await ink.waitForTimeout(2500);
};
const until = (ink, test, arg, timeout = 60000) => ink.waitForFunction(test, arg, { timeout }).then(() => true, () => false);
// What a player can do with F from where they stand, by its label; pressing it is the game's own `use`.
const press = (ink, label) => ink.evaluate((label) => { const m = window.__deadInk.mission, t = m.player.actions.extraTargets().find((t) => new RegExp(label).test(t.label)); return t ? t.use() !== false : null; }, label);
const trade = (ink) => ink.evaluate(() => { const m = window.__deadInk.mission, s = m.trade.state; return { cash: s.cash, pots: s.pots.map((p) => p.stage), loose: s.loose.bags, stash: s.stash.bags, mine: s.carry[m.coop.id]?.bags ?? 0, sales: s.sales, customers: s.customers.length, raid: s.raid }; });

try {
  const host = await player("Shay");
  const errors = []; host.on("pageerror", (e) => errors.push(String(e.message || e)));
  const base = (await host.evaluate(() => location.href)).replace(/\?.*$/, "") + "?mode=zombies&probe=1";
  await probe(host, base);

  // The menu: Story is what Play starts until The Roads is chosen, and the choice is kept.
  const menu = await host.evaluate(async () => {
    const pressed = () => [...document.querySelectorAll(".streets-play button[data-play]")].map((b) => `${b.dataset.play}:${b.getAttribute("aria-pressed")}`).join();
    const before = pressed();
    document.querySelector('[data-play="roads"]').click();
    await new Promise((r) => setTimeout(r, 400));
    return { before, after: pressed(), kept: localStorage.getItem("streets-play"), rows: document.querySelector(".menu-home-extra").textContent };
  });
  check(menu.before === "story:true,roads:false" && menu.after === "story:false,roads:true" && menu.kept === "roads" && /The Roads/.test(menu.rows) && !/Chapter/.test(menu.rows),
    `the menu offers Story or The Roads, and keeps the choice (${JSON.stringify(menu)})`);
  await until(host, () => !!window.__deadInk.mission.ready);
  await host.click("#walk-start", { timeout: 180000 });
  check(await until(host, () => { const m = window.__deadInk.mission; return window.__deadInk.player.playing && m.story.phase === "roam" && m.trade.active && !m.player.movementLocked; }), "Play goes straight onto the roads: no cutscene, and you can move");
  const start = await host.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; m.updateGuide(0); return { x: Math.round(p.x - 213), z: Math.round(p.z - 11), blade: m.weapons.bladeOut, gun: m.weapons.current?.id ?? null, zombies: m.director.aliveCount, round: m.state.round,
    hud: document.querySelector(".trade-hud").textContent, hudShown: !document.querySelector(".trade-hud").hidden, guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent), root: m.trade.root.visible }; });
  check(Math.abs(start.x + 24) <= 4 && Math.abs(start.z - 9) <= 4 && start.blade && start.gun === null && start.zombies === 0 && start.root && start.hudShown && /£40/.test(start.hud) && /Plant up/.test(start.guide.join()),
    `you start at your own lock-up with £40, a blade and no gun, and are told to plant (${JSON.stringify(start)})`);
  await host.evaluate(() => { window.__deadInk.mission.invincible = true; });

  // The people: you, until you dress yourself, and the estate's own.
  const me = await host.evaluate(() => ({ ch: window.__deadInk.mission.myState().ch, saved: localStorage.getItem("dead-ink-character") }));
  check(/^20\./.test(me.ch) && me.saved === null, `nobody starts as a blue stickman: a person in a hoodie until they dress themselves (${JSON.stringify(me)})`);
  check(await until(host, () => { const w = window.__deadInk.mission.people.walkers; return w.length === 11 && w.every((x) => !!x.avatar.actor) && w.some((x) => x.state.mv === 1); }, null, 90000), "eleven people are about, in the estate and out in Canal Side, and some of them are walking somewhere");
  const estate = await host.evaluate(() => { const m = window.__deadInk.mission; return m.people.walkers.map((w) => ({ tone: Number(w.state.ch.split(".")[0]), far: Math.round(Math.hypot(w.at.x - 213, w.at.z - 11)), face: !!w.avatar.actor.rig.bones.head.getObjectByName("Character wear"), gun: w.avatar.actor.gun.visible })); });
  check(estate.every((w) => w.tone >= 18 && w.far < 290 && w.face && !w.gun) && estate.some((w) => w.far < 45) && new Set(estate.map((w) => w.tone)).size > 1, `ordinary people with faces, in the estate and down the High Road, carrying nothing (${JSON.stringify(estate)})`);

  // The lock-up.
  const planted = [await press(host, "^Plant Estate Green"), await press(host, "^Plant Estate Green")];
  let now = await trade(host);
  check(planted.join() === "true,true" && now.cash === 20 && now.pots.join() === "dry,dry", `planting costs the seed and leaves the pot wanting water (${JSON.stringify(now)})`);
  check(await press(host, "^Water it") && await press(host, "^Water it") && (now = await trade(host)).pots.join() === "growing,growing", "watered, they grow");
  await until(host, () => window.__deadInk.mission.trade.pots[0].plant.visible);
  const waiting = await host.evaluate(() => { const m = window.__deadInk.mission; m.updateGuide(0); return { left: m.trade.state.pots.map((p) => Math.round(p.left)), guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent).join(" / "), plant: m.trade.pots[0].plant.visible }; });
  check(waiting.left.every((s) => s > 60 && s <= 70) && /Growing: 2 pots/.test(waiting.guide) && waiting.plant, `a pot takes over a minute, and the guide counts it down (${JSON.stringify(waiting)})`);
  await host.evaluate(() => { for (const p of window.__deadInk.mission.trade.state.pots) p.left = 0.2; });
  check(await until(host, () => window.__deadInk.mission.trade.state.pots.every((p) => p.stage === "ready")), "and then they are ready");
  check(await press(host, "^Cut it down") && await press(host, "^Cut it down") && (now = await trade(host)).loose === 10 && now.pots.join() === "empty,empty", `cut down, two pots are ten bags' worth on the bench (${JSON.stringify(now)})`);
  check(await press(host, "^Pack") && await press(host, "^Pack") && (now = await trade(host)).loose === 0 && now.stash === 10, "packed six at a time into the stash");
  check(await press(host, "^Take") && (now = await trade(host)).mine === 10 && now.stash === 0, "and into your pockets");
  const poor = await press(host, "^Another pot");
  check(poor === false && (await trade(host)).pots.length === 2, "the board will not sell a pot you cannot pay for");

  // Somebody asks.
  await host.evaluate(() => { window.__deadInk.mission.trade.state.next = 0.05; });
  check(await until(host, () => { const t = window.__deadInk.mission.trade; return t.state.customers.length === 1 && !![...t.people.values()][0]?.avatar.actor; }, null, 90000), "somebody comes asking, and stands where they can be found");
  const asking = await host.evaluate(() => { const m = window.__deadInk.mission, t = m.trade, c = t.state.customers[0], p = t.people.get(c.spot); m.updateGuide(0);
    return { want: c.want, spot: c.spot, price: Math.round(c.want * 20 * (c.spot >= 8 ? 1.35 : 1)), look: p.state.ch, tone: Number(p.state.ch.split(".")[0]), far: Math.round(Math.hypot(p.at.x - (213 - 24), p.at.z - (11 + 16))), gun: p.avatar.actor.gun.visible, guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent).join(" / "), label: m.player.actions.extraTargets().find((x) => /^Sell/.test(x.label))?.label ?? "" }; });
  check(asking.want >= 1 && asking.want <= 3 && asking.tone >= 18 && !asking.gun && asking.far > 8 && /Someone is asking/.test(asking.guide) && new RegExp(`^Sell ${asking.want} · £${asking.price}$`).test(asking.label),
    `an ordinary person, out on the roads and not at your door, wanting one to three bags at £20 each, or £27 down the High Road (${JSON.stringify(asking)})`);
  check(await press(host, "^Sell") && (now = await trade(host)).cash === 20 + asking.price && now.mine === 10 - asking.want && now.sales === 1 && now.customers === 0, `the sale: the money in, the bags out, and they go (${JSON.stringify(now)})`);

  // The visit: after six sales the estate's old owners come for a cut.
  await host.evaluate(() => { const m = window.__deadInk.mission, s = m.trade.state; s.sales = 5; s.carry[m.coop.id] = { bags: 12, worth: 240 }; s.next = 0.05; });
  await until(host, () => window.__deadInk.mission.trade.state.customers.length === 1 && !![...window.__deadInk.mission.trade.people.values()][0]?.avatar.actor, null, 90000);
  const before = await trade(host);
  check(await press(host, "^Sell") && await until(host, () => { const m = window.__deadInk.mission; return m.trade.state.raid >= 3 && m.director.aliveCount >= 3; }, null, 60000), "the sixth sale brings three of the Cinders");
  const visit = await host.evaluate(() => { const m = window.__deadInk.mission, d = m.director; m.updateGuide(0); m.trade.state.next = 0.05; const out = d.zombies.filter((z) => z.state === "chase" || z.state === "spawn");
    return { kinds: [...new Set(out.map((z) => z.goon))].join(), guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent).join(" / "), targets: m.player.actions.extraTargets().some((t) => /^Sell/.test(t.label)) }; });
  // Anybody near them clears off, at a run.
  await host.evaluate(() => { const m = window.__deadInk.mission, w = m.people.walkers[0], z = m.director.zombies.find((z) => z.goon && z.state === "chase"); w.node = w.next = w.goal = m.graph.nearest(z.position.clone(), 3, 3); m.graph.point(w.node, w.at); w.scared = 0; });
  check(await until(host, () => { const w = window.__deadInk.mission.people.walkers[0]; return w.scared > 0 && w.goal !== w.node && w.state.mv === 1 && w.state.sp === 1; }, null, 60000), "one of the estate's people, finding them on their corner, runs for another");
  await host.waitForTimeout(3000);
  check(visit.kinds === "younger" && /see them off/.test(visit.guide) && (await trade(host)).customers === 0, `they are people with blades, the guide says so, and nobody comes to buy while they stand (${JSON.stringify(visit)})`);
  // Bring them up in front and cut them down: this is about what the visit does, not about the fighting (test/streets.mjs).
  await host.evaluate(() => { const m = window.__deadInk.mission, d = m.director, p = m.player.body.position, f = m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize();
    for (const z of d.zombies) if (z.goon && z.state === "chase") d.relocate(z, p.clone().addScaledVector(f, 1.6));
    d.slash(p.clone().setY(p.y + 1.5), f, 3.5, 80, 9999, 8); });
  check(await until(host, () => window.__deadInk.mission.trade.state.raid === 0 && window.__deadInk.mission.director.aliveCount === 0, null, 60000), "seen off");
  now = await trade(host);
  check(now.cash > before.cash + 80 && now.sales === 6, `and it pays: £80 out of their pockets on top of the sale (${JSON.stringify({ before: before.cash, after: now.cash })})`);

  // Kept between games; what was in your pockets is back in the stash.
  await host.evaluate(() => { const m = window.__deadInk.mission; m.trade.state.cash = 500; m.tradeDo({ a: "pot" }); });
  check((await trade(host)).pots.length === 3, "with the money, a third pot");
  const kept = await host.evaluate(() => JSON.parse(localStorage.getItem("streets-trade") ?? "null"));
  check(kept && kept.cash === 500 - 120 && kept.pots.length === 3 && kept.sales === 6 && kept.stash.bags === now.mine + now.stash && !("carry" in kept), `the lock-up is saved: cash, pots, sales, and pockets emptied into the stash (${JSON.stringify(kept)})`);

  // A guest joins a game already on the roads, and does the same through the host.
  let link = "";
  for (let attempt = 1; attempt <= 24 && !link; attempt++) {
    await host.evaluate(() => document.querySelector(".coop-invite")?.click());
    link = await host.waitForFunction(() => document.querySelector(".coop-link input")?.value, null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => "");
  }
  check(/join=[A-Z0-9]{5}/.test(link), "the host has an invite link");
  const guest = await player("David");
  const joined = new URL(link); joined.searchParams.set("probe", "1");
  await guest.evaluate((url) => { location.href = url; }, joined.href);
  check(await until(guest, () => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, 90000) && await until(host, () => window.__deadInk.mission.coop.paired, null, 90000), "a guest joins by the link");
  // The host's game is already going: the guest's way in is the Join button, which is drawn a moment after the
  // first word from the host arrives. Press whatever is offered until the guest is in.
  await until(guest, () => !!document.querySelector(".coop-start") || !!window.__deadInk.mission.lastTick, null, 90000);
  for (let i = 0; i < 40 && !await guest.evaluate(() => window.__deadInk.player.playing); i++) {
    await guest.evaluate(() => (document.querySelector(".coop-start") || document.querySelector("#walk-start"))?.click());
    await guest.waitForTimeout(3000);
  }
  check(await until(guest, () => { const m = window.__deadInk.mission; return window.__deadInk.player.playing && m.story.phase === "roam" && m.trade.active && m.trade.state.cash === 380 && m.trade.state.pots.length === 3; }, null, 120000), `and is on the roads too, looking at the host's lock-up: the same cash, the same pots (${await guest.evaluate(() => { const m = window.__deadInk.mission; return JSON.stringify({ playing: window.__deadInk.player.playing, guest: m.isGuest, mode: m.mode, phase: m.story.phase, storyOn: m.storyOn, active: m.story.active, trade: m.trade.active, cash: m.trade.state.cash, pots: m.trade.state.pots.length, tick: !!m.lastTick, state: m.state.phase, start: !!document.querySelector(".coop-start") }); })})`);
  const where = await guest.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; return { x: Math.round(p.x - 213), z: Math.round(p.z - 11), hud: document.querySelector(".trade-hud").textContent }; });
  check(Math.abs(where.x + 24) <= 5 && Math.abs(where.z - 9) <= 5 && /£380/.test(where.hud), `set down at the lock-up, with the crew's cash on screen (${JSON.stringify(where)})`);
  await guest.evaluate(() => { window.__deadInk.mission.invincible = true; });
  check(await press(guest, "^Plant Estate Green") !== null && await until(host, () => window.__deadInk.mission.trade.state.pots.some((p) => p.stage === "dry") && window.__deadInk.mission.trade.state.cash === 370, null, 60000), "the guest plants a pot: it is planted on the host, out of the crew's cash");
  check(await until(guest, () => window.__deadInk.mission.trade.state.pots.some((p) => p.stage === "dry") && /£370/.test(document.querySelector(".trade-hud").textContent), null, 60000), "and the guest sees it");
  await host.evaluate(() => { const m = window.__deadInk.mission, s = m.trade.state; s.stash = { bags: 9, worth: 180 }; s.customers = []; s.next = 0.05; });
  check(await until(guest, () => window.__deadInk.mission.trade.state.stash.bags === 9, null, 60000) && await press(guest, "^Take") !== null && await until(guest, () => (window.__deadInk.mission.trade.state.carry[1]?.bags ?? 0) === 9, null, 60000), "the guest fills their own pockets from the stash");
  check(await until(guest, () => { const t = window.__deadInk.mission.trade; return t.state.customers.length === 1 && !![...t.people.values()][0]?.avatar.actor && window.__deadInk.mission.player.actions.extraTargets().some((x) => /^Sell/.test(x.label)); }, null, 120000), "somebody asks, and the guest sees them in the same place");
  const cash = (await trade(host)).cash;
  check(await press(guest, "^Sell") !== null && await until(host, (cash) => { const s = window.__deadInk.mission.trade.state; return s.cash > cash && s.sales === 7 && s.customers.length === 0; }, cash, 60000), "the guest sells: the money goes to the crew, on the host");
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.trade.state.sales === 7 && m.trade.people.size === 0 && (m.trade.state.carry[1]?.bags ?? 9) < 9; }, null, 60000), "and on the guest's screen the bags are gone and so is the customer");
  check(errors.length === 0, `no errors on the way (${errors.join(" | ").slice(0, 300)})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  for (const app of apps) app.process().kill();
  relay.kill();
}
console.log(failed ? "streets roads FAILED" : "streets roads ok");
process.exit(failed ? 1 : 0);
