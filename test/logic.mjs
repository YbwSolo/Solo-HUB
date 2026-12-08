import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { startBench } from "../scripts/bench.mjs";

const server = await startBench(7899);
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const errors = [];
async function open(game, n) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  page.on("pageerror", (e) => errors.push(`${game}: ${e.stack || e}`));
  await page.goto(`http://127.0.0.1:7899/?game=${game}&n=${n}&lag=30`);
  await page.waitForTimeout(2600);
  return { page, frames: page.frames().filter((f) => f.url().includes("/game/")) };
}

{
  const { page, frames } = await open("turbo-ball", 3);
  await page.waitForTimeout(3400);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => phase))), ["play", "play", "play"]);
  const teams = await Promise.all(frames.map((f) => f.evaluate(() => JSON.stringify(teams))));
  assert.equal(new Set(teams).size, 1);
  await frames[0].evaluate(() => Object.assign(ball, { x: Rt - 30, y: MY, vx: 900, vy: 0 }));
  await page.waitForTimeout(700);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => score.join("-")))), ["1-0", "1-0", "1-0"]);
  await frames[1].evaluate(() => {
    const c = me();
    Object.assign(c, { x: 600, y: 300, a: 0, vx: 500, vy: 0 });
  });
  await page.waitForTimeout(6000);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => phase))), ["play", "play", "play"]);
  await frames[1].evaluate(() => {
    Object.assign(me(), { x: 600, y: MY, a: 0, vx: 500, vy: 0 });
    Object.assign(ball, { x: 640, y: MY, vx: 0, vy: 0 });
  });
  await page.waitForTimeout(500);
  const speeds = await Promise.all(frames.map((f) => f.evaluate(() => Math.round(ball.x))));
  assert.ok(speeds.every((x) => x > 660), `ball moved on every client after a guest kick: ${speeds}`);
  await page.close();
  console.log("turbo-ball ok");
}

{
  const { page, frames } = await open("four-in-a-row", 3);
  const seats = await frames[2].evaluate(() => state.seats);
  assert.equal(seats.length, 2);
  for (let i = 0; i < 7; i += 1) {
    const st = await frames[0].evaluate(() => ({ turn: state.turn, seats: state.seats, winner: state.winner }));
    if (st.winner !== null) break;
    const who = st.seats[st.turn] - 1;
    await frames[who].evaluate((col) => Solo.toHost("drop", col), st.turn === 0 ? 0 : 1);
    await page.waitForTimeout(250);
  }
  const boards = await Promise.all(frames.map((f) => f.evaluate(() => JSON.stringify([state.board, state.winner, state.line]))));
  assert.equal(new Set(boards).size, 1);
  const final = JSON.parse(boards[0]);
  assert.equal(final[1], seats[0]);
  assert.equal(final[2].length, 4);
  await page.waitForTimeout(4400);
  assert.equal(await frames[1].evaluate(() => state.board.some(Boolean)), false);
  await page.close();
  console.log("four-in-a-row ok");
}

{
  const { page, frames } = await open("gun-yard", 2);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => Solo.players.every((p) => get(p.id).alive)))), [true, true]);
  await frames[0].evaluate(() => Object.assign(me(), { x: 200, y: 660, shield: 0 }));
  await frames[1].evaluate(() => Object.assign(me(), { x: 500, y: 660, shield: 0 }));
  await page.waitForTimeout(2200);
  for (let i = 0; i < 5; i += 1) {
    await frames[0].evaluate((n) => Solo.emit("f", [222, 660, 0, 900 + n]), i);
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(300);
  const seen = await Promise.all(frames.map((f) => f.evaluate(() => [get(1).kills, get(2).deaths, get(2).alive])));
  assert.deepEqual(seen, [[1, 1, false], [1, 1, false]]);
  await page.waitForTimeout(2800);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => get(2).alive && get(2).hp === 100))), [true, true]);
  await page.close();
  console.log("gun-yard ok");
}

{
  const { page, frames } = await open("blast-zone", 2);
  await page.waitForTimeout(2600);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => phase))), ["play", "play"]);
  const maps = await Promise.all(frames.map((f) => f.evaluate(() => Array.from(map).join(""))));
  assert.equal(maps[0], maps[1]);
  const c = await frames[1].evaluate(() => {
    const p = me();
    const c = cell(Math.floor(p.x / T), Math.floor(p.y / T));
    Solo.toHost("bomb", c);
    return c;
  });
  await page.waitForTimeout(400);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate((cc) => bombs.has(cc), c))), [true, true]);
  await page.waitForTimeout(2600);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => [bombs.size, P[2].alive]))), [[0, false], [0, false]]);
  await page.waitForTimeout(4600);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => [round, P[1].wins]))), [[2, 1], [2, 1]]);
  await page.close();
  console.log("blast-zone ok");
}

{
  const { page, frames } = await open("tag", 2);
  const it0 = await frames[0].evaluate(() => it);
  assert.ok(it0 === 1 || it0 === 2);
  const other = it0 === 1 ? 2 : 1;
  await page.waitForTimeout(1200);
  for (const f of frames) await f.evaluate(() => Object.assign(get(Solo.me.id), { x: 600, y: 400 }));
  await page.waitForTimeout(900);
  assert.deepEqual(await Promise.all(frames.map((f) => f.evaluate(() => it))), [other, other]);
  await page.close();
  console.log("tag ok");
}

await browser.close();
server.close();
if (errors.length) {
  console.log(errors.join("\n"));
  process.exit(1);
}
console.log("all game logic ok");
