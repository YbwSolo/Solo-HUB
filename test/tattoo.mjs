// Tattoo Career Simulator from the hub: its card opens it in its own window, the intro and menu load with no
// errors or missing files, a new career goes through the character creator to the first day, the first client
// is taken through, and a scripted session puts a whole tattoo on the arm.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-tcs-"));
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
  const key = "builtin:tattoo-career-simulator";
  const card = await page.waitForSelector(`.card[data-key="${key}"]`);
  assert.match(await card.textContent(), /Tattoo Career Simulator/);
  const [win] = await Promise.all([app.waitForEvent("window"), page.click(`.card[data-key="${key}"] .btn.primary`)]);
  const problems = [];
  win.on("pageerror", (e) => problems.push("error: " + String(e.message || e)));
  win.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  // a request the page itself cancelled (ERR_ABORTED) is not a missing file
  win.on("requestfailed", (r) => r.failure()?.errorText !== "net::ERR_ABORTED" && problems.push(`failed ${r.url()} ${r.failure()?.errorText}`));
  win.on("console", (m) => { if (m.type() === "error") problems.push("console: " + m.text()); else if (process.env.VERBOSE) console.log("page:", m.text().slice(0, 200)) });
  // The test machine draws in software at the window's full size: stop drawing so the loading is not starved.
  await win.waitForFunction(() => !!window.__app, null, { timeout: 90000, polling: 250 });
  await win.evaluate(() => { window.__app.paused = true });
  await win.waitForFunction(() => !!window.__ready, null, { timeout: 90000, polling: 500 }).catch((e) => { console.log(problems); throw e; });
  // a new career: name, then who you are, then the first day
  await win.evaluate(() => window.__menu("new"));
  await win.fill(".panel input[type=text]", "Shay");
  await win.click("text=Open the shop");
  const tick = setInterval(async () => { try { console.log("stage:", await win.evaluate(() => window.__app.stage?.constructor?.name), problems.length) } catch {} }, 20000)
  await win.waitForSelector(".hud-creator .cr-panel", { timeout: 400000 }).finally(() => clearInterval(tick)).catch(async (e) => { console.log(problems, await win.evaluate(() => document.getElementById("ui").innerHTML.slice(0, 600))); await win.screenshot({ path: "/tmp/tc/tattoo-fail.png" }); throw e })
  await win.evaluate(() => document.querySelectorAll(".cr-tab")[1].click());
  await win.evaluate(() => [...document.querySelectorAll(".cr-bottom .pill")].find((b) => /This is me/.test(b.textContent)).click());
  await win.waitForSelector(".client-card .cc-go", { timeout: 90000 });
  const saved = await win.evaluate(() => JSON.parse(localStorage.getItem("tcs-career")));
  assert.equal(saved.name, "Shay"); assert.equal(saved.day, 1); assert.ok(saved.queue.length >= 1, "clients are waiting");
  // the first client, all the way through
  await win.evaluate(() => document.querySelector(".client-card .cc-go").click());
  await win.waitForSelector(".hud-session .sess-steps", { timeout: 90000, state: "attached" });
  await win.waitForFunction(() => window.__app.stage?.constructor?.name && typeof window.__app.stage.autoplay === "function", null, { timeout: 60000, polling: 500 });
  const lines = [];
  win.on("console", (m) => m.text().startsWith("LOG auto") && lines.push(m.text()));
  await win.evaluate(() => window.__app.stage.autoplay(1));
  await win.waitForTimeout(1500);
  const got = lines.join(" ");
  const m = got.match(/lines ([\d.]+) wander ([\d.]+) fill ([\d.]+)/);
  assert.ok(m, "the scripted session reports: " + got);
  assert.ok(Number(m[1]) > 0.9 && Number(m[3]) > 0.9, "the piece is lined and shaded: " + got);
  assert.deepEqual(problems, [], "no errors or missing files");
  console.log("tattoo: ok");
} finally {
  await app.close();
}
