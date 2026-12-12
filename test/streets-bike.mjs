// ThaStreetsOfLondon, the mopeds, played from the hub: yours stands by the lock-up; F gets on; the keys ride it
// (throttle, steer, the front wheel up and down); going over the back or into a wall throws you; F gets off;
// and each player sees the other's moped where it is, ridden or standing.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/streets-bike.mjs
// How it rides, in numbers, is mods/streets/scripts/bike-checks.ts. The test machine draws two frames a second.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7798";
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-streets-bike-"));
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
const bike = (ink) => ink.evaluate(() => { const m = window.__deadInk.mission, b = m.bikes, s = b.state, me = m.myState(), c = m.camera.perspective.getWorldDirection(b.at.clone()), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  return { riding: b.riding, dropped: b.dropped, x: +(b.at.x - 213).toFixed(1), z: +(b.at.z - 11).toFixed(1), heading: +s.heading.toFixed(2), speed: +s.speed.toFixed(1), pitch: +s.pitch.toFixed(2), view: +Math.abs(wrap(Math.atan2(c.x, c.z) - s.heading)).toFixed(2),
    bk: me.bk, cr: me.cr ?? 0, mv: me.mv, hud: document.querySelector(".bike-hud").hidden ? "" : document.querySelector(".bike-hud").textContent, hands: m.weapons.root.visible, health: m.state.health,
    labels: m.player.actions.extraTargets().map((t) => t.label) }; });
const keys = (ink, down, up = []) => ink.evaluate(([down, up]) => { const p = window.__deadInk.mission.player.pressed; for (const k of up) p.delete(k); for (const k of down) p.add(k); }, [down, up]);

