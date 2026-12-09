import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { _electron as electron } from "playwright-core";

const relayProc = spawn("node", ["relay/server.mjs"], { env: { ...process.env, PORT: "7792" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-a-"));

async function launch(name) {
  const app = await electron.launch({
    args: [".", "--no-sandbox"],
    env: { ...process.env, SOLO_USER_DATA: path.join(tmp, name, "data"), SOLO_GAMES_DIR: path.join(tmp, name, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" },
  });
  const page = await app.firstWindow();
  await page.waitForSelector("#firstName");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.evaluate(() => window.hub.settings.set({ relay: "127.0.0.1:7792" }));
  await page.reload();
  await page.waitForSelector("#dock");
  await page.waitForTimeout(800);
  return { app, page };
}

function watch(page, bucket) {
  page.on("pageerror", (e) => bucket.push("error: " + String(e.message || e)));
  page.on("response", (r) => r.status() >= 400 && bucket.push(`${r.status()} ${r.url()}`));
  page.on("requestfailed", (r) => bucket.push(`failed ${r.url()} ${r.failure()?.errorText}`));
}

async function openGame(hub, id) {
  await hub.page.click('#dock [data-view="games"]');
  const [win] = await Promise.all([hub.app.waitForEvent("window"), hub.page.click(`.card[data-key="builtin:${id}"] .btn.primary`)]);
  return win;
}

const a = await launch("Shay");
const b = await launch("David");
try {
  await a.page.click('#dock [data-view="party"]');
  await a.page.click('[data-act="create"]');
  const code = await (await a.page.waitForSelector(".codebox b")).textContent();
  await b.page.click('#dock [data-view="party"]');
  await b.page.click("#joinInput");
  await b.page.keyboard.type(code);
  await b.page.keyboard.press("Enter");
  await a.page.waitForFunction(() => document.querySelectorAll(".player:not(.empty)").length === 2);

  const inkProblems = [];
  const inkA = await openGame(a, "dead-ink");
  watch(inkA, inkProblems);
  assert.match(inkA.url(), /^sologame:\/\/builtin\.dead-ink\/index\.html\?mode=zombies/);
  await inkA.waitForSelector(".coop-invite", { state: "attached", timeout: 30000 });
  // The button is drawn before the page has finished wiring it up, so a click in the first moment can be lost: press it until it takes.
  let link = "";
  for (let attempt = 1; attempt <= 6 && !link; attempt++) {
    await inkA.evaluate(() => document.querySelector(".coop-invite")?.click());
    link = await inkA.waitForFunction(() => document.querySelector(".coop-link input")?.value, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => "");
    if (!link) console.log(`dead ink: no link after press ${attempt}; panel says:`, await inkA.evaluate(() => document.querySelector(".coop-panel")?.textContent?.slice(0, 120)));
  }
  assert.match(link, /join=[A-Z0-9]{5}/);
  console.log("dead ink host link:", link);

  await b.page.waitForFunction(() => [...document.querySelectorAll(".toast, .zrow")].some((n) => n.textContent.includes("hosting Dead Ink")), null, { timeout: 15000 });
  assert.ok(await a.page.evaluate(() => document.body.textContent.includes("You are hosting Dead Ink") || document.body.textContent.includes("Your party")));
  const [inkB] = await Promise.all([b.app.waitForEvent("window"), b.page.click('[data-act="aparty"]')]);
  watch(inkB, inkProblems);
  assert.match(inkB.url(), /join=[A-Z0-9]{5}/);
  console.log("dead ink guest url:", inkB.url());
  await inkA.waitForFunction(() => /Players 2 of 4/.test(document.querySelector(".coop-players")?.textContent || ""), null, { timeout: 40000 });
  await inkB.waitForFunction(() => /host/.test(document.querySelector(".coop-players")?.textContent || ""), null, { timeout: 20000 }).catch(() => {});
  console.log("dead ink guest panel:", await inkB.evaluate(() => document.querySelector(".coop-panel")?.textContent));
  assert.match(await inkB.evaluate(() => document.querySelector(".coop-players")?.textContent || ""), /Players 2 of 4/);
  await inkA.waitForFunction(() => /David/.test(document.querySelector(".coop-players")?.textContent || ""), null, { timeout: 10000 }).catch(() => {});
  assert.match(await inkA.evaluate(() => document.querySelector(".coop-players").textContent), /Shay \(host\)/);
  console.log("dead ink lobby:", await inkA.evaluate(() => document.querySelector(".coop-players").textContent));
  await inkA.screenshot({ path: "test/shots/dead-ink-window.png" });
  console.log("dead ink problems:", inkProblems);
  assert.equal(inkProblems.filter((p) => !/favicon|ERR_ABORTED/.test(p)).length, 0);
  const audio = await inkA.evaluate(() => new Promise((resolve) => {
    const el = new Audio("music/easter-egg.mp3");
    el.addEventListener("loadedmetadata", () => { el.currentTime = el.duration - 5; });
    el.addEventListener("seeked", () => resolve({ duration: Math.round(el.duration), seekable: el.seekable.length > 0 && el.seekable.end(0) > 10, at: Math.round(el.currentTime) }));
    el.addEventListener("error", () => resolve({ error: el.error?.message || "error" }));
    setTimeout(() => resolve({ error: "timeout" }), 8000);
  }));
  console.log("audio over sologame:", audio);
  assert.ok(audio.seekable && audio.at > 10);

  await inkA.close();
  await b.page.click('#dock [data-view="party"]');
  await b.page.waitForFunction(() => !document.querySelector(".zrow"), null, { timeout: 10000 });
  await inkB.close();

  const kolossProblems = [];
  const koloss = await openGame(a, "der-koloss");
  watch(koloss, kolossProblems);
  await koloss.waitForSelector("#menu:not(.hidden)", { timeout: 30000 });
  await koloss.waitForTimeout(4000);
  await koloss.screenshot({ path: "test/shots/der-koloss-window.png" });
  const local = kolossProblems.filter((p) => (p.includes("sologame://") || p.startsWith("error")) && !/ERR_ABORTED/.test(p));
  console.log("der koloss problems:", kolossProblems);
  assert.equal(local.length, 0);
  assert.equal(await koloss.evaluate(() => document.querySelectorAll('a[href^="/"]').length), 0);
  const sockets = await koloss.evaluate(async () => {
    const seen = [];
    const Real = window.WebSocket;
    window.WebSocket = function (url, ...rest) { seen.push(String(url).split("?")[0]); return new Real(url, ...rest); };
    window.WebSocket.prototype = Real.prototype;
    [...document.querySelectorAll("#menu .mbtn")].find((n) => /HOST LOBBY/.test(n.textContent))?.click();
    await new Promise((r) => setTimeout(r, 2500));
    return seen;
  });
  console.log("der koloss signalling:", sockets);
  assert.ok(sockets.some((u) => u.startsWith("wss://0.peerjs.com")));
  await koloss.evaluate(() => { document.getElementById("lobby-link").value = "https://www.derkoloss.com/invite/ZXCV?from=Shay"; });
  await b.page.waitForFunction(() => [...document.querySelectorAll(".zrow")].some((n) => n.textContent.includes("hosting Der Koloss")), null, { timeout: 10000 });
  const [kolossB] = await Promise.all([b.app.waitForEvent("window"), b.page.click('[data-act="aparty"]')]);
  assert.match(kolossB.url(), /^sologame:\/\/builtin\.der-koloss\/index\.html\?join=ZXCV$/);
  await kolossB.waitForFunction(() => document.getElementById("join-code")?.value === "ZXCV" && !document.getElementById("join-modal").classList.contains("hidden"), null, { timeout: 30000 });
  console.log("der koloss guest lands on the join screen with the code filled in");
  console.log("apps ok");
} finally {
  relayProc.kill();
  for (const hub of [a, b]) hub.app.process().kill();
}
