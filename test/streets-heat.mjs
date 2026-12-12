// ThaStreetsOfLondon, The Roads' second half, played from the hub: the stove and its needle, the runner, the
// heat, the police (caught with it on you, caught with nothing, not caught on a moped, lost), and a guest who is
// caught and sent home.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/streets-heat.mjs
// The numbers are mods/streets/scripts/trade-checks.ts. The test machine draws two frames a second.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7799";
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-streets-heat-"));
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
const until = (ink, test, arg, timeout = 60000) => ink.waitForFunction(test, arg, { timeout }).then(() => true, () => false);
const press = (ink, label) => ink.evaluate((label) => { const m = window.__deadInk.mission, t = m.player.actions.extraTargets().find((t) => new RegExp(label).test(t.label)); return t ? t.use() !== false : null; }, label);
const trade = (ink) => ink.evaluate(() => { const m = window.__deadInk.mission, s = m.trade.state, p = m.player.body.position; return { cash: s.cash, loose: s.loose.bags, worth: s.loose.worth, stash: s.stash.bags, mine: s.carry[m.coop.id]?.bags ?? 0, heat: Math.round(s.heat), police: s.police, cops: m.officers.cops.length, stove: s.stove, runner: s.runner, left: Math.round(s.stoveLeft),
  x: Math.round(p.x - 213), z: Math.round(p.z - 11), hud: document.querySelector(".trade-hud").textContent, labels: m.player.actions.extraTargets().map((t) => t.label) }; });
// The heat one sale short of the line, something to sell, and somebody down the High Road to sell it to.
const hotSale = (ink) => ink.evaluate(() => { const m = window.__deadInk.mission, s = m.trade.state; s.heat = 55; s.quiet = 0; s.carry[m.coop.id] = { bags: 6, worth: 120 }; s.customers = [{ spot: 9, want: 1, left: 100, look: 5 }]; s.next = 1e9; return m.tradeDo({ a: "sell", i: 9 }); });
const copTo = (ink, id) => ink.evaluate((id) => { const m = window.__deadInk.mission, cop = m.officers.cops[0], feet = id === m.coop.id ? m.player.body.position : m.mates.get(id).avatar.feet; cop.at.set(feet.x + 0.9, feet.y, feet.z); m.officers.think = 0; }, id);

