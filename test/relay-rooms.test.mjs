// The relay's public games list for Dead Ink: a host chooses to be listed, anyone can ask for the list.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = "7796";
const relay = spawn("node", [path.join(root, "relay/server.mjs")], { env: { ...process.env, PORT }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1800));
const open = (query = "") => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/coop${query}`);
  const got = [];
  ws.on("message", (data) => got.push(JSON.parse(data.toString())));
  ws.on("open", () => resolve({ ws, got }));
  ws.on("error", reject);
});
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const list = async () => { const { got } = await open("?list=1"); await wait(); return got.find((m) => m.t === "rooms")?.rooms; };
try {
  assert.deepEqual(await list(), [], "nothing listed to begin with");
  const host = await open(); await wait();
  const code = host.got.find((m) => m.t === "room").code;
  assert.deepEqual(await list(), [], "a new room is private");
  host.ws.send(JSON.stringify({ t: "lobby", public: true, name: "Shay<script>", mode: "Free-for-all", map: "Paper Street", started: false })); await wait();
  let rooms = await list();
  assert.equal(rooms.length, 1);
  assert.deepEqual(rooms[0], { code, name: "Shayscript", mode: "Free-for-all", map: "Paper Street", started: false, players: 1, max: 4 }, "listed, with the name cleaned");
  const guest = await open(`?room=${code}`); await wait();
  assert(!guest.got.some((m) => m.t === "lobby"), "the description is not passed on to guests");
  assert.equal((await list())[0].players, 2, "the count follows who is in");
  const two = await open(`?room=${code}`), three = await open(`?room=${code}`); await wait();
  assert.deepEqual(await list(), [], "a full room is not listed");
  three.ws.close(); await wait();
  host.ws.send(JSON.stringify({ t: "lobby", public: false })); await wait();
  assert.deepEqual(await list(), [], "the host can take it off the list");
  host.ws.send(JSON.stringify({ t: "lobby", public: true, name: "Shay", mode: "Zombies", map: "The Compound", started: true })); await wait();
  host.ws.close(); await wait();
  assert.deepEqual(await list(), [], "a closed room is gone from the list");
  two.ws.close(); guest.ws.close();
  console.log("relay rooms ok");
} finally {
  relay.kill();
}
