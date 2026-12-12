// ThaStreetsOfLondon with a friend, between two hubs through a local relay: the guest joins the host's game, is
// taken into the same cutscene, sees the other side as the same people, and its cuts, parry and finisher go
// through the host; what a player says is read on the other's screen, and what is in a friend's hands is seen.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/streets-coop.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7796";
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-streets-coop-"));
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

try {
  const host = await player("Shay");
  const guest = await player("David");
  await host.evaluate(() => { localStorage.setItem("dead-ink-crew", "Test Crew"); });
  await probe(host, (await host.evaluate(() => location.href)).replace(/\?.*$/, "") + "?mode=zombies&probe=1");
  let link = "";
  for (let attempt = 1; attempt <= 24 && !link; attempt++) {
    await host.evaluate(() => document.querySelector(".coop-invite")?.click());
    link = await host.waitForFunction(() => document.querySelector(".coop-link input")?.value, null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => "");
  }
  check(/join=[A-Z0-9]{5}/.test(link), "the host has an invite link");
  const joined = new URL(link); joined.searchParams.set("probe", "1");
  await guest.evaluate((url) => { location.href = url; }, joined.href);
  check(await until(guest, () => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, 90000) && await until(host, () => window.__deadInk.mission.coop.paired, null, 90000), "the guest joins the host's room by the link");
  await host.click("#walk-start", { timeout: 180000 });
  check(await until(host, () => window.__deadInk.player.playing && window.__deadInk.mission.story.phase === "roam" && window.__deadInk.mission.trade.active), "the host presses Play: out on the roads");
  await host.keyboard.press("Space");
  check(await until(guest, () => !!document.querySelector(".coop-start") || !!window.__deadInk.mission.lastTick, null, 90000), "the guest sees the host's game");
  await guest.evaluate(() => (document.querySelector(".coop-start") || document.querySelector("#walk-start")).click());
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.mode === "story" && window.__deadInk.player.playing && m.story.active && m.story.phase === "roam"; }, null, 120000), "the guest is in the host's game, on the roads");
  // The host has a name and walks to chapter one's start: the chapter is for both.
  await host.evaluate(() => { const m = window.__deadInk.mission; m.trade.state.sales = Math.max(3, m.trade.state.sales); });
  await host.waitForTimeout(1000);
  await host.evaluate(() => { const m = window.__deadInk.mission; m.player.body.teleport(new m.player.body.position.constructor(213 - 37, 0.1, 11)); m.player.world.refresh(); });
  check(await until(host, () => window.__deadInk.mission.story.phase === "intro", null, 60000), "the host walks to chapter one's start: its cutscene");
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.story.phase === "intro" && m.weapons.bladeOut && m.player.movementLocked; }, null, 120000), "and is taken into the same cutscene, blade out, nobody moving");
  check(await until(guest, () => window.__deadInk.mission.story.crew === "Test Crew", null, 60000), "under the host's crew name");
  await host.evaluate(() => { window.__deadInk.mission.story.skipScene(); });
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.story.phase === "go" && !m.player.movementLocked; }, null, 120000), "the host skips it, for both");
  check(await until(host, () => window.__deadInk.mission.mates.get(1)?.state?.ac === 4, null, 60000), "the host sees the guest standing at guard with a blade");
  await guest.evaluate(() => { window.__deadInk.mission.fistsOut = true; });
  check(await until(host, () => { const m = window.__deadInk.mission, mate = m.mates.get(1); return mate?.state?.ac === 8 && mate.avatar.crewBlade?.visible === false; }, null, 60000), "and, when the guest puts it away, with bare fists and no blade");
  await guest.evaluate(() => { window.__deadInk.mission.fistsOut = false; });
  await until(guest, () => window.__deadInk.mission.arm === "short", null, 30000);
  for (const ink of [host, guest]) await ink.evaluate(() => { const m = window.__deadInk.mission; m.invincible = true; m.player.body.teleport(new m.player.body.position.constructor(213 - 25 + (m.isGuest ? 3 : 0), 0, 11 - 6)); m.player.world.refresh(); });
  check(await until(host, () => window.__deadInk.mission.story.phase === "fight" && window.__deadInk.mission.director.aliveCount >= 4, null, 120000), "at the shop the fight starts on the host, with more of them for two");
  check(await until(guest, () => { const m = window.__deadInk.mission, out = m.director.zombies.filter((z) => z.state === "chase"); return m.story.phase === "fight" && out.length >= 4 && out.every((z) => z.goon === "younger" && /^younger:/.test(z.actor.root.userData.goonLook)); }, null, 120000), "and the guest sees them as the same people, dressed and armed");
  // One of them, put in front of the guest on the host (where they really are).
  const bringToGuest = async () => {
    const at = await guest.evaluate(() => { const m = window.__deadInk.mission, p = m.player.body.position, f = m.camera.perspective.getWorldDirection(p.clone()).setY(0).normalize(); return [p.x + f.x * 1.6, p.y, p.z + f.z * 1.6]; });
    const index = await host.evaluate(([x, y, z]) => { const m = window.__deadInk.mission, d = m.director, to = new m.player.body.position.constructor(x, y, z); const goon = d.zombies.filter((g) => g.state === "chase").sort((a, b) => a.position.distanceTo(to) - b.position.distanceTo(to))[0]; if (!goon) return -1; goon.health = goon.maxHealth = 5000; d.relocate(goon, to); return d.zombies.indexOf(goon); }, at);
    await until(guest, ([i, x, z]) => { const g = window.__deadInk.mission.director.zombies[i]; return !!g && g.state === "chase" && Math.hypot(g.position.x - x, g.position.z - z) < 0.6; }, [index, at[0], at[2]], 60000);
    return index;
  };
  let index = await bringToGuest();
  await guest.evaluate(() => { window.__deadInk.mission.bladeWant = true; });
  check(await until(host, (i) => window.__deadInk.mission.director.zombies[i].health === 5000 - 55, index, 60000), "the guest's cut lands on the host's copy of him, for what a forehand does");
  check(await until(guest, () => window.__deadInk.mission.story.heat.value > 0, null, 30000), "and the guest's own screen knows it hit");
  await guest.evaluate((i) => { const m = window.__deadInk.mission, g = m.director.zombies[i]; m.invincible = false; m.setGuard(true); m.damage(20, "zombie", g.position.clone().setY(g.position.y + 1.3), undefined, { index: i, heavy: false }); m.setGuard(false); m.invincible = true; }, index);
  check(await until(host, (i) => window.__deadInk.mission.director.zombies[i].stun > 0, index, 30000), "the guest's parry makes him reel on the host");
  check(await until(guest, (i) => window.__deadInk.mission.director.zombies[i].stun > 0 && /FINISH/.test(document.querySelector(".story-prompt").textContent), index, 60000), "the guest sees him reel, and is offered the finisher");
  await until(guest, () => window.__deadInk.mission.bladeWait <= 0 && window.__deadInk.mission.bladeLand === null, null, 30000);
  check(await guest.evaluate(() => window.__deadInk.mission.finisher()), "the guest takes it");
  check(await until(host, (i) => window.__deadInk.mission.director.zombies[i].state !== "chase", index, 30000), "and he is dead on the host");
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.story.run.finishers === 1 && m.story.run.kills === 1 && m.state.kills >= 1; }, null, 30000), "the kill and the finisher are the guest's own");
  check(await until(host, () => [...document.querySelectorAll(".story-says li")].some((li) => /David/.test(li.textContent)), null, 30000), "and what the guest said about it is on the host's screen, under the guest's name");
} catch (error) {
  console.log("FAIL", error.message);
  failed = true;
} finally {
  for (const app of apps) app.process().kill();
  relay.kill();
}
console.log(failed ? "streets coop FAILED" : "streets coop ok");
process.exit(failed ? 1 : 0);
