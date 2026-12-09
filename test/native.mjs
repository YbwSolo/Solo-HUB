import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-n-"));
const src = path.join(tmp, "src");
fs.mkdirSync(src);
fs.copyFileSync("test/fixtures/fake-game.mjs", path.join(src, "game"));
fs.chmodSync(path.join(src, "game"), 0o755);
const zip = path.join(tmp, "fake.zip");
execFileSync("python3", ["-I", "-c", "import zipfile,sys\nz=zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED)\nz.write(sys.argv[1],'game')\nz.close()", path.join(src, "game"), zip]);
const bytes = fs.readFileSync(zip);
const web = http.createServer((req, res) => res.writeHead(200, { "content-length": bytes.length }).end(bytes));
await new Promise((r) => web.listen(7957, "127.0.0.1", r));
const meta = {
  name: "Fake Shooter", description: "A stand-in for a real Windows game.", minPlayers: 1, maxPlayers: 4, order: 1, version: "1.0.0", credit: "Test fixture",
  native: { version: "7", args: ["+name", "{name}"], joinArgs: ["+connect", "127.0.0.1:{port}"], hostPort: 27779, hostHelp: "Start a server and your party can join.",
    [process.platform]: { url: "http://127.0.0.1:7957/fake.zip", sha256: crypto.createHash("sha256").update(bytes).digest("hex"), size: bytes.length, exe: "game" } },
};
const relayProc = spawn("node", ["relay/server.mjs"], { env: { ...process.env, PORT: "7793" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));

async function launch(name) {
  const data = path.join(tmp, name, "data");
  fs.mkdirSync(path.join(data, "online", "fake-shooter"), { recursive: true });
  fs.writeFileSync(path.join(data, "online", "fake-shooter", "game.json"), JSON.stringify(meta));
  const app = await electron.launch({
    args: [".", "--no-sandbox"],
    env: { ...process.env, SOLO_USER_DATA: data, SOLO_GAMES_DIR: path.join(tmp, name, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/", SOLO_NATIVE_BASE: "http://127.0.0.1:7957/", FAKE_PORT: "27779" },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  await page.waitForSelector("#firstName");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.evaluate(() => window.hub.settings.set({ relay: "127.0.0.1:7793" }));
  await page.reload();
  await page.waitForSelector("#dock");
  await page.waitForTimeout(800);
  return { app, page, data, errors };
}
const card = '.card[data-key="online:fake-shooter"]';
async function install(hub) {
  await hub.page.click('#dock [data-view="games"]');
  assert.match(await hub.page.textContent(`${card} .btn.primary`), /^Install · 1 MB$/);
  await hub.page.click(`${card} .btn.primary`);
  await hub.page.click("#niGo");
  await hub.page.waitForFunction((c) => document.querySelector(`${c} .btn.primary`)?.textContent === "Play", card, { timeout: 15000 });
  assert.ok(fs.existsSync(path.join(hub.data, "native", "fake-shooter", "game")));
}
const log = (hub) => { try { return fs.readFileSync(path.join(hub.data, "native", "fake-shooter", "log.txt"), "utf8"); } catch { return ""; } };
const until = async (fn, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; ) { if (fn()) return; await new Promise((r) => setTimeout(r, 150)); } throw new Error("timed out: " + fn); };

const a = await launch("Shay");
const b = await launch("David");
try {
  await install(a);
  await install(b);
  console.log("both hubs installed the game from a checked download");
  await a.page.click('#dock [data-view="party"]');
  await a.page.click('[data-act="create"]');
  const code = await (await a.page.waitForSelector(".codebox b")).textContent();
  await b.page.click('#dock [data-view="party"]');
  await b.page.click("#joinInput");
  await b.page.keyboard.type(code);
  await b.page.keyboard.press("Enter");
  await a.page.waitForFunction(() => document.querySelectorAll(".player:not(.empty)").length === 2);

  await a.page.click('#dock [data-view="games"]');
  await a.page.click(`${card} .btn.primary`);
  await until(() => /server Shay up/.test(log(a)));
  await b.page.waitForFunction(() => [...document.querySelectorAll(".zrow")].some((n) => n.textContent.includes("Shay is hosting Fake Shooter")), null, { timeout: 15000 });
  await b.page.click('[data-act="aparty"]');
  await until(() => /client got welcome David, you are player 1/.test(log(b)));
  console.log("guest joined through the party tunnel:", log(b).trim().split("\n").slice(0, 2).join(" | "));
  await a.page.screenshot({ path: "test/shots/native-card.png" });

  execFileSync("pkill", ["-f", path.join(a.data, "native", "fake-shooter", "game")]);
  await b.page.waitForFunction(() => !document.querySelector(".zrow"), null, { timeout: 15000 });
  await a.page.waitForFunction((c) => document.querySelector(`${c} .btn.primary`)?.textContent === "Play", card, { timeout: 10000 });
  console.log("closing the host's game removes the join button");

  execFileSync("pkill", ["-f", path.join(b.data, "native", "fake-shooter", "game")]);
  await b.page.click('#dock [data-view="games"]');
  await b.page.waitForFunction((c) => document.querySelector(`${c} .btn.primary`)?.textContent === "Play", card, { timeout: 10000 });
  await b.page.click(`${card} [data-act="nmore"]`);
  await b.page.click("#nmRemove");
  await b.page.waitForFunction((c) => /^Install/.test(document.querySelector(`${c} .btn.primary`)?.textContent), card, { timeout: 10000 });
  assert.ok(!fs.existsSync(path.join(b.data, "native", "fake-shooter")));
  console.log("uninstall removes the folder");
  assert.deepEqual([...a.errors, ...b.errors], []);
  console.log("native hub ok");
} finally {
  relayProc.kill();
  web.close();
  for (const hub of [a, b]) hub.app.process().kill();
  try { execFileSync("pkill", ["-f", path.join(tmp)]); } catch {}
}