try {
  const host = await player("Shay");
  const errors = []; host.on("pageerror", (e) => errors.push(String(e.message || e)));
  await host.evaluate(() => { localStorage.setItem("dead-ink-story", JSON.stringify({ prologue: true })); location.href = location.href.replace(/\?.*$/, "") + "?mode=zombies&probe=1"; });
  await host.waitForFunction(() => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, { timeout: 60000 });
  await host.waitForTimeout(2500);
  await until(host, () => !!window.__deadInk.mission.ready);
  await host.click("#walk-start", { timeout: 180000 });
  await until(host, () => window.__deadInk.player.playing && window.__deadInk.mission.bikes.active);

  // Yours, by the lock-up.
  let now = await bike(host);
  check(!now.riding && Math.abs(now.x + 19.5) < 0.2 && Math.abs(now.z - 8.2) < 0.2 && now.labels.includes("Ride your moped") && now.hud === "" && now.bk?.[6] === 0, `your moped stands by the lock-up, to be got on with F (${JSON.stringify(now)})`);
  check(await host.evaluate(() => { const m = window.__deadInk.mission; return m.player.actions.extraTargets().find((t) => t.label === "Ride your moped").use(); }) && (now = await bike(host)).riding, "F gets on");
  await host.waitForTimeout(1500);
  now = await bike(host);
  check(now.riding && !now.hands && /0\s*mph/.test(now.hud) && now.bk?.[6] === 1 && now.cr === 1 && now.view < 0.2 && !now.labels.some((l) => /Plant|Pack|Stash|moped/.test(l)),
    `in the saddle: the blade is away, the dial is up, you face the way it points, and the lock-up's jobs wait until you are off (${JSON.stringify(now)})`);
  await host.evaluate(() => { const m = window.__deadInk.mission; m.bladeWant = true; });
  await host.waitForTimeout(2000);
  check(await host.evaluate(() => { const m = window.__deadInk.mission; return m.bladeLand === null && !m.bladeWant && !m.weapons.bladeBusy; }), "and nobody swings a blade from it");

  // The keys.
  const from = now;
  await keys(host, ["KeyW"]);
  check(await until(host, (z) => { const b = window.__deadInk.mission.bikes; return b.state.speed > 3 && b.at.z - 11 < z - 1.5; }, from.z, 90000), "W: it pulls away, the way it points");
  now = await bike(host);
  check(/[1-9]\d*\s*mph/.test(now.hud) && Math.abs(now.x - from.x) < 0.5 && now.mv === 0, `straight, with the speed on the dial, and the rider's legs still (${JSON.stringify({ hud: now.hud, x: now.x, z: now.z })})`);
  await keys(host, ["KeyD"]);
  check(await until(host, (h) => { const s = window.__deadInk.mission.bikes.state, d = Math.atan2(Math.sin(s.heading - h), Math.cos(s.heading - h)); return d < -0.5 && s.lean > 0.1; }, now.heading, 90000), "D: it turns right, leaning into it");
  await keys(host, [], ["KeyD"]);
  now = await bike(host);
  check(now.view < 0.35, `and the view has gone round with it (${now.view} rad off)`);
  // Room to play: back to the middle of the estate's road, pointing down it.
  const reset = (speed) => host.evaluate((speed) => { const m = window.__deadInk.mission, b = m.bikes, V = b.at.constructor; m.player.body.teleport(new V(213 - 10, 0.1, 11 + 2)); b.state.heading = b.state.course = Math.PI / 2; b.state.speed = speed; b.state.pitch = 0; b.state.pitchSpeed = 0; }, speed);
  await reset(6);
  await keys(host, ["KeyW", "ShiftLeft"]);
  check(await until(host, () => window.__deadInk.mission.bikes.state.pitch > 0.3, null, 90000), "Shift with the throttle: the front wheel comes up");
  await host.evaluate(() => { window.__deadInk.mission.bikes.run.wheelie = 31; });
  await keys(host, [], ["ShiftLeft"]);
  check(await until(host, () => window.__deadInk.mission.bikes.state.pitch === 0 && window.__deadInk.mission.bikes.run.wheelie === 0, null, 90000), "let go and it comes down");
  const best = await host.evaluate(() => ({ best: window.__deadInk.mission.bikes.bests.wheelie, kept: JSON.parse(localStorage.getItem("streets-bike") ?? "{}").wheelie }));
  check(best.best >= 31 && best.kept >= 31, `a long wheelie is your best, and it is kept (${JSON.stringify(best)})`);

  // Over the back.
  await reset(6);
  await host.evaluate(() => { const m = window.__deadInk.mission; m.invincible = false; m.state.health = 100; });
  await keys(host, ["KeyW", "ShiftLeft"]);
  check(await until(host, () => { const b = window.__deadInk.mission.bikes; return !b.riding && b.dropped; }, null, 120000), "hold Shift and it goes over the back: you are off, and the moped is on its side");
  await keys(host, [], ["KeyW", "ShiftLeft"]);
  now = await bike(host);
  check(now.health === 88 && now.hands && now.hud === "" && now.bk?.[6] === 0 && Math.abs(now.bk?.[5] - 1.35) < 0.01 && now.labels.includes("Pick your moped up and ride") && await host.evaluate(() => window.__deadInk.mission.player.mount === null),
    `it hurts a little, you are on your feet with your blade, and the moped waits to be picked up (${JSON.stringify({ health: now.health, bk: now.bk, labels: now.labels })})`);
  await host.evaluate(() => { window.__deadInk.mission.invincible = true; });

  // Into a wall.
  check(await host.evaluate(() => window.__deadInk.mission.player.actions.extraTargets().find((t) => /Pick your moped up/.test(t.label)).use()), "picked up and ridden again");
  await host.evaluate(() => { const m = window.__deadInk.mission, b = m.bikes, V = b.at.constructor; m.player.body.teleport(new V(213 - 24, 0.1, 11 + 15)); b.state.heading = b.state.course = 0; b.state.speed = 13; });
  await keys(host, ["KeyW"]);
  check(await until(host, () => { const b = window.__deadInk.mission.bikes; return !b.riding && b.dropped && b.at.z - 11 > 17; }, null, 120000), "flat out into the back wall of the lock-up: you come off there");
  await keys(host, [], ["KeyW"]);

  // F gets off.
  await host.evaluate(() => { const m = window.__deadInk.mission, b = m.bikes, V = b.at.constructor; b.at.set(213 - 10, 0, 11 + 2); b.state.heading = b.state.course = Math.PI / 2; m.setDown(new V(213 - 10, 0, 11 + 3), new V(213, 1, 11 + 3)); m.bikeOn(); });
  await host.waitForTimeout(1500);
  const sat = await host.evaluate(() => { const p = window.__deadInk.mission.player.body.position; return [p.x, p.z]; });
  await host.keyboard.press("KeyF");
  check(await until(host, () => !window.__deadInk.mission.bikes.riding, null, 30000), "F gets off");
  const stood = await host.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position, b = m.bikes; return { off: +Math.hypot(p.x - b.at.x, p.z - b.at.z).toFixed(2), dropped: b.dropped, mount: m.player.mount === null, label: m.player.actions.extraTargets().some((t) => t.label === "Ride your moped") }; });
  check(stood.off > 0.5 && stood.off < 1.3 && !stood.dropped && stood.mount && stood.label && Math.hypot(sat[0] - (213 - 10), sat[1] - (11 + 2)) < 0.3, `you step off beside it, and it stands there to be ridden again (${JSON.stringify(stood)})`);

  // From behind: H shows you on it, hands on the bars, and the first-person arms are put away.
  await host.evaluate(() => { const m = window.__deadInk.mission; m.bikeOn(); });
  await host.keyboard.press("KeyH");
  check(await until(host, () => { const m = window.__deadInk.mission; return m.thirdPerson.outside && !!m.selfAvatar?.actor && m.bikes.riding && m.bikes.mine.arms.visible === false && m.selfAvatar.actor.root.visible; }, null, 60000), "H: seen from behind, you are on the moped, and the arms of the first-person view are away");
  await host.keyboard.press("KeyH");
  check(await until(host, () => { const m = window.__deadInk.mission; return !m.thirdPerson.outside && m.bikes.mine.arms.visible === true; }, null, 60000), "H again: back behind your own eyes, hands on the bars");
  // Into one of the other side at speed: he takes it and reels, and the moped loses its speed.
  const ram = await host.evaluate(() => { const m = window.__deadInk.mission, b = m.bikes, body = m.player.body, V = body.position.constructor; body.teleport(new V(256 + 30, 0.1, 11 + 1)); b.state.heading = b.state.course = Math.PI / 2; b.state.speed = 12;
    const z = m.director.spawnGoon(new V(256 + 30 + 1.5, 0, 11 + 1), "younger", 900, 0); m.ramWait = 0; return z ? { id: z.id, health: z.health } : null; });
  check(!!ram && await until(host, (id) => { const z = window.__deadInk.mission.director.zombies.find((z) => z.id === id); return !!z && z.health < 900; }, ram.id, 60000), "ridden into at speed, one of the other side is hurt");
  const after = await host.evaluate((id) => { const m = window.__deadInk.mission, z = m.director.zombies.find((z) => z.id === id); return { lost: 900 - z.health, stun: z.stun > 0, speed: +m.bikes.state.speed.toFixed(1), riding: m.bikes.riding }; }, ram.id);
  check(after.lost >= 150 && after.lost <= 260 && after.stun && after.speed < 9 && after.riding, `a hard knock and he reels; the moped keeps going, slower (${JSON.stringify(after)})`);
  await host.evaluate(() => { const m = window.__deadInk.mission, d = m.director; for (const z of d.zombies) if (z.goon && z.state === "chase") d.slash(z.position.clone().setY(z.position.y + 1).add(new z.position.constructor(0, 0, 1)), new z.position.constructor(0, 0, -1), 3, 90, 9999, 4); m.bikeOff(); });
  // The weather: it rains in the street and not under the lock-up's roof, and there is a moon.
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 10, 0.1, 11 + 2)); m.player.world.refresh(); });
  check(await until(host, () => { const w = window.__deadInk.mission.weather; return w.rain.visible && w.rain.material.opacity > 0.25 && w.moon.visible; }, null, 60000), "out in the street it is raining, under a moon");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 24, 0.1, 11 + 17)); m.player.world.refresh(); });
  check(await until(host, () => !window.__deadInk.mission.weather.rain.visible, null, 60000), "and not inside the lock-up");
  // The moped back where the next part expects the host to have left it.
  await host.evaluate(() => { const m = window.__deadInk.mission, b = m.bikes; b.at.set(213 - 10, 0, 11 + 2); b.dropped = false; m.player.body.teleport(new b.at.constructor(213 - 10, 0.1, 11 + 3)); m.player.world.refresh(); });

  // Two players: each sees the other's.
  let link = "";
  for (let attempt = 1; attempt <= 24 && !link; attempt++) {
    await host.evaluate(() => document.querySelector(".coop-invite")?.click());
    link = await host.waitForFunction(() => document.querySelector(".coop-link input")?.value, null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => "");
  }
  const guest = await player("David");
  const joined = new URL(link); joined.searchParams.set("probe", "1");
  await guest.evaluate((url) => { location.href = url; }, joined.href);
  check(/join=[A-Z0-9]{5}/.test(link) && await until(guest, () => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, 90000) && await until(host, () => window.__deadInk.mission.coop.paired, null, 90000), "a guest joins by the link");
  // The host's game is already going: the guest's way in is the Join button, which is drawn a moment after the
  // first word from the host arrives. Press whatever is offered until the guest is in.
  await until(guest, () => !!document.querySelector(".coop-start") || !!window.__deadInk.mission.lastTick, null, 90000);
  for (let i = 0; i < 40 && !await guest.evaluate(() => window.__deadInk.player.playing); i++) {
    await guest.evaluate(() => (document.querySelector(".coop-start") || document.querySelector("#walk-start"))?.click());
    await guest.waitForTimeout(3000);
  }
  check(await until(guest, () => { const m = window.__deadInk.mission; return window.__deadInk.player.playing && m.bikes.active && Math.abs(m.bikes.at.x - (213 - 18.1)) < 0.2; }, null, 120000), "the guest has a moped of their own, in the next place along");
  check(await until(host, () => { const o = window.__deadInk.mission.bikes.others.get(1); return !!o && Math.abs(o.root.position.x - (213 - 18.1)) < 0.2 && o.root.parent !== null; }, null, 60000), "the host sees it standing there");
  check(await until(guest, () => { const o = window.__deadInk.mission.bikes.others.get(0); return !!o && Math.abs(o.root.position.x - (213 - 10)) < 0.3 && Math.abs(o.root.position.z - (11 + 2)) < 0.3; }, null, 60000), "and the guest sees the host's where the host left it");
  await guest.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.bikeOn(); m.player.pressed.add("KeyW"); });
  check(await until(host, () => { const m = window.__deadInk.mission, o = m.bikes.others.get(1), mate = m.mates.get(1); return !!o && mate?.state?.bk?.[6] === 1 && mate.state.cr === 1 && o.root.position.z < 11 + 8.2 - 1.5; }, null, 120000), "the guest rides off: on the host's screen the moped goes with them, and they sit it");
  await guest.evaluate(() => { const m = window.__deadInk.mission; m.player.pressed.clear(); m.bikeOff(); });
  check(await until(host, () => window.__deadInk.mission.mates.get(1)?.state?.bk?.[6] === 0, null, 60000), "and when they get off, it stands where they left it");
  check(errors.length === 0, `no errors on the way (${errors.join(" | ").slice(0, 300)})`);
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  for (const app of apps) app.process().kill();
  relay.kill();
}
console.log(failed ? "streets bike FAILED" : "streets bike ok");
process.exit(failed ? 1 : 0);
