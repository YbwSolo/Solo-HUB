import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solohub-s-"));
const startRelay = () => spawn("node", ["relay/server.mjs"], { env: { ...process.env, PORT: "7792", SOCIAL_FILE: path.join(tmp, "social.json") }, stdio: "ignore" });
let relay = startRelay();
await new Promise((r) => setTimeout(r, 1200));

async function launch(name) {
  const app = await electron.launch({
    args: [".", "--no-sandbox"],
    env: { ...process.env, SOLO_USER_DATA: path.join(tmp, name, "data"), SOLO_GAMES_DIR: path.join(tmp, name, "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.waitForSelector("#firstName");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#modal").hidden);
  await page.click("#btnSettings");
  await page.fill("#setRelay", "127.0.0.1:7792");
  await page.click("#setSave");
  await page.click('#dock [data-view="friends"]');
  await page.waitForSelector(".codebox b", { timeout: 15000 });
  return { app, page, errors, code: (await page.textContent(".codebox b")).trim() };
}
const a = await launch("Shay");
const b = await launch("David");
assert.match(a.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
assert.notEqual(a.code, b.code);

await b.page.click("#addFriend");
await b.page.keyboard.type(a.code.toLowerCase());
await b.page.keyboard.press("Enter");
await a.page.click('[data-act="accept"]');
for (const c of [a, b]) await c.page.waitForSelector(".friend[data-act=chatwith] .dot:not(.off)");
console.log("friends by code, both online");

await a.page.click(".friend[data-act=chatwith]");
await a.page.click("#dmInput");
await a.page.keyboard.type("zombies tonight?");
await a.page.keyboard.press("Enter");
await b.page.waitForSelector(".friend .n");
await b.page.click(".friend[data-act=chatwith]");
await b.page.waitForFunction(() => document.querySelector(".dmlog").textContent.includes("zombies tonight?"));
await b.page.click("#dmInput");
await b.page.keyboard.type("say less");
await b.page.keyboard.press("Enter");
await a.page.waitForFunction(() => document.querySelector(".dmlog").textContent.includes("say less"));
console.log("messages both ways");

await a.page.click('.panel [data-act="invitefriend"]');
await b.page.waitForSelector('[data-act="joininvite"]', { timeout: 10000 });
await b.page.click('[data-act="joininvite"]');
await b.page.waitForSelector(".codebox b");
await a.page.click('#dock [data-view="party"]');
await a.page.waitForFunction(() => document.querySelectorAll(".player:not(.empty)").length === 2);
await b.page.click('#dock [data-view="friends"]');
await b.page.waitForFunction(() => /In a party/.test(document.querySelector(".friend .who small")?.textContent ?? ""));
console.log("invite pulled the friend into the party; status shows");

b.app.process().kill();
await a.page.click('#dock [data-view="friends"]');
await a.page.waitForSelector(".friend .dot.off", { timeout: 10000 });
await a.page.click(".friend[data-act=chatwith]");
await a.page.click("#dmInput");
await a.page.keyboard.type("left you a message");
await a.page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 900));
relay.kill();
await new Promise((r) => setTimeout(r, 600));
relay = startRelay();
const b2 = await electron.launch({ args: [".", "--no-sandbox"], env: { ...process.env, SOLO_USER_DATA: path.join(tmp, "David", "data"), SOLO_GAMES_DIR: path.join(tmp, "David", "games"), SOLO_CATALOG_URL: "http://127.0.0.1:9/" } });
const page = await b2.firstWindow();
await page.click('#dock [data-view="friends"]');
await page.waitForSelector(".friend .n", { timeout: 20000 });
await page.click(".friend[data-act=chatwith]");
await page.waitForFunction(() => document.querySelector(".dmlog").textContent.includes("left you a message"));
console.log("offline message kept across a relay restart and delivered");
console.log("page errors:", a.errors.length + b.errors.length, [...a.errors, ...b.errors].slice(0, 3).join(" | ").slice(0, 300));
a.app.process().kill();
b2.process().kill();
relay.kill();
process.exit(a.errors.length + b.errors.length ? 1 : 0);
