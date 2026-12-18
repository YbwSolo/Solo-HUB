// Runaway's surf mode from the hub: the Modes page opens it (the same window, the page opened another way), its
// six maps are there with their pictures, a map is ridden from its deck to its way out by a rider in the page
// (the checks' own, steering at the line and holding into every ramp), the ride is kept (its time, the ride of
// the day, its ghost) and shown, a second ride the same day is not another ride of the day, and back on the run
// the points from surfing are in the ledger.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-surf-"));
const app = await electron.launch({
  args: [".", "--no-sandbox"],
  env: { ...process.env, SOLO_USER_DATA: path.join(tmp, "data"), SOLO_GAMES_DIR: path.join(tmp, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" },
});
try {
  const page = await app.firstWindow();
  await page.waitForSelector("#firstName");
  await page.keyboard.type("Shay");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.waitForSelector("#dock");
  await page.click('#dock [data-view="games"]');
  await page.waitForSelector('.card[data-key="builtin:runaway"]');
  const [win] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:runaway"] .btn.primary')]);
  const problems = [];
  win.on("pageerror", (e) => problems.push("error: " + String(e.message || e)));
  win.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  win.on("requestfailed", (r) => problems.push(`failed ${r.url()} ${r.failure()?.errorText}`));
  win.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text()));
  const ready = () => win.waitForFunction(() => !!window.__parkour && !!window.__course && !!window.__menu?.menu, null, { timeout: 90000, polling: 500 });
  await ready();
  await win.waitForFunction(() => document.body.classList.contains("making") && !!document.querySelector("#runner-done"), null, { timeout: 60000, polling: 500 });
  await win.evaluate(() => document.querySelector("#runner-done").click());
  // The Modes page: the ways to play (and the editor), the run marked as where you are; Surf opens the page another way.
  const modes = await win.evaluate(() => { window.__menu.menu.show("modes"); return [...document.querySelectorAll("#modes button")].map((b) => [b.dataset.mode, b.classList.contains("on")]); });
  assert.deepEqual(modes, [["run", true], ["surf", false], ["endless", false], ["gym", false], ["edit", false]], "the modes, and the run is where you are");
  assert.equal(await win.evaluate(() => document.body.classList.contains("surf")), false);
  await Promise.all([win.waitForNavigation({ timeout: 60000 }), win.evaluate(() => document.querySelector('#modes [data-mode="surf"]').click())]);
  assert.match(win.url(), /^sologame:\/\/builtin\.runaway\/index\.html\?mode=surf$/);
  await ready();
  const home = await win.evaluate(() => ({
    surf: document.body.classList.contains("surf"), making: document.body.classList.contains("making"),
    race: !!document.querySelector('#menu .rail [data-tab="race"]')?.offsetParent, maps: document.querySelector('#menu .rail [data-tab="places"] b')?.innerText.trim(),
    sub: document.querySelector("#play-sub")?.textContent, here: document.querySelector("#modes button.on")?.dataset.mode,
  }));
  assert.deepEqual(home, { surf: true, making: false, race: true, maps: "MAPS", sub: "Ride Slipstream", here: "surf" }, "the surf menu: the runner is already made, maps for places, and (from 0.46.0) a race to host");
  await win.evaluate(() => window.__menu.menu.show("places"));
  await win.waitForFunction(() => document.querySelectorAll("#places button").length === 6, null, { timeout: 20000 });
  const maps = await win.evaluate(() => ({ names: window.__course.places.map((_p, i) => { window.__menu.menu.pick(i); return document.querySelector("#pv-name").textContent; }), go: document.querySelector("#pv-go").textContent, boards: window.__menu.menu.host.boards() }));
  assert.deepEqual(maps, { names: ["Slipstream", "Afterburn", "Cold Front", "Night Shift", "Updraft", "Undertow"], go: "Ride it", boards: ["Slipstream", "Afterburn", "Cold Front", "Night Shift", "Updraft", "Undertow"] }, "six maps, each with a board");
  // A map is nothing but ramps: a deck to start on, and then every solid thing on the line is a ramp's face.
  const made = await win.evaluate(() => window.__course.places.map((p) => ({ ramps: Math.max(...p.course.segs.map((g) => g.ramp)), checkpoints: p.course.checkpoints.length, rings: p.course.hoops.length, diamonds: p.course.diamonds.length })));
  assert.ok(made.every((m) => m.ramps >= 8 && m.checkpoints === m.ramps + 1 && m.rings >= 1 && m.diamonds >= 40), "every map: eight ramps or more, each a checkpoint, a ring, diamonds: " + JSON.stringify(made));

  // The rider: the checks' own (mods/parkour/scripts/surf-bot.ts), in the page.
  const rider = () => win.evaluate(() => {
    const p = window.__parkour, c = window.__course;
    let i = 0;
    window.__ride = (seconds) => {
      const course = c.places[c.index].course, pts = course.route.map((r) => r.at);
      const ahead = (prev, feet, far) => {
        let a = { x: prev.x, z: prev.z }, k = Math.min(i, pts.length - 1), b = { x: pts[k].x, z: pts[k].z };
        const sx = b.x - a.x, sz = b.z - a.z, len = Math.hypot(sx, sz);
        let along = len > 1e-6 ? Math.max(0, Math.min(len, ((feet.x - a.x) * sx + (feet.z - a.z) * sz) / len)) : 0, left = far;
        for (;;) {
          const l = Math.hypot(b.x - a.x, b.z - a.z), dx = l > 1e-6 ? (b.x - a.x) / l : 0, dz = l > 1e-6 ? (b.z - a.z) / l : -1;
          if (along + left <= l || k >= pts.length - 1) { const d = Math.min(l + (k >= pts.length - 1 ? left : 0), along + left); return { x: a.x + dx * d, z: a.z + dz * d }; }
          left -= l - along; along = 0; a = b; k++; b = { x: pts[k].x, z: pts[k].z };
        }
      };
      let surfed = 0, top = 0;
      const r = p.advance((m) => {
        if (document.querySelector("#tab-results")?.classList.contains("on")) return null;
        const feet = m.feet, target = pts[Math.min(i, pts.length - 1)], prev = i > 0 ? pts[i - 1] : course.checkpoints[0].at;
        let dx = target.x - prev.x, dz = target.z - prev.z; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
        if (i < pts.length && (feet.x - target.x) * dx + (feet.z - target.z) * dz > -0.15) i++;
        const aim = ahead(prev, feet, Math.max(4, m.speed * 0.4));
        p.view.yaw = Math.atan2(-(aim.x - feet.x), -(aim.z - feet.z));
        const sx = target.x - prev.x, sz = target.z - prev.z, far = sx * sx + sz * sz, part = far > 1e-6 ? Math.max(0, Math.min(1, ((feet.x - prev.x) * sx + (feet.z - prev.z) * sz) / far)) : 1;
        p.view.pitch = m.state === "surf" ? Math.max(-0.5, Math.min(0.5, (prev.y + (target.y - prev.y) * part - feet.y) * 0.25)) : 0;
        if (m.state === "surf") surfed++;
        top = Math.max(top, m.speed);
        return { forward: 1, right: m.state === "surf" ? m.wallSide : 0, sprint: true };
      }, seconds);
      return { ...r, surfed: surfed / 120, top, done: !!document.querySelector("#tab-results")?.classList.contains("on") };
    };
  });
  const ride = async () => {
    await rider();
    let surfed = 0, top = 0;
    for (let k = 0; k < 16; k++) { const r = await win.evaluate(() => window.__ride(5)); surfed += r.surfed; top = Math.max(top, r.top); if (r.done) break; }
    return win.evaluate(([surfed, top]) => ({
      surfed, top, done: document.querySelector("#tab-results").classList.contains("on"), kicker: document.querySelector("#res-kicker").textContent, line: document.querySelector("#res-line").textContent,
      cells: Object.fromEntries([...document.querySelectorAll("#res-cells div")].map((d) => [d.querySelector("small")?.textContent, d.querySelector("b")?.textContent])),
      kept: JSON.parse(localStorage.getItem("runaway-surf")), ghost: (localStorage.getItem("runaway-ghost-surf0") ?? "").length, runKept: localStorage.getItem("parkour-run"),
    }), [surfed, top]);
  };
  await win.evaluate(() => window.__menu.menu.host.onPlace(0));
  await win.waitForFunction(() => window.__parkour.mover.surfing && window.__course.index === 0, null, { timeout: 30000 });
  const first = await ride();
  assert.equal(first.done, true, "the map is ridden to its way out: " + JSON.stringify(first));
  assert.equal(first.kicker, "First ride in the book");
  assert.match(first.line, /^Slipstream\. The first ride of the day here: \+40 points\.$/);
  assert.ok(first.surfed > 20 && first.top > 30 && first.top < 46, `most of it on the ramps, fast, never faster than they give (${first.surfed.toFixed(1)} s on ramps, top ${first.top.toFixed(1)} m/s)`);
  assert.ok(first.kept.legs[0] > 30 && first.kept.legs[0] < 42 && first.kept.rides === 1 && first.kept.days[0] === new Date().toISOString().slice(0, 10), "its time and the ride of the day are kept: " + JSON.stringify(first.kept));
  assert.equal(first.cells.Falls, "0", "without a fall");
  assert.match(first.cells.Rings, /^1 \/ 1$/, "through its ring");
  assert.ok(first.ghost > 1000, "its ghost is kept");
  assert.equal(first.runKept, null, "nothing of the run's is written by a surf ride");
  // Again the same day: a ride, but not another ride of the day; the ghost of the first is there to race.
  await win.evaluate(() => document.querySelector('#tab-results [data-act="again"]').click());
  await win.waitForFunction(() => !document.querySelector("#tab-results").classList.contains("on"), null, { timeout: 20000 });
  const second = await ride();
  assert.equal(second.done, true, "and ridden again");
  assert.match(second.line, /Already ridden today/);
  assert.equal(second.kept.rides, 1, "one ride of the day on a map");
  await win.screenshot({ path: "test/shots/runaway-surf.png" });
  // Back to the run: the page opened the first way, and what surfing earned is in the ledger there.
  await win.evaluate(() => window.__menu.menu.show("modes"));
  await Promise.all([win.waitForNavigation({ timeout: 60000 }), win.evaluate(() => document.querySelector('#modes [data-mode="run"]').click())]);
  await ready();
  const back = await win.evaluate(() => {
    window.__menu.menu.show("unlocks");
    const rows = Object.fromEntries(window.__parkour.earned.ledger ? window.__parkour.earned.ledger().map((r) => [r[0], r[2]]) : [...document.querySelectorAll("#ledger div")].map((d) => [d.querySelector("small")?.textContent, d.querySelector("b")?.textContent]));
    return { surf: document.body.classList.contains("surf"), places: window.__course.places.length, rows, text: document.querySelector("#ledger").innerText };
  });
  assert.equal(back.surf, false);
  assert.equal(back.places, 10, "the ten places again (The Crossing is the tenth from 0.84.0)");
  assert.match(back.text, /Surf maps ridden/i, "the ledger has the rides: " + back.text);
  assert.match(back.text, /Medals on surf maps/i);
  const real = problems.filter((p) => !/ERR_ABORTED/.test(p));
  assert.deepEqual(real, [], "no errors or missing files");
  console.log("runaway surf: ok");
} finally {
  await app.close();
}
