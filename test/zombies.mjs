import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { _electron as electron } from "playwright-core";

const reports = [];
const SETUP = `<div id="mode-choice"><button data-mode="single" onclick="window.picked='single'">Single</button><button data-mode="multi" onclick="window.picked='multi'">Multi</button></div>`;
const LANDING = `<!doctype html><html><head><script>window.sawCoopFirst = typeof window.__bo1Coop; window.leaked = [typeof require, typeof process, typeof ipcRenderer].join(",");</script></head><body><canvas id="game"></canvas>${SETUP}
<script>if (location.hash.includes("clickmulti") || new URLSearchParams(location.search).get("coop") === "solo") setTimeout(() => document.querySelector('[data-mode="multi"]').click(), 600);
fetch("/report?first=" + sawCoopFirst + "&leaked=" + leaked + "&name=" + localStorage.getItem("bo1coop.name") + "&mode=" + window.__bo1Coop.mode + "&room=" + window.__bo1Coop.room + "&relay=" + encodeURIComponent(window.__bo1Coop.relay) + "&art=" + (document.getElementById("solo-art")?.textContent.length > 100000));</script></body></html>`;
const MAP = `<!doctype html><html><body><button id="play">go</button><div id="status"></div><div id="transfer-details"></div><script>
const slug = location.pathname.split("/").pop();
window.five = { events: [], screen: "landing" };
setTimeout(() => five.events.push({ type: "cache-status", ready: slug === "aaa", missingBytes: slug === "aaa" ? 0 : 100 }), 300);
document.getElementById("play").onclick = () => { five.screen = "download"; let p = 0; const t = setInterval(() => { p += 50; document.getElementById("transfer-details").textContent = "Downloading " + p + "%"; if (p >= 100) { clearInterval(t); five.screen = "ready"; fetch("/report?installed=" + slug); } }, 400); };
</script></body></html>`;
const web = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/report") {
    reports.push(Object.fromEntries(url.searchParams));
    return res.writeHead(204).end();
  }
  if (url.pathname === "/bsz/coop-build.json") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ maps: [{ slug: "aaa", name: "Map A" }, { slug: "bbb", name: "Map B" }] }));
  res.writeHead(200, { "content-type": "text/html" }).end(url.pathname === "/bsz" ? LANDING : MAP);
});
await new Promise((r) => web.listen(7956, "127.0.0.1", r));
const { spawn } = await import("node:child_process");
const relayProc = spawn("node", ["relay/server.mjs"], { env: { ...process.env, PORT: "7791" }, stdio: "ignore" });
const relay = { stop: () => relayProc.kill() };
await new Promise((r) => setTimeout(r, 1200));
const until = async (fn, ms = 20000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("timed out waiting: " + fn);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-z-"));
async function launch(name) {
  const app = await electron.launch({
    args: [".", "--no-sandbox"],
    env: { ...process.env, SOLO_USER_DATA: path.join(tmp, name, "data"), SOLO_GAMES_DIR: path.join(tmp, name, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/", SOLO_ZOMBIES_URL: "http://127.0.0.1:7956/bsz" },
  });
  const page = await app.firstWindow();
  await page.waitForSelector("#firstName");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.evaluate(() => window.hub.settings.set({ relay: "127.0.0.1:7791" }));
  await page.reload();
  await page.waitForSelector("#dock");
  await page.waitForTimeout(800);
  return { app, page };
}
const a = await launch("Shay");
const b = await launch("David");

await a.page.click('#dock [data-view="party"]');
await a.page.click('[data-act="create"]');
const code = await (await a.page.waitForSelector(".codebox b")).textContent();
await b.page.click('#dock [data-view="party"]');
await b.page.click("#joinInput");
await b.page.keyboard.type(code);
await b.page.keyboard.press("Enter");
await a.page.waitForFunction(() => document.querySelectorAll(".player:not(.empty)").length === 2);

await a.page.click('#dock [data-view="games"]');
await a.page.click('.card[data-key="builtin:zombies"] .btn.primary');
const first = await until(() => reports.find((r) => r.first));
console.log("host page:", first);
assert.equal(first.first, "object");
assert.equal(first.leaked, "undefined,undefined,undefined");
assert.equal(first.name, "Shay");
assert.equal(first.mode, "host");
assert.match(first.relay, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.notEqual(first.relay, "http://127.0.0.1:7791");
assert.equal(first.art, "true");
assert.match(first.room, /^[0-9a-z]{4}(-[0-9a-z]{4}){3}$/);
await b.page.waitForSelector('.zrow [data-act="zparty"]', { timeout: 15000 });
console.log("party guest got the Join button");
reports.length = 0;
await b.page.click('.zrow [data-act="zparty"]');
const joined = await until(() => reports.find((r) => r.first));
assert.equal(joined.mode, "guest");
assert.equal(joined.room, first.room);
assert.equal(joined.name, "David");
assert.match(joined.relay, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.notEqual(joined.relay, first.relay);
assert.equal((await (await fetch(`${joined.relay}/health`)).json()).zombies, true);
console.log("both players reach the relay through their own local forwarder");
console.log("guest opened the same room:", joined.room);

b.app.process().kill();
reports.length = 0;
await a.page.evaluate(() => window.hub.zombies.open({}));
const solo = await until(() => reports.find((r) => r.first && !r.mode.includes("host") && r.mode !== "guest"));
const viaMulti = await until(() => reports.find((r) => r.mode === "host"));
assert.match(viaMulti.room, /^[0-9a-z]{4}(-[0-9a-z]{4}){3}$/);
assert.equal(viaMulti.relay, solo.relay);
console.log("clicking MULTIPLAYER hosts a co-op room on the hub relay instead of the site's own lobby");
reports.length = 0;
const finished = a.page.evaluate(() => new Promise((resolve) => window.hub.zombies.onInstall((m) => m.finished && resolve(m))));
await a.page.evaluate(() => window.hub.zombies.open({ install: true }));
const result = await finished;
console.log("install:", JSON.stringify(result));
assert.deepEqual(result.done, ["Map A", "Map B"]);
assert.equal(result.complete, true);
assert.deepEqual(reports.filter((r) => r.installed).map((r) => r.installed), ["bbb"]);
assert.equal((await a.page.evaluate(() => window.hub.info())).zombies.installed, true);

const { execSync } = await import("node:child_process");
const children = () => execSync("pgrep -fc -- '--zombies[-]child' || true").toString().trim();
assert.notEqual(children(), "0");
await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
await new Promise((r) => setTimeout(r, 3500));
assert.equal(children(), "0", "the zombies window closes with the hub");
console.log("zombies ok");
web.close();
relay.stop();
process.exit(0);
