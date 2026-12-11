// Dead Ink player against player, between two hubs through a local relay: the host picks free-for-all, the
// guest follows, shots hurt, a kill is scored and told to both, the dead player comes back somewhere else,
// and the fifteenth kill wins and starts the next match.
// Run with: xvfb-run -a -s "-screen 0 1400x950x24" node test/ink-pvp.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7794";
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-pvp-"));
const apps = [];
let failed = false;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed = true; };

async function player(name, storage) {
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
  const [ink] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:dead-ink"] .btn.primary')]);
  await ink.waitForSelector("#walk-start", { state: "attached", timeout: 60000 });
  await ink.evaluate((storage) => { for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); }, storage);
  return ink;
}
const probe = async (ink, url) => {
  await ink.evaluate((url) => { location.href = url; }, url);
  await ink.waitForFunction(() => !!window.__deadInk && !!document.querySelector(".coop-panel"), null, { timeout: 60000 });
  await ink.waitForTimeout(2500);
};
const until = (ink, test, arg, timeout = 60000) => ink.waitForFunction(test, arg, { timeout }).then(() => true, () => false);

try {
  const host = await player("Shay", { "dead-ink-mode": "ffa" });
  const guest = await player("David", { "dead-ink-mode": "zombies" });
  await probe(host, (await host.evaluate(() => location.href)).replace(/\?.*$/, "") + "?mode=zombies&probe=1");
  check(await host.evaluate(() => window.__deadInk.mission.mode === "zombies" && !!document.querySelector("#walk-start")?.parentElement?.querySelector(".dead-ink-game select")), "a visit starts on Zombies, with the game picker by the Start button");
  await host.evaluate(() => { const select = document.querySelector(".dead-ink-mode select"); select.value = "ffa"; select.dispatchEvent(new Event("change")); });
  check(await host.evaluate(() => window.__deadInk.mission.mode === "ffa"), "the host picks free-for-all");
  let link = "";
  for (let attempt = 1; attempt <= 6 && !link; attempt++) {
    await host.evaluate(() => document.querySelector(".coop-invite")?.click());
    link = await host.waitForFunction(() => document.querySelector(".coop-link input")?.value, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => "");
  }
  check(/join=[A-Z0-9]{5}/.test(link), "the host has an invite link");
  // Public games: the host lists the game and sets a custom rule; the guest sees it in the list with a Join button.
  const code = link.match(/join=([A-Z0-9]+)/)[1];
  await guest.evaluate(() => document.querySelector(".mp-refresh").click());
  check(await until(guest, () => /No public games/.test(document.querySelector(".mp-panel")?.textContent ?? ""), null, 15000), "a private game is not in the public list");
  await host.evaluate(() => { const box = document.querySelector(".mp-public input"); box.checked = true; box.dispatchEvent(new Event("change")); const goal = document.querySelector(".mp-rules select"); goal.value = "20"; goal.dispatchEvent(new Event("change")); });
  await guest.waitForTimeout(800);
  await guest.evaluate(() => document.querySelector(".mp-refresh").click());
  check(await until(guest, (code) => !!document.querySelector(`.mp-room button[data-join="${code}"]`), code, 15000), "ticked Public, it is listed for others with a Join button");
  check(await guest.evaluate(() => /Shay's game/.test(document.querySelector(".mp-room")?.textContent ?? "") && /Free-for-all/.test(document.querySelector(".mp-room")?.textContent ?? "") && /1 \/ 4/.test(document.querySelector(".mp-room")?.textContent ?? "")), "with the host's name, the mode and the player count");
  // By code alone, as from the public list, a typed code or an older invite: no seed in the address. The guest
  // must end up in the host's world all the same, or every station stands somewhere else for them.
  const seed = new URL(link).searchParams.get("seed");
  const bare = new URL(link); bare.searchParams.delete("seed"); bare.searchParams.set("probe", "1");
  await guest.evaluate((url) => { location.href = url; }, bare.href);
  check(/^\d+$/.test(seed ?? "") && await until(guest, (seed) => new URLSearchParams(location.search).get("seed") === seed && !!window.__deadInk && !!document.querySelector(".coop-panel"), seed, 90000), `joined by code alone, the guest opens again in the host's world (seed ${seed})`);
  // The map has to be set up before its stations can be read: wait for them, not for a guess at how long that takes
  // (the map is bigger than it was, and takes longer).
  for (const ink of [host, guest]) await until(ink, () => !!window.__deadInk?.mission?.box && window.__deadInk.mission.wallBuys.length > 3, null, 120000);
  await guest.waitForTimeout(1000);
  const places = (ink) => ink.evaluate(() => { const m = window.__deadInk.mission, r = (v) => [v.x, v.y, v.z].map((n) => Math.round(n * 10) / 10).join(" "); return JSON.stringify({ box: r(m.box.root.position), spots: m.boxSpots.map((s) => r(s.wall)), guns: m.wallBuys.map((b) => r(b.spot.wall)) }); });
  const hostPlaces = await places(host), guestPlaces = await places(guest);
  check(hostPlaces === guestPlaces && JSON.parse(hostPlaces).spots.length > 1 && JSON.parse(hostPlaces).guns.length > 3, `the Mystery Box, its other places and the wall guns stand in the same places for both (${JSON.parse(hostPlaces).box})`);
  check(await until(guest, () => document.querySelector(".mp-rules select")?.value === "20" && document.querySelector(".mp-rules select").disabled, null, 30000), "the guest sees the host's custom rule, and cannot change it");
  check(await until(host, () => window.__deadInk.mission.coop.paired), "the guest joined the host's room");

  await host.click("#walk-start");
  check(await until(host, () => window.__deadInk.player.playing && window.__deadInk.mission.pvpSpawns.length > 6), "the host is in, with places to come back at");
  check(await until(guest, () => !!document.querySelector(".coop-start") || window.__deadInk.mission.lastTick), "the guest sees the host's game");
  check(await until(guest, () => window.__deadInk.mission.mode === "ffa"), "the guest follows the host's mode");
  await guest.evaluate(() => (document.querySelector(".coop-start") || document.querySelector("#walk-start")).click());
  check(await until(guest, () => window.__deadInk.player.playing && window.__deadInk.mission.pvp && !document.querySelector(".pvp-bar")?.hidden), "the guest is in the fight, with the score line up");
  await host.waitForTimeout(4000);
  const quiet = await host.evaluate(() => { const m = window.__deadInk.mission; return { zombies: m.director.snapshot().length, round: m.rounds.round }; });
  check(quiet.zombies === 0 && quiet.round === 0, `no zombies and no rounds (${JSON.stringify(quiet)})`);
  check(await until(host, () => window.__deadInk.mission.mates.get(1)?.state?.dn === 0) && await until(guest, () => window.__deadInk.mission.mates.get(0)?.state?.dn === 0), "each sees the other standing");
  const about = (ink) => ink.evaluate(() => { const d = window.__deadInk, m = d.mission; return JSON.stringify({ playing: d.player.playing, started: d.player.hasStarted, mode: m.mode, arena: m.arena, spawns: m.pvpSpawns.length, dead: +m.pvpDead.toFixed(1), out: m.pvpOut, over: +m.pvpOver.toFixed(1), mates: [...m.mates].map(([id, mate]) => [id, mate.state?.dn, mate.state?.ps]) }); });
  console.log("host", await about(host)); console.log("guest", await about(guest));
  if (process.env.INK_PVP_STOP) throw new Error("stopping early, as asked");

  // Stand them face to face in the open, three metres apart, then the host shoots the guest as it sees them.
  const stand = async () => {
    await guest.evaluate(() => { window.__deadInk.mission.reviveGrace = 0; });
    const at = await host.evaluate(() => { const d = window.__deadInk, s = d.mission.spawn; d.player.body.teleport(s.clone()); return [s.x, s.y, s.z]; });
    await guest.evaluate((at) => { const d = window.__deadInk, p = d.player.body.position.clone().set(at[0] + 3, at[1], at[2]); d.player.body.teleport(p); }, at);
    return until(host, (at) => { const f = window.__deadInk.mission.mates.get(1)?.avatar.feet; return !!f && Math.hypot(f.x - at[0] - 3, f.z - at[2]) < 0.4; }, at);
  };
  const shoot = () => host.evaluate(() => {
    const d = window.__deadInk, m = d.mission, eye = d.player.body.position.clone(); eye.y += 1.65;
    const target = m.mates.get(1).avatar.feet.clone(); target.y += 1.0;
    m.shot({ origin: eye, direction: target.sub(eye).normalize(), range: 170, damage: 34, weapon: "ak" });
  });
  check(await stand(), "the host sees the guest where the guest stands");
  await guest.evaluate(() => { window.__deadInk.mission.reviveGrace = 0; });
  await shoot();
  check(await until(guest, () => window.__deadInk.mission.state.health < 100 && window.__deadInk.mission.state.health > 0), "one rifle round hurts and does not kill");
  for (let i = 0; i < 8 && !(await guest.evaluate(() => window.__deadInk.mission.pvpDead > 0)); i++) { await shoot(); await guest.waitForTimeout(400); }
  check(await until(guest, () => window.__deadInk.mission.pvpDeaths === 1), "the guest died");
  check(await until(host, () => window.__deadInk.mission.state.kills === 1), "the host has the kill");
  check(await until(host, () => window.__deadInk.mission.mates.get(1)?.state?.dn === 2 || window.__deadInk.mission.mates.get(1)?.state?.de === 1), "the host sees the guest down");
  const before = await guest.evaluate(() => window.__deadInk.player.body.position.toArray());
  check(await until(guest, () => window.__deadInk.mission.pvpDead <= 0 && window.__deadInk.mission.state.health === 100, null, 120000), "the guest comes back at full health");
  const after = await guest.evaluate(() => window.__deadInk.player.body.position.toArray());
  check(Math.hypot(after[0] - before[0], after[2] - before[2]) > 8, `somewhere else (${Math.hypot(after[0] - before[0], after[2] - before[2]).toFixed(0)} m away)`);
  check(await guest.evaluate(() => window.__deadInk.mission.weapons.slots.filter(Boolean).length === 2), "with a gun and a pistol");

  // The guest's knife works on the host, through the host's relay of its own hit.
  await host.evaluate(() => { window.__deadInk.mission.reviveGrace = 0; });
  await stand();
  await guest.evaluate(() => { const m = window.__deadInk.mission; m.coop.send({ t: "pvp-hit", to: 0, by: 1, n: 40, h: 0, w: "pistol" }); });
  check(await until(host, () => window.__deadInk.mission.state.health === 60), "a guest's hit reaches the host");

  // The fifteenth kill wins, and the next match starts with everyone back at nothing.
  await host.evaluate(() => { window.__deadInk.mission.state.kills = 19; });
  await stand();
  for (let i = 0; i < 10 && !(await guest.evaluate(() => window.__deadInk.mission.pvpDeaths === 2)); i++) { await guest.evaluate(() => { window.__deadInk.mission.reviveGrace = 0; }); await shoot(); await guest.waitForTimeout(400); }
  check(await until(host, () => window.__deadInk.mission.pvpOver > 0), "the custom twenty kills: the host calls the match");
  check(await until(guest, () => window.__deadInk.mission.pvpOver > 0), "the guest is told who won");
  // The result stays up for eight seconds of play; this machine draws a frame a second, so hurry the host's count along.
  await host.evaluate(() => { const m = window.__deadInk.mission; m.pvpOver = Math.min(m.pvpOver, 0.3); });
  check(await until(host, () => window.__deadInk.mission.pvpOver <= 0 && window.__deadInk.mission.state.kills === 0, null, 120000), "the next match starts at nothing for the host");
  check(await until(guest, () => window.__deadInk.mission.pvpOver <= 0 && window.__deadInk.mission.pvpDeaths === 0, null, 60000), "and for the guest");

  // 1v1 rounds: the host changes the mode mid-game, the guest follows, and the host runs the rounds.
  const kill = async () => {
    await stand();
    for (let i = 0; i < 10 && !(await guest.evaluate(() => window.__deadInk.mission.pvpOut)); i++) { await guest.evaluate(() => { window.__deadInk.mission.reviveGrace = 0; }); await shoot(); await guest.waitForTimeout(400); }
  };
  const hurry = () => host.evaluate(() => { const m = window.__deadInk.mission; m.pvpClock = Math.min(m.pvpClock, 0.2); });
  await host.evaluate(() => { const select = document.querySelector(".dead-ink-mode select"); select.value = "duel"; select.dispatchEvent(new Event("change")); });
  check(await until(guest, () => window.__deadInk.mission.mode === "duel"), "the guest follows the host to 1v1 rounds");
  await host.waitForTimeout(1500);
  if (!(await host.evaluate(() => window.__deadInk.player.playing))) await host.evaluate(() => document.querySelector("#walk-start").click());
  check(await until(host, () => window.__deadInk.player.playing), "the host is back in after changing the mode");
  await hurry();
  const inRound = (n) => [host, guest].map((ink) => until(ink, (n) => { const m = window.__deadInk.mission; return m.pvpRound === n && !m.pvpOut && m.state.health === 100; }, n, 120000));
  check((await Promise.all(inRound(1))).every(Boolean), "round 1 starts for both");
  const apart = await Promise.all([host, guest].map((ink) => ink.evaluate(() => window.__deadInk.player.body.position.toArray())));
  check(Math.hypot(apart[0][0] - apart[1][0], apart[0][2] - apart[1][2]) > 25, `they start far apart (${Math.hypot(apart[0][0] - apart[1][0], apart[0][2] - apart[1][2]).toFixed(0)} m)`);
  check(await Promise.all([host, guest].map((ink) => ink.evaluate(() => window.__deadInk.mission.weapons.slots[0]?.name))).then((guns) => guns[0] && guns[0] === guns[1]), "with the same gun");
  await host.waitForTimeout(1000);
  await kill();
  check(await until(guest, () => window.__deadInk.mission.pvpOut), "the guest is out for the round, not back in three seconds");
  await hurry();
  check(await until(host, () => window.__deadInk.mission.pvpWins[0] === 1, null, 120000), "the host takes the round");
  check(await until(guest, () => window.__deadInk.mission.pvpWins[0] === 1 && window.__deadInk.mission.pvpPhase === "end"), "and the guest is told");
  await hurry();
  check((await Promise.all(inRound(2))).every(Boolean), "round 2 starts for both");
  await host.evaluate(() => { window.__deadInk.mission.pvpWins[0] = 4; });
  await host.waitForTimeout(1000);
  await kill();
  await hurry();
  await until(host, () => window.__deadInk.mission.pvpWins[0] === 5, null, 120000);
  await hurry();
  check(await until(host, () => window.__deadInk.mission.pvpOver > 0, null, 120000), "five rounds wins the match");
  check(await until(guest, () => window.__deadInk.mission.pvpOver > 0), "for the guest too");
  // No name tag gives an enemy away.
  check(await host.evaluate(() => [...document.querySelectorAll(".coop-tag")].every((tag) => tag.hidden)), "an enemy's name tag is hidden");

  // The party stays a party from one game to the next. The match is over; the host picks a different game on
  // the screen of cards and it starts for everyone: nobody leaves the room, and the guest (who pressed nothing)
  // is in the new game with the host, set down at its start, still two players in the same room.
  const roomCodes = await Promise.all([host, guest].map((ink) => ink.evaluate(() => window.__deadInk.mission.coop.code)));
  await guest.evaluate(() => { const m = window.__deadInk.mission; m.state.points = 4321; m.state.kills = 9; });
  const gameBefore = await host.evaluate(() => window.__deadInk.mission.gameNo);
  await host.evaluate(() => document.exitPointerLock?.());
  await host.keyboard.press("Escape");
  await host.waitForTimeout(800);
  check(await host.evaluate(() => { const button = document.querySelector(".game-pick"); if (!button?.offsetParent) return false; button.click(); return !document.querySelector(".game-pick-screen").hidden; }), "paused in the middle of a game, the host still has the choice of game");
  await host.evaluate(() => { document.querySelector('.game-card[data-mode="zombies"]').click(); document.querySelector(".game-pick-done").click(); });
  check(await until(host, (was) => window.__deadInk.mission.mode === "zombies" && window.__deadInk.mission.gameNo > was, gameBefore), "picking Zombies starts a new game on the host");
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.mode === "zombies" && m.hostGame === m.lastTick?.g && m.state.phase === "active" && m.state.points < 4321 && m.state.kills === 0; }, null, 60000), "the guest is taken into it: Zombies, a fresh game, without pressing anything");
  const stillIn = await Promise.all([host, guest].map((ink) => ink.evaluate(() => { const m = window.__deadInk.mission; return { code: m.coop.code, mates: m.matesHere().length, pvp: m.pvp }; })));
  check(stillIn[0].code === roomCodes[0] && stillIn[1].code === roomCodes[1] && roomCodes[0] === roomCodes[1] && stillIn.every((a) => a.mates === 1 && !a.pvp), `nobody left the room (${JSON.stringify(stillIn)})`);
  // And back again, from the scores: the choice is on the game-over page too.
  check(await host.evaluate(() => /Next: Zombies/.test(document.querySelector(".menu-gameover-actions .over-change")?.textContent ?? "")), "the scores page says what is next, with a way to change it");
  check(await guest.evaluate(() => /the host picks/.test(document.querySelector(".menu-gameover-actions .over-change")?.textContent ?? "")), "and tells a guest the host picks");

  // Hell, together (the second quest, hell.ts). The guest asks for the portal; the host takes everyone down; the
  // guest sees the Devil as the Devil; and when the host kills him the ending runs for both and both have won.
  for (const ink of [host, guest]) await ink.evaluate(() => { window.__deadInk.mission.invincible = true; });
  // The host picked the game from the pause menu: back into it first (a paused host pauses the world).
  if (!(await host.evaluate(() => window.__deadInk.player.playing))) await host.evaluate(() => document.querySelector("#walk-start").click());
  check(await until(host, () => window.__deadInk.player.playing && window.__deadInk.mission.state.phase === "active") && await until(guest, () => window.__deadInk.player.hasStarted && window.__deadInk.mission.state.phase === "active"), "both are in the new game");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.setPower(true, true); });
  check(await until(host, () => window.__deadInk.mission.curseStep === "seals"), "the power on, the seals wake on the host");
  check(await until(guest, () => window.__deadInk.mission.curseStep === "seals" && window.__deadInk.mission.seals.every((seal) => seal.shown)), "the guest sees the seals wake when the host turns the power on");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.breakSeal(0, 1); m.breakSeal(1, 1); m.breakSeal(2, 1); });
  check(await until(guest, () => window.__deadInk.mission.curseStep === "portal" && window.__deadInk.mission.portal.open && window.__deadInk.mission.seals.every((seal) => seal.broken)), "and the portal open, the three seals broken");
  await host.evaluate(() => { const m = window.__deadInk.mission; m.usePortal(1); m.descent = 0.05; });
  check(await until(host, () => window.__deadInk.mission.inHellNow) && await until(guest, () => window.__deadInk.mission.inHellNow), "a guest steps in, and both are taken down");
  const landed = await Promise.all([host, guest].map((ink) => ink.evaluate(() => { const p = window.__deadInk.player.body.position; return [p.x, p.z]; })));
  check(landed.every(([x, z]) => Math.hypot(x - 40, z + 150) < 20) && Math.hypot(landed[0][0] - landed[1][0], landed[0][1] - landed[1][1]) > 2, `each at their own place on Hell's floor (${JSON.stringify(landed.map((p) => p.map(Math.round)))})`);
  await host.evaluate(() => { window.__deadInk.mission.devilTimer = 0.05; });
  check(await until(host, () => !!window.__deadInk.mission.devil, null, 120000), "the Devil climbs out on the host");
  check(await until(guest, () => { const m = window.__deadInk.mission, z = m.director.zombies.find((zombie) => zombie.state === "chase" && zombie.brute?.devil); return !!z && m.liveBoss() === z && !!z.actor.rig.bones.head.getObjectByName("Devil wear"); }, null, 120000), "and the guest sees him as the Devil, horns and all, with his name on the bar");
  await host.evaluate(() => { const m = window.__deadInk.mission, z = m.devil; m.director.kill(z); m.killed(z.position.clone(), z); });
  check(await until(host, () => window.__deadInk.mission.epilogue.active) && await until(guest, () => window.__deadInk.mission.epilogue.active && !window.__deadInk.mission.inHellNow, null, 120000), "killed, the ending runs for both");
  for (const ink of [host, guest]) await ink.evaluate(() => { window.__deadInk.mission.epilogue.elapsed = 17.9; });
  const wonBoth = await Promise.all([host, guest].map((ink) => until(ink, () => window.__deadInk.mission.state.phase === "dead" && document.querySelector("#gameover-page-title")?.textContent === "The curse is lifted", null, 120000)));
  check(wonBoth.every(Boolean), "and both have won: the scores say the curse is lifted");

  // Get Back, together (story/). The host picks the campaign from the scores; the guest is taken along into its
  // cutscene; both see the other side as people; a guest's cut, parry and finisher go through the host; and what
  // a player says is read on the other's screen.
  await host.evaluate(() => { const m = window.__deadInk.mission; localStorage.removeItem("dead-ink-story"); m.setMode("story", true); m.restart(); document.querySelector("#walk-start").click(); });
  check(await until(host, () => window.__deadInk.player.playing && window.__deadInk.mission.story.phase === "intro"), "the host starts Get Back from the scores: the chapter's cutscene");
  if (!(await guest.evaluate(() => window.__deadInk.player.playing))) await guest.evaluate(() => document.querySelector("#walk-start").click());
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.mode === "story" && window.__deadInk.player.playing && m.story.active && m.story.phase === "intro" && m.weapons.bladeOut && m.player.movementLocked; }, null, 120000), "the guest is taken along: the same cutscene, blade out, nobody moving");
  await host.evaluate(() => { window.__deadInk.mission.story.skipScene(); });
  check(await until(guest, () => { const m = window.__deadInk.mission; return m.story.phase === "go" && !m.player.movementLocked; }, null, 120000), "the host skips it, for both");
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
console.log(failed ? "ink pvp FAILED" : "ink pvp ok");
process.exit(failed ? 1 : 0);