try {
  const host = await player("Shay");
  const errors = []; host.on("pageerror", (e) => errors.push(String(e.message || e)));
  await host.evaluate(() => { localStorage.setItem("dead-ink-story", JSON.stringify({ prologue: true })); location.href = location.href.replace(/\?.*$/, "") + "?mode=zombies&probe=1"; });
  await host.waitForFunction(() => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, { timeout: 60000 });
  await host.waitForTimeout(2500);
  await until(host, () => !!window.__deadInk.mission.ready);
  await host.click("#walk-start", { timeout: 180000 });
  await until(host, () => window.__deadInk.player.playing && window.__deadInk.mission.trade.active);
  await host.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.trade.state.next = 1e9; });

  // The board sells a stove and a runner, once the place is fit for them.
  let now = await trade(host);
  check(!now.stove && !now.runner && now.labels.some((l) => /^A stove · needs the place done up$/.test(l)) && now.labels.some((l) => /^A runner · needs a proper set-up$/.test(l)) && !now.labels.some((l) => /Cook a batch/.test(l)) && await press(host, "^A stove") === false,
    `in the bare lock-up the board says what the stove and the runner need (${JSON.stringify(now.labels.slice(-3))})`);
  await host.evaluate(() => { const s = window.__deadInk.mission.trade.state; s.house = 2; });
  await host.waitForTimeout(800);
  now = await trade(host);
  check(now.labels.some((l) => /^A stove, for Blue Sherbet · £300$/.test(l)) && now.labels.some((l) => /^Take on a runner · £250$/.test(l)) && await press(host, "^A stove") === false,
    `with a proper set-up the board offers them, and neither is had for £40 (${JSON.stringify(now.labels.slice(-3))})`);
  await host.evaluate(() => { window.__deadInk.mission.trade.state.cash = 700; });
  check(await press(host, "^A stove") && await press(host, "^Take on a runner") && (now = await trade(host)).stove && now.runner && now.cash === 150 && now.labels.some((l) => /^Cook a batch of Blue Sherbet · £60$/.test(l)), `bought: the stove is in the lock-up and the runner is on (${now.cash} left)`);
  check(await until(host, () => { const t = window.__deadInk.mission.trade; return t.stove.visible && t.cards.length === 6; }, null, 30000), "and there to be seen");

  // The stove: a needle to hold; walk away and nothing is made or paid for.
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 25.7, 0, 11 + 19.6)); m.player.world.refresh(); });
  await host.waitForTimeout(1500);
  check(await press(host, "^Cook a batch") && await until(host, () => { const m = window.__deadInk.mission; return !!m.trade.cooking && !document.querySelector(".cook-game").hidden && /Blue Sherbet · \d+s/.test(document.querySelector(".cook-game").textContent) && m.player.actions.extraTargets().length === 0; }),
    "F at the stove starts a batch: the needle is up on screen, and F is the stove's key until it is done");
  const rose = await host.evaluate(async () => { const m = window.__deadInk.mission, from = m.trade.cooking.needle; m.player.padUse = true; await new Promise((r) => setTimeout(r, 2500)); const up = m.trade.cooking.needle; m.player.padUse = false; await new Promise((r) => setTimeout(r, 2500)); return { from, up, down: m.trade.cooking.needle }; });
  check(rose.up > rose.from && rose.down < rose.up, `held, the needle climbs; let go, it falls (${JSON.stringify(rose)})`);
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 24, 0, 11 + 4)); m.player.world.refresh(); });
  check(await until(host, () => window.__deadInk.mission.trade.cooking === null) && (now = await trade(host)).cash === 150 && now.loose === 0, "walk off and the batch is lost, and not charged for");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 25.7, 0, 11 + 19.6)); m.player.world.refresh(); });
  await host.waitForTimeout(1500);
  check(await press(host, "^Cook a batch"), "back at it");
  await host.evaluate(() => { const c = window.__deadInk.mission.trade.cooking; c.left = 0.2; c.good = 7.4; });
  check(await until(host, () => window.__deadInk.mission.trade.state.loose.bags === 6, null, 60000), "the batch comes off the stove: six bags, loose on the bench");
  now = await trade(host);
  check(now.cash === 90 && now.worth >= 6 * 86 && now.worth <= 6 * 92 && now.left > 30 && now.labels.some((l) => /^The stove is cooling · \d+s$/.test(l)) && now.labels.some((l) => /^Pack 6 bags$/.test(l)), `a clean one: £${now.worth / 6} a bag for £60, the stove cooling, and it packs like anything else (${JSON.stringify({ cash: now.cash, left: now.left })})`);

  // The runner sells out of the stash by himself.
  check(await press(host, "^Pack 6"), "packed");
  await host.evaluate(() => { window.__deadInk.mission.trade.state.runnerNext = 0.2; });
  check(await until(host, () => window.__deadInk.mission.trade.state.stash.bags === 4, null, 60000) && (now = await trade(host)).cash > 90 + 2 * 86 * 0.69 && now.cash < 90 + 2 * 92 * 0.71, `the runner takes two bags out of the stash and brings back the money, less his cut (£${now.cash - 90})`);

  // Heat, and the police.
  check(await hotSale(host) && await until(host, () => { const m = window.__deadInk.mission; return m.trade.state.police === 2 && m.officers.cops.length === 2 && m.officers.cops.every((c) => !!c.avatar.actor); }, null, 90000), "one sale too many down the High Road: two officers set out");
  const out = await host.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position; m.updateGuide(0); return { far: m.officers.cops.map((c) => Math.round(c.at.distanceTo(p))), look: m.officers.cops[0].state.ch, gun: m.officers.cops[0].avatar.actor.gun.visible, hud: document.querySelector(".trade-hud").textContent, guide: [...document.querySelectorAll(".guide-list li")].map((li) => li.textContent).join(" / "), zombies: m.director.aliveCount }; });
  check(out.far.every((d) => d > 15) && !out.gun && out.zombies === 0 && /PoliceABOUT/.test(out.hud) && /stash what is on you/.test(out.guide), `on foot, from a way off, carrying nothing; the panel and the guide say so (${JSON.stringify(out)})`);
  check(await until(host, (far) => { const m = window.__deadInk.mission, p = m.player.body.position; return m.officers.cops.some((c, i) => c.at.distanceTo(p) < far[i] - 3); }, out.far, 90000), "and they come for you");
  const before = await trade(host);
  await copTo(host, 0);
  check(await until(host, () => window.__deadInk.mission.trade.state.police === 0 && window.__deadInk.mission.officers.cops.length === 0, null, 60000), "one reaches you: nicked");
  now = await trade(host);
  check(now.mine === 0 && before.mine === 5 && now.cash === before.cash - Math.min(150, Math.round(before.cash * 0.25)) && now.stash === before.stash && now.heat <= 15 && Math.abs(now.x + 24) <= 4 && Math.abs(now.z - 9) <= 4,
    `what was on you is gone with a quarter of the cash, the stash is left alone, and you are back at the lock-up (${JSON.stringify({ cash: [before.cash, now.cash], x: now.x, z: now.z })})`);
  // With nothing on you they let you go, where you stand.
  check(await hotSale(host) && await until(host, () => window.__deadInk.mission.officers.cops.length === 2, null, 90000), "again");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.trade.state.carry[m.coop.id] = { bags: 0, worth: 0 }; m.player.body.teleport(new m.player.body.position.constructor(213 + 5, 0, 11 + 5)); m.player.world.refresh(); });
  const clean = await trade(host);
  await copTo(host, 0);
  check(await until(host, () => window.__deadInk.mission.trade.state.police === 0, null, 60000) && (now = await trade(host)).cash === clean.cash && Math.abs(now.x - 5) <= 2 && now.heat <= clean.heat - 29, `with nothing on you they find nothing: no fine, you stay where you are, and the heat drops (${clean.heat} to ${now.heat})`);
  // A moped is not caught; and left alone long enough they give up.
  check(await hotSale(host) && await until(host, () => window.__deadInk.mission.officers.cops.length === 2, null, 90000), "and again");
  await host.evaluate(() => { const m = window.__deadInk.mission, b = m.bikes; b.at.copy(m.player.body.position); b.state.heading = b.state.course = Math.PI / 2; m.bikeOn(); b.state.speed = 9; m.player.pressed.add("KeyW"); });
  await copTo(host, 0);
  await host.waitForTimeout(4000);
  check((now = await trade(host)).police === 2 && now.mine === 5, "on a moped at speed, an officer at your elbow does not catch you");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.pressed.clear(); for (const cop of m.officers.cops) cop.at.x += 90; m.officers.lost = 99; });
  check(await until(host, () => window.__deadInk.mission.trade.state.police === 0 && window.__deadInk.mission.officers.cops.length === 0, null, 60000) && (now = await trade(host)).mine === 5 && now.heat < 60, "left behind for long enough, they give up, and you keep what you had");
  await host.evaluate(() => { window.__deadInk.mission.bikeOff(); });
  const kept = await host.evaluate(() => JSON.parse(localStorage.getItem("streets-trade") ?? "null"));
  check(kept && kept.stove === true && kept.runner === true, "the stove and the runner are kept between games");

  // A guest: sees them, and is the one caught.
  let link = "";
  for (let attempt = 1; attempt <= 24 && !link; attempt++) {
    await host.evaluate(() => document.querySelector(".coop-invite")?.click());
    link = await host.waitForFunction(() => document.querySelector(".coop-link input")?.value, null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => "");
  }
  const guest = await player("David");
  const joined = new URL(link); joined.searchParams.set("probe", "1");
  await guest.evaluate((url) => { location.href = url; }, joined.href);
  check(/join=[A-Z0-9]{5}/.test(link) && await until(guest, () => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, 90000) && await until(host, () => window.__deadInk.mission.coop.paired, null, 90000), "a guest joins by the link");
  await until(guest, () => !!document.querySelector(".coop-start") || !!window.__deadInk.mission.lastTick, null, 90000);
  for (let i = 0; i < 40 && !await guest.evaluate(() => window.__deadInk.player.playing); i++) {
    await guest.evaluate(() => (document.querySelector(".coop-start") || document.querySelector("#walk-start"))?.click());
    await guest.waitForTimeout(3000);
  }
  check(await until(guest, () => { const m = window.__deadInk.mission; return window.__deadInk.player.playing && m.trade.active && m.trade.state.stove === true && m.trade.stove.visible; }, null, 120000), "and sees the crew's stove");
  await guest.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.player.body.teleport(new m.player.body.position.constructor(213 + 12, 0, 11 - 10)); m.player.world.refresh(); });
  await until(host, () => { const mate = window.__deadInk.mission.mates.get(1); return !!mate && Math.abs(mate.avatar.feet.x - (213 + 12)) < 1.5; }, null, 60000);
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 24, 0, 11 + 15)); m.player.world.refresh(); });
  check(await hotSale(host) && await until(host, () => window.__deadInk.mission.officers.cops.length === 2, null, 90000) && await until(guest, () => { const m = window.__deadInk.mission; return m.trade.state.police === 2 && m.officers.cops.length === 2 && /PoliceABOUT/.test(document.querySelector(".trade-hud").textContent); }, null, 60000),
    "the police come out on the host, and the guest sees them too");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.trade.state.carry[1] = { bags: 3, worth: 60 }; m.trade.state.cash = 200; });
  await copTo(host, 1);
  check(await until(host, () => { const s = window.__deadInk.mission.trade.state; return s.police === 0 && (s.carry[1]?.bags ?? 0) === 0 && s.cash === 150; }, null, 60000), "an officer reaches the guest: the guest's bags are gone and the crew is fined");
  check(await until(guest, () => { const m = window.__deadInk.mission, p = m.player.body.position; return Math.abs(p.x - (213 - 24)) <= 5 && Math.abs(p.z - (11 + 9)) <= 5 && m.officers.cops.length === 0; }, null, 60000), "and the guest is back at the lock-up, with the officers gone from their screen");
  check(errors.length === 0, `no errors on the way (${errors.join(" | ").slice(0, 300)})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  for (const app of apps) app.process().kill();
  relay.kill();
}
console.log(failed ? "streets heat FAILED" : "streets heat ok");
process.exit(failed ? 1 : 0);
