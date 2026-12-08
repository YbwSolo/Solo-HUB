import { chromium } from "playwright-core";
import fs from "node:fs";
import { startBench } from "../scripts/bench.mjs";

const game = process.argv[2];
const n = Number(process.argv[3]) || 3;
const seconds = Number(process.argv[4]) || 9;
const script = process.argv[5] || "";
if (!game) throw new Error("usage: node test/smoke.mjs <game> [players] [seconds] [script]");

const port = 7900 + Math.floor(Math.random() * 90);
const server = await startBench(port);
const executablePath = process.env.CHROME || ["/usr/bin/google-chrome", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.stack || e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(`http://127.0.0.1:${port}/?game=${game}&n=${n}`);
await page.waitForTimeout(1200);
const frames = page.frames().filter((f) => f.url().includes("/game/"));
const key = (i, code, down = true) => frames[i].evaluate(([c, d]) => dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c, key: c, bubbles: true })), [code, down]);
const mouse = (i, x, y, down) => frames[i].evaluate(([px, py, d]) => {
  const c = document.querySelector("canvas");
  if (!c) return;
  const r = c.getBoundingClientRect();
  const opts = { clientX: r.left + (px / Solo.view.w) * r.width, clientY: r.top + (py / Solo.view.h) * r.height, button: 0, bubbles: true };
  dispatchEvent(new MouseEvent("mousemove", opts));
  if (d !== undefined) dispatchEvent(new MouseEvent(d ? "mousedown" : "mouseup", opts));
}, [x, y, down]);
if (script) {
  const mod = await import(new URL(script, `file://${process.cwd()}/`).href);
  await mod.default({ page, frames, key, mouse, n });
} else {
  const codes = ["KeyD", "KeyS", "KeyA", "KeyW"];
  const end = Date.now() + seconds * 1000;
  let step = 0;
  while (Date.now() < end) {
    for (let i = 0; i < frames.length; i += 1) {
      for (const c of codes) await key(i, c, false);
      await key(i, codes[(step + i) % 4], true);
      if (step % 3 === 0) {
        await key(i, "Space", true);
        await key(i, "Space", false);
      }
      await mouse(i, 200 + ((step * 97 + i * 300) % 900), 150 + ((step * 53) % 400), step % 2 === 0);
    }
    step += 1;
    await page.waitForTimeout(450);
  }
}
fs.mkdirSync("test/shots", { recursive: true });
await page.screenshot({ path: `test/shots/${game}-${n}.png` });
const states = await Promise.all(frames.map((f) => f.evaluate(() => ({ players: Solo.players.length, host: Solo.isHost, me: Solo.me?.id }))));
await browser.close();
server.close();
console.log(game, "players seen per client:", states.map((s) => s.players).join(","), "| errors:", errors.length);
for (const e of [...new Set(errors)].slice(0, 8)) console.log("  ", e.slice(0, 400));
process.exit(errors.length || states.some((s) => s.players !== n) ? 1 : 0);
