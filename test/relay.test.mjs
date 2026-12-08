import assert from "node:assert/strict";
import WebSocket from "ws";

const base = process.argv[2] || "ws://127.0.0.1:7801";
let lan = null;
if (!process.argv[2]) {
  const { LanRelay } = await import("../main/lan-relay.js");
  lan = new LanRelay();
  await lan.start(7801);
}
const uid = () => Math.random().toString(36).slice(2, 12).padEnd(10, "a");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function client(code, mode, name, id = uid()) {
  const ws = new WebSocket(`${base}/hub/room/${code}?mode=${mode}&name=${encodeURIComponent(name)}&uid=${id}&v=1`);
  const c = { ws, id, log: [], ctl: [], closed: null };
  ws.on("message", (d) => {
    const text = d.toString();
    c.log.push(text);
    if (text.startsWith("$|")) c.ctl.push(JSON.parse(text.slice(2)));
  });
  ws.on("close", (code) => (c.closed = code));
  c.open = new Promise((res, rej) => {
    ws.on("open", res);
    ws.on("error", rej);
  });
  c.find = (t) => c.ctl.find((m) => m.t === t);
  c.all = (t) => c.ctl.filter((m) => m.t === t);
  return c;
}

const code = "TEST" + "23456789"[Math.floor(Math.random() * 8)];
const ghost = client(code, "join", "Ghost");
await ghost.open;
await wait(300);
assert.equal(ghost.find("error")?.code, "no_room");

const a = client(code, "create", "Shay");
await a.open;
await wait(300);
assert.equal(a.find("welcome").you, 1);
assert.equal(a.find("welcome").host, 1);

const dup = client(code, "create", "Dup");
await dup.open;
await wait(300);
assert.equal(dup.find("error")?.code, "taken");

const b = client(code, "join", "Dav!d<script>");
const c = client(code, "join", "Remace");
await Promise.all([b.open, c.open]);
await wait(400);
assert.equal(b.find("welcome").players.length >= 2, true);
assert.equal(a.all("join").length, 2);
const seatB = b.find("welcome").you;
const seatC = c.find("welcome").you;
assert.deepEqual([seatB, seatC].sort(), [2, 3]);
assert.equal(a.all("join").find((j) => j.p.seat === seatB).p.name, "Dav!dscript".replace("!", ""));

a.ws.send('*|["hi",1]');
b.ws.send('h|["tohost"]');
c.ws.send(`${seatB}|["direct"]`);
a.ws.send("ping");
await wait(400);
assert.ok(b.log.includes('1|["hi",1]') && c.log.includes('1|["hi",1]'));
assert.ok(a.log.includes(`${seatB}|["tohost"]`) && !c.log.includes(`${seatB}|["tohost"]`));
assert.ok(b.log.includes(`${seatC}|["direct"]`) && !a.log.includes(`${seatC}|["direct"]`));
assert.ok(a.log.includes("pong"));

b.ws.send('$|{"t":"room","data":{"x":1}}');
a.ws.send('$|{"t":"room","data":{"game":"blast-zone"}}');
b.ws.send('$|{"t":"meta","meta":{"color":3,"ready":true}}');
await wait(400);
assert.equal(c.all("room").length, 1);
assert.equal(c.find("room").data.game, "blast-zone");
assert.equal(a.find("meta").meta.color, 3);

const d = client(code, "join", "Late");
await d.open;
await wait(300);
assert.equal(d.find("welcome").room.game, "blast-zone");
assert.equal(d.find("welcome").players.find((p) => p.seat === seatB).meta.ready, true);

const b2 = client(code, "join", "David", b.id);
await b2.open;
await wait(400);
assert.equal(b2.find("welcome").you, seatB);
assert.equal(b.closed, 4001);
assert.equal(a.all("leave").length, 0);

a.ws.close();
await wait(500);
const leave = c.find("leave");
assert.equal(leave.seat, 1);
assert.equal(leave.host, 2);
(seatB === 2 ? b2 : c).ws.send('$|{"t":"kick","seat":' + d.find("welcome").you + "}");
await wait(400);
assert.equal(d.all("error").at(-1)?.code, "kicked");
d.ws.close();

const big = "x".repeat(200000);
b2.ws.send("*|" + big);
await wait(500);
assert.ok(c.log.some((l) => l.length === big.length + 2));

b2.ws.close();
c.ws.close();
await wait(500);
const fresh = client(code, "create", "Again");
await fresh.open;
await wait(300);
assert.equal(fresh.find("welcome").you, 1);
assert.equal(fresh.find("welcome").room, null);
fresh.ws.close();
console.log("relay ok:", base);
lan?.stop();
await wait(100);
process.exit(0);
