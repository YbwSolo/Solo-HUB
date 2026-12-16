// A party that moves (Runaway, from 0.74.0): a host that made its room with a hostkey may leave and come back with
// the same code and key, and the guests are still there; a room made without one closes with its host, as before.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7793";
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT, RELAY_AUTO_UPDATE: "0" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1800));
const open = (query = "") => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/coop${query}`);
  const got = [];
  ws.on("message", (data) => got.push(JSON.parse(data.toString())));
  ws.on("open", () => resolve({ ws, got, closed: () => ws.readyState !== 1 }));
  ws.on("error", reject);
});
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const KEY = "abcdefghij0123456789abcd";
try {
  // A party: the host leaves, the guest stays, the host comes back to the same room.
  const host = await open(`?hostkey=${KEY}`); await wait();
  const code = host.got.find((m) => m.t === "room").code;
  const guest = await open(`?room=${code}`); await wait();
  assert.equal(guest.got.find((m) => m.t === "room")?.you, "guest");
  host.ws.close(); await wait(400);
  assert.ok(!guest.closed() && !guest.got.some((m) => m.hostLeft), "the host moving: the guest is still in the room");
  const late = await open(`?room=${code}`); await wait();
  assert.equal(late.got.find((m) => m.t === "room")?.you, "guest", "and others can still join it meanwhile");
  const thief = await open(`?room=${code}&hostkey=zzzzzzzzzzzzzzzzzzzzzzzz`); await wait();
  assert.equal(thief.got.find((m) => m.t === "room")?.you, "guest", "the wrong key is just a guest");
  thief.ws.close(); await wait();
  const back = await open(`?room=${code}&hostkey=${KEY}`); await wait();
  const r = back.got.find((m) => m.t === "room");
  assert.ok(r && r.you === "host" && r.code === code, "the host back, with the same code: " + JSON.stringify(back.got));
  assert.deepEqual(back.got.filter((m) => m.t === "peer" && m.joined).map((m) => m.id).sort(), [1, 2], "and told who is still there");
  assert.ok(guest.got.some((m) => m.t === "peer" && m.joined && m.id === 0 && m.back), "the guests are told it is back");
  guest.ws.send(JSON.stringify({ t: "hi", name: "Jooka" })); await wait();
  assert.ok(back.got.some((m) => m.t === "hi" && m.from === 1), "and what they say reaches it again");
  const again = await open(`?room=${code}&hostkey=${KEY}`); await wait();
  assert.equal(again.got.find((m) => m.t === "room")?.you, "guest", "a second host while the first is there is just a guest");
  // The host leaving for good (Leave): the room closes at once.
  back.ws.send('{"t":"bye"}'); await wait(); back.ws.close(); await wait(400);
  assert.ok(guest.closed() && guest.got.some((m) => m.hostLeft), "a host that says goodbye takes the room with it");
  // A room made without a key closes with its host, as before.
  const plain = await open(); await wait();
  const pcode = plain.got.find((m) => m.t === "room").code;
  const pguest = await open(`?room=${pcode}`); await wait();
  plain.ws.close(); await wait(400);
  assert.ok(pguest.closed() && pguest.got.some((m) => m.hostLeft), "a plain room closes with its host");
  console.log("relay party: ok");
} finally {
  relay.kill();
}
