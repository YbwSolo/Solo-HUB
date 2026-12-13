// Runaway from the hub: its card opens it in its own window, it loads with no errors or missing files, the run
// starts in the first place, the arms and knife load, and a scripted run moves the runner on.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-run-"));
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
  const card = await page.waitForSelector('.card[data-key="builtin:runaway"]');
  assert.match(await card.textContent(), /Runaway/);
  const [win] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:runaway"] .btn.primary')]);
  const problems = [];
  win.on("pageerror", (e) => problems.push("error: " + String(e.message || e)));
  win.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  win.on("requestfailed", (r) => problems.push(`failed ${r.url()} ${r.failure()?.errorText}`));
  assert.match(win.url(), /^sologame:\/\/builtin\.runaway\/index\.html/);
  win.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text()));
  await win.waitForFunction(() => !!window.__parkour && !!window.__course, null, { timeout: 60000, polling: 500 }).catch((e) => { console.log(problems); throw e; });
  assert.equal(await win.title(), "Runaway");
  // Step the game by hand from here: the test machine draws slowly, and the loop would starve the loading.
  await win.evaluate(() => window.__parkour.advance(() => null, 0));
  await win.waitForFunction(() => window.__parkour.arms.loaded, null, { timeout: 60000, polling: 500 });
  assert.ok((await win.evaluate(() => window.__parkour.arms.clipNames)).includes("idle"), "the knife's clips are cut");
  const before = await win.evaluate(() => window.__parkour.mover.feet.z);
  await win.evaluate(() => window.__parkour.advance(() => ({ forward: 1, sprint: true }), 2));
  const after = await win.evaluate(() => window.__parkour.mover.feet.z);
  assert.ok(before - after > 10, `the runner runs (${(before - after).toFixed(1)} m in 2 s)`);
  await win.screenshot({ path: "test/shots/runaway-window.png" });
  // As with the other window games, a request the page itself let go of (ERR_ABORTED) is not a missing file.
  const real = problems.filter((p) => !/ERR_ABORTED/.test(p));
  assert.deepEqual(real, [], "no errors or missing files");
  console.log("runaway: ok");
} finally {
  await app.close();
}
