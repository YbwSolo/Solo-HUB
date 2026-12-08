import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { _electron as electron } from "playwright-core";

const PAGE = `<!doctype html><html><head><script>window.sawCoopFirst = typeof window.__bo1Coop; window.leaked = [typeof require, typeof process, typeof ipcRenderer].join(",");</script></head><body><canvas id="game"></canvas>fake game</body></html>`;
const web = http.createServer((req, res) => res.writeHead(200, { "content-type": "text/html" }).end(PAGE));
await new Promise((r) => web.listen(7956, "127.0.0.1", r));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-z-"));
const app = await electron.launch({
  args: [".", "--no-sandbox"],
  env: { ...process.env, SOLO_USER_DATA: path.join(tmp, "data"), SOLO_GAMES_DIR: path.join(tmp, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/", SOLO_ZOMBIES_URL: "http://127.0.0.1:7956/bsz" },
});
const page = await app.firstWindow();
await page.fill("#firstName", "Shay");
await page.click("#firstSave");
await page.click('#dock [data-view="games"]');
const [zombies] = await Promise.all([app.waitForEvent("window"), page.click('.card[data-key="builtin:zombies"] .btn.primary')]);
await zombies.waitForLoadState("domcontentloaded");
await zombies.waitForTimeout(1500);
const seen = await zombies.evaluate(() => ({
  first: window.sawCoopFirst,
  leaked: window.leaked,
  session: typeof window.__bo1Coop,
  version: window.__bo1Coop?.version,
  name: localStorage.getItem("bo1coop.name"),
  card: Boolean(document.querySelector("canvas")),
  globals: [typeof window.require, typeof window.ipcRenderer].join(","),
}));
console.log(seen);
assert.equal(seen.first, "object");
assert.equal(seen.leaked, "undefined,undefined,undefined");
assert.equal(seen.globals, "undefined,undefined");
assert.equal(seen.name, "Shay");
const got = page.evaluate(() => new Promise((resolve) => window.hub.zombies.onInvite(resolve)));
await zombies.evaluate(() => Object.assign(window.__bo1Coop, { mode: "host", room: "abcd-efgh-jkmn-pqrs" }));
assert.equal(await got, "http://127.0.0.1:7956/bsz#coop=join&coopRoom=abcd-efgh-jkmn-pqrs");
console.log("zombies add-on", seen.version, "boots before the page's own scripts; invite reaches the hub");
app.process().kill();
web.close();
process.exit(0);
