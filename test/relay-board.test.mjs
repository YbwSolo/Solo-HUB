// The relay's leaderboards: an account's best time is kept, a board lists everyone with a time, quickest first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7797";
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "solo-board-")), "social.json");
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT, SOCIAL_FILE: file }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1800));
const open = (uid, name) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/hub/social?uid=${uid}&name=${name}`);
  const got = [];
  ws.on("message", (data) => { const text = data.toString(); if (text !== "pong") got.push(JSON.parse(text)); });
  ws.on("open", () => resolve({ ws, got, send: (m) => ws.send(JSON.stringify(m)) }));
  ws.on("error", reject);
});
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const board = async (who, name, ask) => { who.send({ t: "board", board: name, ask }); await wait(); return who.got.filter((m) => m.t === "board").pop(); };
try {
  const a = await open("aaaaaaaa1", "Shay"), b = await open("bbbbbbbb2", "Jooka"), c = await open("cccccccc3", "Idle"); await wait();
  const B = "runaway:run-15";
  let got = await board(a, B, 1);
  assert.deepEqual([got.rows, got.you, got.with, got.accounts, got.ask], [[], null, 0, 3, 1], "an empty board, three accounts");
  a.send({ t: "score", board: B, value: 301.234, detail: "0.22.0 <b>" }); b.send({ t: "score", board: B, value: 288.5 }); await wait();
  assert.deepEqual(a.got.filter((m) => m.t === "scored").pop(), { t: "scored", board: B, best: 301.234, improved: true });
  got = await board(a, B, 2);
  assert.deepEqual(got.rows.map((r) => [r.rank, r.name, r.v, r.you, r.friend]), [[1, "Jooka", 288.5, false, false], [2, "Shay", 301.234, true, false]], "quickest first, you marked");
  assert.equal(got.rows[1].d, "0.22.0 b", "the detail is cleaned");
  assert(!JSON.stringify(got).includes(a.got.find((m) => m.t === "hello").code), "nobody's code is in a board");
  assert.deepEqual([got.you.rank, got.with, got.accounts], [2, 2, 3]);
  a.send({ t: "score", board: B, value: 320 }); await wait();
  assert.deepEqual(a.got.filter((m) => m.t === "scored").pop(), { t: "scored", board: B, best: 301.234, improved: false }, "a slower time changes nothing");
  a.send({ t: "score", board: B, value: 270.1 }); await wait();
  got = await board(b, B, 3);
  assert.deepEqual(got.rows.map((r) => [r.name, r.v, r.you]), [["Shay", 270.1, false], ["Jooka", 288.5, true]], "a better time moves you up");
  for (const bad of [{ board: "Runaway", value: 5 }, { board: B, value: 0 }, { board: B, value: "x" }, { board: "a:b:c", value: 9 }]) a.send({ t: "score", ...bad });
  await wait();
  assert.equal((await board(c, B, 4)).with, 2, "bad boards and values are dropped");
  assert.equal((await board(c, "runaway:p0-15", 5)).with, 0, "each board is its own");
  // Friends are marked.
  const codeB = b.got.find((m) => m.t === "hello").code;
  a.send({ t: "add", code: codeB }); await wait(); b.send({ t: "accept", code: a.got.find((m) => m.t === "hello").code }); await wait();
  assert.equal((await board(a, B, 6)).rows[1].friend, true, "a friend is marked");
  // Kept across a restart.
  await wait(600);
  assert(JSON.parse(fs.readFileSync(file, "utf8")).users[codeB].scores[B].v === 288.5, "written to the social file");
  console.log("relay boards: ok");
} finally {
  relay.kill();
}
process.exit(0);
